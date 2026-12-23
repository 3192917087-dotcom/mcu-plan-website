import assert from 'node:assert/strict';
import { buildSchemePolicy, schemeResultIssues } from '../scheme-policy.js';
import { buildPartsSelection, catalogIssues, missingExplicitModels, prepareSchemeParts, specifiedCodes } from '../scheme-catalog.js';

const policy=(requirements,title='实验装置')=>buildSchemePolicy({
  title,requirements,functionCount:3,preferences:{controller:'STM32F103C8T6'},
});
const listed=(...models)=>models.map(model=>({model,role:'采集'}));
const explicit=(...args)=>policy(...args).catalog.explicitModels;
const custom='JSN-SR04T';

// Do not infer that all products mentioned in a comparison are required.
for (const requirement of [
  '例如 JSN-SR04T、MH-Z19B','JSN-SR04T 仅供参考','备选 JSN-SR04T',
  'JSN-SR04T 用于对比','不用 JSN-SR04T','不使用JSN-SR04T模块',
  'JSN-SR04T 模块取消','禁止选用JSN-SR04T','不允许使用JSN-SR04T',
  '改用 HC-SR04 代替 JSN-SR04T','JSN-SR04T 模块换成 HC-SR04',
  'JSN-SR04T 或 HC-SR04','JSN-SR04T、HC-SR04二选一',
  '课题编号：ABC123，测量距离','采用 STM32F103C8T6、HC-SR04、DHT11、DS3231、APDS-9960',
  'STM32、STM32F103、STM32F1xx、STC89C52、ESP32、ESP32-S3、Arduino UNO R3、MSP430',
  'UART1、USART2、RS-485、I²C、I2C1、SPI1、CAN2.0、Wi-Fi 6、BLE5.0、ADC1、PA10、GPIOA1',
  '适配器 5V2A，DC12V，3.3 V供电，LED 5W，OLED 128x64，PWM 100Hz，测 PM2.5、PM10、CO2、CH4、CH2O',
  '按键KEY1控制风扇，KEY2控制水泵，key3切换模式',
  '按键 K1-K3、Key_1、KEY-2、LED1_LED3、BTN01、SW2',
  'PA0-PA7显示段选，PB1—PB6、GPIOA1-GPIOA3、GPIO_PIN_7、GPIO_PA10',
  '读取 ADC1_IN0、ADC1_CH15，TIM2_CH1输出PWM，TIM1-CH2、TIM4_CH1N、USART1_RX、uart2_tx',
  '使用 STM32CubeMX、STM32CubeIDE、STM32CubeProgrammer、Keil µVision5、MDK-ARM5、Proteus8.0 仿真',
  'LoRa 433MHz、LoRa 433 MHz、RFID 13.56 MHz、230V 50Hz、AC220V50HZ',
]) assert.deepEqual(explicit(requirement),[],requirement);

// Labels do not become required model numbers, even when the surrounding
// request is mandatory or an interpretation repeats the labels literally.
const labels='必须用 KEY1 控制，PA0-PA7，TIM2_CH1，指定 JSN-SR04T、SW-420';
const mixed=specifiedCodes('',labels,{required:[labels],explicitModels:['KEY1','TIM2_CH1','JSN-SR04T','SW-420']});
assert.deepEqual(mixed.requested,new Set(['JSNSR04T','SW420']));
assert.deepEqual(mixed.explicitModels,['JSN-SR04T']); // SW-420 is already in the catalogue.
assert.deepEqual(missingExplicitModels(listed('JSN-SR04T','SW-420'),policy(labels)),[]);
for(const model of ['KEY-123','KEY1-Plus','XH-KEY1','ADC128S102','LoRa-433T','K1-K3-B','LM2596S-5.0']){
  assert.deepEqual(explicit('必须采用 '+model),[model],model);
}

