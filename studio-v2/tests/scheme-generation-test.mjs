import assert from 'node:assert/strict';
import { createSchemeRun } from '../ai-runtime.js';
import * as SchemeQuality from '../scheme-quality.js';
import mockReview from './scheme-review-fixture.cjs';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { buildSchemePolicy, schemeResultIssues, completeSchemeAdc, prepareSchemeParts } from '../scheme-policy.js';
import { buildSchemeMessages, buildSchemeIntentMessages } from '../prompts.js';
import { parseDeviceLine } from '../hardware-models.js';

const preferences = { controller: 'STM32F103C8T6', display: '0.96寸OLED', cloudPlatforms: [], programmingSoftware: ['Keil 5', 'STM32CubeMX'], appSoftware: [] };
const functions = [
  '使用DHT11采集环境温湿度',
  '使用0.96寸OLED显示环境数据',
  '使用蜂鸣器实现温度超限报警',
  '使用继电器控制风扇自动通风',
  '使用按键设置温度报警阈值',
  '使用按键切换手动和自动模式',
  '使用继电器根据湿度控制加湿器启停',
  '使用EEPROM保存用户设置的报警阈值',
];
function scheme(count = 8) {
  return { title: '基于STM32的环境监测系统', devices: [
    { model: 'STM32F103C8T6', role: '主控' }, { model: 'DHT11', role: '温湿度传感器' },
    { model: '0.96寸OLED', role: '屏幕' }, { model: '蜂鸣器', role: '报警' },
    { model: '5V风扇',role:'通风' }, { model: '5V加湿器',role:'加湿' },
    { model: '继电器', role: '风扇与加湿器控制' }, { model: '按键', role: '操作' }, { model: 'EEPROM', role: '参数存储' },
  ], functions: functions.slice(0, count) };
}
const policy = buildSchemePolicy({ functionCount: 8, preferences });
assert.deepEqual(schemeResultIssues(scheme(), policy), []);
assert.deepEqual(schemeResultIssues(scheme(7), policy), []);
assert.ok(schemeResultIssues({ ...scheme(), functions: [...functions, '使用RTC进行定时运行', '使用按键设置显示页面', '使用按键设置报警参数'] }, policy).some(issue => issue.includes('明显偏离')));
const dormPolicy = buildSchemePolicy({ title: '基于单片机的寝室管理系统与设计', functionCount: 12, preferences });
assert.ok(schemeResultIssues({ ...scheme(), functions: [...functions, '使用继电器控制温室灌溉水泵'] }, dormPolicy).some(issue => issue.includes('场景不匹配')));
assert.equal(buildSchemePolicy({ functionCount: 20 }).functionCount, 20);
assert.equal(buildSchemePolicy({ functionCount: 3 }).functionCount, 3);
assert.equal(policy.cloudMode, 'none');
assert.equal(policy.appMode, 'none');
assert.equal(policy.communicationAllowed, false);
assert.ok(schemeResultIssues({ ...scheme(), functions: [...functions.slice(0, 7), '使用ESP-01S与手机直连控制设备，无需云平台'] }, policy).some(issue => issue.includes('手机交互')));

for (const cloudFunction of [
  '使用ESP-01S上传数据至OneNET实现远程查看',
  '使用ESP-01S接入阿里云IoT进行设备状态查询',
  '使用ESP-01S将数据上传云端实现远程监测',
  '使用ESP-01S连接Bemfa进行远程控制',
]) {
  assert.ok(schemeResultIssues({ ...scheme(), functions: [...functions.slice(0, 7), cloudFunction] }, policy).some(issue => issue.includes('未选择云平台')));
}
const cloudPolicy = buildSchemePolicy({ functionCount: 8, preferences: { ...preferences, cloudPlatforms: ['OneNET'] } });
const cloudScheme = { ...scheme(), devices: [...scheme().devices, { model: 'ESP-01S', role: 'WiFi模块' }], functions: [...functions.slice(0, 7), '使用ESP-01S将数据上传到OneNET，实现手机远程查看'] };
assert.deepEqual(schemeResultIssues(cloudScheme, cloudPolicy), []);
assert.ok(schemeResultIssues(scheme(), cloudPolicy).some(issue => issue.includes('OneNET')));
assert.ok(schemeResultIssues({ ...scheme(), functions: [...functions.slice(0, 7), '使用ESP-01S直连控制设备，不接入OneNET'] }, cloudPolicy).some(issue => issue.includes('OneNET')));
assert.ok(schemeResultIssues({ ...cloudScheme, functions: [...functions.slice(0, 7), '使用ESP-01S连接巴法云进行远程控制'] }, cloudPolicy).some(issue => issue.includes('擅自增加')));
assert.ok(schemeResultIssues({ ...cloudScheme, devices: [...cloudScheme.devices, { model: 'OneNET', role: '云平台' }] }, cloudPolicy).some(issue => issue.includes('实体器件')));

for (const model of ['ESP-01S', 'HC-05', 'LoRa无线模块', 'SIM800L', 'W5500']) {
  assert.ok(schemeResultIssues({ ...scheme(), devices: [...scheme().devices, { model, role: '通信模块' }] }, policy).some(issue => issue.includes('额外通信模块')));
}
assert.deepEqual(schemeResultIssues({ ...scheme(), functions: [functions[0], '使用OLED通过I2C读取主控数据并显示', ...functions.slice(2)] }, policy), []);
const espPreferences = { ...preferences, controller: 'ESP32' };
const espLocal = scheme(); espLocal.devices[0] = { model: 'ESP32-WROOM-32', role: '主控' };
const espLocalPolicy = buildSchemePolicy({ functionCount: 8, preferences: espPreferences });
assert.deepEqual(schemeResultIssues(espLocal, espLocalPolicy), []);
assert.ok(schemeResultIssues({ ...espLocal, functions: [...functions.slice(0, 7), '使用ESP32的WiFi实现手机远程控制'] }, espLocalPolicy).some(issue => issue.includes('手机交互')));

