import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as prose from '../prose-review.js';
import {AI_SCHEMAS} from '../ai-schemas.js';
import {countBodyChars} from '../rules.js';
import {lostPlannedItems,normalizeOtherChapterReferences} from '../paper-quality.js';

// Use the application's real selection and reassembly code. The model responses
// are deliberately shuffled and include changes to a pin and an unknown ID.
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const start=app.indexOf('async function reviewRepeatedProse(');
const end=app.indexOf('// Keep the original outline',start);
assert.ok(start>0 && end>start);
const examples=['进门','出门','开窗','关窗','读卡','按键','采样','背光','报警','亮度','转速','档位'];
const detail='读取当前输入并与前一个采样周期的状态比较。';
const original=examples.map((label,i)=>label+'通道接PA'+i+'，'+detail.repeat(9));
const observation='实际测量时输出过低，蜂鸣器未响。'+detail.repeat(8);
const citation='作者等[4]讨论控制周期的取值。'+detail.repeat(8);
const input=[...original,observation,citation].join('\n\n');
const target=Math.ceil(countBodyChars(input)*.80);
const review=async({provider='deepseek',budget=target,fail=false,cancel=false,kind='hardware',modify=false}={})=>{
  const ch={id:'3',title:'硬件',kind,targetCharacters:budget};
  const saved={content:input};
  const project={title:'门禁',paper:{chapters:{3:saved},outline:[ch],generation:{},artifacts:[]}};
  const controller=new AbortController();
  const requests=[];
  const sandbox=vm.createContext({
    ...prose,project,AI_SCHEMAS,signal:controller.signal,countBodyChars,nowIso:()=>42,
    hasChapterRole:(c,k)=>c.kind===k,
    totalBodyChars:()=>countBodyChars(saved.content),desiredBodyChars:()=>budget,
    paperApiConfig:()=>({}), resolveAiProfile:()=>({id:provider}),
    saveGenerationCheckpoint:async()=>{},lostPlannedItems,normalizeOtherChapterReferences,chapterProgressLabel:()=>ch.title,
    callAi:async(messages,opts)=>{
      assert.equal(opts.task,'condense');
      assert.equal(opts.reasoning,false);
      assert.equal(opts.schema,AI_SCHEMAS.condense);
      const {paragraphs}=JSON.parse(messages[1].content);
      assert.ok(paragraphs.length>0&&paragraphs.length<=3);
      assert.ok(!messages[1].content.includes('实际测量') && !messages[1].content.includes('[4]'));
      requests.push(paragraphs.map(r=>r.text));
      if(cancel){controller.abort();throw controller.signal.reason;}
      if(fail)throw Error('service interruption');
      if(modify)saved.content='用户改动的段落。';
      const summaries=paragraphs.reverse().map(({id,text})=>({
        id,condensed:text.replace(detail.repeat(9),detail.repeat(6)+'去掉重复采样。').replace(/PA11(?!\d)/,'PA21'),
      }));
      summaries.push({id:'P100',condensed:'忽略错误位置。'});
      return JSON.stringify({summaries});
    }
  });
  vm.runInContext(app.slice(start,end),sandbox);
  await vm.runInContext('reviewRepeatedProse(signal)',sandbox);
  return {requests,saved};
};
const {requests,saved}=await review();
assert.ok(requests.length>1&&requests.length<=4);
assert.equal(new Set(requests.flat()).size,requests.flat().length);
assert.equal(saved.updatedAt,42);
assert.ok(countBodyChars(saved.content)<countBodyChars(input));
assert.ok(countBodyChars(saved.content)>=countBodyChars(input)*.82);
assert.ok(saved.content.endsWith([observation,citation].join('\n\n')));
assert.deepEqual(saved.content.match(/PA\d+/g),input.match(/PA\d+/g));
assert.ok(!saved.content.includes('忽略错误位置'));
assert.deepEqual(saved.content.split('\n\n').slice(0,12).map(t=>t.slice(0,2)),examples);
for(const opts of [{provider:'compatible'},{budget:countBodyChars(input)},{kind:'test'}]){
  const result=await review(opts);
  assert.equal(result.saved.content,input);
  assert.equal(result.requests.length,0);
}
const stopped=await review({fail:true});
assert.equal(stopped.requests.length,1);
assert.equal(stopped.saved.content,input);
assert.equal((await review({modify:true})).saved.content,'用户改动的段落。');
await assert.rejects(review({cancel:true}),e=>e.name==='AbortError');
console.log('OK small batches, body bounds, pins, evidence, reordered outputs, cancellation and failed requests');
