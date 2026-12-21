import assert from 'node:assert/strict';
import {keyActionIssues} from '../control-consistency.js';
import {proseBudget} from '../prompts.js';
assert.equal(keyActionIssues(['短按设置键进入阈值调整','自动模式下短按设置键切换至手动模式']).length,1);
assert.deepEqual(keyActionIssues(['长按设置键进入阈值调整','自动模式下短按设置键切换至手动模式']),[]);
assert.deepEqual(keyActionIssues(['设置页短按设置键进入调节','短按设置键切换至自动模式']),[]);
const budget=proseBudget({id:2,targetCharacters:450,sections:Array(8)},Array(9).fill({chapterId:'2'}));
assert.ok(budget.compact && budget.gap * 8 < 450);
assert.equal(proseBudget({id:2,targetCharacters:4200},[]).gap,80);
import {maskSecrets,extractProgram} from '../program-reader.js';
import {requestAi} from '../ai-runtime.js';
import {readCnkiPaste} from '../reference-reader.js';
import {parseReferences,validateReferences} from '../rules.js';
import {buildSchemePolicy,schemeResultIssues} from '../scheme-policy.js';
import {demoIssues} from '../scheme-demo.js';
import {missingPlannedItems,restorePhotoSlots,lostPlannedItems} from '../paper-quality.js';

const code=[
  'char ssid [32] = "QA-HOME";',
  'const char password[64]="QA-PASS";',
  'const char *wifi_password = "QA-FIRST" "QA-NEXT";',
  '#define WIFI_PWD "QA-MACRO"',
  '#define WIFI_AT "AT+CWJAP=\\"QA-NET\\",\\"QA-KEY\\""',
  'strcpy(config.password,"QA-SECOND");',
  'WiFi.begin("QA-SSID","QA-WIFI");',
  'char *api_key="QA-API";',
  'GPIO_WriteBit(GPIOA, GPIO_Pin_6, Bit_SET); // ignored program note',
].join('\n');
const stripped = extractProgram([{name:'main.c',content:code}]);
assert.doesNotMatch(stripped,/QA-|ignored program note/);
assert.match(stripped,/GPIO_Pin_6/);
assert.doesNotMatch(maskSecrets(code), /QA-/);
const content=JSON.stringify({code,nested:{password:'QA-A',note:'灯光亮度',pin:'PA6'}});
let captured;
await requestAi({chatModel:'deepseek-flash',provider:'deepseek',apiUrl:'https://example.invalid/chat/completions',apiKey:'isolated-fixture'},[{role:'user',content}],{task:'hardware',jsonMode:true},{
  fetch:async (url,options)=>{
    captured=JSON.parse(options.body);
    return Response.json({choices:[{message:{role:'assistant',content:'{"ok":true}'},finish_reason:'stop'}]});
  }
});
assert.doesNotMatch(JSON.stringify(captured.messages),/QA-/);
assert.ok(captured.messages.some(m=>m.content.includes('GPIO_Pin_6')&&m.content.includes('灯光亮度')));
const imports=['THES','CONF','CPAPER','BOOK','OTHER','JOUR'].map((type,i)=>
  'TY  - '+type+'\nAU  - 张明\nTI  - 单片机设计'+i+'\nPB  - 示例出版单位\nPY  - 2025\nAB  - 摘要内容'+i+'\nER  -').join('\n');
const records=readCnkiPaste(imports);
assert.deepEqual(records.map(r=>parseReferences(r.formatted)[0].documentType),['D','C','C','M','Z','J']);
assert.equal(records[1].abstract,'摘要内容1');
const refs=validateReferences({references:records.slice(0,4).map(x=>x.formatted),requireAllSelected:false});
assert.doesNotMatch(JSON.stringify(refs.errors),/期号|卷号|页码/);
const policy=buildSchemePolicy({title:'教室人体感应照明',requirements:'开灯条件是低照度且检测到目标，白色LED演示',preferences:{controller:'STM32F103C8T6'}});
const devices=[{model:'白色 LED',role:'模拟灯光'}];
assert.equal(policy.demo.lightDemo,true);
assert.deepEqual(demoIssues({devices,functions:['光线暗时满足开灯条件，监测关灯环境']},policy),[]);
assert.ok(demoIssues({devices,functions:['使用灯条模拟照明']},policy).length);
const options=buildSchemePolicy({title:'温室控制',requirements:'断网后继续本地控制',preferences:{controller:'STM32F103C8T6'}});
const issue=lines=>schemeResultIssues({devices:[{model:'STM32F103C8T6',role:'主控'},...devices],functions:lines},options).join(' ');
assert.match(issue(['手机查看状态']),/断网/);
assert.doesNotMatch(issue(['手机查看状态，断网后本地自动控制继续工作']),/用户要求断网/);
const artifacts=[
  {type:'device-image',title:'HX711模块器件图',chapterId:'2',sectionId:'2.3.1',figureNumber:'2-1'},
  {type:'comparison-table',title:'HX711选型对比表',chapterId:'2',sectionId:'2.3.1',tableNumber:'2-1'},
];
const row={id:'2'}, initial='2.3.1 HX711模块选型\n\nHX711模块用于测量粮仓重量。\n\n2.4 本章小结\n\n采集结果送入主控。';
const missing=content=>missingPlannedItems([{...row,content}],artifacts);
const repaired=restorePhotoSlots(row,initial,artifacts);
assert.equal(missing(initial).length,2);
assert.deepEqual(missing(repaired),['表2-1 HX711选型对比表']);
assert.ok(repaired.indexOf('器件图')<repaired.indexOf('2.4'));
assert.equal(restorePhotoSlots(row,repaired,artifacts),repaired);
const withTable=repaired+'\n表2-1 HX711选型对比表\n|器件|功能|\n|---|---|\n|HX711|称重|';
assert.deepEqual(missing(withTable),[]);
assert.deepEqual(lostPlannedItems('2',withTable,repaired,artifacts),['表2-1 HX711选型对比表']);
assert.deepEqual(missing('【当前稿说明：本章尚未生成】'),[]);
console.log('Program privacy, publication types, demo constraints and chapter safeguards passed.');