const blinkerPolicy = buildSchemePolicy({ functionCount: 8, preferences: { ...preferences, cloudPlatforms: ['点灯科技 Blinker'] } });
const blinkerScheme = { ...cloudScheme, functions: [...functions.slice(0, 7), '使用ESP-01S接入Blinker，将环境参数显示在官方APP并接收风扇控制指令'] };
assert.equal(blinkerPolicy.communicationAllowed, true);
assert.deepEqual(schemeResultIssues(blinkerScheme, blinkerPolicy), []);
assert.ok(schemeResultIssues(blinkerScheme, policy).some(issue => issue.includes('未选择云平台')));
assert.deepEqual(buildSchemePolicy({ preferences, requirements: '云平台用点灯科技blinker' }).cloudPlatforms, ['点灯科技 Blinker']);
assert.deepEqual(schemeResultIssues({ ...scheme(), functions: [...functions.slice(0, 7), '使用继电器实现定时点灯控制'] }, policy), []);

assert.equal(buildSchemePolicy({ preferences, requirements: '需要手机远程查看' }).cloudMode, 'none');
assert.equal(buildSchemePolicy({ preferences, requirements: '需要手机远程查看' }).communicationAllowed, true);
assert.equal(buildSchemePolicy({ preferences, requirements: '不用APP，也不要通信模块' }).communicationAllowed, false);
const explicitAppPolicy = buildSchemePolicy({ functionCount: 8, preferences, requirements: '需要手机APP直连查看' });
assert.equal(explicitAppPolicy.appMode, 'generic');
assert.deepEqual(schemeResultIssues({ ...cloudScheme, functions: [...functions.slice(0, 7), '使用ESP-01S通过手机APP局域网直连实现环境查看，无需云平台'] }, explicitAppPolicy), []);
assert.equal(buildSchemePolicy({ preferences: { ...preferences, appSoftware: ['MIT App Inventor'] }, requirements: '不使用APP' }).appMode, 'none');
assert.equal(buildSchemePolicy({ preferences, requirements: '需要接入云平台' }).cloudMode, 'generic');
assert.deepEqual(buildSchemePolicy({ preferences, requirements: '云平台使用巴法云' }).cloudPlatforms, ['巴法云']);
assert.deepEqual(buildSchemePolicy({ preferences: { ...preferences, cloudPlatforms: ['OneNET'] }, requirements: '云平台使用巴法云' }).cloudPlatforms, ['巴法云']);
assert.equal(buildSchemePolicy({ preferences: { ...preferences, cloudPlatforms: ['OneNET'] }, requirements: '不需要云平台' }).cloudMode, 'none');
assert.equal(buildSchemePolicy({ preferences: { ...preferences, cloudPlatforms: ['OneNET'] }, requirements: '不要OneNET' }).cloudMode, 'none');
assert.deepEqual(buildSchemePolicy({ preferences, requirements: '不用OneNET而使用巴法云' }).cloudPlatforms, ['巴法云']);
assert.equal(buildSchemePolicy({ preferences, requirements: '不使用云平台；需要接入云平台' }).cloudMode, 'generic');
assert.equal(buildSchemePolicy({ preferences, requirements: '需要接入云平台；不使用云平台' }).cloudMode, 'none');
const genericPolicy = buildSchemePolicy({ functionCount: 8, preferences, requirements: '需要接入云平台' });
assert.deepEqual(schemeResultIssues({ ...cloudScheme, functions: [...functions.slice(0, 7), '使用ESP-01S将数据上传到云平台，实现手机查看'] }, genericPolicy), []);
assert.ok(schemeResultIssues(cloudScheme, genericPolicy).some(issue => issue.includes('擅自增加')));

const wrongController = scheme(); wrongController.devices[0] = { model: 'STC89C52RC', role: '主控' };
assert.ok(schemeResultIssues(wrongController, policy).some(issue => issue.includes('主控必须')));
assert.ok(schemeResultIssues({ ...scheme(), functions: [...functions.slice(0, 7), '使用STC89C52RC执行采集与控制'] }, policy).some(issue => issue.includes('主控不一致')));
assert.equal(buildSchemePolicy({ preferences, requirements: '必须使用STC89C52RC' }).controller, 'STC89C52RC');
assert.equal(buildSchemePolicy({ preferences, requirements: '主控用ESP32，显示屏用LCD1602' }).controller, 'ESP32');
assert.equal(buildSchemePolicy({ preferences, requirements: '不要STC89C52RC' }).controller, 'STM32F103C8T6');
assert.equal(buildSchemePolicy({ preferences, requirements: '不能使用STC89C52RC' }).controller, 'STM32F103C8T6');
assert.equal(buildSchemePolicy({ preferences, requirements: '使用ESP32作为通信模块' }).controller, 'STM32F103C8T6');
assert.equal(buildSchemePolicy({ preferences, requirements: '使用STM32F407ZGT6作为主控' }).controller, 'STM32F407ZGT6');
assert.equal(buildSchemePolicy({ preferences, requirements: '使用STM32F407ZGT6' }).controller, 'STM32F407ZGT6');
assert.equal(buildSchemePolicy({ preferences, requirements: '主控用ESP32，显示屏用LCD1602' }).display, 'LCD1602');
assert.equal(buildSchemePolicy({ preferences, requirements: '不使用屏幕' }).display, 'none');
const noDisplay = buildSchemePolicy({ functionCount: 8, preferences: { ...preferences, display: 'none' } });
assert.ok(schemeResultIssues(scheme(), noDisplay).some(issue => issue.includes('不使用屏幕')));
const driverLabelScheme = scheme(); driverLabelScheme.devices[2].model = '0.96寸OLED（SSD1306）';
assert.deepEqual(schemeResultIssues(driverLabelScheme, policy), []);
const wrongDisplay = scheme(); wrongDisplay.devices[2].model = 'LCD1602';
assert.ok(schemeResultIssues(wrongDisplay, policy).some(issue => issue.includes('屏幕必须')));
assert.ok(schemeResultIssues({ ...scheme(), functions: [functions[0], '使用LCD1602显示环境数据', ...functions.slice(2)] }, policy).some(issue => issue.includes('所选屏幕不一致')));

