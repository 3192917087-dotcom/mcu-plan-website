import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {devicePlanGroups} from '../paper-preflight.js';
import {buildArtifactPlan,buildProjectOutline} from '../prompts.js';
import {exportFigurePlan,remapFigureNumbers,placedPhotos} from '../image-markers.js';
import {synchronizeArtifactPresentation as sync} from '../paper-quality.js';

const cases=[
 ['ESP-01S','Wi-Fi无线通信模块'], ['ESP8266（ESP-01S）','WiFi通信模块'], ['ESP01S','WiFi'], ['ESP-01S（WiFi模块）','WIFI模块'],
 ['HC-05','蓝牙模块'], ['DHT11','温湿度传感器'], ['HC-SR04','超声波测距模块'],
 ['ATGM336H','GPS定位模块'], ['DS18B20','温度传感器'], ['BH1750','光照强度传感器'],
 ['MFRC522','RFID读卡模块'], ['MPU6050','陀螺仪模块'], ['DS1302','RTC模块'],
 ['ADC0832','模数转换模块'], ['0.96英寸OLED','OLED显示屏'], ['SG90','舵机'],
];
const figure=(n,title,type='device-image',id=n)=>({type,title,figureNumber:n,chapterId:n.split('-')[0],sourceFactIds:[id]});
const marker=(n,t)=>'【非正文·插图位置：图'+n+' '+t+'】\n【非正文结束】\n图'+n+' '+t;
for(const [model,alias] of cases) {
  for(const names of [[model,alias],[alias,model]]) {
    const groups=devicePlanGroups(names);
    assert.equal(groups.length,1,names.join(' '));
    assert.equal(groups[0].sourceFactIds.length,2);
    assert.equal(groups[0].model,model);
  }
  const artifacts=[figure('2-1',model+'器件图')];
  const raw='实物如图2-1所示。\n'+marker('2-1',model+'器件图')+'\n保留这一段正文。\n'+marker('2-10',alias+'实物图')+'\n【此处插入'+alias+'实物图】\n另一段正文。';
  const out=sync(raw,artifacts);
  assert.equal((out.match(/插图位置/g)||[]).length,1,out);
  assert.equal((out.match(/^图2-1 /gm)||[]).length,1,out);
  assert.ok(!out.includes('2-10') && !out.includes('此处插入') && out.includes('保留这一段正文。') && out.includes('另一段正文。'),out);
  assert.equal(sync(out,artifacts),out);
}
for (const pair of [['DHT11','DHT22'],['ESP-01','ESP-01S'],['OLED','LED'],['MQ2','MQ20'],['HC-05','HC-06'],['温度传感器（左）','温度传感器（右）'],['DS18B20','防水DS18B20探头']])
  assert.equal(devicePlanGroups(pair).length,2,pair.join(' '));
