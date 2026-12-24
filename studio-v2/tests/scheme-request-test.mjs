import assert from 'node:assert/strict';
import { AI_SCHEMAS } from '../ai-schemas.js';
import { buildAiPayload, createSchemeRun, isContextLimit, requestAi, requestPolicy } from '../ai-runtime.js';
import { buildSchemeMessages, buildSchemeIntentMessages } from '../prompts.js';
import { buildSchemePolicy } from '../scheme-policy.js';

// No API key, HTTP traffic or browser data. Exercise the actual provider adapter.
const ds = {provider:'deepseek',chatModel:'deepseek-flash',reasoningModel:'deepseek-v4-pro',apiUrl:'https://example.invalid/chat/completions',apiKey:'mock-only'};
const sample = {title:'环境监测',requirements:'使用 SHT45，温度高于 30 ℃ 时报警，按键设置。',functionCount:5,preferences:{controller:'STM32F103C8T6'}};
const input = {...sample,policy:buildSchemePolicy(sample)};
const messages = buildSchemeMessages(input);
const compactMessages = () => buildSchemeMessages({...input,compact:true});
const draft = {task:'scheme',jsonMode:true,schema:AI_SCHEMAS.scheme,reasoning:true,maxTokens:5000,compactMessages};
const intent = {task:'scheme-intent',jsonMode:true,schema:AI_SCHEMAS['scheme-intent'],reasoning:true,maxTokens:2200};
const example = {title:sample.title,devices:[{model:'STM32F103C8T6',role:'主控'},{model:'SHT45',role:'温湿度'}],
  functions:['采集当前温湿度','按键设置温度阈值','温度超过阈值时报警']};
const complete = JSON.stringify(example);
const part = complete.slice(0,-5);
const json = (content,finish_reason='stop')=>Response.json({choices:[{finish_reason,message:{content,reasoning_content:complete}}]});
const sse = (parts,finish='stop') => {
  const frames=parts.map(content=>({choices:[{delta:{content}}]}));
  if(finish)frames.push({choices:[{delta:{},finish_reason:finish}]});
  const raw=frames.map(item=>'data: '+JSON.stringify(item)+'\r\n\r\n').join('')+'data: [DONE]\r\n\r\n';
  const bytes=new TextEncoder().encode(raw);
  return new Response(new ReadableStream({start(c){
    for(let i=0;i<bytes.length;i+=13)c.enqueue(bytes.slice(i,i+13));c.close();
  }}),{headers:{'content-type':'text/event-stream; charset=utf-8'}});
};
const fail = (status, message, headers={})=>Response.json({error:{message}},{status,headers});
function service(...queue){
  const calls=[],delays=[],progress=[];
  return {calls,delays,progress,fetch:async (url,options)=>{
    calls.push(JSON.parse(options.body));
    assert.equal(url,ds.apiUrl);
    assert.ok(queue.length,'unexpected network request');
    const val=queue.shift();
    return typeof val==='function'?val(options.signal):val;
  },delay:async ms=>{delays.push(ms)}};
}
const ask=(dep,extra={},opts=draft)=>requestAi(ds,opts.task==='scheme-intent'?buildSchemeIntentMessages(sample):messages,
  {...opts,schemeRun:createSchemeRun(),onProgress:p=>dep.progress.push(p),...extra},dep);

for(const opts of [draft,intent,{...draft,optionalReview:true}]) {
  const policy=requestPolicy(ds,opts),body=buildAiPayload(ds,messages,opts);
  assert.equal(body.model,'deepseek-flash');
  assert.equal(body.thinking.type,'disabled');
  assert.equal(body.stream,true);
  assert.equal(body.reasoning_effort,undefined);
  assert.equal(body.max_tokens,opts.maxTokens);
  assert.equal(policy.attempts,opts.task==='scheme-intent'||opts.optionalReview?1:3);
  assert.ok(policy.timeoutMs<=60000);
  assert.equal(buildAiPayload({...ds,chatModel:'deepseek-v4-pro'},messages,opts).model,'deepseek-v4-pro');
}
const paper=buildAiPayload(ds,messages,{task:'chapter',reasoning:true,maxTokens:5000});
assert.equal(paper.model,'deepseek-v4-pro');
assert.equal(paper.thinking.type,'enabled');
assert.equal(paper.reasoning_effort,'high');
assert.ok(paper.max_tokens>5000);
assert.equal(requestPolicy(ds,{task:'import'}).scheme,false);
assert.equal(requestPolicy(ds,{task:'json-repair'}).scheme,false);
assert.ok(isContextLimit(413,'request entity too large'));
assert.ok(isContextLimit(400,'maximum context length reached'));
assert.ok(isContextLimit(422,'输入超长'));
assert.equal(isContextLimit(429,'token limit per minute'),false);
assert.equal(isContextLimit(400,'max_tokens must be an integer'),false);