const appPolicy = buildSchemePolicy({ functionCount: 8, preferences: { ...preferences, appSoftware: ['MIT App Inventor'] } });
assert.ok(schemeResultIssues(scheme(), appPolicy).some(issue => issue.includes('App Inventor')));
assert.deepEqual(schemeResultIssues({ ...cloudScheme, functions: [...functions.slice(0, 7), '使用MIT App Inventor制作手机端，通过ESP-01S直连实现远程查看'] }, appPolicy), []);
assert.ok(schemeResultIssues({ ...scheme(), functions: [...functions.slice(0, 7), '使用Keil实现程序编译与烧录'] }, policy).some(issue => issue.includes('开发过程')));

const messages = buildSchemeMessages({ title: '环境监测', functionCount: 8, preferences, policy, qualityGuard: '需要修正数量', previousResult: scheme(7) });
assert.deepEqual(JSON.parse(messages[1].content).resolvedConstraints, policy);
assert.equal(JSON.parse(messages[1].content).previousResult.functions.length, 7);
assert.ok(messages[0].content.includes('空选择表示“不使用云平台”'));
assert.ok(messages[0].content.includes('数量是参考目标'));
assert.ok(messages[0].content.includes('10 kΩ'));
assert.ok(messages[0].content.includes('不得把反射式避障模块写成热释电人体传感器'));
assert.ok(messages[0].content.includes('APP与云平台都未选择'));
assert.ok(messages[0].content.includes('点灯科技 Blinker'));

// 执行真正的生成入口，用模拟模型响应验证校验、重试、保存与按钮恢复。
const appSource = await readFile(new URL('../app.js', import.meta.url), 'utf8');
const normalizers = appSource.slice(appSource.indexOf('function sanitizeTechnicalText'), appSource.indexOf('function escapeHtml'));
const generator = appSource.slice(appSource.indexOf('async function generateScheme('), appSource.indexOf('async function copyScheme('));
async function runGeneration(responses, { count = 8, mode = 'custom', selected = preferences, oldScheme = null, requirements = '', duringGeneration, duringIntent, intent = null, reviewer } = {}) {
  const requests = [], saves = [], notifications = [], intents = [], draftOptions = [];
  const reviews=[];
  const submit = { disabled: false, setAttribute() {}, removeAttribute() {}, textContent: '' };
  const status = {};
  const context = vm.createContext({
    project: { title: '环境监测', scheme: { title: '环境监测', requirements, countMode: mode, functionCount: count, preferences: selected, structured: oldScheme, text: oldScheme ? '原来的方案' : '', status: oldScheme ? 'ready' : 'empty' } },
    requestController: null, requestTask: '', schemeStep: 'input', AbortController, materialImportTasks: new Set(),
    beginSchemeRun: () => ({...createSchemeRun(),saving(){},finish(){}}), SchemeQuality,
    syncSchemeProgress(){submit.textContent='生成方案';},
    parseDeviceLine, buildSchemePolicy, schemeResultIssues, completeSchemeAdc, prepareSchemeParts, Prompts: { buildSchemeMessages, buildSchemeIntentMessages }, parseJsonResponse: JSON.parse,
    captureScheme() {}, renderSchemePreview() {}, renderScheme() {}, nowIso: () => '2026-10-11',
    qs: () => submit, $: id => id === 'scheme-preview' ? {replaceChildren(node){status.detail=node.textContent},prepend(node){status.detail=node.textContent}} : status,
    document:{createElement(){return {setAttribute(){}}}},
    async callAi(messages,options) {
      if(options.task==='scheme-review'){
        reviews.push({input:JSON.parse(messages[1].content),options});
        return reviewer?reviewer(messages,reviews.length,context.project):mockReview(messages);
      }
      if(options.task==='scheme-intent'){
        intents.push({input:JSON.parse(messages[1].content),options});
        duringIntent?.(context.project);
        if(intent instanceof Error)throw intent;
        return typeof intent==='string'?intent:JSON.stringify(intent);
      }
      draftOptions.push(options); duringGeneration?.(context.project); requests.push(JSON.parse(messages[1].content)); return JSON.stringify(responses[Math.min(requests.length - 1, responses.length - 1)]); },
    parseAiJson: async raw => JSON.parse(raw),
    schemeText: result => JSON.stringify(result),
    persistProject: async () => saves.push(context.project.scheme.text),
    toast: (message, kind) => notifications.push({ message, kind }),
  });
  vm.runInContext(normalizers + '\n' + generator, context);
  await context.generateScheme();
  assert.equal(submit.disabled, false);
  assert.equal(context.requestController, null);
  assert.equal(context.requestTask, '');
  return { context, requests, saves, notifications, intents, draftOptions, reviews };
}

