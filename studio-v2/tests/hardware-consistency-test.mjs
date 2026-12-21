import assert from 'node:assert/strict';
import { buildArtifactPlan, buildProjectOutline } from '../prompts.js';
import { devicePlanGroups, factsForWriting, mappedDevice, matchesDevice, paperMaterialPreflight } from '../paper-preflight.js';
import { filterSignalMappings, isControllerDevice, isSignalPeripheral } from '../hardware-signals.js';
import { schematicPinLookup } from '../schematic-evidence.js';
import { signalCapability } from '../pin-data.js';
import { packGroup, photoIndex } from '../photo-pack.js';

const plan = f => buildArtifactPlan({...f,outline:buildProjectOutline(f)});
const sensor = {model:'YL-69 电阻式土壤湿度模块',role:'测量土壤湿度后供主控读取'};
const led = {model:'白色 LED',role:'通过主控 GPIO 经限流电阻控制亮度'};
const adc = {model:'ADC0832',role:'将模拟量转换为数字量供主控读取'};
const controller = {model:'STC89C52RC',role:'主控'};
for (const device of [sensor,led,adc,{model:'白色LED（串联限流电阻）'}]) {
  assert.equal(isControllerDevice(device),false);
  assert.equal(isSignalPeripheral(device),true);
  assert.equal(filterSignalMappings([{device:device.model,signal:'OUT',pin:'PA0'}],[device]).length,1);
}
assert.equal(signalCapability('UART_RX（主控 RX 接 ESP TX）','UART'),'uart_rx');
assert.equal(signalCapability('UART_TX（主控 TX 接 ESP RX）','UART'),'uart_tx');
assert.equal(matchesDevice('LED',{model:'OLED'}),false);
for (const model of ['电阻式水位检测板（三针模拟输出）','FSR 402 薄膜压力传感器配分压电阻','红绿双色 LED L-59EGW 配限流电阻','风向标（电阻编码型）','DHT11 四脚裸件配上拉电阻','Grove 10 cm 电容式水位尺','2.2 英寸电阻式弯曲传感器配分压电阻']) {
  assert.equal(isSignalPeripheral({model}),true,model);
}
for (const model of ['LED限流电阻','上拉电阻','100 nF 陶瓷电容','AMS1117-5.0 稳压芯片配外围电容']) {
  assert.equal(isSignalPeripheral({model}),false,model);
}
assert.equal(matchesDevice('HC-05',{model:'HC-050'}),false);
const base = {devices:[adc,controller,sensor,{model:'按键 ×3'},{model:'轻触按键×3'}],
  mappings:[{device:'轻触按键×3',pin:'P1.0',signal:'KEY',id:'k'}]};
const titles = plan(base).map(t=>t.title);
assert.deepEqual(titles.filter(t=>t.includes('最小系统电路')),['STC89C52RC最小系统电路图']);
assert.ok(titles.includes('ADC0832接口电路图'));
assert.equal(titles.filter(t=>t.includes('按键')&&t.endsWith('电路图')).length,1);
assert.equal(titles.filter(t=>t.includes('按键')&&t.endsWith('引脚连接关系表')).length,1);
for (const [specific,generic] of [
  ['ATGM336H 北斗定位模块','GPS定位模块'],['HX711模块','称重模块'],
  ['TCRT5000 反射式红外模块','红外反射模块'],['GL5528 光敏电阻','GL5528'],
  [sensor.model,'YL-69'],['0.96 英寸 OLED','0.96寸OLED显示模块']
]) {
  assert.equal(devicePlanGroups([specific,generic]).length,1, specific);
  const artifacts=plan({devices:[controller,{model:specific},{model:generic}]});
  assert.equal(artifacts.filter(t=>t.type==='circuit' && !/PCB|最小系统/.test(t.title)).length,1,specific);
  assert.equal(artifacts.filter(t=>t.type==='device-image' && !t.title.includes(controller.model)).length,1,specific);
}
assert.equal(devicePlanGroups(['HX711模块','1 kg 单点称重梁']).length,1);
assert.equal(devicePlanGroups(['按键 ×3','按键（模式）','按键（加）','按键（减）']).length,1);
assert.equal(devicePlanGroups(['按键 ×3','轻触按键 ×2']).length,2);
assert.equal(devicePlanGroups(['按键（3个）','轻触按键 ×3']).length,1);
assert.equal(devicePlanGroups(['0.96英寸OLED（SSD1306 I2C）','0.96英寸OLED（SH1106 SPI）']).length,2);
assert.equal(devicePlanGroups(['TCRT5000','HC-SR501']).length,2);
assert.equal(devicePlanGroups(['YL-69','FC-28','土壤湿度传感器']).length,3);

