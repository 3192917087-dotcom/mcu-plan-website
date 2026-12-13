import { buildHardwareMessages } from '../prompts.js';
import '../github-config.js';
import { strict as assert } from 'node:assert';
import { createRequire } from 'node:module';
import { buildAiPayload, requestAi, taskFromLabel } from '../ai-runtime.js';
import { AI_SCHEMAS } from '../ai-schemas.js';
import { guideWriting, styleWarnings } from '../writing-policy.js';
import { ENGLISH_CNKI } from '../cnki-english.js';

const config = {provider:'deepseek',chatModel:'deepseek-flash',reasoningModel:'deepseek-v4-pro',apiKey:'test',apiUrl:'https://example.invalid/chat/completions'};
const messages = [{role:'system',content:'编写工程论文。'},{role:'user',content:'题目与资料'}];
const hardware = buildHardwareMessages({schematicFiles:[{name:'主板.pdf',text:'OLED SDA PB7',pageCount:1,crops:[{image:'data:image/png;base64,iVBORw0KGgo='}]}]});
const input = buildAiPayload(globalThis.MCU_PAGE_CONFIG,hardware,{task:'hardware',reasoning:true,jsonMode:true,schema:AI_SCHEMAS.hardware});
assert.ok(input.messages.every(m => typeof m.content==='string'));
assert.match(input.messages.at(-1).content,/OLED SDA PB7/);
assert.doesNotMatch(JSON.stringify(input), /data:image|image_url|crops/);

for (const task of [...Object.keys(AI_SCHEMAS), 'chapter', 'repair']) {
  for (const reasoning of [false, true]) {
    const payload = buildAiPayload(globalThis.MCU_PAGE_CONFIG, messages, { task, reasoning, jsonMode: !!AI_SCHEMAS[task] });
    assert.equal(payload.model, 'deepseek-flash', task);
  }
}
for (const [task,schema] of Object.entries(AI_SCHEMAS)) {
  const reasoning = ['hardware','outline','audit','brief','reference-outline'].includes(task);
  const payload = buildAiPayload(config, guideWriting(messages,task), {task,schema,jsonMode:true,reasoning,maxTokens:7000});
  assert.equal(payload.response_format.type,'json_object');
  assert.equal(payload.model,reasoning ? 'deepseek-v4-pro' : 'deepseek-flash');
  assert.equal(payload.thinking.type,reasoning ? 'enabled' : 'disabled');
  assert.equal(payload.reasoning_effort,reasoning ? 'high' : undefined);
  assert.ok(!('max_completion_tokens' in payload));
  if (reasoning) assert.ok(payload.max_tokens>7000 && !('temperature' in payload));
  const system=payload.messages[0].content;
  assert.ok(system.includes('JSON'));
  assert.deepEqual(Object.keys(JSON.parse(system.slice(system.indexOf('{')))),Object.keys(schema.properties));
}
assert.equal(messages[0].content,'编写工程论文。');
assert.equal(taskFromLabel('方案资料分析',true),'import');
assert.equal(taskFromLabel('参考文献推荐',true),'references');
assert.equal(taskFromLabel('技术一致性复核',true),'audit');
assert.match(guideWriting(messages,'chapter')[0].content,/判定标准/);
assert.match(guideWriting(messages,'repair')[0].content,/基准/);
assert.match(guideWriting(messages,'extras')[0].content,/英文/);
assert.equal(guideWriting(messages,'scheme'),messages);

const json = (content,finish_reason='stop')=>Response.json({choices:[{message:{content,reasoning_content:'隐藏内容'},finish_reason}]});
const services = responses => {
  const calls=[];
  return {calls,delay:async()=>{},fetch:async(url,options)=>{
    assert.equal(url,config.apiUrl);
    calls.push(JSON.parse(options.body));
    return responses.shift();
  }};
};
const options={task:'audit',reasoning:true,schema:AI_SCHEMAS.audit,jsonMode:true,maxTokens:5000};
for(const bad of ['    ', '["wrong"]','{"wrong":1}', '{"summary":"未返回列表"}', '{"issues":"无"}','{"issues":','{}']){
  const deps=services([json(bad),json('{"issues":[],"summary":"检查完毕"}')]);
  const out=await requestAi(config,messages,options,deps);
  assert.equal(out.attempts,2);
  assert.equal(deps.calls[1].model,config.reasoningModel);
  assert.ok(deps.calls[1].messages[0].content.includes('上次未收到'));
  assert.equal(JSON.parse(out.text).summary,'检查完毕');
}
const length=services([json('{"issue','length'),json('{"issues":[],"summary":"复核"}')]);
await requestAi(config,messages,options,length);
assert.ok(length.calls[1].max_tokens>length.calls[0].max_tokens);
const sse=(chunks,finished=true)=>new Response([...chunks.map(delta=>({delta})),...(finished?[{delta:{},finish_reason:'stop'}]:[])]
  .map(choice=>'data: '+JSON.stringify({choices:[choice]})+'\n\n').join('')+'data: [DONE]\n\n',{headers:{'Content-Type':'text/event-stream'}});
const broken=services([sse([{content:'异常断开'}],false),sse([{reasoning_content:'推理片段'},{content:'硬件'},{content:'章节'}])]);
const drafts=[];
const chapter=await requestAi(config,messages,{task:'chapter',reasoning:true,onProgress:part=>drafts.push(part.text)},broken);
assert.equal(chapter.text,'硬件章节');
assert.equal(chapter.attempts,2);
assert.ok(drafts.includes('异常断开') && !drafts.join('').includes('推理片段'));
assert.ok(broken.calls.every(c=>c.stream && c.model==='deepseek-v4-pro' && !c.response_format));
const warning='随着技术的飞速发展，系统显著提高了运行稳定性。';
assert.equal(styleWarnings(warning).length,2);
assert.equal(styleWarnings('值得注意的是，PA1 位于第二组输入端。').length,0);
assert.equal(styleWarnings('本系统使用定时器。\n本系统连接按钮。\n本系统控制电机。').length,1);
assert.equal(styleWarnings('| ' + warning + ' |\n图3-2 '+warning+'\n~~~\n'+warning+'\n~~~').length,0);
assert.equal(styleWarnings('与原方案相比，输出延时由 3 ms 降至 2 ms。').length,0);
assert.equal(styleWarnings('We delve into the pivotal features.').length,1);

const require=createRequire(import.meta.url);
globalThis.docx=require('../vendor/docx.umd.js');
require('../docx-export.js');
const zip=require('../vendor/jszip.min.js');
const doc=await globalThis.PaperDocx.buildPaperDocx({title:'题录校验',references:ENGLISH_CNKI,chapters:[{id:'1',title:'绪论',content:'引用校验[1]。'}]});
const result=await zip.loadAsync(await doc.arrayBuffer());
const text=(await result.file('word/document.xml').async('string')).replace(/<[^>]+>/g,'').replaceAll('&apos;',"'");
for (const item of ENGLISH_CNKI) assert.ok(text.includes(item.authors),item.authors);
console.log('DeepSeek JSON and stream recovery, editorial advice, DOCX author names', ENGLISH_CNKI.length);

