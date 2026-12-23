import * as Rules from '../rules.js';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {COMPONENTS} from '../component-catalog.js';
import {componentFor,selectPhoto,pickCircuit} from '../paper-media.js';
import {readCnkiPaste,citationKey,citationOutsideReview} from '../reference-reader.js';
import {buildProjectOutline,buildSourceCodeExcerpt} from '../prompts.js';
import {shouldReadProgram,templateMode} from '../program-reader.js';
import {effectiveReferenceText,findRoleChapter} from '../outline-policy.js';
import {REFERENCE_LIBRARY,REFERENCE_LIBRARY_META} from '../reference-catalog.js';

const raw=await readFile(new URL('../app.js',import.meta.url),'utf8');
const project={paper:{materials:{},outline:buildProjectOutline(),chapters:{'1':{content:'1.2 国内外研究现状\n甲[2]。乙[1]。'}},
  referenceRecords:[{formatted:'乙',abstract:'乙摘要'},{formatted:'甲',abstract:'甲摘要'}]}};
const context=vm.createContext({Rules,project,findRoleChapter,$:()=>null,unique:a=>[...new Set(a)],REFERENCE_LIBRARY,REFERENCE_LIBRARY_META});
const piece=(start,end)=>raw.slice(raw.indexOf(start),raw.indexOf(end,raw.indexOf(start)));
for(const block of [
  piece('function countBodyChars','function totalBodyChars'),
  piece('function sanitizeTechnicalText','// 方案中的'),
  piece('function synchronizeReferenceOrder','\n}\n')+'\n}',
  piece('const REFERENCE_DOMAIN_TERMS','function referenceLanguageTargets')
])vm.runInContext(block,context);

assert.equal(context.countBodyChars('1.1 测试标题\n正文 LED 2026[1]。\n【非正文·插图位置：图1-1 测试图】\n【非正文结束】\n图1-1 测试图\n| 条件 | 预期 |\nU = R × I （1-2）'),4);
// An analytical paragraph can start with a chapter or visual number.
for(const body of [
  '图3-2中，信号跨过光耦后送到计数器。',
  '图3-2 中的三条线分别连接电源、地和信号。',
  '表5-4列出了报警器静音后应保留的状态。',
  '表5-4 中的判据使用两种输入条件',
  '第4章为软件设计，第5章为测试。',
  '第五章讨论越过阈值后的操作。',
]){
  assert.equal(context.countBodyChars(body),context.countBodyChars('在'+body)-1,body);
}
assert.equal(context.countBodyChars('第1章 绪论\n第一章绪论\n表 2 — 1 选型比较\n图 3．2　驱动电路\n图3-1：时序图\n| 输入 | 测试数据 |'),0);
assert.equal(context.countBodyChars('图3-2 温度显示电路\n图3-2中的显示数据。\n\n表5-1 采集状态\n| 读数 | 量程 |'),context.countBodyChars('如图3-2中的显示数据。')-1);
assert.equal(context.sanitizeTechnicalText('2.8寸TFT ESP8266 HC-SR501 4.7kΩ'),'2.8寸TFT ESP8266 HC-SR501 4.7kΩ');
context.synchronizeReferenceOrder();
assert.equal(project.paper.referenceRecords[0].abstract,'甲摘要');
assert.equal(project.paper.materials.referencesText,'[1] 甲\n[2] 乙');
assert.equal(citationOutsideReview(project.paper.chapters['1'].content),false);
assert.equal(citationOutsideReview('1.2 国内外研究现状\n甲[1]。\n1.3 研究内容\n乙[2]。'),true);
assert.equal(citationKey('[1] 甲. 标题'),citationKey('[23] 甲．标题'));
assert.equal(readCnkiPaste('RT Journal Article\nA1 甲;乙\nT1 环境检测\nJF 传感器\nYR 2024\nAB 摘要内容')[0].abstract,'摘要内容');
assert.equal(readCnkiPaste('TY  - JOUR\nAU  - Example\nTI  - Control\nPY  - 2025\nJO  - Journal\nAB  - summary\nER  -')[0].abstract,'summary');
assert.equal(readCnkiPaste('%0 Journal Article\n%A 甲\n%T 主题\n%J 期刊\n%D 2025\n%X 内容')[0].abstract,'内容');
const pairs=readCnkiPaste('[1] 甲. 标题[J]. 期刊, 2025, 12(3): 1-9.\n摘要：第一篇\n关键词：测试\n[2] 乙. 主题[J]. 期刊, 2024, 12(4): 1-9.\n摘要：第二篇');
assert.deepEqual(pairs.map(r=>r.abstract),['第一篇','第二篇']);
const ranked=REFERENCE_LIBRARY.slice().sort((a,b)=>context.referenceScore(b,'基于STM32的温室自动灌溉系统')-context.referenceScore(a,'基于STM32的温室自动灌溉系统'));
assert.match(ranked[0].title,/灌溉|温室/);
assert.equal(shouldReadProgram({path:'Demo/.pio/build/test.h'}),false);
assert.equal(shouldReadProgram({path:'Demo/secrets.h'}),false);
const code=buildSourceCodeExcerpt([{path:'CMSIS/core.h',content:'x'.repeat(8000)},{path:'Core/Src/main.c',content:'#define WIFI_PASSWORD "abcpass"\n'+'y'.repeat(8000)+'\nvoid main(){while(1){readDht11();}}'}],'',3000);
assert.ok(code.includes('readDht11')&&code.length<=3000&&!code.includes('abcpass'));
assert.equal(templateMode('页边距 2.5cm 正文小四宋体'),'format');
assert.equal(effectiveReferenceText({outlineReferenceText:'第二章 建筑平面布局'}),'');
assert.equal(effectiveReferenceText({outlineReferenceText:'第二章 系统硬件电路'}),'第二章 系统硬件电路');
for(const targetBodyChars of [3000,8500,15000,25000]){
 const plan=buildProjectOutline({targetBodyChars});
 assert.equal(plan.reduce((v,c)=>v+c.targetCharacters,0),targetBodyChars);
 assert.ok(plan.every(c=>c.targetCharacters>0));
}
const local=new Map(),storage={getItem:k=>local.get(k),setItem:(k,v)=>local.set(k,v)};
const files=new Set();
for(const group of COMPONENTS){
 for(const alias of group.aliases)assert.equal(componentFor(alias+'器件图')?.id,group.id);
 for(const pic of group.files){
   assert.ok(!files.has(pic.name));
   files.add(pic.name);
   const blob=await readFile(new URL('../components/'+pic.name,import.meta.url));
   assert.equal(blob.readUInt16BE(),0xffd8);
 }
 const a=selectPhoto(group,'first',storage);
 if(group.files.length>1)assert.notEqual(selectPhoto(group,'second',storage),a);
 assert.equal(selectPhoto(group,'first',storage),a);
}
assert.ok(files.size>=169);
assert.equal(componentFor('ESP32-S3开发板'),null);
const pic={label:'DHT11电路',image:'data:image/png;base64,aQ==',width:1,height:1};
assert.equal(pickCircuit({title:'DHT11接口电路图'},[{crops:[pic,pic]}]),undefined);
console.log('Local upgrade checks passed',files.size,'photos',ranked[0].title);
