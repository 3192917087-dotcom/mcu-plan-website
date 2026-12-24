import assert from 'node:assert/strict';
import {applyReview, reviewTargets, reviewMessages, operationalIssues, missingMeasures, verifyPlan,
  saveProgress, readProgress, clearProgress, stampFor} from '../scheme-quality.js';
import {requestAi,createSchemeRun,buildAiPayload} from '../ai-runtime.js';
import {AI_SCHEMAS} from '../ai-schemas.js';

const input={title:'宠物喂食器',requirements:'显示时间和投喂记录，每次投喂40克，不要WiFi。',preferences:{controller:'STM32F103C8T6'}};
const plan={title:input.title,devices:[{model:'STM32F103C8T6',role:'主控'},{model:'DS1302',role:'计时'},{model:'HX711模块',role:'余粮称重'}],
  functions:['OLED显示最近一次投喂记录和目标量','按当前时间定时开启闸门，重量减少40克时关闭闸门','按键查看投喂记录'],functionTitles:['记录显示','定时投喂','按键操作']};
const original=structuredClone(plan);
const report={coverage:['F1,F2','F1,F3','F2','排除'],fixes:[{index:1,text:'【记录显示】OLED同时显示当前时间、目标量和最近一次投喂记录'}],additions:[],issues:[]};
const notes=operationalIssues(input,plan);
assert.equal(notes.length,1);
assert.match(notes[0],/当前时间/);
const data=JSON.parse(reviewMessages(input,plan,notes)[1].content);
assert.equal(data.functions[1],'F2 【定时投喂】'+plan.functions[1]);
assert.equal(data.additionalRequirements,input.requirements);
assert.equal(data.targets.length,4);
assert.equal(data.targets.at(-1),'不要WiFi');
const long={...input,requirements:Array.from({length:57},(_,i)=>'要求'+i).join('，')};
assert.ok(reviewTargets(long).length<=33);
assert.match(reviewTargets(long).at(-1),/要求56/);
const edited=applyReview(input,plan,report);
assert.equal(edited.lines.length,3);
assert.equal(edited.lines[1],'【定时投喂】'+plan.functions[1]);
assert.equal(operationalIssues(input,{functions:edited.lines}).length,0);
assert.deepEqual(plan,original);
const displaced={...report,fixes:[
  ...report.fixes,
  {index:2,text:'【按键操作】按键查看投喂记录，界面显示最近投喂量'},
]};
assert.throws(()=>applyReview(input,plan,displaced),/编号与小标题错位/);
assert.throws(()=>applyReview(input,plan,{...report,fixes:[
  {index:1,text:'【记录显示】'+plan.functions[1]+'，并刷新屏幕'},
]}),/重复了其他功能/);
assert.throws(()=>applyReview(input,plan,{...report,additions:['【历史功能】按键查看投喂记录。']}),/重复了其他功能/);
assert.deepEqual(plan,original,'a single shifted row rejects the entire set of edits');
for(const bad of [
  {coverage:['F1']},{coverage:['F0','F2','F2','排除']},{coverage:['F1','D4','F2','排除']},
  {coverage:['F1','排除','F2','排除']},{coverage:['F1','F9','F2','排除']},
  {fixes:[...report.fixes,...report.fixes]},{fixes:[{index:0,text:'【功能】显示当前时间与余粮'}]},
  {fixes:[{index:2,text:'【自动投喂】每次投喂60克后关闭闸门'}]},
  {fixes:[{index:1,text:'【记录显示】显示时间和记录，默认阈值为120'}]},
  {additions:['【保护】卡住3秒自动停机并报警']},{additions:['【错误】待核实，建议增加模块']},
  {issues:'项目很完整'},{fixes:[{index:2,text:'删除'}]},
])assert.throws(()=>applyReview(input,plan,{...report,...bad}));
assert.ok(applyReview(input,plan,{...report,issues:['缺少开闸舵机']}).issues.length);
assert.deepEqual(missingMeasures('超过30℃开机，湿度低于40%开泵，延时8秒关灯，每次投喂100克',
  ['温度超过30 °C 开机，湿度小于40％开泵','延时8000 ms关闭，投喂0.1kg']),[]);
assert.deepEqual(missingMeasures('每次投喂40克，延时8秒，湿度低于45%开始，达到60%停止',['投喂40克，延时6秒，湿度低于45%开始']),['8秒','60%']);
assert.deepEqual(missingMeasures('不用5秒延时，例如10秒，使用ESP-01S，不需要延时15秒',['不用附加功能']),[]);
assert.deepEqual(missingMeasures('低于-5℃提醒',['低于5℃报警']),['-5°c']);
assert.deepEqual(missingMeasures('超过2分钟未确认再次提醒',['等待120秒后再次提醒']),[]);
const check=(requirements,...functions)=>operationalIssues({requirements},{functions});
assert.deepEqual(check('明确使用DS3231显示时间','主控获取时、分、秒并发送到0.96英寸OLED显示'),[]);
assert.deepEqual(check('不要求显示时间','OLED仅显示投喂记录'),[]);
assert.deepEqual(check('显示时间','上电自动读取RTC，屏幕实时显示当前时间'),[]);
assert.ok(check('显示当前时间','OLED只显示上次投喂时间').length);
assert.ok(check('烟雾报警','报警期间短按设置键将阈值调低至当前值以下触发报警').length);
assert.ok(check('烟雾报警','报警时按键消音，异常仍在时再次越限可重新鸣响').length);
assert.deepEqual(check('烟雾报警','监测时调低阈值触发报警，报警期间按键消音，异常解除后再次越限重新触发'),[]);

