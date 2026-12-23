import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import * as Prompts from '../prompts.js';
import { mergeFinalQualityIssues } from '../paper-quality.js';

const source = await readFile(new URL('../app.js', import.meta.url), 'utf8');
function extract(name) {
  const start = source.search(new RegExp('(?:async )?function ' + name + '\\('));
  assert.ok(start >= 0, name);
  const next = source.slice(start + 1).search(/\n(?:async )?function /);
  assert.ok(next >= 0, name);
  return source.slice(start, start + 1 + next);
}
const valid = {
  titleEn: 'Greenhouse monitoring',
  abstractCn: ['系统采集温湿度并根据环境状态更新显示。', '验证时对照输入与显示内容判断状态是否一致。']
    .map(line => line.repeat(8)).join('\n\n'),
  abstractEn: 'The system samples temperature and humidity. The display should match the sensor readings.',
  keywords: '温度；湿度；环境监测', keywordsEn: 'Temperature; Humidity; Environmental monitoring',
  acknowledgment: '感谢指导老师。',
};
const paper = { generation: {}, quality: {}, ...valid };
const replies = [];
const requests = [];
const sandbox = vm.createContext({
  project: { title: '温室监测', paper }, Rules: {}, mergeFinalQualityIssues,
  Prompts: { ...Prompts, buildExtrasMessages: () => [] },
  totalBodyChars: () => 12000, desiredBodyChars: () => 12000, activeChapterRecords: () => [],
  duplicateVisualIssues: () => [], artifactCitationLedgerIssues: () => [], findRoleChapter: () => undefined,
  authorNameReminder: () => '', styleWarnings: () => [],
  paperWritingMessages: value => value, saveGenerationCheckpoint: async () => {},
  callAi: async messages => {
    requests.push(messages);
    assert.ok(replies.length, 'Unexpected extra API call');
    return replies.shift();
  },
  parseAiJson: async value => value,
});
vm.runInContext(['unique', 'abstractPolicyIssues', 'frontMatterPolicyIssues', 'formatEnglishKeywords',
  'frontMatterSnapshot', 'generateExtras', 'localQualityIssues', 'uniqueQualityIssues', 'runLocalQuality',
  'repairFrontMatterIssues', 'autoRepairImportantQuality'].map(extract).join('\n'), sandbox);

assert.equal(sandbox.frontMatterPolicyIssues(valid).length, 0);
assert.equal(sandbox.localQualityIssues().length, 0);
assert.equal(sandbox.frontMatterPolicyIssues({
  ...valid, abstractEn: 'Abstract: ' + valid.abstractEn, acknowledgment: '致谢\n' + valid.acknowledgment,
}).length, 0);
for (const [field, placeholders, issue] of [
  ['titleEn', ['Title', '**English Title**', 'Paper Title: TBD'], /英文论文题目/],
  ['abstractEn', ['Abstract', 'Abstract: ...', 'English Abstract', '[TBD]', 'Abstract: 这里是中文'], /英文摘要/],
  ['acknowledgment', ['', '  ', undefined, '致 谢', '致谢（待补充）', 'N/A', 'Acknowledgements'], /致谢/],
  ['keywords', ['关键词1；关键词2；关键词3'], /关键词/],
  ['keywordsEn', ['Keyword 1; Keyword 2; Keyword 3'], /关键词/],
]) {
  for (const value of placeholders) {
    const issues = sandbox.frontMatterPolicyIssues({ ...valid, [field]: value });
    assert.equal(issues.length, 1, String(value));
    assert.match(issues[0], issue);
  }
}

// Both the first generation and the final quality pass should request one targeted repair.
const placeholders = { ...valid, titleEn: 'Title', abstractEn: 'Abstract', acknowledgment: '' };
replies.push(placeholders, valid);
await sandbox.generateExtras();
assert.equal(requests.length, 2);
assert.equal(JSON.parse(requests[1][1].content).title, '温室监测');
assert.equal(JSON.parse(requests[1][1].content).problems.length, 3);
assert.equal(sandbox.localQualityIssues().length, 0);
Object.assign(paper, placeholders);
const blockers = sandbox.localQualityIssues();
assert.equal(blockers.length, 3);
assert.ok(blockers.every(item => item.severity === 'blocking' && !item.chapterId));
replies.push(valid);
assert.equal(await sandbox.autoRepairImportantQuality(), true);
assert.equal(requests.length, 3);
assert.equal(JSON.parse(requests[2][1].content).problems.length, 3);
assert.equal(sandbox.localQualityIssues().length, 0);
assert.equal(paper.acknowledgment, valid.acknowledgment);
assert.equal(await sandbox.autoRepairImportantQuality(), false);

// A failed repair must not replace a real title with a placeholder or trigger repeated requests.
paper.acknowledgment = '';
replies.push({ ...valid, titleEn: 'Title' });
assert.equal(await sandbox.autoRepairImportantQuality(), false);
assert.equal(requests.length, 4);
assert.equal(paper.titleEn, valid.titleEn);
assert.match(sandbox.localQualityIssues()[0].message, /致谢/);
console.log('Front matter placeholder detection, generation and targeted repair checks passed.');
