import assert from 'node:assert/strict';
import {
  mergeFinalQualityIssues,
  isResolvedQualityConclusion,
  synchronizeArtifactPresentation,
  validateArtifactLedger,
} from '../paper-quality.js';

const artifacts = [
  { id: 'fig-2-1', type: 'system-framework', chapterId: '2', figureNumber: '2-1', title: '系统总体功能框架图' },
  { id: 'tab-2-1', type: 'comparison-table', chapterId: '2', tableNumber: '2-1', title: '主控选型对比' },
  { id: 'formula-4-1', type: 'formula', chapterId: '4', formulaNumber: '4-1', title: '温度偏差计算式' },
];

const goodChapters = {
  2: {
    id: '2',
    content: `2.1 系统总体方案

系统由采集、控制和输出三个层次构成，数据流向和执行关系如图2-1所示，主控依据传感信息协调显示与执行模块。

【非正文·Mermaid图：图2-1 系统总体功能框架图】

\`\`\`mermaid
flowchart LR
A[采集层] --> B[主控层]
B --> C[输出层]
\`\`\`

【非正文结束】

图2-1 系统总体功能框架图

在完成总体结构分析后，需要对候选主控的资源条件进行比较。各候选方案的关键差异如表2-1所示，最终选择能够满足接口数量和运算需求的主控。

表2-1 主控选型对比

| 型号 | 接口 | 结论 |
|---|---|---|
| STM32F103C8T6 | 充足 | 选用 |

表2-1中结果说明所选主控能够覆盖当前外设接口。`,
  },
  4: {
    id: '4',
    content: `4.1 控制算法

控制程序先计算温度测量值与设定值之间的偏差，具体关系如式（4-1）所示，该结果用于选择加热或通风分支。

e_T = T_s - T_m    （4-1）

式中，e_T为温度偏差，T_s为温度设定值，T_m为实时测量值。`,
  },
};

assert.deepEqual(validateArtifactLedger({ artifacts, chapters: goodChapters }), []);

const unsynchronized = `系统数据关系见图2-1中所示，另一处仍写成如图2-1所示。

【非正文·插图位置：系统总体功能框架图】

【非正文结束】`;
const synchronized = synchronizeArtifactPresentation(unsynchronized, [artifacts[0]]);
assert.equal((synchronized.match(/如图2-1所示/g) || []).length, 1);
assert.match(synchronized, /另一处仍写成见图2-1/);
assert.doesNotMatch(synchronized,/该图|该表/);
assert.match(synchronized, /【非正文·插图位置：图2-1 系统总体功能框架图】/);
assert.equal((synchronized.match(/^图2-1 系统总体功能框架图$/gm) || []).length, 1);
assert.equal(synchronizeArtifactPresentation(synchronized, [artifacts[0]]), synchronized, '同步操作必须可重复执行且不新增题注');

const brokenChapters = structuredClone(goodChapters);
brokenChapters[2].content = brokenChapters[2].content
  .replace('主控依据', '同时如图2-1所示，主控依据')
  .replace('如表2-1所示', '如表所示')
  .replace('\n图2-1 系统总体功能框架图\n', '\n图2-2 系统总体功能框架图\n');
const broken = validateArtifactLedger({ artifacts, chapters: brokenChapters });
assert.ok(broken.some(item => item.id.includes('reference-count-figure:2-1')), '重复首次引出必须被发现');
assert.ok(broken.some(item => item.id.includes('reference-unnumbered-2-table')), '不带编号的表引用必须被发现');
assert.ok(broken.some(item => item.id.includes('figure-caption-figure:2-1')), '错误图题编号必须被发现');