let run = await runGeneration([scheme(5), scheme(7)]);
assert.equal(run.requests.length, 2);
assert.equal(run.context.project.scheme.structured.functions.length, 7);
assert.equal(run.saves.length, 1);
assert.ok(run.requests[1].previousResult);

const withSupport = scheme(8); withSupport.functions[7] = '使用10 kΩ上拉电阻保证通信稳定';
run = await runGeneration([withSupport, scheme(8)]);
assert.equal(run.requests.length, 1);
assert.equal(run.context.project.scheme.structured.functions.length, 7);
assert.ok(!run.context.project.scheme.structured.functions.some(text => text.includes('上拉')));

run = await runGeneration([cloudScheme, scheme(8)]);
assert.equal(run.requests.length, 2);
assert.ok(!run.context.project.scheme.text.includes('OneNET'));
const redundantModule = { ...scheme(), devices: [...scheme().devices, { model: 'ESP-01S', role: 'WiFi模块' }] };
run = await runGeneration([redundantModule, scheme()]);
assert.equal(run.requests.length, 2);
assert.ok(!run.context.project.scheme.text.includes('ESP-01S'));
run = await runGeneration([blinkerScheme], { selected: { ...preferences, cloudPlatforms: ['点灯科技 Blinker'] } });
assert.equal(run.requests.length, 1);
assert.ok(run.context.project.scheme.text.includes('Blinker'));
run = await runGeneration([wrongController, scheme(8)]);
assert.equal(run.requests.length, 2);
run = await runGeneration([scheme(8), scheme(3)], { count: 3 });
assert.equal(run.context.project.scheme.structured.functions.length, 3);
assert.equal(run.requests.length, 2);
const duplicated = scheme(8); duplicated.functions[7] = duplicated.functions[6];
run = await runGeneration([duplicated, scheme(8)]);
assert.equal(run.requests.length, 1);
assert.equal(run.context.project.scheme.structured.functions.length, 7);
run = await runGeneration([scheme(5)], { oldScheme: scheme(8) });
assert.equal(run.requests.length, 3);
assert.equal(run.saves.length, 0);
assert.equal(run.context.project.scheme.text, '原来的方案');
assert.equal(run.context.project.scheme.structured.functions.length, 8);
assert.equal(run.context.project.scheme.status, 'stale');
assert.ok(run.notifications.some(item => item.kind === 'error' && item.message.includes('明显偏离')));

run = await runGeneration([scheme(8)], { mode: 'random' });
assert.equal(run.requests.length,1,'自动数量不应因题目关键词少而反复重写八项有效功能');
assert.ok(run.requests[0].functionCount >= 5 && run.requests[0].functionCount <= 10);
assert.ok(run.requests.every(request => request.functionCount === run.requests[0].functionCount));

// 空选项在首次显示、取消全选及项目回填后含义保持一致。
const summaryFunction = appSource.slice(appSource.indexOf('function renderMultiSelectSummary('), appSource.indexOf('function schemePreferencesFromForm('));
for (const [type, expected] of [['appSoftware', '不使用'], ['cloudPlatforms', '不使用'], ['programmingSoftware', '自动选择']]) {
  const summary = {};
  const context = vm.createContext({ qsa: () => [], qs: () => summary });
  vm.runInContext(summaryFunction, context);
  context.renderMultiSelectSummary({ dataset: { multiSelect: type } });
  assert.equal(summary.textContent, expected);
}
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
assert.ok(/data-multi-select="appSoftware"[^]*?<strong data-multi-summary>不使用<\/strong>/.test(html));
assert.ok(html.includes('value="点灯科技 Blinker"'));

const bluetoothScheme = {...scheme(), devices:[...scheme().devices,{model:'HC-05',role:'蓝牙模块'}], functions:[...functions.slice(0,7),'使用HC-05通过蓝牙APP查询环境状态并控制风扇']};
const wrongWifiScheme = {...scheme(),devices:[...scheme().devices,{model:'ESP-01S',role:'WiFi模块'}],functions:[...functions.slice(0,7),'使用ESP-01S通过WiFi APP查询环境状态并控制风扇']};
run = await runGeneration([wrongWifiScheme, bluetoothScheme],{requirements:'手机APP采用蓝牙通信'});
assert.equal(run.requests.length,2,'a WiFi response to a Bluetooth request must be repaired before saving');
assert.equal(run.saves.length,1);
assert.ok(run.context.project.scheme.structured.devices.some(d=>d.model==='HC-05 蓝牙模块'));
run = await runGeneration([wrongWifiScheme,bluetoothScheme],{requirements:'需要手机APP',selected:{...preferences,communicationMode:'bluetooth'}});
assert.equal(run.requests.length,2,'dropdown Bluetooth request repairs an incorrect WiFi result');
assert.deepEqual(run.requests[0].resolvedConstraints.communication.required,['bluetooth']);
run = await runGeneration([bluetoothScheme,wrongWifiScheme],{requirements:'需要手机APP',selected:{...preferences,communicationMode:'wifi'}});
assert.equal(run.requests.length,2,'dropdown WiFi request repairs an incorrect Bluetooth result');
assert.deepEqual(run.requests[0].resolvedConstraints.communication.required,['wifi']);
run = await runGeneration([scheme()],{selected:{...preferences,communicationMode:'none',appSoftware:['MIT App Inventor']},oldScheme:scheme()});
assert.equal(run.requests.length,0,'conflicting settings are caught before a paid API call');
assert.equal(run.saves.length,0);
assert.equal(run.context.project.scheme.text,'原来的方案');
assert.ok(run.notifications.some(item=>item.kind==='error' && item.message.includes('通信')));
const wrongVoiceScheme = {...scheme(),devices:[...scheme().devices,{model:'LD3320',role:'语音模块'}],functions:[...functions.slice(0,7),'使用LD3320识别语音指令并控制风扇']};
const correctVoiceScheme = {...scheme(),devices:[...scheme().devices,{model:'Asrpro语音模块',role:'语音识别'}],functions:[...functions.slice(0,7),'使用Asrpro语音模块识别语音指令并控制风扇']};
run = await runGeneration([wrongVoiceScheme,correctVoiceScheme]);
assert.equal(run.requests.length,2,'a default module mismatch is repaired in both devices and features');
assert.equal(run.saves.length,1);
console.log(JSON.stringify({ status: 'ok', coverage: ['reference-count', 'scene-fit', 'support-exclusion', 'controller', 'display', 'cloud-opt-in', 'cloud-selection', 'app-selection', 'no-communication-default', 'internal-bus-preserved', 'esp32-controller-preserved', 'blinker', 'empty-selection-labels', 'requirements-priority', 'bounded-repair', 'preserve-old-scheme', 'button-recovery', 'random-count-stability','bluetooth-vs-wifi-repair','fixed-module-repair'], paidApiCalls: 0 }));

