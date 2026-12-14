import assert from 'node:assert/strict';
import {buildSchemePolicy,schemeResultIssues,completeSchemeAdc} from '../scheme-policy.js';
import {buildSchemeMessages} from '../prompts.js';
import {photoIndex,packGroup} from '../photo-pack.js';
import {readFile} from 'node:fs/promises';

function generate(controller,inputs,feature,requirements='',preference=controller){
  const policy=buildSchemePolicy({title:'环境监测',requirements,preferences:{controller:preference},functionCount:3});
  const result={title:'环境监测',devices:[{model:controller,role:'主控'},...inputs.map(model=>({model,role:''}))],
    functions:[feature,'使用按键调整设置','使用蜂鸣器提示异常']};
  const issues=()=>schemeResultIssues(result,policy).filter(i=>/ADC|模数转换|模拟量/.test(i));
  const before=issues();
  completeSchemeAdc(result,policy);
  const models=result.devices.map(d=>d.model);
  completeSchemeAdc(result,policy);
  assert.deepEqual(result.devices.map(d=>d.model),models);
  return {before,after:issues(),models};
}
for(const main of ['STC89C52RC','AT89C52','AT89S51','51单片机']){
  for(const [inputs,feature] of [
    [['MQ-2'],'使用MQ-2模块的AO口采集烟雾浓度'],
    [['滑动变阻器'],'读取滑动变阻器电压，调节风扇档位'],
    [['光敏电阻'],'使用光敏电阻检测环境亮度'],
    [['土壤湿度传感器'],'采集土壤湿度并显示湿度百分比'],
    [['电压传感器'],'使用ADC采集电压'],
    [['模拟输入模块'],'使用模数转换器读取光照数值']
  ]){
    const sample=generate(main,inputs,feature);
    assert.ok(sample.before.length,main+' '+feature);
    assert.equal(sample.models.at(-1),'ADC0832',feature);
    assert.deepEqual(sample.after,[],feature);
  }
}
for(const [device,feature] of [
  ['DHT11','使用DHT11读取温度与湿度'],['DS18B20','采集水温并显示数值'],
  ['MQ-2','仅使用MQ-2的DO口输出开关量，触发报警'],['光敏电阻模块','光敏电阻模块仅判断明暗，DO输出'],
  ['HX711','使用HX711进行称重模数转换，主控读取数字量'],['BH1750','采集光照强度并实时显示'],
  ['按键','按键控制转速，不使用ADC采集']
])assert.equal(generate('STC89C52RC',[device],feature).models.length,2,feature);
for(const main of ['STM32F103C8T6','STC12C5A60S2','ESP32'])assert.equal(generate(main,['电位器'],'采集模拟电压').models.length,2);
assert.equal(generate('AT89C52',['电位器'],'采集模拟电压','','auto').models.at(-1),'ADC0832');
assert.deepEqual(generate('AT89C52',['电位器','PCF8591'],'采集模拟电压').models,['AT89C52','电位器','PCF8591']);
assert.equal(generate('AT89C52',['电位器'],'采集模拟电压','采用 ADS1115').models.at(-1),'ADS1115');
assert.equal(generate('AT89C52',['电位器','ADC模块'],'采集模拟电压').models.at(-1),'ADC0832');
assert.equal(generate('AT89C52',['电位器×3'],'采集模拟电压','三路模拟输入').models.at(-1),'ADC0832×2');
assert.ok(generate('AT89C52',['电位器'],'使用片内ADC采集电压').after.length);
assert.ok(generate('AT89C52',['电位器'],'读取模拟电压','不要外接ADC').after.length);
assert.ok(generate('AT89C52',['电位器'],'读取模拟电压','采用12位ADC').after.length);
assert.match(buildSchemeMessages({title:'光照计'})[0].content,/ADC0832/);
const rows=photoIndex();
assert.ok(new Set(rows.map(r=>r.module)).size>=140);
assert.ok(packGroup('ADC0832模数转换模块器件图',rows));
assert.ok(packGroup('ADC0832×2器件图',rows));
assert.equal(packGroup('ADC0838器件图',rows),undefined);
assert.equal(new Set(rows.map(v=>v.path)).size,rows.length);
for(const row of rows){
  assert.equal(packGroup(row.module+'器件图',rows)?.id,'local-'+row.module);
  const bytes=await readFile(new URL('../components/'+row.path,import.meta.url));
  assert.ok(bytes.length>256 && row.width>0 && row.height>0);
}
console.log('ADC and built-in photo tests passed',rows.length);