const unplannedChapters = structuredClone(goodChapters);
unplannedChapters[5] = {
  id: '5',
  content: `5.1 测试结果

测试时采用以下计算关系。

P = n / N × 100%    （5-1）

| 项目 | 结果 |
|---|---|
| 采集 | 通过 |`,
};
const unplanned = validateArtifactLedger({ artifacts, chapters: unplannedChapters });
assert.ok(unplanned.some(item => item.id.includes('formula-wrong-chapter-5')), '第五章公式必须被阻止');
assert.ok(unplanned.some(item => item.id.includes('unplanned-formula-5')), '未规划公式必须被发现');
assert.ok(unplanned.some(item => item.id.includes('table-without-caption-5')), '无表题数据表必须被发现');

const merged = mergeFinalQualityIssues(
  [{ chapterId: '2', severity: 'blocking', message: '最终仍存在的问题' }],
  [
    { chapterId: '2', severity: 'blocking', message: '修复前的问题', autoRepaired: true },
    { chapterId: '4', severity: 'warning', message: '等待最终复核', pendingFinalVerification: true },
    { chapterId: '5', severity: 'warning', message: '最终AI提醒' },
    { chapterId: '3', severity: 'blocking', message: 'DHT11 DATA引脚为PA0，此处描述与事实一致，无矛盾。' },
    { chapterId: '3', severity: 'warning', message: '接线描述正确，无需修改。' },
  ],
);
assert.deepEqual(merged.map(item => item.message), ['最终仍存在的问题', '修改后尚待最终复核：等待最终复核', '最终AI提醒']);
assert.equal(merged[1].severity, 'warning', '尚未复核的修改只能显示为提醒，不能冒充已经通过');
assert.deepEqual(mergeFinalQualityIssues(merged), merged, '重复展示不能重复添加待复核提示');
assert.deepEqual(mergeFinalQualityIssues([], [
  { message: '已修复', status: 'fixed' },
  { message: '已解决', resolved: true },
  { message: '问题仍存在', resolved: false },
]), [{ message: '问题仍存在', resolved: false }]);
assert.equal(isResolvedQualityConclusion('ESP-01S使用PA9和PA10，与确认信息一致，未发现矛盾。'), true);
assert.equal(isResolvedQualityConclusion('ESP-01S引脚与确认信息不一致，存在矛盾。'), false);
assert.equal(isResolvedQualityConclusion('DHT11接线描述正确，无需修改。但MQ-2供电描述缺少限制。'), false, '正确结论不能掩盖同条提醒中的真实问题');

// Exact numbers and device names: 2-1 must not include 2-10, LED must not include OLED.
const manyArtifacts = [];
const manyBlocks = [];
for (let i = 1; i <= 12; i++) {
  const title = i === 1 ? 'LED器件图' : i === 2 ? '0.96寸OLED器件图' : `器件${i}图`;
  manyArtifacts.push({ id: `f${i}`, type: 'device-image', chapterId: '2', figureNumber: `2-${i}`, title });
  manyArtifacts.push({ id: `t${i}`, type: 'comparison-table', chapterId: '2', tableNumber: `2-${i}`, title: `选型${i}` });
  manyBlocks.push(`相关器件如图2-${i}所示。\n\n【非正文·插图位置：图2-${i} ${title}】\n【非正文结束】\n\n图2-${i} ${title}\n\n候选器件如表2-${i}所示。\n\n表2-${i} 选型${i}\n\n| 型号 | 说明 |\n|---|---|\n| A | ${'较长的单元格用于验证表格位置计算'.repeat(i)} |\n| B | 短 |`);
}
const manyChapters = { 2: { id: '2', content: manyBlocks.join('\n\n') } };
assert.deepEqual(validateArtifactLedger({ artifacts: manyArtifacts, chapters: manyChapters }), [], '长短表格行、两位编号、相似器件名称均不得产生误报');
manyChapters[2].content += '\n\n重复引用如图2-1所示。';
assert.ok(validateArtifactLedger({ artifacts: manyArtifacts, chapters: manyChapters }).some(item => item.id === 'artifact-reference-count-figure:2-1'), '真正的重复引用仍需报告');

