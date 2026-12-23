import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const JSZip = require('../vendor/jszip.min.js');
globalThis.docx = require('../vendor/docx.umd.js');
require('../docx-export.js');
const { normalizeEnglishKeywords, normalizePayload, buildPaperDocx } = globalThis.PaperDocx;

const draft = {
  title: '温室监测系统', titleEn: 'Greenhouse monitor',
  abstractCn: '系统监测温室环境。', abstractEn: 'A sensor measures temperature and humidity.',
  keywords: '微控制器；环境监测；无线通信；酸碱度传感器',
  keywordsEn: 'microcontroller; environmental monitoring；WiFi; pH sensor',
  chapters: [{ id: '1', title: '绪论', content: '1.1 课题背景\n\n温室环境变化影响作物生长。' }],
};
const expected = 'Microcontroller; Environmental monitoring；WiFi; pH sensor';
assert.equal(normalizeEnglishKeywords(draft.keywordsEn), expected);
assert.equal(normalizeEnglishKeywords(expected), expected);
assert.equal(normalizeEnglishKeywords('  low-power design, control，humidity、"open loop"\nfeedback  '),
  'Low-power design, Control，Humidity、"Open loop"\nFeedback');
const names = 'STM32; iOS; microSD; nRF24L01; 5G; Wi-Fi; ESP8266; IoT';
assert.equal(normalizeEnglishKeywords(names), names);
assert.equal(normalizeEnglishKeywords(), '');

const layout = await readFile(new URL('../paper-layout.js', import.meta.url), 'utf8');
const sample = layout.match(/keywordBlock\('enk','([^']+)'\)/)?.[1];
assert.ok(sample);
assert.equal(sample, normalizeEnglishKeywords(sample));

// Exercise the same save and repair paths as the browser, without API calls.
const source = await readFile(new URL('../app.js', import.meta.url), 'utf8');
function extract(name) {
  const start = source.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name);
  return source.slice(source.lastIndexOf('\n', start) + 1, source.indexOf('\n}', start) + 2);
}
const paper = { generation: {}, quality: {} };
const sandbox = vm.createContext({
  project: { paper }, PaperDocx: globalThis.PaperDocx,
  Prompts: { buildExtrasMessages: () => [], abstractRepairGuide: '', canUseFrontMatterRevision: () => true },
  callAi: async () => draft, parseAiJson: async value => value, paperWritingMessages: value => value,
  saveGenerationCheckpoint: async () => {}, frontMatterPolicyIssues: () => [],
});
vm.runInContext(['formatEnglishKeywords', 'generateExtras', 'frontMatterSnapshot', 'repairFrontMatterIssues']
  .map(extract).join('\n'), sandbox);
await sandbox.generateExtras();
assert.equal(paper.keywordsEn, expected);
paper.keywordsEn = '';
assert.equal(await sandbox.repairFrontMatterIssues([]), true);
assert.equal(paper.keywordsEn, expected);
for (const field of ['titleEn', 'abstractEn', 'abstractCn', 'keywords']) assert.equal(paper[field], draft[field]);

// A saved draft may have lowercase keywords. Re-export it without rewriting the draft.
assert.equal(normalizePayload(draft).keywordsEn, expected);
for (const wps of [true, false]) {
  const blob = await buildPaperDocx({ ...draft, wps });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file('word/document.xml').async('string');
  for (const value of [expected, draft.abstractEn, draft.abstractCn, draft.keywords]) assert.ok(xml.includes(value), value);
  assert.ok(!xml.includes(draft.keywordsEn));
}
assert.ok(draft.keywordsEn.startsWith('microcontroller'));
console.log('English keyword generation, repair and DOCX export checks passed.');