assert.equal(devicePlanGroups(['DHT11','DHT22','温湿度模块']).length,3);
for (const field of ['boardId','channel']) {
  const devices=[{model:'ESP01S',id:'a',[field]:'A'},{model:'WiFi模块',id:'b',[field]:'B'}];
  const plan=devices.map((item,i)=>figure('2-'+(i+1),item.model+'器件图','device-image',item.id));
  assert.equal(devicePlanGroups(devices).length,2);
  assert.equal(exportFigurePlan(plan,devices).artifacts.length,2);
  const both=sync(plan.map(a=>marker(a.figureNumber,a.title)).join('\n'),plan);
  assert.equal((both.match(/插图位置/g)||[]).length,2,both);
}
const facts={devices:[{model:'STM32F103C8T6',role:'主控'}, {model:'WiFi模块',id:'w'}, {model:'ESP-01S',id:'e',boardId:'main'}],functions:['上传数据']};
const generated=buildArtifactPlan({...facts,outline:buildProjectOutline(facts)});
for(const type of ['device-image','circuit','comparison-table']) {
  const rows=generated.filter(a=>a.type===type && /ESP|WiFi/.test(a.title));
  assert.equal(rows.length,1,type);
  assert.match(rows[0].title,/ESP-01S/);
  assert.deepEqual(rows[0].sourceFactIds.sort(),['e','w']);
}
const old=[figure('2-1','WiFi模块器件图'),figure('2-2','ESP-01S器件图'),figure('2-3','OLED器件图'),figure('2-4','ESP01S接口电路图','circuit'),figure('2-5','WiFi联网功能展示图','result-image')];
const {artifacts,redirects}=exportFigurePlan(old);
assert.equal(artifacts.length,4);
assert.equal(artifacts[0].title,'ESP-01S器件图');
const input=old.map(a=>'该设备如图'+a.figureNumber+'所示。\n'+marker(a.figureNumber,a.title)).join('\n')+'\n[Insert photo of Wi-Fi module here]\n此处插入 ESP01S 模块实物图\n另见图2-3。';
const body=sync(remapFigureNumbers(input,redirects),artifacts);
assert.equal((body.match(/插图位置/g)||[]).length,4,body);
assert.ok(body.includes('另见图2-2。') && !/Insert|此处插入|2-5/.test(body),body);
assert.equal(sync(body,artifacts),body);
// Legacy plans can have a malformed slot long enough to exceed the normal
// marker limit and a second slot that actually resolves to the crop.
const combined='STM32F103C8T6 （主控），OLED（显示信息），4×4矩阵键盘（输入），AT24C02（保存设置），继电器（输出控制），SW-420振动传感器（异常检测），有源蜂鸣器（声音提示），LED指示灯（工作指示），独立按键';
const controller='STM32F103C8T6最小系统电路图';
const broken=combined+'最小系统电路图';
const legacy=[figure('4-1',broken,'circuit','bad'),figure('4-2',controller,'circuit','good'),figure('4-3','电源电路图','circuit','power'),figure('4-4','主控复位电路图','circuit','reset'),figure('5-1','软件结构图','software-architecture')];
const frozen=structuredClone(legacy);
const repaired=exportFigurePlan(legacy);
assert.deepEqual(legacy,frozen);
assert.deepEqual(repaired.artifacts.map(a=>[a.figureNumber,a.title]),[['4-1',controller],['4-2','电源电路图'],['4-3','主控复位电路图'],['5-1','软件结构图']]);
assert.deepEqual(repaired.artifacts[0].sourceFactIds,['good']);
const draft='电路见图4-1。\n'+marker('4-1',broken)+'\n调试口位于图4-2中。\n'+marker('4-2',controller)+'\n电源见图4-3。\n'+marker('4-3','电源电路图')+'\n复位见图4-4。\n'+marker('4-4','主控复位电路图');
const newPlan=repaired.artifacts.slice(0,3);
const newText=sync(remapFigureNumbers(draft,repaired.redirects),newPlan);
assert.doesNotMatch(newText,/矩阵键盘|4-4/,newText);
assert.equal((newText.match(/插图位置/g)||[]).length,3,newText);
assert.equal((newText.match(/^图4-1 /gm)||[]).length,1,newText);
assert.ok(newText.includes('调试口') && newText.includes('电源') && newText.includes('复位'));
assert.equal(sync(newText,newPlan),newText);
for(const field of ['boardId','channel']){
  const units=[{id:'bad',[field]:'A'},{id:'good',[field]:'B'}];
  assert.equal(exportFigurePlan(legacy,units).artifacts.length,legacy.length);
}
assert.equal(devicePlanGroups(['STM32F103C8T6核心板','STM32F103C8T6（主控）','STM32F103C8T6最小系统板','主控芯片']).length,1);
assert.equal(devicePlanGroups(['主控芯片','STM32F103C8T6','STM32F407ZGT6']).length,3);
assert.equal(devicePlanGroups(['STM32','STM32F103C8T6','STM32F407ZGT6']).length,3);
assert.deepEqual(devicePlanGroups(['STM32','STM32F103C8T6','ESP32']).map(d=>d.model),['STM32F103C8T6','ESP32']);
for (const names of [['限位开关×2','限位开关'],['限位开关','限位开关×2'],['门磁开关','门磁开关 ×2']]) {
  const raw=names.map((model,i)=>({model,id:'side-'+i}));
  const units=devicePlanGroups(raw);
  assert.equal(units.length,1);
  assert.match(units[0].model,/×2/);
  assert.deepEqual(units[0].sourceFactIds,['side-0','side-1']);
  const planned=raw.map((item,i)=>figure('4-'+(i+1),item.model+'接口电路图','circuit',item.id));
  const mergedPlan=exportFigurePlan(planned,raw);
  assert.equal(mergedPlan.artifacts.length,1);
  assert.match(mergedPlan.artifacts[0].title,/×2/);
  for(const field of ['boardId','channel']) {
    const scoped=raw.map((item,i)=>({...item,[field]:String(i+1)}));
    assert.equal(devicePlanGroups(scoped).length,2);
    assert.equal(exportFigurePlan(planned,scoped).artifacts.length,2);
  }
}
assert.equal(devicePlanGroups(['限位开关×2','限位开关×3','限位开关']).length,3);
assert.equal(devicePlanGroups(['限位开关（上端）','限位开关（下端）']).length,2);
const quantityFacts={devices:['STM32F103C8T6','限位开关×2','限位开关'],functions:['检测两路限位']};
const quantityPlan=buildArtifactPlan({...quantityFacts,outline:buildProjectOutline(quantityFacts)});
for(const type of ['device-image','comparison-table','circuit'])assert.equal(quantityPlan.filter(a=>a.type===type && a.title.includes('限位开关')).length,1,type);
assert.equal(devicePlanGroups(['STM32F103C8T6','STM32F103C8T6复位电路']).length,2);
const require=createRequire(import.meta.url);
globalThis.docx=require('../vendor/docx.umd.js');
require('../docx-export.js');
const JSZip=require('../vendor/jszip.min.js');
{
  const images={'4-1':{width:1,height:1,type:'png',data:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWQAAAABJRU5ErkJggg==','base64')}};
  const tasks=[];
  const blob=await PaperDocx.buildPaperDocx({title:'主控去重测试',images,artifacts:newPlan,onFigureTask:t=>tasks.push(t),chapters:[{id:'4',title:'控制系统硬件设计',content:newText}]});
  const xml=await (await JSZip.loadAsync(await blob.arrayBuffer())).file('word/document.xml').async('string');
  const text=xml.replace(/<[^>]+>/g,'');
  assert.equal((xml.match(/<w:drawing>/g)||[]).length,1);
  assert.equal((text.match(/最小系统电路图/g)||[]).length,1);
  assert.doesNotMatch(text,/独立按键|插图位置|4-4/);
  assert.deepEqual(tasks.map(t=>t.number),['4-2','4-3']);
}
for (const supplied of [false,true]) {
  const images=supplied?{'2-1':{width:1,height:1,type:'png',data:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWQAAAABJRU5ErkJggg==','base64')}}:{};
  const tasks=[];
  const blob=await PaperDocx.buildPaperDocx({title:'别名去重测试',images,onFigureTask:task=>tasks.push(task),chapters:[{id:'2',title:'方案',content:body}]});
  const xml=await (await JSZip.loadAsync(await blob.arrayBuffer())).file('word/document.xml').async('string');
  const text=xml.replace(/<[^>]+>/g,'');
  assert.doesNotMatch(xml,/插图位置|非正文|前述图示/);
  assert.equal((text.match(/图2-1 ESP-01S器件图/g)||[]).length,1);
  assert.deepEqual(tasks.map(t=>t.number),['2-1','2-2','2-3','2-4'].slice(supplied?1:0));
  assert.ok(tasks.every(t=>t.prompt===''));
  assert.equal((xml.match(/<w:drawing>/g)||[]).length,supplied?1:0);
  for(const title of ['图2-2 OLED器件图','图2-3 ESP01S接口电路图','图2-4 WiFi联网功能展示图'])assert.ok(text.includes(title),title);
}


const owners = placedPhotos([{id:'2', content:body}],artifacts);
const other = '通信电路正文。\n'+marker('3-7','WiFi模块实物图')+'\n保留通信电路图。\n'+marker('3-1','ESP-01S接口电路图');
const circuitPlan = [figure('3-1','ESP-01S接口电路图','circuit')];
const later = sync(other,circuitPlan,owners);
assert.doesNotMatch(later,/WiFi模块实物图/);
assert.match(later,/ESP-01S接口电路图/);
assert.match(later,/保留通信电路图/);
assert.match(sync(other,circuitPlan,[]),/WiFi模块实物图/);
const bilingual=sync(marker('2-1','ESP-01S器件图')+'\nFigure 2-1 WiFi module photo\n[Insert WiFi module here]\n正文保持。',[figure('2-1','ESP-01S器件图')]);
assert.doesNotMatch(bilingual,/Figure|Insert/);
assert.match(bilingual,/正文保持/);
console.log('Alias merging, cross-chapter checks, legacy drafts and Word export passed');