const explained = structuredClone(goodChapters);
explained[4].content += '\n\n式中，v为声速，常温下取v=340m/s；t为高电平持续时间。';
assert.deepEqual(validateArtifactLedger({ artifacts, chapters: explained }), [], '变量解释和带斜线单位不是未编号公式');
explained[4].content += '\n\nd = v * t / 2';
assert.ok(validateArtifactLedger({ artifacts, chapters: explained }).some(item => item.id.startsWith('artifact-formula-unnumbered')), '真实的未编号独立公式仍需报告');

console.log(JSON.stringify({ artifacts: artifacts.length, brokenIssues: broken.length, unplannedIssues: unplanned.length, status: 'ok' }));

const vague = goodChapters[2].content
  .replace('如图2-1所示','如下图所示')
  .replace('表2-1中结果','该表格中结果')
  .replace('A[采集层]', 'A[该图中的采集层]') + '\n\n由上表可知，所选主控能够满足要求。该图中信号分两路。此图表明主控负责调度。';
const fixed = synchronizeArtifactPresentation(vague,artifacts.slice(0,2));
assert.match(fixed,/表2-1中结果.*\n\n由表2-1可知.*图2-1中信号分两路。图2-1表明/);
assert.match(fixed,/A\[该图中的采集层\]/);
assert.equal(synchronizeArtifactPresentation(fixed,artifacts.slice(0,2)),fixed);
assert.deepEqual(validateArtifactLedger({artifacts:artifacts.slice(0,2),chapters:{2:{content:fixed}}}),[]);
const pair = manyArtifacts.filter(x=>x.type==='device-image');
const explicit='2.1 电源\n图2-1 电路一\n该图中包含开关。线路如下图所示。\n图2-10 电路二\n上图的输入端接电源。该表达式适用于该表面。流程图中仅标记支路。';
const out=synchronizeArtifactPresentation(explicit,pair);
assert.match(out,/图2-1中包含开关。线路如图2-10所示。[\s\S]*图2-10的输入端接电源。该表达式适用于该表面。流程图中仅标记支路。/);
const uncertain='2.1 系统\n图2-1和图2-10均显示模块。该图有两段。\n2.2 接口\n该图用于显示。表2-9中给出数据。';
assert.equal(synchronizeArtifactPresentation(uncertain,pair),uncertain);
const badRefs=validateArtifactLedger({artifacts:pair,chapters:{2:{content:uncertain}}});
assert.equal(badRefs.filter(x=>x.id.startsWith('artifact-reference-vague')).length,2);
assert.ok(badRefs.some(x=>x.id.includes('reference-unknown-table-2-9')));

const loopPlan=[{chapterId:'4',figureNumber:'4-1',type:'flowchart',title:'主程序流程图'}];
const loop='【非正文·Mermaid图：图4-1 主程序流程图】\n\x60\x60\x60mermaid\nflowchart TD\nA([开始]) --> B[初始化]\nB --> C[读取温度]\nC --> D{有效}\nD -- 是 --> E[刷新输出]\nD -- 否 --> E\nE --> C\n\x60\x60\x60\n【非正文结束】\n图4-1 主程序流程图';
const loopFixed=synchronizeArtifactPresentation(loop,loopPlan);
assert.ok(loopFixed.includes('E --> CycleEnd([结束])\nCycleEnd --> C'));
assert.equal(synchronizeArtifactPresentation(loopFixed,loopPlan),loopFixed);
const detached=loop.replace('E --> C','E --> C\nC --> I([结束])');
const endFixed=synchronizeArtifactPresentation(detached,loopPlan);
assert.ok(endFixed.includes('E --> I([结束])\nI --> C'));
assert.ok(!endFixed.includes('C --> I([结束])'));
assert.equal(synchronizeArtifactPresentation(endFixed,loopPlan),endFixed);
assert.ok(!synchronizeArtifactPresentation(loop.replace('E --> C','E -- 否 --> C'),loopPlan).includes('CycleEnd'));
