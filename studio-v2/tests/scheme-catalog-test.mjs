import assert from 'node:assert/strict';
import { buildSchemePolicy, prepareSchemeParts, schemeResultIssues } from '../scheme-policy.js';
import { catalogIssues, partModel } from '../scheme-catalog.js';

const policy=(title,requirements,controller='STM32F103C8T6')=>
  buildSchemePolicy({title,requirements,preferences:{controller},functionCount:3});
const soil='土壤湿度监测';
const sample=model=>({devices:[{model,role:'检测土壤湿度'}],functions:['使用'+model+'检测土壤湿度']});
for(const req of ['不使用电容式土壤湿度模块','避免采用电容式土壤探头','土壤湿度不用电容式','禁止使用 SEN0193 电容式土壤湿度模块','电容式土壤湿度仅供对比','使用电容式按键']) {
  const p=policy(soil,req);
  assert.equal(p.catalog.allowedAlternatives.P337,undefined,req);
  assert.ok(Object.values(p.catalog.options).includes(partModel('P337')),req);
  assert.deepEqual(catalogIssues(sample('YL-69'),p),[]);
  assert.match(catalogIssues(sample('SEN0193'),p).join(' '),/YL-69/);
}
for (const req of ['使用电容式土壤湿度模块','土壤湿度用电容式','不用 YL-69，改用 SEN0193']) {
  const p=policy(soil,req);
  assert.match(p.catalog.allowedAlternatives.P337,/SEN0193/);
  assert.deepEqual(catalogIssues(sample('SEN0193'),p),[]);
}
assert.equal(policy('基于 SEN0193 的土壤湿度监测','不使用电容式土壤湿度模块').catalog.allowedAlternatives.P337,undefined);

function lamp(p) {
  return {
    devices:[{model:p.controller,role:'主控'},{model:'按键',role:'手动开关'},{model:partModel('P137'),role:'照明'}],
    functions:['短按按键通过继电器控制白光 LED 通断','长按按键开启定时照明','倒计时结束后自动关闭灯光'],
  };
}
for (const [controller,id] of [['STM32F103C8T6','P159'],['STC89C52RC','P160']]) {
  const p=policy('智能台灯','使用5 V白光LED灯板，不用MOS管，用继电器控制',controller);
  const result=lamp(p);
  assert.deepEqual(prepareSchemeParts(result,p),[]);
  assert.deepEqual(prepareSchemeParts(result,p),[]);
  assert.deepEqual(result.devices.map(d=>d.model),[controller,'按键',partModel('P137'),partModel(id)]);
  assert.deepEqual(schemeResultIssues(result,p),[]);
}
const blocked=policy('智能台灯','需要 5 V 白光 LED 灯板，禁止 MOS 管和继电器');
const result=lamp(blocked);
assert.doesNotMatch(JSON.stringify(blocked.catalog.options),/MOS|继电器/);
assert.match(prepareSchemeParts(result,blocked).join(' '),/驱动/);
assert.doesNotMatch(JSON.stringify(result.devices),/MOS|继电器/);
const pwm=policy('调光台灯','5 V 白光 LED 灯板，不用 MOS，使用继电器');
const dimmer=lamp(pwm);
dimmer.functions[0]='按键调节亮度，PWM 调光';
assert.match(prepareSchemeParts(dimmer,pwm).join(' '),/驱动/);
assert.doesNotMatch(JSON.stringify(dimmer.devices),/继电器|MOS/);
console.log('Verified soil sensor preferences, excluded switches and relay selection for lamp loads.');
