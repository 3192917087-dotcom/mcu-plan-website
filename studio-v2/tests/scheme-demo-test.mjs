import assert from 'node:assert/strict';
import {buildSchemePolicy,prepareSchemeParts,schemeResultIssues} from '../scheme-policy.js';
import {demoIssues} from '../scheme-demo.js';
import {partModel} from '../scheme-catalog.js';
import {buildSchemeMessages} from '../prompts.js';

const policy=(title,requirements='',controller='STM32F103C8T6')=>
  buildSchemePolicy({title,requirements,preferences:{controller},functionCount:6});
const options=p=>Object.values(p.catalog.options).join('\n');
const candidate=(items,functions=[])=>({devices:items.map(item=>typeof item==='string'?{model:item,role:''}:item),functions});
const problem=(p,items,lines=[])=>demoIssues(candidate(items,lines),p).join(' ');
const relay=partModel('P159'),mos=partModel('P162'),white=partModel('P136'),board=partModel('P137');
const lock=partModel('P175'),supply=partModel('P189');
const lamp=policy('人体感应台灯');
for (const p of [lamp,policy('51 单片机人体感应小夜灯','数字开关量检测','AT89C52'),policy('手势控制台灯','挥手改变灯板亮度'),policy('智能路灯','不用灯带，不要 MOS 管'),policy('智能照明','LED直接用IO口控制')]) {
  assert.equal(p.demo.lightDemo,true);
  assert.match(options(p),/白色 LED/);
  assert.doesNotMatch(options(p),/白光 LED|灯板|灯带|MOS|继电器/);
  assert.match(problem(p,[board,mos]),/限流电阻/);
  assert.match(problem(p,[white],['使用MOS管模块调节LED亮度']),/独立驱动/);
  const out=candidate(['LED灯板'],['触发时点亮LED灯板，移开后恢复']);
  assert.deepEqual(prepareSchemeParts(out,p),[]);
  assert.deepEqual(out.devices.map(d=>d.model),[white]);
  assert.match(out.devices[0].role,/GPIO.*限流电阻/);
  assert.doesNotMatch(JSON.stringify(out),/灯板|MOS/);
  assert.equal(problem(p,[white],out.functions),'');
}
const mixed=policy('语音控制的智能家居模型','风扇和灯光独立开关');
const greenhouse=policy('温室监控','温度异常开风扇，土壤干燥开水泵，低光照补光。');
const loads=['5 V 风扇','5 V 直流水泵',white,{model:relay,role:'风扇控制'},{model:relay,role:'水泵控制'}];
assert.equal(problem(greenhouse,loads,['光照不足时白色 LED 补光']),'');
assert.match(problem(greenhouse,[...loads,{model:relay,role:'补光控制'}]),/普通 LED/);
const feeding=policy('自动喂食器','称重控制，定量出粮');
const dispense=['称重模块检测粮仓减重','继电器吸合后开始出粮，到达目标关闭闸门','显示余粮重量','按键调整投喂量'];
const mechanical=parts=>schemeResultIssues(candidate(['STM32F103C8T6','HX711模块','OLED','按键',...parts],dispense),feeding).join(' ');
assert.match(mechanical([relay]),/出粮需要/);
assert.match(mechanical(['直流电机驱动板']),/出粮需要/);
assert.doesNotMatch(mechanical(['SG90']),/出粮需要/);
assert.doesNotMatch(mechanical(['TB6612FNG 双路驱动板','130 型直流小电机']),/出粮需要/);
assert.doesNotMatch(schemeResultIssues(candidate([relay],dispense),policy('自动喂食器','用继电器模拟投喂')).join(' '),/出粮需要/);
const mosFan={model:mos,role:'风扇通断驱动'};
assert.ok(options(mixed).includes(mos));
assert.equal(problem(mixed,[white,'5 V 风扇',mosFan],['用GPIO控制白色LED，通过MOS管控制风扇']),'');
assert.match(problem(mixed,[white,'5 V 风扇',{model:mos,role:'照明灯驱动'}]),/独立驱动/);
const motor=policy('电机控制系统','MOS管控制电机，白色 LED 表示运行状态');
const motorParts=[partModel('P142'),{model:mos,role:'电机调速'},{model:white,role:'GPIO 控制并串联限流电阻'}];
for (const line of ['按键启动电机，MOS管导通且LED点亮','电机启动，MOS管导通同时白色 LED 亮起','MOS管驱动电机，LED指示运行','白色 LED 显示 MOS 管导通状态']) {
  assert.equal(problem(motor,motorParts,[line]),'',line);
}
assert.match(problem(motor,motorParts,['按键启动电机，通过 MOS 管控制白色 LED']),/独立驱动/);
const dual=policy('双门门禁','两个绿色 LED 分别指示两扇门的锁状态');
for(const suffix of [' 2只',' 2 个','2颗','×2',' x2','x2','（左）','（右）']) {
  const item=candidate([{model:'绿色 LED'+suffix,role:'开锁状态'}],['按键点亮对应绿色 LED 模拟开锁']);
  assert.deepEqual(prepareSchemeParts(item,dual),[]);
  assert.equal(item.devices[0].model,'绿色 LED'+suffix);
  assert.match(item.devices[0].role,/模拟.*GPIO.*限流电阻/);
  assert.deepEqual(demoIssues(item,dual),[]);
}
const twoLamps=candidate(['LED灯板×2'],['按键打开两块LED灯板']);
assert.deepEqual(prepareSchemeParts(twoLamps,lamp),[]);
assert.equal(twoLamps.devices[0].model,white+'×2');
assert.match(twoLamps.devices[0].role,/限流电阻/);
assert.deepEqual(demoIssues(twoLamps,lamp),[]);
assert.equal(policy('OLED温度监测').demo.lightDemo,false);
assert.ok(!options(policy('自行车智能尾灯')).includes(white));
const high=policy('调光','必须使用5 V 白光 LED 灯板');
assert.equal(high.demo.powered,true);
const actual=candidate([board]);
assert.deepEqual(prepareSchemeParts(actual,high),[]);
assert.deepEqual(actual.devices.map(d=>d.model),[board,mos]);
const noMos=policy('智能台灯','使用 5 V 白光 LED 灯板，不用 MOS 管，用继电器控制');
assert.doesNotMatch(options(noMos),/MOS/i);
assert.match(options(noMos),/继电器/);
assert.match(problem(noMos,[board,mos]),/不使用 MOS/);
assert.match(problem(noMos,[board,relay],['按键通过 MOSFET 控制灯板']),/不使用 MOS/);
const noRelay=policy('门禁状态演示','不使用继电器，用 LED 演示锁状态');
assert.doesNotMatch(options(noRelay),/继电器/);
assert.match(problem(noRelay,[{model:relay,role:'模拟开锁和上锁'}]),/不使用继电器/);
assert.match(problem(noRelay,['红色 LED'],['通过继电器模拟开锁']),/不使用继电器/);
assert.equal(problem(noRelay,['红色 LED'],['红灯模拟上锁，不使用继电器']),'');
assert.equal(policy('继电器控制台灯','不用继电器，改用白色 LED').demo.noRelay,true);
assert.equal(policy('台灯','继电器改用 MOS 管').demo.noRelay,true);
assert.equal(policy('门禁状态演示','不用继电器，改用继电器模拟开锁').demo.lockMode,'relay');
assert.match(problem(high,[board],['GPIO直接驱动灯板']),/不能直接供电/);
assert.match(options(policy('彩色灯带','使用 WS2812B 灯带')),/WS2812B/);
assert.ok(!problem(policy('水泵控制'),[relay,'5 V 直流水泵'],['继电器控制水泵，红色LED表示启动']));
const lampNotes=JSON.parse(buildSchemeMessages({title:'台灯',policy:lamp})[1].content).demoNotes;
assert.match(lampNotes.join(' '),/GPIO.*限流电阻/);