// A length error with zero visible content was the slowest production path.
// Recovery must not double reasoning cost or lose the original requirements.
for(const [response,code] of [
  [json('','length'),'OUTPUT_TRUNCATED'],[json(part,'length'),'OUTPUT_TRUNCATED'],
  [json(complete+'{','length'),'OUTPUT_TRUNCATED'],[json('{}','length'),'OUTPUT_TRUNCATED'],
  [json('   '),'EMPTY_AI_CONTENT'],[sse([' '.repeat(300)]),'EMPTY_AI_CONTENT'],
  [json('not json'),'INVALID_JSON'],[json('{"devices":[]}', 'stop'),'INVALID_JSON'],
  [fail(413,'request too large'),'INPUT_TOO_LONG'],[fail(400,'This model has a maximum context length of 4096'),'INPUT_TOO_LONG']
]){
  const dep=service(response,sse([complete.slice(0,11),complete.slice(11)]));
  const result=await ask(dep);
  assert.equal(result.text,complete);
  assert.equal(dep.calls.length,2);
  const [first,next]=dep.calls;
  assert.ok(next.messages[0].content.length<first.messages[0].content.length/2);
  assert.deepEqual(JSON.parse(next.messages[1].content),JSON.parse(first.messages[1].content));
  assert.equal(JSON.parse(next.messages[1].content).additionalRequirements,sample.requirements);
  assert.equal(next.thinking.type,'disabled');
  assert.ok(next.max_tokens<=8192);
  assert.ok(next.messages.every(m=>!m.reasoning_content));
  assert.deepEqual(dep.progress.filter(p=>p.phase==='retrying').map(p=>p.reason),[code]);
}
for(const response of [sse([complete],'length'),sse([complete],null),json(complete+' '.repeat(1234),'length')]){
  const dep=service(response);
  const result=await ask(dep);
  assert.equal(result.text,complete);
  assert.equal(result.recovered,true);
  assert.equal(dep.calls.length,1);
}
const dropped=service(sse([part],null),json(complete));
assert.equal((await ask(dropped)).text,complete);
assert.equal(dropped.calls[1].stream,false);
const severed=service(sse([part],null));
await assert.rejects(ask(severed,{optionalReview:true}),e=>e.code==='INCOMPLETE_STREAM' && /未收到完整方案/.test(e.message));
const filtered=service(sse([complete],'content_filter'));
await assert.rejects(ask(filtered),e=>e.code==='UNEXPECTED_FINISH');
const truncated=service(json(part,'length'),json('','length'),json('','length'));
await assert.rejects(ask(truncated),e=>e.code==='OUTPUT_TRUNCATED' && !/正在|输入过长|额度/.test(e.message));
assert.equal(truncated.calls.length,3);
assert.equal(truncated.calls[2].stream,false);
const transient=service(json('','length'),json(''),json(complete));
assert.equal((await ask(transient)).text,complete);
assert.deepEqual(transient.calls.map(call=>call.stream),[true,true,false]);
assert.equal(JSON.parse(transient.calls[2].messages[1].content).additionalRequirements,sample.requirements);
const overloaded=service(fail(503,'busy'),fail(429,'try later',{'Retry-After':'9'}),json(complete));
assert.equal((await ask(overloaded)).text,complete);
assert.equal(overloaded.delays[1],9000);
const truncatedReview=service(json('','length'));
await assert.rejects(ask(truncatedReview,{optionalReview:true}),e=>e.code==='OUTPUT_TRUNCATED');
assert.equal(truncatedReview.calls.length,1);
assert.equal(truncatedReview.delays.length,0);
const noBrief=service(json('','length'));
await assert.rejects(ask(noBrief,{},intent),e=>e.code==='OUTPUT_TRUNCATED');
assert.equal(noBrief.calls.length,1);

const cap=createSchemeRun();
const budget=service(fail(503,'暂时不可用'),json(complete),json(complete),json(complete),json(complete));
await ask(budget,{schemeRun:cap});
await ask(budget,{schemeRun:cap});
await ask(budget,{schemeRun:cap});
await ask(budget,{schemeRun:cap});
await assert.rejects(ask(budget,{schemeRun:cap}),e=>e.code==='SCHEME_REQUEST_LIMIT');
assert.equal(budget.calls.length,5);
assert.equal(cap.reviewsLeft,4);
assert.equal(cap.briefsLeft,1);
assert.equal(cap.draftsLeft,0);
let clock=0;
const time=createSchemeRun(()=>clock);
const busy=service(fail(429,'token limit',{'Retry-After':'60'}));
clock=52000;
await assert.rejects(ask(busy,{schemeRun:time}),e=>e.status===429);
assert.deepEqual(busy.delays,[]);
clock=270001;
await assert.rejects(ask(busy,{schemeRun:time}),e=>e.code==='TIMEOUT');
assert.equal(busy.calls.length,1);
const noAccess=service(fail(401,'denied'));
await assert.rejects(ask(noAccess),e=>e.status===401);
assert.equal(noAccess.calls.length,1);
const wait=signal=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
const slow=service(wait,json(complete));
assert.equal((await ask(slow,{timeoutMs:15})).text,complete);
assert.equal(slow.progress.filter(p=>p.phase==='retrying')[0].reason,'TIMEOUT');
const abort=new AbortController();
const cancelled=service(wait);
const pending=ask(cancelled,{signal:abort.signal});
setTimeout(()=>abort.abort(new DOMException('取消','AbortError')),10);
await assert.rejects(pending,e=>e.name==='AbortError');
assert.equal(cancelled.calls.length,1);
assert.deepEqual(cancelled.delays,[]);
console.log('Scheme requests passed: bounded direct generation, compact retries, closed JSON, dropped streams, cancellation, budgets and unchanged chapter reasoning.');