const classic=scheme();
classic.title='基于51单片机的环境监测系统';
classic.devices[0]={model:'STC89C52RC',role:'主控'};
classic.devices.push({model:'光敏电阻',role:'采集光照'});
classic.functions[1]='使用光敏电阻采集环境光照模拟电压，OLED显示当前亮度';
const classicRun=await runGeneration([classic],{selected:{...preferences,controller:'STC89C52RC'}});
assert.equal(classicRun.requests.length,1);
assert.equal(classicRun.saves.length,1);
assert.equal(classicRun.context.project.scheme.structured.devices.filter(d=>d.model==='ADC0832 模数转换模块').length,1);

const overbuilt=scheme();
overbuilt.devices.push({model:'ADC0832',role:'通用转换器'});
overbuilt.devices[1]={model:'DHT11（温湿度采集）（外设）',role:'外设'};
run=await runGeneration([overbuilt]);
assert.equal(run.saves.length,1);
assert.doesNotMatch(run.saves[0],/ADC0832|外设/);
assert.equal(run.context.project.scheme.structured.devices[1].role,'温湿度采集');
const invalid=scheme();
invalid.devices.push({model:'ADC0832',role:'读取光敏电阻'},{model:'光敏电阻',role:'模拟输出'});
invalid.functions[0]='主控通过ADC0832读取光敏电阻，采集光照强度';
const repaired=structuredClone(invalid);
repaired.devices=repaired.devices.filter(d=>d.model!=='ADC0832');
repaired.functions[0]='主控通过片内ADC读取光敏电阻，采集光照强度';
run=await runGeneration([invalid,repaired]);
assert.equal(run.requests.length,2);
assert.equal(run.saves.length,1);
assert.doesNotMatch(run.saves[0],/ADC0832/);
assert.match(run.saves[0],/片内ADC/);
run=await runGeneration([invalid],{oldScheme:scheme()});
assert.equal(run.requests.length,3);
assert.equal(run.saves.length,0);
assert.equal(run.context.project.scheme.text,'原来的方案');
run=await runGeneration([scheme()],{oldScheme:scheme(),duringGeneration:p=>{p.scheme.requirements='改用其他屏幕';}});
assert.equal(run.saves.length,0);
assert.equal(run.context.project.scheme.text,'原来的方案');
assert.ok(run.notifications.some(n=>n.message.includes('生成期间')));
const light=scheme();
light.devices.push({model:'TCRT5000',role:'近距反射检测'},{model:'LED灯板',role:'照明'});
light.functions[1]='使用TCRT5000检测有人靠近时点亮灯板，移开后熄灭';
run=await runGeneration([light],{requirements:'人体红外感应灯'});
assert.equal(run.saves.length,1);
assert.match(run.saves[0],/白卡/);
for(const text of ['使用舵机打开桶盖','按下按键关闭风扇','通过扬声器播报温度','条件恢复时报警复位'])assert.equal(run.context.isValidSchemeFunction(text),true,text);
for(const text of ['智能管理','提供智能控制功能','使用GPIO实现按键消抖','用Keil烧录程序'])assert.equal(run.context.isValidSchemeFunction(text),false,text);
console.log('ADC repair, previous results, demo, input changes and action filters passed');