const state=policy('宿舍门禁','刷卡和蓝牙开门');
assert.ok(state.demo.ledOnly);
assert.doesNotMatch(options(state),/继电器|12 V .*适配器|电磁柜锁|舵机|SG90/);
const lights=['红色 LED','绿色 LED'];
assert.equal(problem(state,lights,['绿色LED表示开锁，到时红灯亮表示上锁']),'');
assert.match(problem(state,[lock,supply,relay]),/删除实物/);
assert.match(problem(state,[...lights,relay],['绿灯表示开锁']),/一组输出/);
const pulse=policy('手动电磁柜锁演示装置','使用12V电磁柜锁，3.3V继电器控制，按键申请开锁，短时通电脉冲后自动断电。');
assert.ok(pulse.demo.relayOnly);
assert.ok(pulse.demo.pulseLock);
assert.doesNotMatch(options(pulse),/12 V .*适配器|电磁柜锁|MOS|红色 LED|绿色 LED/);
assert.ok(options(pulse).includes(relay));
const mock=candidate(['STM32F103C8T6','按键',relay],['按下按键，继电器吸合模拟开锁','定时结束释放继电器，模拟电磁锁断电上锁','按键保持按下时只触发一次，松开后恢复']);
assert.deepEqual(prepareSchemeParts(mock,pulse),[]);
assert.deepEqual(schemeResultIssues(mock,pulse),[]);
assert.match(problem(pulse,[relay],['短按按键提前结束开锁','开锁计时期间再次按键忽略，继电器模拟上锁']),/不能同时/);
const physical=policy('电子门禁','必须接入真实 12 V 电磁锁，禁止模拟');
assert.equal(physical.demo.lockMode,'physical');
const hardware=candidate([relay,lock]);
prepareSchemeParts(hardware,physical);
assert.ok(hardware.devices.some(d=>d.model===supply));
assert.deepEqual(demoIssues(hardware,physical),[]);
assert.ok(!options(policy('密码锁','舵机模拟锁舌')).includes(lock));
assert.equal(policy('密码锁','舵机模拟锁舌').demo.lockMode,'servo');

