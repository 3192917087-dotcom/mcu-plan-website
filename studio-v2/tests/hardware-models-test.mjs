import assert from 'node:assert/strict';
import {resolveModels,normalizeHardwareResult} from '../hardware-models.js';
import {extractProgram,stripProgramComments} from '../program-reader.js';
import {guideWriting} from '../writing-policy.js';
import {briefInput} from '../kimi-workflow.js';
import {componentFor} from '../paper-media.js';

const inputs={devicesText:'STM32F103C8T6（主控）\nNEO-6M GPS\nDHT11（温湿度）',functionsText:'用NEO-6M获取经纬度',schematicFiles:[{name:'NEO-6M.pdf',text:'ATGM336H-5N31 TXD RXD DHT22'}]};
const solution=resolveModels(inputs);
const gps='ATGM336H-5N31';
assert.equal(solution.devicesText,'STM32F103C8T6（主控）\n'+gps+'（定位）\nDHT22（温湿度）');
assert.equal(solution.replace('℃ ① NEO6M'), '℃ ① '+gps);
assert.equal(solution.modelName('GPS定位模块'),gps);
assert.equal(solution.modelName('DHT11温湿度传感器'),'DHT22');
assert.equal(solution.replace('NEO-6M2'),'NEO-6M2');
assert.equal(inputs.functionsText,'用NEO-6M获取经纬度');
const out=normalizeHardwareResult({
  devices:[{model:'NEO-6M GPS'}],boards:[{deviceModels:['NEO6M',gps]}],
  functions:[{name:'NEO-6M获取坐标',deviceModels:['NEO6M']}],
  mappings:[{device:'NEO-6M',pin:'PA10'}]
},solution);
assert.deepEqual(out.boards[0].deviceModels,[gps]);
assert.equal(out.functions[0].name,gps+'获取坐标');
assert.equal(out.mappings[0].device,gps);
assert.equal(out.mappings[0].pin,'PA10');
assert.notEqual(componentFor('ATGM336 GPS 模块')?.id,componentFor('NEO-6M GPS')?.id);
const base={devicesText:'NEO-6M GPS'};
for(const schematicText of ['DHT11','GPS TX RX','【原理图文件：ATGM336.pdf】GPS','XATGM336','NEO6M']){
  assert.equal(resolveModels({...base,schematicText}).changes.length,0);
}
for(const materials of [
 {...base,schematicText:'ATGM336 NEO-8M'},
 {...base,projectTopology:'multi',schematicFiles:[{text:'ATGM336'},{text:'STM32F103C8T6'}]},
 {...base,devicesText:'NEO-6M（主板）\nNEO-6M（从板）',schematicText:'ATGM336'}
]){
  const r=resolveModels(materials);
  assert.equal(r.changes.length,0);
  assert.ok(r.uncertain.length);
}
const other={devicesText:'XYZ123（采集）',schematicText:'XYZ345'};
const pair={from:'XYZ123',to:'XYZ345',kind:'采集'};
assert.equal(resolveModels(other,[pair]).devicesText,'XYZ345（采集）');
assert.equal(resolveModels(other,[{...pair,to:'XYZ999'}]).changes.length,0);
assert.equal(resolveModels(other,[pair,pair]).changes.length,0);
const code='#define RX PA10 // 旧接口\nconst char* url="https://example.test/a/*b*/";\n/* 旧引脚\nPA12 */read_gps();';
const cleaned=stripProgramComments(code,'main.c');
assert.match(cleaned,/#define RX PA10/);
assert.ok(cleaned.includes('https://example.test/a/*b*/'));
assert.doesNotMatch(cleaned,/旧|PA12/);
assert.equal(stripProgramComments('x = 11 // 2 # 旧值','run.py'),'x = 11 // 2');
assert.doesNotMatch(stripProgramComments('"""旧资料"""\nx="#"','run.py'),/旧/);
assert.doesNotMatch(stripProgramComments('MOV R1, #5 ; 旧引脚','start.s'),/旧/);
const codeFiles=[{name:'main.c',content:code},{name:'old.h',content:'// 旧接口'}];
assert.doesNotMatch(extractProgram(codeFiles),/旧|old\.h/);
const brief=briefInput({paper:{materials:{...inputs,codeFiles},factSheet:out}});
assert.match(brief.programText,/read_gps/);
assert.doesNotMatch(brief.programText,/旧|PA12/);
for(const task of ['hardware','chapter','outline','extras','audit','brief']){
  const [system]=guideWriting([{role:'user',content:'GPS 定位，演示时 APP 下发经纬度'}],task);
  assert.match(system.content,/接收、解析、显示/);
  assert.match(system.content,/不能将其作为卫星模块独立搜星/);
}
console.log('OK schematic, firmware and GPS design evidence');

