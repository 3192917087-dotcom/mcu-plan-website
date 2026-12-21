import assert from 'node:assert/strict';
import { applyPowerPolicy, DEFAULT_INPUT, needsSupplyFigure } from '../power-policy.js';
import { factsForWriting, paperMaterialPreflight } from '../paper-preflight.js';
import { buildProjectOutline, buildArtifactPlan } from '../prompts.js';

const facts = {
  analyzedAt: 'now', controller: 'STM32F103C8T6',
  devices: [{model:'DHT11'}, {model:'OLED'}, {model:'电源控制继电器'}],
  functions: ['采集温度'], powerNotes: ['主控使用3.3V供电', '原理图未提供电源部分'],
  conflicts: ['原理图缺少电源电路，请确认供电方式', '引脚与程序冲突'],
  mappings: [['OLED','SDA','PB7'],['OLED','SCL','待确认'],['DHT11','DATA','PA2'],['电源控制继电器','CTRL','PA2']]
    .map(([device,signal,pin],i)=>({device,signal,pin,id:String(i),source:'schematic'})),
};
const partial = { schematicText:'STM32F103C8T6 +3.3V GND PA2 DHT11 OLED', codeFiles:[{name:'a.c',content:''}], projectTopology:'multi' };
const applied = applyPowerPolicy(facts,partial);
assert.deepEqual(applied.powerNotes,[DEFAULT_INPUT,'主控使用3.3V供电']);
assert.deepEqual(applied.conflicts,['引脚与程序冲突']);
assert.deepEqual(applyPowerPolicy(applied,partial),applied);
const report = paperMaterialPreflight({title:'智能温控系统',paper:{factSheet:applied,materials:partial}});
assert.deepEqual(report.issues,[]);
for (const warning of ['冲突','尚未确定引脚','占用','a.c','至少两块板']) assert.ok(report.warnings.some(w => w.message.includes(warning)),warning);
assert.deepEqual(factsForWriting(applied).mappings.map(m=>m.pin),['PB7']);
assert.equal(applied.mappings.length,4);
for(const sourceNotes of ['整机使用外部12V直流供电','系统采用锂电池供电','USB供电','外部输入为DC 9V','电源输入：24伏','输入电压 3.3V']) {
  const explicit=applyPowerPolicy(applied,{sourceNotes});
  assert.ok(!explicit.powerInputDefaulted,sourceNotes);
  assert.ok(!explicit.powerNotes.includes(DEFAULT_INPUT));
  assert.ok(explicit.powerNotes.includes(sourceNotes));
}
assert.ok(!applyPowerPolicy({powerNotes:['系统采用12V电源输入']}).powerInputDefaulted);
assert.deepEqual(applyPowerPolicy({conflicts:['电源电压冲突，12V和5V不一致']}).conflicts,['电源电压冲突，12V和5V不一致']);
const outline=buildProjectOutline(facts);
const plan=materials=>buildArtifactPlan({...factsForWriting(applied),outline,materials});
assert.ok(!plan(partial).some(a=>/供电电路图/.test(a.title)));
assert.ok(!plan(partial).some(a=>a.type==='pin-table' && /待确认|PA2/.test(a.instruction)));
const withDrawing={schematicFiles:[{crops:[{label:'电源开关'}]}]};
assert.equal(plan(withDrawing).filter(a=>a.title==='系统供电电路图').length,1);
assert.equal(needsSupplyFigure(withDrawing,[{model:'电源模块'}]),false);
console.log('power policy and non-blocking input checks passed');

const shortNotes=applyPowerPolicy({powerNotes:[
  '继电器模块和直流水泵为5 V器件；STC89C52RC通常按5 V供电，整机输入电源资料未明确。',
  '若采用5 V供电，应确认YL-69的AO输出不超过ADC的输入范围。',
  '0.96寸OLED 模块 VCC 接5V（若模块为3.3V逻辑需确认电平兼容性，必要时上拉至3.3V或使用电平转换）'
]});
assert.equal(shortNotes.powerInputDefaulted,true);
assert.equal(shortNotes.powerNotes[0],DEFAULT_INPUT);
assert.ok(!shortNotes.powerNotes.join('').includes('资料未明确'));
assert.equal(applyPowerPolicy(shortNotes,{sourceNotes:'整机使用12V供电，主控另行降压'}).powerInputDefaulted,false);
