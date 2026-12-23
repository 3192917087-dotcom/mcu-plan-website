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
  project: { title: '温室监测', paper }, Rules: {}, AI_SCHEMAS:{condense:{}}, mergeFinalQualityIssues,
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
  'repairFrontMatterIssues', 'needsTargetedRepair', 'autoRepairImportantQuality'].map(extract).join('\n'), sandbox);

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
// Formally valid abstracts can still disagree with the body. Recheck such
// changes before clearing an AI finding and never accept missing keywords.
Object.assign(paper,valid);
const mismatch={id:'audit1',chapterId:'',source:'ai',severity:'warning',message:'英文摘要声称解决供电中断，与外部电源设计不符'};
assert.equal(sandbox.needsTargetedRepair(mismatch),true);
assert.equal(sandbox.needsTargetedRepair({...mismatch,message:'摘要末段建议短一点'}),false);
paper.quality.aiIssues=[mismatch];
replies.push({...valid,keywordsEn:''});
assert.equal(await sandbox.autoRepairImportantQuality(),false);
assert.equal(paper.keywordsEn,valid.keywordsEn);
const revised={...valid,abstractEn:valid.abstractEn+' Local monitoring requires an external power supply.'};
replies.push(revised);
assert.equal(await sandbox.autoRepairImportantQuality(),true);
assert.equal(paper.abstractEn,revised.abstractEn);
assert.equal(mismatch.pendingFinalVerification,true);
assert.equal(await sandbox.autoRepairImportantQuality(),false);
assert.equal(replies.length,0);
// If the English paragraph alone is too long, do not rewrite the accepted Chinese.
const verbose={...valid,abstractEn:'The timer updates the counter once per sample. '.repeat(38)};
Object.assign(paper,verbose);
paper.quality.aiIssues=[];
assert.ok(sandbox.localQualityIssues().some(i=>/英文摘要篇幅/.test(i.message)));
const compact=[{id:'P1',condensed:valid.abstractEn.repeat(5)},{id:'P2',condensed:valid.abstractEn.repeat(6)}];
const job=Prompts.englishAbstractJob(verbose,sandbox.frontMatterPolicyIssues(verbose));
assert.equal(Prompts.assembleEnglishAbstract(job,{summaries:[compact[0],compact[0]]}),'');
assert.equal(Prompts.assembleEnglishAbstract(job,{summaries:[compact[1]]}),'');
assert.equal(Prompts.assembleEnglishAbstract(job,{summaries:[compact[0],{id:'P2',condensed:'此处需要添加译文。'}]}),'');
replies.push({summaries:compact.slice().reverse(),abstractCn:'压缩请求不允许替换合格的中文。',acknowledgment:'匿名致谢另行处理。'});
assert.equal(await sandbox.autoRepairImportantQuality(),true);
assert.equal(paper.abstractCn,valid.abstractCn);
assert.equal(paper.acknowledgment,valid.acknowledgment);
assert.equal(paper.abstractEn,compact.map(t=>t.condensed).join('\n\n'));
assert.equal(JSON.parse(requests.at(-1)[1].content).paragraphs.length,2);
assert.deepEqual([...sandbox.localQualityIssues()],[]);
const edited={...verbose,abstractCn:'用户修改后确认或取消设置。按消音键静音。\n异常全部恢复后解除报警，热点断开时仍可独立运行。',
  abstractEn:'Edits require confirmation. Cancel to discard. Muting affects the speaker.\nAn alarm clears on recovery. Operation continues offline.'};
const protectedJob=Prompts.englishAbstractJob(edited,['英文摘要篇幅或单句过长']);
assert.ok(protectedJob.required.length>=5);
assert.equal(Prompts.assembleEnglishAbstract(protectedJob,{summaries:compact}),'');
assert.ok(!JSON.stringify(Prompts.englishAbstractJob({...verbose,abstractCn:'断开电源，继电器释放。\n第二段内容。'},['英文摘要篇幅或单句过长']).messages)
  .includes('operation after disconnection'));
console.log('Front matter placeholder detection, generation and targeted repair checks passed.');