const defaults={input,plan,brief:null,check(){},clarity:()=>[],remember(){},run:createSchemeRun(),
  inspect:raw=>({candidate:raw,conflicts:[],missing:[]}),redraft:()=>assert.fail('unexpected rewrite')};
const retryAligned=await verifyPlan({...defaults,ask:async(messages,i)=>{
  const req=JSON.parse(messages[1].content);
  if(!i)return JSON.stringify(displaced);
  assert.ok(req.checks.some(t=>t.includes('编号与小标题错位')));
  assert.deepEqual(req.functions,data.functions);
  return JSON.stringify(report);
}});
assert.equal(retryAligned.functions[1],edited.lines[1]);
assert.deepEqual(plan,original);
let rounds=0;
const result=await verifyPlan({...defaults,ask:async(messages,i)=>{
  rounds++;
  if(i===0)return JSON.stringify({...report,fixes:[]});
  assert.ok(JSON.parse(messages[1].content).checks.some(t=>t.includes('当前时间')));
  return JSON.stringify(report);
}});
assert.equal(rounds,2);
assert.match(result.functions[0],/当前时间/);
await assert.rejects(verifyPlan({...defaults,ask:async()=>JSON.stringify({...report,fixes:[]})}),/仍需复核/);
await assert.rejects(verifyPlan({...defaults,ask:async()=>'{'}),/仍需复核/);
let repairs=0;
const corrected=await verifyPlan({...defaults,ask:async(_,i)=>JSON.stringify(i?report:{...report,issues:['需补充舵机']}),
  redraft:async(p,issues)=>{repairs++;assert.match(issues[0],/舵机/);return {candidate:{...p,devices:[...p.devices,{model:'SG90',role:'闸门'}]},conflicts:[],missing:[]}}});
assert.equal(repairs,1);
assert.ok(corrected.devices.some(d=>d.model==='SG90'));
assert.deepEqual(plan,original);

const memory=new Map();
globalThis.sessionStorage={setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k),removeItem:k=>memory.delete(k)};
const stamp=stampFor(input);
assert.ok(saveProgress('a',stamp,null,{...plan,internal:'should not persist'}));
assert.equal(readProgress('b',stamp),null);
assert.equal(readProgress('a',stamp).draft.functions[0],'【记录显示】'+plan.functions[0]);
assert.ok(![...memory.values()][0].includes('should not persist'));
assert.equal(readProgress('a',stampFor({...input,requirements:'更改条件'})),null);
assert.equal(memory.size,0);
assert.ok(saveProgress('a',stamp,{required:['投喂记录']}));
assert.equal(readProgress('a',stamp).draft,null);
clearProgress('a');
assert.equal(memory.size,0);
globalThis.sessionStorage.setItem=()=>{throw Error('no storage')};
assert.equal(saveProgress('a',stamp,null,plan),false);
delete globalThis.sessionStorage;

const cfg={provider:'deepseek',apiUrl:'https://example.invalid/',chatModel:'deepseek-flash',reasoningModel:'deepseek-v4-pro',apiKey:'mock'};
const opts={task:'scheme-review',schema:AI_SCHEMAS['scheme-review'],jsonMode:true,reasoning:true,maxTokens:5000};
const messages=reviewMessages(input,plan);
const request=buildAiPayload(cfg,messages,opts);
assert.equal(request.model,'deepseek-v4-pro');
assert.equal(request.thinking.type,'enabled');
assert.ok(request.max_tokens>12000);
assert.equal(request.temperature,undefined);
const recovery=buildAiPayload(cfg,messages,{...opts,task:'scheme',resolveConflicts:true,schema:AI_SCHEMAS.scheme});
assert.equal(recovery.thinking.type,'enabled');
const json=(content,finish_reason='stop')=>Response.json({choices:[{finish_reason,message:{content}}]});
for(const bad of [json('','length'),json(''),json('{"coverage":[]}'),Response.json({error:{message:'maximum context length'}},{status:400})]){
  const run=createSchemeRun(),requests=[];
  const res=await requestAi(cfg,messages,{...opts,schemeRun:run},{delay:async()=>{},fetch:async(_,init)=>{
    requests.push(JSON.parse(init.body));
    return requests.length===1?bad:json(JSON.stringify(report));
  }});
  assert.equal(res.text,JSON.stringify(report));
  assert.equal(requests.length,2);
  assert.equal(requests[1].thinking.type,'disabled');
  assert.equal(requests[1].reasoning_effort,undefined);
  assert.equal(requests[1].model,request.model);
  assert.deepEqual(requests[1].messages[1],requests[0].messages[1]);
  assert.equal(run.reviewsLeft,2);
  assert.equal(run.draftsLeft,5);
}
console.log('Scheme review passed: requirement coverage, numeric limits and units, edit safety, corrective review, checkpoint isolation, reasoning fallback.');