// An unknown optional module does not veto a usable design. A real conflict still does.
const rare=scheme();
rare.devices.push({model:'XYZ936 节点板',role:'状态记录'});
run=await runGeneration([rare]);
assert.equal(run.requests.length,2);
assert.equal(run.saves.length,1);
assert.equal(run.context.project.scheme.status,'ready');
assert.deepEqual([...run.context.project.scheme.structured.unlisted],['XYZ936 节点板']);
assert.equal(run.notifications.some(n=>n.kind==='error'||n.message.includes('catalog.options')),false);
run=await runGeneration([rare,scheme()]);
assert.equal(run.requests.length,2);
assert.equal(run.context.project.scheme.structured.unlisted,undefined);
run=await runGeneration([rare,invalid]);
assert.equal(run.requests.length,2);
assert.equal(run.context.project.scheme.structured.unlisted[0],'XYZ936 节点板');
assert.doesNotMatch(run.saves[0],/ADC0832/);
run=await runGeneration([invalid]);
assert.equal(run.saves.length,0);
assert.ok(run.notifications.some(n=>n.kind==='error'&&!n.message.includes('catalog.options')));
const n=run.context;
assert.equal(n.normalizeSchemeFunctionText('0.96英寸OLED显示当前温度。'),'0.96英寸OLED显示当前温度');
assert.equal(n.normalizeSchemeFunctionText('3.3 V继电器控制水泵通断'),'3.3 V继电器控制水泵通断');
assert.equal(n.normalizeSchemeFunctionText('1. 0.96寸OLED显示温度'),'0.96寸OLED显示温度');
assert.equal(n.normalizeSchemeFunctionText('1.采用按键设置温度'),'采用按键设置温度');
assert.equal(n.normalizeSchemeFunctions(['SG90按设定间隔自动投食一次，按键可手动投食','按加键提高亮度，按减键降低亮度']).length,2);
for(const model of ['继电器模块（5V）','LED灯（红色）','水泵（5V）×2','按键（三个）','蜂鸣器（3.3V）','RGB三色LED（共阳）','0.96寸OLED（IIC）']) {
  assert.equal(n.normalizeSchemeDevice({model,role:'负载'},true).model,model);
}
const wifiOnly=buildSchemePolicy({functionCount:8,preferences:{...preferences,communicationMode:'wifi'},requirements:'只在局域网查看环境数据，不开发APP'});
const hotspot={...cloudScheme,functions:[...functions.slice(0,7),'手机连接ESP-01S热点后查看温湿度和土壤湿度数据，断网后本地控制继续运行']};
assert.deepEqual(schemeResultIssues(hotspot,wifiOnly),[]);
assert.ok(schemeResultIssues({...hotspot,functions:[...functions.slice(0,7),'手机APP连接ESP-01S热点后查看温湿度']},wifiOnly).some(s=>s.includes('APP')));
const overkeys=scheme();overkeys.devices.find(d=>d.model==='按键').model='按键 ×3';
overkeys.functions[4]='加键和减键设置阈值，开帘键开帘、关帘键关帘，停止键停机';
assert.ok(schemeResultIssues(overkeys,policy).some(s=>s.includes('按键数量')));

const fanOnly = {devices:[],functions:['温度超限时启动风扇，降温后停泵风扇','低水位时先停泵风扇再启动风扇']};
n.prepareSchemeDemo(fanOnly,policy);
assert.equal(fanOnly.functions[0],'温度超限时启动风扇，降温后关闭风扇');
assert.equal(fanOnly.functions[1],'低水位时先停泵风扇再启动风扇');

// Generated labels belong to the view, not to the functional evidence.
const customSensor=scheme();
customSensor.devices[1]={model:'SHT45',role:'温湿度'};
customSensor.functions[0]='【环境检测】SHT45采集室内温湿度，主控刷新读数并与设定阈值比较。';
customSensor.functions.splice(1,0,'【供电说明】使用10 kΩ上拉电阻保证通信稳定');
customSensor.functions[2]='【屏幕显示】'+customSensor.functions[2];
const sensorRequirements='请使用 SHT45 温湿度传感器，不用 DHT11。';
run=await runGeneration([scheme(),customSensor],{requirements:sensorRequirements});
assert.equal(run.requests.length,2);
assert.equal(run.saves.length,1);
const kept=run.context.project.scheme.structured;
assert.deepEqual([...kept.specifiedOffCatalog],['SHT45']);
assert.equal(kept.functions.length,8);
assert.ok(kept.functions[0].startsWith('SHT45采集'));
assert.ok(kept.functions.every(f=>!f.includes('【')));
assert.deepEqual([...kept.functionTitles].slice(0,2),['环境检测','屏幕显示']);
assert.ok(kept.devices.some(d=>d.model==='SHT45'));
run=await runGeneration([scheme()],{requirements:sensorRequirements,oldScheme:scheme()});
assert.equal(run.requests.length,3);
assert.equal(run.saves.length,0);
assert.equal(run.context.project.scheme.text,'原来的方案');
assert.ok(run.notifications.some(t=>t.message.includes('SHT45')));
for(const requirements of ['指定 XYZ-123 蓝牙模块','蓝牙模块使用XYZ-123','将 XYZ-123 作为蓝牙模块']){
  const customPolicy=buildSchemePolicy({preferences,requirements});
  assert.deepEqual(customPolicy.modules.bluetooth.models,['XYZ-123'],requirements);
  const custom={...bluetoothScheme, devices:[...scheme().devices,{model:'XYZ-123',role:'蓝牙通信'}],functions:[...functions.slice(0,7),'手机通过蓝牙读取环境数据，可下发风扇开关指令并接收状态']};
  assert.deepEqual(schemeResultIssues(custom,customPolicy),[],requirements);
}

const keyboard=scheme();
keyboard.devices.find(d=>d.model==='按键').model='按键 ×2';
keyboard.functions[4]='【阈值设置】按设置键进入调整状态，加键调高阈值，减键调低，长按设置键保存并退出。';
run=await runGeneration([keyboard]);
assert.equal(run.requests.length,1);
assert.ok(run.context.project.scheme.structured.devices.some(d=>d.model==='按键 ×3'));
const restricted=structuredClone(keyboard);
prepareSchemeParts(restricted,buildSchemePolicy({requirements:'只用两个按键切换和调节'}));
assert.ok(restricted.devices.some(d=>d.model==='按键 ×2'));
assert.ok(schemeResultIssues(restricted,policy).some(t=>t.includes('按键数量')));
assert.deepEqual(Array.from(run.context.schemeFunctionDiagnostics(['“自动调光” 光照低于阈值时调高灯光亮度']).titles),['自动调光']);