import {hasTestRecords,unsupportedTestClaim} from '../prompts.js';
assert.equal(hasTestRecords('没有测试记录，按功能写'),false);
assert.equal(hasTestRecords('预期响应为超过阈值开灯'),false);
assert.equal(hasTestRecords('31℃时观察到风扇未启动'),true);
assert.equal(unsupportedTestClaim('测试结果表明各项功能运行正常'),true);
assert.equal(unsupportedTestClaim('达到设定阈值时，预期控制器切换制冷状态。'),false);

import {synchronizeArtifactPresentation as sync} from '../paper-quality.js';
const spec=[{type:'formula',formulaNumber:'4-1',chapterId:'4',title:'换算关系'}];
let formula='转换关系如如如式（4-1）所示。\n\nX = Y + 1 （4-1）\n\n4.5 控制逻辑\n\n式中X为读数，Y为采集值。主控处理输入。';
for(let i=0;i<12;i++)formula=sync(formula,spec);
assert.equal(formula,'转换关系如式（4-1）所示。\n\nX = Y + 1 （4-1）\n\n式中X为读数，Y为采集值。\n\n4.5 控制逻辑\n\n主控处理输入。');

import {controlNotesForTest} from '../prompts.js';
const software={id:'4',kind:'software',status:'complete',inputRevision:'v2',content:
  '4.4 失效处理\n\n无效时保留上次有效值。\n\n【非正文·流程图】\n断开后切换到备用探头。\n【非正文结束】\n\n短按切换工作模式。'};
const examine={id:'5',kind:'test'};
const contextProject={factRevision:'v2',paper:{outline:[software,examine],chapters:{4:software}}};
assert.deepEqual(controlNotesForTest(contextProject,examine).conditions,['无效时保留上次有效值','短按切换工作模式']);
assert.equal(controlNotesForTest(contextProject,software),undefined);
software.status='stale';
assert.equal(controlNotesForTest(contextProject,examine),undefined);
software.status='complete';
contextProject.factRevision='v3';
assert.equal(controlNotesForTest(contextProject,examine),undefined);

import {testContextIssues} from '../prompts.js';
contextProject.factRevision='v2';
software.content+='\n断网后继续本地调节。';
const exceptions='| 读数无效 | 输入越界值 | 保留上次有效值 |\n| 网络中断 | 断开网络 | 本地自动控制继续 |';
assert.equal(testContextIssues(contextProject,examine,'| 采集 | 显示正常 |').length,2);
assert.deepEqual(testContextIssues(contextProject,examine,exceptions),[]);
assert.equal(testContextIssues(contextProject,examine,'不填写实测数值。\n'+exceptions).length,1);
software.content='读数无效时不保留上次值。';
assert.deepEqual(testContextIssues(contextProject,examine,''),[]);

import {canUseFrontMatterRevision} from '../prompts.js';
const front={abstractCn:'设计范围',abstractEn:'Design scope',keywords:'词一；词二；词三',keywordsEn:'one;two;three',titleEn:'Example',acknowledgment:'致谢正文'};
for (const key of Object.keys(front))assert.equal(canUseFrontMatterRevision(front,{...front,[key]:' '},['编辑提示'],[]),false);
assert.equal(canUseFrontMatterRevision(front,front,['编辑提示','重复'],['虚构测试']),false);
assert.equal(canUseFrontMatterRevision(front,{...front,abstractCn:'设计及判据'},['编辑提示'],[]),true);
