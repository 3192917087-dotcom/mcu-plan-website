import assert from 'node:assert/strict';
import { SCHEME_PARTS } from '../scheme-parts-data.js';
import { buildSchemePolicy, prepareSchemeParts, schemeResultIssues } from '../scheme-policy.js';
import { catalogIssues, partModel } from '../scheme-catalog.js';
import { buildSchemeMessages } from '../prompts.js';

const policy=(title='',requirements='',controller='STM32F103C8T6',display='auto') =>
  buildSchemePolicy({title,requirements,preferences:{controller,display},functionCount:3});
const generic=policy();
const options=p=>Object.values(p.catalog.options);
function generate(models,p=generic,functions=[]) {
  const result={devices:models.map(model=>({model,role:''})),functions};
  const issues=[...prepareSchemeParts(result,p),...catalogIssues(result,p)];
  return {models:result.devices.map(d=>d.model),issues};
}
function models(input,p) {
  const out=generate(input,p);
  assert.deepEqual(out.issues,[],input.join(', '));
  return out.models;
}
assert.equal(SCHEME_PARTS.length,387);
assert.equal(new Set(SCHEME_PARTS.map(r=>r.id)).size,387);
assert.equal(SCHEME_PARTS.filter(r=>r.status==='通过').length,64);
assert.equal(SCHEME_PARTS.filter(r=>r.status==='待审').length,323);
assert.equal(SCHEME_PARTS.filter(r=>r.scope==='制作配套').length,20);
for (const row of SCHEME_PARTS) {
  const out=generate([row.model],policy('', '', 'auto'));
  if (row.scope==='制作配套') assert.match(out.issues.join(' '),/制作工具/);
  else {
    assert.deepEqual(out.issues,[],row.id);
    const kit = {P271:'HX711模块',P274:'HX711模块 ×2'};
    assert.equal(out.models[0],kit[row.id]||row.model,row.id);
  }
}

const scale=policy('定量宠物喂食器','称重显示余量');
assert.ok(options(scale).includes('HX711模块'));
assert.doesNotMatch(JSON.stringify(scale.catalog.options),/称重梁/);
assert.doesNotMatch(buildSchemeMessages({title:'电子秤',policy:scale})[0].content,/分别列称重|称重梁和 HX711模块分列/);
for (const input of [['HX711'],['HX711模块'],['1 kg 单点称重梁'],['称重传感器','HX711'],['HX711模块','称重梁'],['称重梁配 HX711 套件'],['HX711模块','HX711']]) {
  assert.deepEqual(models(input,scale),['HX711模块']);
}
assert.deepEqual(models(['HX711模块 ×2','称重梁'],scale),['HX711模块 ×2']);
assert.deepEqual(models(['MAX30102']),[partModel('P282')]);
assert.deepEqual(models(['ESP32','独立按键','继电器','5V水泵','0.96寸OLED'],policy('鱼缸','','ESP32')),
  ['ESP32-S3-N16R8','按键','3.3 V 继电器','5 V 直流水泵','0.96 英寸 OLED']);
assert.deepEqual(models(['蜂鸣器','继电器'],policy('温室','','STC89C52RC')),[partModel('P126'),partModel('P160')]);
assert.deepEqual(models(['SG90 ×2','TCRT5000','ASRPRO','JQ8900','ESP-01S']),['SG90 ×2',partModel('P235'),partModel('P088'),partModel('P089'),partModel('P057')]);
assert.deepEqual(models(['GL5528','GL5528 光敏电阻配 LM393 比较板']),[partModel('P362'),partModel('P316')]);
assert.deepEqual(models([partModel('P143')+' ×2',partModel('P177')]),[partModel('P177')]);
assert.deepEqual(models([partModel('P175')]),[partModel('P175'),partModel('P189')]);
assert.deepEqual(models([partModel('P175'),partModel('P189')]),[partModel('P175'),partModel('P189')]);
assert.ok(generate(['UNKNOWN999']).issues.length);
assert.ok(generate(['UNKNOWN999'],policy('台灯','不用UNKNOWN999')).issues.length);
assert.deepEqual(models(['UNKNOWN999'],policy('台灯','必须使用UNKNOWN999')),['UNKNOWN999']);
assert.equal(options(policy('采样','模拟量采集')).some(v=>/ADC0832/.test(v)),false);
assert.ok(options(policy('采样','模拟量采集','STC89C52RC')).includes(partModel('P099')));
assert.ok(!options(policy('光照','只读数字开关量','STC89C52RC')).includes(partModel('P099')));
assert.ok(!options(policy('台灯','','STM32F103C8T6','none')).some(v=>/OLED/.test(v)));
assert.ok(options(policy('水位检测')).includes(partModel('P347')));

for (const [title,id,alt] of [['温室','P337','SEN0193'],['手势识别','P261','APDS-9960'],['时钟','P080','DS3231']]) {
  const p=policy(title);
  assert.ok(options(p).includes(partModel(id)));
  assert.ok(generate([alt],p).issues.length);
  assert.ok(generate([partModel(id)],p,['用'+alt+'采集']).issues.length);
  const explicit=policy(title,'明确使用'+alt);
  assert.ok(options(explicit).some(v=>v.startsWith(alt)));
  assert.equal(generate([alt],explicit).issues.length,0);
  assert.ok(generate([alt],policy(title,'不要使用'+alt)).issues.length);
  assert.ok(generate([alt],policy(title,alt+'仅供对比')).issues.length);
}
assert.ok(generate(['DS1302'],generic,['通过 I²C 读取 DS1302']).issues.length);
assert.equal(generate(['DS1302'],generic,['通过三线串行接口读取 DS1302']).issues.length,0);
assert.ok(generate(['YL-69'],generic,['采用 YL-69 电容式探头']).issues.length);
assert.deepEqual(models(['SEN0193'],policy('盆栽','用电容式土壤湿度模块')),['SEN0193 电容式土壤湿度模块']);
assert.ok(generate(['ESP32-S3-N16R8'],generic,['片内经典蓝牙串口 SPP']).issues.length);

const ep=policy('鱼缸','用 WiFi 在局域网内查看水温','ESP32');
const wifi=line=>schemeResultIssues({devices:[{model:'ESP32-S3-N16R8',role:'主控'}],functions:[line]},ep);
assert.ok(!wifi('WiFi 提供局域网控制页面，手机端可查看状态').some(x=>x.includes('未选择APP')));
assert.ok(wifi('WiFi 提供局域网控制页面，手机APP可查看状态').some(x=>x.includes('未选择APP')));
console.log('Verified 387 catalog rows, kit quantities, specific requests, defaults, interfaces and accessory matching.');