const incompleteSettings=scheme();
incompleteSettings.functions[4]='【调节阈值】设置模式下按键调节温度阈值，完成后长按保存退出。';
run=await runGeneration([incompleteSettings,keyboard]);
assert.equal(run.requests.length,2);
assert.equal(run.saves.length,1);
assert.equal(run.context.project.scheme.structured.functionTitles[4],'阈值设置');
run=await runGeneration([incompleteSettings,scheme(1)],{reviewer:(messages,n)=>mockReview(messages,{fixes:[{
  index:5,text:n===1?'【调节阈值】正常时长按设置键进入设置模式，短按加键调高、减键调低温度阈值，长按设置键保存并退出。':
    '【调节阈值】正常时长按设置键进入设置模式，短按逐级调高温度阈值，到顶后回到最低档，长按设置键保存并退出。'
}]})});
assert.equal(run.requests.length,2);
assert.equal(run.saves.length,1,'a rejected wording revision cannot discard the valid original');
assert.equal(run.context.project.scheme.structured.functionTitles[4],'调节阈值');
assert.match(run.context.project.scheme.structured.functions[4],/长按设置键进入设置/);
assert.equal(run.reviews.length,2);
assert.ok(run.reviews[1].input.checks.some(s=>s.includes('按键数量')));
assert.doesNotMatch(run.context.project.scheme.structured.functions[4],/加键|减键/);
assert.equal(run.reviews[0].options.reasoning,true);
assert.equal(run.reviews[0].input.functions.length,8);
assert.ok(run.reviews[0].input.checks.some(s=>s.includes('进入参数设置')));
for(const line of ['自动模式下控制风扇，手动模式下按模式键返回自动','按键可强制常亮，按下返回自动']){
  assert.equal(run.context.schemeClarityIssues({functions:[line]},'可以强制开关灯').length,1);
}

assert.equal(run.context.schemeClarityIssues({functions:['自动控制风扇和水泵，手动时启停当前负载']}).length,1);

const colonFeatures = run.context.schemeFunctionDiagnostics(['自动调光：光照低于阈值时调高灯光亮度','语音控制: 识别“开灯”指令时点亮白色LED']);
assert.deepEqual([...colonFeatures.titles],['自动调光','语音控制']);
assert.equal(colonFeatures.valid[1],'识别“开灯”指令时点亮白色LED');

const requestText='之前那版做的是用 TMP117。这次型号随便，按键调节阈值。';
const brief={required:['按键调节阈值'],excluded:[],optional:['之前那版做的是用 TMP117'],controls:['加减键调节阈值'],explicitModels:[]};
run=await runGeneration([scheme(1),scheme()],{requirements:requestText,intent:brief});
assert.equal(run.intents.length,1);
assert.equal(run.intents[0].options.reasoning,true);
assert.deepEqual(run.draftOptions.map(o=>o.reasoning),[false,true]);
assert.equal(run.draftOptions[0].schemeRun,run.draftOptions[1].schemeRun);
assert.equal(run.intents[0].options.schemeRun,run.draftOptions[0].schemeRun);
assert.equal(JSON.parse(run.draftOptions[0].compactMessages()[1].content).additionalRequirements,requestText);
assert.equal(run.intents[0].input.additionalRequirements,requestText);
assert.equal(run.requests.length,2);
assert.equal(run.saves.length,1);
for (const request of run.requests) {
  assert.deepEqual(request.requirementBrief,brief);
  assert.equal(request.additionalRequirements,requestText);
  assert.equal(request.resolvedConstraints.catalog.explicitModels.includes('TMP117'),false);
}
for (const requirements of ['','  ','无','无附加要求。','按题目生成']){
  run=await runGeneration([scheme()],{requirements});
  assert.equal(run.intents.length,0);
  assert.equal(run.requests.length,1);
}
for(const intent of ['malformed',{},new Error('intent unavailable')]){
  run=await runGeneration([scheme()],{requirements:'请使用按键设置阈值',intent});
  assert.equal(run.saves.length,1);
  assert.equal(run.requests[0].requirementBrief,undefined);
}
run=await runGeneration([scheme()],{requirements:'按键调阈值',intent:brief,duringIntent:p=>{p.scheme.requirements='用户已修改'}});
assert.equal(run.requests.length,0);
assert.equal(run.saves.length,0);
for(const intent of [Object.assign(new Error('不可用'),{status:401}),Object.assign(new Error('主动中止'),{name:'AbortError'})]){
  run=await runGeneration([scheme()],{requirements:'按键调阈值',intent});
  assert.equal(run.requests.length,0);
  assert.equal(run.saves.length,0);
}
run=await runGeneration([customSensor],{requirements:sensorRequirements,intent:{...brief,optional:['SHT45'],explicitModels:['SHT45','SHT4','XYZ-1089']}});
assert.deepEqual(run.requests[0].requirementBrief.explicitModels,['SHT45']);
assert.equal(run.saves.length,1);
assert.deepEqual(buildSchemePolicy({requirements:'必须使用SHT45',requirementBrief:{...brief,optional:['SHT45']}}).catalog.explicitModels,['SHT45']);
console.log('Scheme interpretation, title-only path, input changes, fallback and stale requests passed');

const phonePolicy = buildSchemePolicy({preferences, requirements:'手机蓝牙只看风扇档位，不能从手机调速，不需要联网。'});
const readOnly = {...bluetoothScheme, functions:[...functions.slice(0,7),'手机通过 HC-05 蓝牙连接后，可读取当前风扇档位，手机端不提供调速指令']};
assert.ok(!schemeResultIssues(readOnly,phonePolicy).some(s=>s.includes('未选择APP')));
assert.ok(schemeResultIssues({...readOnly,functions:[...functions.slice(0,7),'用户通过蓝牙连接自制手机APP进行控制']},phonePolicy).some(s=>s.includes('未选择APP')));

