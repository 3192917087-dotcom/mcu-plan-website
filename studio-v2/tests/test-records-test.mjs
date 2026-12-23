import assert from 'node:assert/strict';
import { buildProjectOutline, hasTestRecords, recordConflict } from '../prompts.js';

const plans = [
  '', '   ', '暂无', '不填', '无实测，按要求写', '测试记录：未提供', '暂无相关测试数据',
  '没有做测试', '没做测试', '没有做过测试', '暂时没做过实验', '还未进行过功能测试',
  '实物完成了，还没测', '只做个功能展示，没有测数据', '没有测试记录，按功能写',
  '没有实际的测试数据', '暂时没有真实数据', '数据没有提供', '未填', '仅做功能展示',
  '以下是测试方案：高温开风扇', '实验计划：按键无响应', '测试结果暂缺',
  '老师要求写温度超上限开风扇，下限关风扇', '请生成温室功能测试',
  '测试方案：升高温度触发风扇，恢复温度关闭风扇', '测试计划：通电后检查显示',
  '测试条件：室温 26℃，电源 5V', '测试要求应包含断网恢复', '预期响应为超过阈值开灯',
  '预计温度为 31℃', '根据功能写', '模拟测试数据，仅供参考',
];
const observations = [
  '31℃时观察到风扇未启动', '实测 31.2℃', '25.6℃', '按下按键后灯亮', '显示正常',
  '风扇没转', '测试未通过', '未通过测试', '无响应', '传感器无数据', '风扇没有启动',
  '实际响应：继电器未吸合', '现场记录：没有报警', '读数未达到预期',
  '测试条件：室温25℃，实际响应：屏幕未亮', '计划测试过温报警，31℃时观察到风扇未启动',
  '测试条件：温度31℃；风扇未启动', '预期风扇启动，实际未启动',
  '31℃风扇未启动，水泵尚未测试', '风扇测试未通过，水泵尚未测试',
  '没有测湿度，温度实测为30℃', '未做实验，但现场记录：通电后主控反复重启',
  '预期温度 30℃\n实际测得 32.5℃', '没有测试数据，实际观察到蜂鸣器未响',
];
for (const text of plans) assert.equal(hasTestRecords(text),false,text);
for (const text of observations) assert.equal(hasTestRecords(text),true,text);

// The same decision is used when planning the test chapter and checking
// whether a results section is justified.
for(const [testInfo,expected] of [
  ['实物完成了，还没测',false],
  ['测试方案：升高温度触发风扇',false],
  ['31℃时观察到风扇未启动',true],
]){
  const chapter=buildProjectOutline({materials:{testInfo}})[4];
  assert.equal(chapter.sections.some(s=>s.endsWith('测试结果分析')),expected,testInfo);
}
console.log('Verified planned tests, unavailable data, observations and partial or failed tests.');

const failed='现场记录：手动模式，OLED从2档变为3档，LED未点亮，测试未通过。';
assert.ok(recordConflict(failed,'本次各项功能均已通过测试。'));
assert.ok(recordConflict(failed,'All tests passed.'));
assert.ok(recordConflict(failed,'灯随档位变化而点亮。',true));
assert.equal(recordConflict(failed,'调高档位后LED仍未点亮。',true),'');
assert.equal(recordConflict('现场记录：断网后远程连接失败，本地控制继续工作。','断网后网络连接中断，本地控制继续运行。',true),'');
