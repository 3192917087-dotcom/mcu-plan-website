import assert from 'node:assert/strict';
import { buildSchemePolicy } from '../scheme-policy.js';
import { partModel, prepareSchemeParts } from '../scheme-catalog.js';

const policy=(controller,requirements='')=>buildSchemePolicy({
  title:'设备状态监测系统',preferences:{controller},requirements,functionCount:4,
});
const stm=policy('STM32F407ZGT6'),classic=policy('STC89C52RC');
const resultFor=models=>({devices:models.map(model=>({model,role:''})),functions:[]});
const aliases=[
  ['STM32主控板','P002'],['51单片机','P003','',classic],
  ['温湿度传感器DHT11','P297'],['反射式红外传感器TCRT5000','P235'],
  ['HCSR04','P243'],['SG90模块','P153'],['舵机SG90','P153'],
  ['ESP8266-01S模块','P057'],['ESP-01S（ESP8266）','P057'],
  ['0.96寸I2C OLED','P022'],['OLED（0.96英寸）','P022'],['OLED 128×64','P022'],
  ['1.3寸OLED','P023'],['0.91英寸OLED','P024'],
  ['4x4矩阵键盘','P043'],['4×4矩阵键盘（2个）','P043',' ×2'],['6×6mm轻触按键','P042'],
  ['3个独立按键','P041',' ×3'],['按键（三个）','P041',' ×3'],['按键×3个','P041',' ×3'],
  ['两只绿色发光二极管','P129',' ×2'],['LED灯（红色）','P128'],['LED（绿色）×2','P129','×2'],
  ['红绿双色LED','P130'],['RGB三色LED','P131'],['交通灯模块','P132'],
  ['继电器模块（5V）','P160'],['3.3伏继电器','P159','',classic],
  ['双路继电器模块（5 V）','P161'],['5V双路继电器模块','P161'],
  ['有源蜂鸣器（3.3V）','P125','',classic],['蜂鸣器（5伏）','P126'],
  ['水泵（5V）×2','P164','×2'],['5V小水泵','P164'],['5V雾化模块','P172'],
  ['5V2A电源适配器','P188'],['DC5V/2A稳压电源','P188'],['电源适配器（5V2A）','P188'],
  ['5V电源适配器（2A）','P188'],['12V电源适配器','P189'],['8Ω1W扬声器','P097'],['小喇叭（8Ω1W）','P097'],
  ['HX711模块 2个','P272',' ×2'],
];
for(const [input,id,suffix='',p=stm] of aliases) {
  const result=resultFor([input]);
  for(let run=0;run<2;run++) {
    const unlisted=[];
    assert.deepEqual(prepareSchemeParts(result,p,unlisted),[],input);
    assert.deepEqual(unlisted,[],input);
    assert.deepEqual(result.devices.map(d=>d.model),[partModel(id)+suffix],input);
  }
}

// The caller can decide whether an unmatched new part needs another model
// pass. Never silently switch an unknown voltage, display bus, or part number.
const ambiguous=['UNKNOWN999','矩阵键盘','ESP8266','LCD1602（IIC）','LCD1602 I²C',
  'OLED（1.54英寸）','5V3A电源适配器','继电器模块（12V）','3.3V双路继电器模块',
  '12V直流水泵','DHT11温湿度模块（12V）','LED灯（蓝色）','RGB三色LED共阳极'];
const mixed=resultFor([...ambiguous,'继电器（5V）',partModel('P224')]);
const unlisted=[];
const problems=prepareSchemeParts(mixed,stm,unlisted);
assert.deepEqual(unlisted,ambiguous);
assert.deepEqual(mixed.devices.map(d=>d.model),[...ambiguous,partModel('P160'),partModel('P224')]);
assert.equal(problems.length,1);
assert.match(problems[0],/制作工具/);
assert.match(prepareSchemeParts(resultFor(['UNKNOWN999']),stm).join(' '),/未匹配选型表/);
const requested=resultFor(['UNKNOWN999']);
const explicit=[];
assert.deepEqual(prepareSchemeParts(requested,policy('STM32F103C8T6','必须使用UNKNOWN999'),explicit),[]);
assert.deepEqual(explicit,[]);
assert.equal(requested.devices[0].model,'UNKNOWN999');
console.log('Verified',aliases.length,'catalog aliases and',ambiguous.length,'untouched variants.');
