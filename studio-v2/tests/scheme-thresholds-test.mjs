import assert from 'node:assert/strict';
import {normalizeThresholds,thresholdIssues} from '../scheme-thresholds.js';
import {buildSchemePolicy,prepareSchemeParts,schemeResultIssues} from '../scheme-policy.js';

const original='自动模式下，空气温度高于上限启动风扇、降到上限以下停止；土壤湿度低于下限启动水泵、达到下限以上停止，两限之间保持原状态';
const corrected='自动模式下，空气温度高于上限启动风扇、回落至上限或以下停止；土壤湿度低于下限启动水泵、回升至下限或以上停止';
const alarm='空气温湿度或土壤湿度越过设定上下限时，蜂鸣器鸣响且红色 LED 点亮；参数回到限值内自动解除，异常期间短按确认键仅消音，红灯保持到恢复';
const result={devices:[],functions:[original,alarm]};
const policy=buildSchemePolicy({title:'温室环境监控系统',requirements:'温度调风、土壤湿度控制水泵，超限使用声光报警'});
assert.match(thresholdIssues([original]).join(''),/分别写启动/);
prepareSchemeParts(result,policy);
assert.equal(result.functions[0],corrected);
assert.match(result.functions[1],/所有异常参数均恢复正常后自动解除/);
assert.match(result.functions[1],/确认键仅消音/);
const clean=structuredClone(result.functions);
prepareSchemeParts(result,policy);
assert.deepEqual(result.functions,clean);
assert.deepEqual(thresholdIssues(clean),[]);
const untouched=[
 '自动模式下，土壤湿度低于45%时启动水泵，湿度达到60%时停止水泵，两限之间保持原状态',
 '温度高于上限启动风扇、低于下限停止；土壤湿度低于下限启动水泵、达到上限停止，处于两限之间保持原状态',
 '低于下限启动水泵，达到上限停止；湿度处于两限之间时保持原状态，手动模式下不自动启停',
 '温度高于32℃启动风扇，低于27℃停止风扇，两限之间保持原状态',
 '水箱低于下限补水，到达上限停泵，手动也不能突破上限',
 '低于下限调亮，高于上限调暗，处于两限之间保持当前亮度',
 '窗帘保持当前状态，到达对应端限位即停止',
 '温度或湿度高于对应上限或低于对应下限时报警，全部回到上下限之间自动解除',
 '温度高于30℃启动风扇，湿度低于40%停止加湿器',
 '温度超过30℃开风扇，低于35℃启动加热器',
 '土壤湿度低于35%开泵，达到55%停止，阈值之间保持原状态',
 '温度低于5℃或高于32℃启动报警，返回正常区间解除',
 '水位低于下限报警，演示时调高下限至当前值以上触发',
 '温度超过上限报警，调低上限触发后再恢复',
 '气温高于30℃启动风扇，低于30℃停止风扇，恰好30℃时维持原状态',
 '温度高于上限或低于下限报警，任一参数恢复正常只清除对应提示',
];
for(const text of untouched) {
  const lines=[text];
  normalizeThresholds(lines);
  assert.deepEqual(lines,[text],text);
  assert.deepEqual(thresholdIssues(lines),[],text);
}
for(const text of [
 '温度高于上限开启风扇，低于上限停止风扇，两限之间保持原状态',
 '水位低于设定阈值开泵，达到阈值停泵；两个阈值之间保持原状态',
 '温度高于30℃开风扇，降至30℃停风扇；土壤湿度低于40%开泵，达到40%停泵，处于两限之间保持原有状态',
]){
 const lines=[text];normalizeThresholds(lines);
 assert.doesNotMatch(lines[0],/之间保持/,text);
 assert.deepEqual(lines[0].match(/\d+/g),text.match(/\d+/g));
}
const explicit=[original];
for (const [base,suffix] of [
  ['自动模式下，空气温度超过温度上限时启动风扇，回落到该值或以下时停风扇','温度处在两限之间时保持原状态'],
  ['温度超过上限启动风扇，回落到该值或以下时关闭风扇','温度等于上限时保持原状态'],
  ['自动模式下，土壤湿度低于湿度下限时启动水泵，回升到该值或以上时停泵','湿度等于下限时保持原状态'],
  ['自动模式下空气温度超过设定上限时启动风扇，回落到该值或以下时停风扇','温度处于上限以下时保持原状态'],
  ['自动模式下土壤湿度低于设定下限时启动水泵，回升到该值或以上时停泵','湿度处于下限以上时保持原状态'],
]) {
  const lines=[base+'；'+suffix];
  assert.ok(thresholdIssues(lines).length);
  normalizeThresholds(lines,{explicitBoundary:true});
  assert.equal(lines[0],base+'；'+suffix);
  normalizeThresholds(lines);
  assert.equal(lines[0],base);
  assert.deepEqual(thresholdIssues(lines),[]);
}
const distinct=[
  '温度超过上限启动风扇，回落到该值或以下时关闭风扇；水位等于下限时保持原状态',
  '温度超过上限启动风扇，回落到该值或以下时关闭风扇；水位处于上限以下时保持原状态',
  '温度超过上限启动风扇，回落到下限或以下时关闭风扇；温度处于上限以下时保持原状态',
  '温度超过上限启动风扇，回落到该值或以下时关闭风扇；温度处于下限以上时保持原状态',
];
const preserved=[...distinct];
normalizeThresholds(distinct);
assert.deepEqual(distinct,preserved);
normalizeThresholds(explicit,{explicitBoundary:true});
assert.match(explicit[0],/降到上限以下停止/);
const requested=[original];
normalizeThresholds(requested,{explicitBand:true});
assert.equal(requested[0],original);
assert.ok(thresholdIssues(requested).length);
for(const [text,part] of [
 ['土壤湿度低于45%启动水泵，空气湿度达到60%停止水泵，两限之间保持原状态',/分别写启动/],
 ['温度超过30℃启动风扇，低于35℃停止风扇，中间保持原状态',/重叠/],
 ['土壤湿度小于等于35%开泵，大于等于35%停泵',/重叠/],
 ['温度高于下限启动风扇，低于上限停止风扇',/重叠/],
 ['温度或湿度任一超限时蜂鸣器报警，任一参数恢复正常即解除报警',/全部异常/],
 ['湿度低于下限报警，调低下限触发湿度报警。温度高于上限启动风扇',/演示方向/],
 ['湿度低于阈值报警，调低阈值触发湿度报警。温度高于上限启动风扇',/演示方向/],
 ['温度高于上限报警，调高上限触发温度报警',/演示方向/]
]){
 assert.match(thresholdIssues([text]).join(''),part,text);
 assert.ok(schemeResultIssues({devices:[],functions:[text]},policy).some(msg=>part.test(msg)),text);
}
console.log('Thresholds verified for independent channels, boundaries, hysteresis, shared alerts and alarm demos');
