import assert from 'node:assert/strict';
import { compactSchemeText, presentScheme } from '../scheme-presentation.js';
import { SCHEME_PARTS } from '../scheme-parts-data.js';
const sample={title:'智能温室',devices:[
  {model:'STM32F103C8T6',role:'负责采集数据、显示并控制全机'},
  {model:'YL-69 电阻式土壤湿度模块',role:'采集土壤湿度模拟量'},
  {model:'ADC0832 模数转换模块',role:'将传感器模拟信号转换为数字量'},
  {model:'3.3 V 继电器',role:'负责在高温时控制风扇启动'},
  {model:'3.3 V 继电器',role:'根据设定的阈值控制水泵通断'},
  {model:'HC-05 蓝牙模块',role:'用于手机和主控间传输温度'},
  {model:'0.96 英寸 OLED',role:'显示温湿度与工作模式'},
], functions:[
  '温度高于上限时启动风扇，回落至下限时关闭。',
  'DHT11读取温湿度，OLED显示读数。',
  '手机通过蓝牙查看当前读数，设置两个阈值',
  '湿度低于下限时启动水泵，达到上限后停泵',
  '温度越限时蜂鸣器鸣响、红灯点亮，按键消音',
  '加键调高阈值，减键调低阈值',
  '0.96英寸OLED显示系统当前状态',
]};
const before=structuredClone(sample);
const view=presentScheme(sample);
assert.deepEqual(view.devices.map(d=>d.role),['主控','土壤湿度','模数转换','风扇控制','水泵控制','蓝牙通信','屏幕']);
assert.equal(view.devices[2].model,'ADC0832');
assert.equal(view.groups.filter(g=>g.label==='控制').flatMap(g=>g.lines).length,2);
assert.equal(view.groups.flatMap(g=>g.lines).length,sample.functions.length);
assert.deepEqual([...new Set(view.groups.map(g=>g.label))],['检测','控制','操作','显示','报警','通讯']);
assert.match(compactSchemeText(sample),/HC-05（蓝牙通信）/);
assert.deepEqual(before,sample);
assert.deepEqual(presentScheme({devices:[
  {model:'红色 LED',role:'灯光提醒，GPIO 控制并串联限流电阻'},
  {model:'红色 LED',role:'声光报警，GPIO 控制并串联限流电阻'},
  {model:'白色 LED',role:'补光照明，GPIO 控制并串联限流电阻'},
  {model:'白色 LED',role:'台灯照明，GPIO 控制并串联限流电阻'},
]}).devices.map(d=>d.role),['提醒指示','报警指示','补光','照明']);
const all=presentScheme({devices:SCHEME_PARTS}).devices;
assert.equal(all.length,SCHEME_PARTS.length);
assert.ok(all.every(d=>d.role.length>=2&&d.role.length<=5));
const byId=id=>SCHEME_PARTS.find(d=>d.id===id);
for(const [id,role] of Object.entries({
  P039:'点阵显示',P132:'交通指示',P349:'液位检测',P305:'红外测温',P163:'电源开关',
  P265:'加速度',P277:'力矩测量',P373:'电机驱动',P115:'电源监测',P234:'负载测试',
}))assert.equal(presentScheme({devices:[byId(id)]}).devices[0].role,role,id);
assert.deepEqual(presentScheme({devices:[
  {...byId('P349'),role:'供水箱低水位检测'},
  {...byId('P352'),role:'从水箱上方检测水位'},
  {model:'干簧管门磁',role:'检测柜门打开关闭状态'},
]}).devices.map(d=>d.role),['缺水检测','液位检测','开合检测']);
for(const [text,category] of [
  ['BH1750采集光照，OLED显示当前照度与窗帘开合状态','检测'],
  ['SG90按设定间隔自动投食一次，按键可手动投食','控制'],
  ['白卡靠近TCRT5000探头后识别为有人，移开恢复待机','检测'],
  ['手机连接热点后查看环境数据','通讯'],
  ['报警持续两秒后自动停止并恢复上锁指示','报警'],
  ['通信：手机从局域网查看当前状态','通讯'],
  ['手势识别上挥，上挥提高档位，下挥降低档位','控制']
])assert.equal(presentScheme({functions:[text]}).groups[0].label,category,text);
console.log('Scheme output checked against',all.length,'parts, grouped actions and historical roles.');

assert.equal(presentScheme({devices:[{model:'GL5528 光敏电阻配 LM393 比较板'}]}).devices[0].model,'GL5528 + LM393');
assert.equal(presentScheme({devices:[{model:'继电器（12V）',role:'控制电机供电'}]}).devices[0].model,'继电器 12V');

assert.match(compactSchemeText(sample),/风扇控制：温度高于上限/);
assert.match(compactSchemeText(sample),/蓝牙通讯：手机通过蓝牙/);
const titled={functions:['光照偏暗时自动点亮白色LED','随着环境变亮自动调低灯光亮度','长按模式键后恢复自动模式'],functionTitles:['光照联动','光照联动','操作']};
assert.equal(presentScheme(titled).groups.length,2);
assert.equal(presentScheme(titled).groups[0].heading,'光照联动：');
assert.equal(presentScheme(titled).groups[0].lines.length,2);
assert.doesNotMatch(compactSchemeText(titled),/^操作：/m);

assert.deepEqual(presentScheme({functions:['蜂鸣器鸣响且红灯点亮','温湿度数据用于显示、报警和自动控制','手机通过蓝牙下发控制指令'],functionTitles:['超限报警','温湿度检测','蓝牙控制']}).groups.map(g=>g.heading),['温湿度检测：','超限报警：','蓝牙控制：']);

const voice = compactSchemeText({functions:['识别“开灯”指令后点亮LED'],functionTitles:['语音控制']});
assert.match(voice,/^语音控制：识别“开灯”指令后点亮LED。$/m);
assert.doesNotMatch(voice,/“语音控制”|：：/);