const monitor=policy('智能盆栽监测系统','显示干湿程度，过干时提示');
assert.doesNotMatch(options(monitor),/浇水|水泵|水阀/);
assert.match(problem(monitor,['5 V 直流水泵']),/监测和提示/);
assert.equal(problem(monitor,[],['显示相对湿度，不需要浇水']),'');
assert.ok(options(policy('智能浇花','水泵自动浇水')).includes('5 V 直流水泵'));
const view=policy('智能鱼缸','定时投食，通过 WiFi 在局域网查看。','ESP32');
assert.equal(view.demo.viewOnly,true);
assert.equal(problem(view,[],['通过浏览器查看，页面仅显示数据不下发控制指令','本地按键控制投喂']),'');
assert.match(problem(view,[],['局域网网页下发投食指令']),/查看/);
assert.equal(policy('鱼缸','手机查看水温并远程控制投食').demo.viewOnly,false);
console.log('Verified IO indicators, separate loads, real and simulated locks, monitoring and local display.');

for (const request of ['低于40%开泵，达到40%停泵','土壤湿度低于下限启泵，达到上限关泵','湿度控制泵启停']) {
 const green=policy('温室监测与联动',request);
 assert.equal(green.demo.monitorOnly,false,request);
 assert.ok(options(green).includes('5 V 直流水泵'),request);
 assert.ok(schemeResultIssues({devices:[{model:'加湿雾化片'}],functions:[request]},green).some(x=>x.includes('开泵和停泵')),request);
}
assert.equal(policy('土壤湿度监测','只要监测提醒，不开泵').demo.monitorOnly,true);