const relay='3.3 V 继电器';
const relays=devicePlanGroups([{model:relay,role:'散热风扇控制'},{model:relay,role:'水泵控制'},{model:'3.3V继电器×2',role:'控制水泵和风扇'}]);
assert.equal(relays.length,2);
const maps=[{id:'a',device:'3.3V继电器×2',signal:'IN_FAN',pin:'PA1'},{id:'b',device:'3.3V继电器×2',signal:'IN_PUMP',pin:'PA2'}];
assert.equal(mappedDevice(maps[0],relays).channel,'风扇');
assert.equal(mappedDevice(maps[1],relays).channel,'水泵');
assert.equal(mappedDevice({device:relay,signal:'IN'},relays),undefined);
assert.equal(factsForWriting({devices:relays,mappings:[{id:'unknown',device:relay,signal:'IN',pin:'PA1'}]}).mappings.length,0);
assert.equal(mappedDevice({device:relay,signal:'IN2'},[{model:relay,channel:'1'},{model:relay,channel:'2'}]).channel,'2');
const tables=plan({devices:relays,mappings:maps}).filter(t=>t.type==='pin-table');
assert.equal(tables.length,2);
assert.ok(tables.some(t=>t.title.includes('风扇') && t.instruction.includes('PA1') && !t.instruction.includes('PA2')));
assert.ok(tables.some(t=>t.title.includes('水泵') && t.instruction.includes('PA2') && !t.instruction.includes('PA1')));

const boards=[{id:'a',controller:'STM32F103C8T6',schematicFilenames:['main.pdf']},{id:'b',controller:'STM32F103C8T6',schematicFilenames:['slave.pdf']}];
const materials={schematicFiles:[{name:'main.pdf',text:'第1页：温湿度采集电路 DHT11 DATA PA0 GND 3V3 按键电路 KEY PA1 GND 3V3'},
 {name:'slave.pdf',text:'DHT11 DATA PA1'}]};
const lookup=schematicPinLookup(materials,boards);
const mapping={id:'data',device:'DHT11',signal:'DATA',pin:'PA1',boardId:'a'};
assert.equal(lookup({...mapping,pin:'PA0'}).source,'schematic');
assert.equal(lookup({...mapping,boardId:'b'}).source,'schematic');
assert.equal(lookup({...mapping,boardId:''}).source,'ai');
assert.equal(schematicPinLookup(materials,[boards[0],{...boards[1],schematicFilenames:['main.pdf']}])({...mapping,pin:'PA0'}).source,'ai');
const wrong={...mapping,...lookup(mapping)};
assert.equal(wrong.source,'ai');
assert.ok(wrong.evidenceIssue);
assert.equal(factsForWriting({boards,mappings:[wrong]}).mappings.length,0);
assert.equal(factsForWriting({boards,mappings:[{...wrong,source:'user'}]}).mappings.length,1);
const warnings=facts=>paperMaterialPreflight({title:'测量系统',paper:{materials:{},factSheet:{functions:['采集模拟量'],analyzedAt:'yes',...facts}}}).warnings;
assert.ok(warnings({controller:'STC89C52RC',devices:[sensor]}).some(w=>w.message.includes('ADC0832')));
assert.ok(warnings({controller:'STM32F103C8T6',devices:[sensor,adc]}).some(w=>w.message.includes('片内 ADC')));
for(const [input,expected] of [
  ['DS18B20 三线防水探头','防水温度DS18B20探头'],['28BYJ-48 5 V 五线步进电机','步进电机28BYJ-48'],
  ['74HC595 移位寄存器模块','移位寄存器74HC595'],['HX711模块','称重梁与HX711套件'],
  ['YL-69 电阻式土壤湿度模块','土壤湿度YL-69'],['1.8 英寸 TFT ST7735S','1.8英寸TFT ST7735S'],
  ['TM1637 四位数码管',undefined],['YL-68 电阻式土壤湿度模块',undefined],['3.3 V 继电器',undefined],
]) assert.equal(packGroup(input+'器件图',photoIndex())?.files[0]?.module,expected,input);
console.log('OK device identity, pin evidence, channel-specific diagrams, alias and photo checks');