const duplicateRelays={devices:[{model:'3.3 V 继电器 ×2',role:'风扇控制'},{model:'3.3 V 继电器 ×2',role:'水泵控制'}],functions:['分别启停风扇和水泵']};
const conflicting=scheme();
const pumpPolicy=buildSchemePolicy({title:'温室控制系统',requirements:'土壤湿度低于45%开泵，达到60%停泵，缺水停泵'});
assert.ok(pumpPolicy.requirements.dryRunProtection);
assert.ok(Object.values(pumpPolicy.catalog.options).some(name=>name.includes('浮球开关')));
const pumpPlan={devices:[...conflicting.devices,{model:'5 V 直流水泵',role:'浇水'}],functions:[...functions,'土壤湿度低于缺水保护阈值时立即停止水泵']};
assert.ok(schemeResultIssues(pumpPlan,pumpPolicy).some(s=>s.includes('独立判断供水')));
pumpPlan.devices.push({model:'小型干簧管浮球开关（立式）',role:'水箱水位'});
pumpPlan.functions[pumpPlan.functions.length-1]='水箱浮球检测缺水时立即停泵并禁止手动启动，补水后按湿度恢复控制';
pumpPlan.functions.push('土壤湿度低于45%且供水箱不缺水时启动水泵，土壤湿度达到60%时停泵');
assert.ok(!schemeResultIssues(pumpPlan,pumpPolicy).some(s=>s.includes('独立判断供水')));
assert.equal(buildSchemePolicy({title:'浇水控制',requirements:'不做缺水停泵'}).requirements.dryRunProtection,false);
conflicting.devices.find(device=>device.model==='按键').model='按键 ×3';
conflicting.functions[4]='正常运行时短按设置键进入设置，用加键和减键调整温度上限，长按设置键保存退出';
conflicting.functions[5]='设置模式下短按加键切换自动与手动，手动模式下短按减键启动风扇';
assert.ok(schemeResultIssues(conflicting,policy).some(msg=>msg.includes('不能同时切换自动与手动')));
conflicting.functions[5]='正常界面短按加键切换自动与手动，手动模式下短按减键启动风扇';
assert.deepEqual(schemeResultIssues(conflicting,policy),[]);
assert.equal(run.context.schemeClarityIssues(duplicateRelays).length,1);
assert.equal(run.context.schemeClarityIssues(duplicateRelays,'每组双路控制').length,0);

// Saved prose can have its own colon. Reopening the project must be idempotent.
const parsedOnce=run.context.schemeFunctionDiagnostics(['【屏幕显示】OLED显示：温度 30°C，湿度 50%','【阈值设置】温度上限：30℃，按键可调节']);
assert.equal(parsedOnce.valid.length,2);
const reopened=run.context.schemeFunctionDiagnostics(parsedOnce.valid,parsedOnce.titles);
assert.deepEqual(reopened.valid,parsedOnce.valid);
assert.deepEqual(reopened.titles,parsedOnce.titles);
assert.equal(run.context.schemeFunctionDiagnostics(['OLED显示：温度 30°C，湿度 50%']).valid[0],'OLED显示：温度 30°C，湿度 50%');
const singleSwitch=scheme();
singleSwitch.functions[3]='【风扇控制】温度高于上限启动风扇，降至上限以下停止，两限之间保持原状态';
run=await runGeneration([singleSwitch]);
assert.equal(run.requests.length,1);
assert.match(run.context.project.scheme.structured.functions[3],/回落至上限或以下停止/);
assert.doesNotMatch(run.context.project.scheme.structured.functions[3],/两限/);
const overlap=scheme();
overlap.functions[3]='【风扇控制】温度超过30℃启动风扇，低于35℃停止风扇';
run=await runGeneration([overlap,scheme()]);
assert.equal(run.requests.length,2);
assert.equal(run.saves.length,1);
run=await runGeneration([overlap],{oldScheme:scheme()});
assert.equal(run.saves.length,0);
assert.equal(run.context.project.scheme.text,'原来的方案');

const sixKeys=scheme();
sixKeys.devices.find(d=>d.model==='按键').model='按键 ×5';
sixKeys.functions[4]='自动模式下长按设置键进入设置模式，加键调高、减键调低温度，确认键保存，取消键放弃，报警时按消音键静音';
prepareSchemeParts(sixKeys,policy);
assert.ok(sixKeys.devices.some(d=>d.model==='按键 ×6'));
const multiKey=scheme();
multiKey.devices.find(d=>d.model==='按键').model='按键 ×4';
multiKey.functions[4]='按模式键切换，手动时按风扇键、水泵键、补光键分别控制负载，短按设置键进入调整，加键调高，减键调低，消音键消音';
prepareSchemeParts(multiKey,policy);
assert.ok(multiKey.devices.some(d=>d.model==='按键 ×8'));
const combinedKey=scheme();
combinedKey.devices.find(d=>d.model==='按键').model='按键 ×3';
combinedKey.functions=['短按模式键切换模式','短按开键开帘、短按关键关帘、短按停键停机','手动时响应开关键和停键'];
prepareSchemeParts(combinedKey,policy);
assert.ok(combinedKey.devices.some(d=>d.model==='按键 ×3'));
const separateKeys=scheme();
separateKeys.devices.find(d=>d.model==='按键').model='按键 ×2';
separateKeys.functions=['短按模式键切换模式','短按开键开灯，短按关键关灯'];
prepareSchemeParts(separateKeys,policy);
assert.ok(separateKeys.devices.some(d=>d.model==='按键 ×3'));
assert.ok(run.context.schemeClarityIssues({functions:['自动模式下，低于下限调亮','手动模式下调节亮度，长按模式键返回自动模式','短按模式键切换上下限，长按模式键保存']}).some(t=>t.includes('从自动进入手动')));
