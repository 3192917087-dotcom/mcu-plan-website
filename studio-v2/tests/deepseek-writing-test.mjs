import { buildHardwareMessages } from '../prompts.js';
import '../github-config.js';
import { strict as assert } from 'node:assert';
import { createRequire } from 'node:module';
import { buildAiPayload, requestAi, taskFromLabel, joinChapterContinuation } from '../ai-runtime.js';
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
assert.equal(length.calls[1].thinking.type,'enabled');
const partial='{"issues":[{"message":"检查前置条件","replace":"不可沿用的改写"},{"message":"检查前置条件"},{"message":"未写完';
const partialReview=services([json(partial,'length'),json('{"issues":[],"summary":"复核完成"}')]);
const completedAudit=await requestAi(config,messages,options,partialReview);
const retryRequest=partialReview.calls[1];
assert.equal(retryRequest.thinking.type,'disabled');
assert.equal(retryRequest.model,partialReview.calls[0].model);
assert.deepEqual(JSON.parse(retryRequest.messages.at(-1).content),{unverifiedQuestions:['检查前置条件']});
assert.ok(!JSON.stringify(retryRequest.messages).includes('不可沿用的改写'));
assert.equal(JSON.parse(completedAudit.text).issues.length,0);
const exhausted=services([json('','length'),json('{"issues":[],"summary":"复核完成"}')]);
const recovered=await requestAi(config,messages,options,exhausted);
assert.equal(exhausted.calls[0].thinking.type,'enabled');
assert.equal(exhausted.calls[1].thinking.type,'disabled');
assert.ok(!('reasoning_effort' in exhausted.calls[1]));
assert.equal(exhausted.calls[1].model,exhausted.calls[0].model);
assert.equal(exhausted.calls[1].response_format.type,'json_object');
assert.equal(exhausted.calls[1].messages.at(-1).content,exhausted.calls[0].messages.at(-1).content);
assert.equal(JSON.parse(recovered.text).summary,'复核完成');
const twice=services([json('','length'),json('','length')]);
await assert.rejects(requestAi(config,messages,options,twice),e=>e.code==='OUTPUT_TRUNCATED');
const sse=(chunks,finished=true)=>new Response([...chunks.map(delta=>({delta})),...(finished?[{delta:{},finish_reason:'stop'}]:[])]
  .map(choice=>'data: '+JSON.stringify({choices:[choice]})+'\n\n').join('')+'data: [DONE]\n\n',{headers:{'Content-Type':'text/event-stream'}});
const broken=services([sse([{content:'异常断开'}],false),sse([{reasoning_content:'推理片段'},{content:'硬件'},{content:'章节'}])]);
const drafts=[];
const chapter=await requestAi(config,messages,{task:'chapter',reasoning:true,onProgress:part=>drafts.push(part.text)},broken);
assert.equal(chapter.text,'硬件章节');
assert.equal(chapter.attempts,2);
assert.ok(drafts.includes('异常断开') && !drafts.join('').includes('推理片段'));
assert.ok(broken.calls.every(c=>c.stream && c.model==='deepseek-v4-pro' && !c.response_format));
const cutoff='4.1 软件流程\n\n'+'程序读取输入，校验通过才更新。'.repeat(14)+'\n\n【非正文·Mermaid图：图4-1 读取流程图】\n\x60\x60\x60mermaid\nflowchart TD\nA([开始]) --> B[读取]\nB --> Z([结束])';
const suffix='\x60\x60\x60\n【非正文结束】\n图4-1 读取流程图\n\n4.2 本章小结\n\n本章说明了采集失败时保留状态的原因。';
const cutServices=services([json(cutoff,'length'),json(suffix)]);
const phases=[];
const resumed=await requestAi(config,messages,{task:'chapter',reasoning:true,maxTokens:16000,onProgress:x=>phases.push(x.phase)},cutServices);
assert.ok(cutServices.calls[0].max_tokens>=32000);
assert.ok(phases.includes('continuing'));
assert.equal(resumed.text,cutoff+'\n'+suffix);
assert.equal(cutServices.calls.length,2);
const resend=cutServices.calls[1].messages;
assert.deepEqual(resend.at(-2),{role:'assistant',content:cutoff});
assert.doesNotMatch(JSON.stringify(resend),/reasoning_content|隐藏内容/);
assert.equal(joinChapterContinuation('正文\n| 输入 | 输出 |','| 输入 | 输出 |\n|---|---|'),'正文\n| 输入 | 输出 |\n|---|---|');
assert.equal(joinChapterContinuation('正文\n| A | B |','| C | D |'),'正文\n| A | B |\n| C | D |');
assert.equal(joinChapterContinuation('前文'+cutoff,cutoff.slice(-65)+suffix),'前文'+cutoff+suffix);
assert.equal(joinChapterContinuation(cutoff,cutoff+'\n'+suffix),cutoff+'\n'+suffix);
assert.equal(joinChapterContinuation('电机停','止转动。'),'电机停止转动。');
const newParagraph='图4-1中的读取环节检查应答时间。';
assert.equal(joinChapterContinuation(cutoff,newParagraph),cutoff+'\n\x60\x60\x60\n【非正文结束】\n\n图4-1 读取流程图\n\n'+newParagraph);
assert.ok(!joinChapterContinuation(cutoff+'\nB -->',newParagraph).includes('【非正文结束】'));
assert.ok(length.calls.every(c=>c.messages.every(m=>m.role!=='assistant')),'JSON must be regenerated as a complete object');
const warning='随着技术的飞速发展，系统显著提高了运行稳定性。';
const repeating='检测方面，读取光强。显示方面，刷新数值。报警方面，改变蜂鸣器输出。';
assert.ok(styleWarnings(repeating).some(t=>t.startsWith('相邻句反复用')));
assert.ok(styleWarnings('从速度角度看，方案较快。从能耗角度看，运行时间不同。就成本而言，接口占有量决定价格。').length);
assert.ok(styleWarnings('在采集方面，记录物理量。输出方面，调节电机。\n\n在软件方面，轮询信号。硬件方面，连接驱动。').length);
for(const short of ['光强和电流两方面，分别使用不同量程。','一方面，温度上升。另一方面，延时减小。',
  '输入环节，采集数据。滤波环节，更新读数。输出环节，调整占空比。',
  '文献[3]提出如下方案。'+repeating,'现场记录如下。'+repeating,'【非正文·绘图】\n'+repeating+'\n【非正文结束】','| '+repeating+' |'])assert.deepEqual(styleWarnings(short),[]);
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