for (const requirement of [
  '必须采用 JSN-SR04T 超声波模块','测距：JSN-SR04T','JSN-SR04T',
  '使用 JSN-SR04T（备选 HC-SR04）','HC-SR04 改用 JSN-SR04T',
  '用 JSN-SR04T 替代 HC-SR04','不用 XH-123A 而使用 JSN-SR04T',
  '不使用 MH-Z19B 改用 JSN-SR04T','用 JSN-SR04T 替换 XH-123A',
  '使用 JSN-SR04T，另外一个是备选 MH-Z19B',
]) assert.deepEqual(explicit(requirement),[custom],requirement);
assert.deepEqual(explicit('不使用 JSN-SR04T，换成 MH-Z19B','基于 JSN-SR04T 的测试装置'),['MH-Z19B']);
assert.deepEqual(explicit('JSN-SR04T、jsn_sr04t、MH-Z19B'),['jsn_sr04t','MH-Z19B']);
assert.deepEqual(explicit('明确采用 JSN-SR04T-V3.0'),['JSN-SR04T-V3.0']);
const selected=specifiedCodes('','采用 MQ-8，USART1、PA10、DC12V');
assert.deepEqual(selected,{requested:new Set(['MQ8']),explicitModels:['MQ-8']});
assert.deepEqual(buildPartsSelection('','',policy(''),selected).explicitModels,['MQ-8']);
assert.deepEqual([...selected.requested],['MQ8']);

// Custom parts keep their module assignment in either word order.
for (const [group,label] of [['bluetooth','蓝牙模块'],['motorDriver','电机驱动模块'],['voice','语音控制模块']]) {
  for (const words of ['使用 XYZ-128 作为'+label,label+'用 XYZ-128']) {
    assert.deepEqual(policy(words).modules[group],{models:['XYZ-128'],explicit:true});
  }
  assert.equal(policy(label+'例如 XYZ-128').modules[group].explicit,false);
}

const p=policy('采用 JSN-SR04T，指定 MH-Z19B、QMC5883L-B');
const matching=listed('防水超声波 jsn_sr04t ×2','MHZ19B模块','QMC5883L-B（2个）');
assert.deepEqual(missingExplicitModels(matching,p),[]);
assert.deepEqual(missingExplicitModels(matching,{catalog:{}}),[]); // Older projects
assert.deepEqual(missingExplicitModels(listed('HC-SR04','MH-Z19C','QMC5883L'),p),p.catalog.explicitModels);
assert.deepEqual(missingExplicitModels(listed('JSN-SR04T-V2','MH-Z19B1','QMC5883L-B2'),p),p.catalog.explicitModels);

// A role or feature mentioning the user's part cannot make up for changing
// it to the catalogue default. No components are appended by this check.
const changed={devices:[{model:'HC-SR04',role:'替代 JSN-SR04T'}],functions:['JSN-SR04T 测量距离']};
const original=structuredClone(changed);
assert.match(schemeResultIssues(changed,policy('使用 JSN-SR04T')).join(' '),/JSN-SR04T/);
assert.deepEqual(changed,original);

// Preserve suffixes even when the base chip has a permissive local alias.
for (const model of ['DS18B20-PRO','HX711-Plus','GL5528-B','DS3231M','APDS-9960-P',custom]) {
  const selection=policy('必须使用 '+model);
  assert.deepEqual(selection.catalog.explicitModels,[model]);
  const result={devices:listed(model+' ×2','UNKNOWN999'),functions:[]};
  for (let run=0;run<2;run++) {
    const unlisted=[];
    assert.deepEqual(prepareSchemeParts(result,selection,unlisted),[]);
    assert.deepEqual(missingExplicitModels(result.devices,selection),[]);
    assert.deepEqual(catalogIssues(result,selection),[]);
    assert.deepEqual(unlisted,['UNKNOWN999']);
    assert.deepEqual(result.devices.map(d=>d.model),[model+' ×2','UNKNOWN999']);
  }
}
console.log('Verified out-of-catalog model extraction, exclusions, substitutions, exact coverage and preservation.');
