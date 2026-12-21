// Run with Node and Playwright (NODE_PATH or PLAYWRIGHT_MODULE). Only the local mock server is used.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const JSZip = require('../vendor/jszip.min.js');

const port = Number(process.env.WPS_TEST_PORT || 8784);
const origin = 'http://127.0.0.1:' + port;
const endpoint = 'https://mock-api.example/v1/chat/completions';
const school = '排版回归测试学校';
const header = '排版样例 & 电气学院';

// Exercise figure, table and in-text references in two chapters, in both numbering modes.
function chapterText({ chapter }) {
  const id = String(chapter.id);
  const paragraphs = chapter.requiredSections.map((section, index) => {
    const body = ('本节按第' + id + '章第' + (index + 1) + '节的设计要求分析温湿度采集、显示更新、报警阈值和控制器各引脚的工作过程。').repeat(10);
    return section + '\n\n' + body;
  });
  if (id === '2' || id === '3') {
    const no = id + '-1';
    paragraphs.splice(1, 0, '输入连接如图' + no + '所示。\n\n图' + no + ' 温湿度采集接口示意图');
    paragraphs.push('对应关系见表' + no + '。\n\n表' + no + ' 接口分配表\n\n| 器件 | 信号 |\n| --- | --- |\n| DHT11 | DATA |');
  }
  return paragraphs.join('\n\n');
}

async function installMock(page, audit) {
  await page.addInitScript(apiUrl => localStorage.setItem('mcu-paper-studio-v2.api-settings', JSON.stringify({
    provider: 'deepseek', apiUrl, apiKey: 'local-test-key', chatModel: 'deepseek-flash', reasoningModel: 'deepseek-flash',
  })), endpoint);
  await page.route('**/*', async route => {
    const req = route.request();
    if (new URL(req.url()).origin === origin && req.method() === 'GET') return route.continue();
    if (req.url() !== endpoint || req.method() !== 'POST') {
      if (req.method() === 'POST') audit.errors.push('Unexpected POST to ' + req.url());
      return route.abort();
    }
    const body = req.postDataJSON();
    audit.calls++;
    if ([school, header].some(text => req.postData().includes(text))) audit.errors.push('School layout leaked into a model request');
    const input = body.messages.filter(m => m.role === 'user').map(m => {
      try { return JSON.parse(m.content); } catch { return {}; }
    }).find(data => data?.chapter?.requiredSections && data.writingFocus);
    let content;
    if (input) {
      audit.chapters.push(String(input.chapter.id));
      // Leave a reliable opportunity to pause after the first chapter checkpoint.
      if (audit.chapters.length === 2) await new Promise(resolve => setTimeout(resolve, 650));
      content = chapterText(input);
    } else {
      const result = await page.request.post(origin + '/mock/chat', { data: body });
      content = (await result.json()).choices[0].message.content;
    }
    if (!body.stream) return route.fulfill({ json: { choices: [{ message: { content } }] } });
    const chunk = JSON.stringify({ choices: [{ delta: { content }, finish_reason: 'stop' }] });
    return route.fulfill({ contentType: 'text/event-stream', body: 'data: ' + chunk + '\n\ndata: [DONE]\n\n' });
  });
}

async function stored(page, id) {
  await page.waitForFunction(() => document.querySelector('#project-save-status')?.dataset.state === 'saved');
  return page.evaluate(async key => {
    const db = await import('./storage.js');
    return db.getProject(key || db.getActiveProjectId());
  }, id);
}

function manuscript({ factRevision, paper }) {
  const { chapters, generation, outline, outlinePlanning, outlineConfirmedAt, abstractCn, abstractEn, artifacts, titleEn, keywords, acknowledgment } = paper;
  const { status, percent, completedChapterIds, inputRevision, completedAt, startedAt } = generation;
  return { factRevision, status, percent, completedChapterIds, inputRevision, completedAt, startedAt,
    chapters, outline, outlinePlanning, outlineConfirmedAt, abstractCn, abstractEn, artifacts, titleEn, keywords, acknowledgment };
}

async function checkStep(page, step) {
  await page.locator('[data-paper-panel="' + step + '"].is-active').waitFor();
  const nav = page.locator('#paper-step-nav [data-paper-step]');
  assert.deepEqual(await nav.evaluateAll(nodes => nodes.map(n => n.dataset.paperStep)),
    ['materials', 'pins', 'layout', 'generate']);
  assert.equal(await page.locator('#paper-step-nav .is-active').getAttribute('data-paper-step'), step);
  assert.equal(await page.locator('[data-paper-panel]:visible').count(), 1);
  if (step === 'layout') {
    await page.locator('[data-paper-panel="layout"] #paper-layout #ml-schools').waitFor();
    assert.ok(await page.locator('#btn-start-generation').isHidden());
  } else if (step === 'generate') {
    await page.locator('[data-paper-panel="generate"] #layout-summary').waitFor();
    assert.ok(await page.locator('#paper-layout').isHidden());
  }
  const project = await stored(page);
  assert.equal(project.paper.step, step);
  return project;
}

async function goToGeneration(page) {
  await page.locator('#btn-layout-next').click();
  return checkStep(page, 'generate');
}

async function editLayout(page) {
  await page.locator('#btn-edit-layout').click();
  return checkStep(page, 'layout');
}

async function setEditorOpen(page, open) {
  const toggle = page.locator('#ml-apply');
  if (await toggle.getAttribute('aria-expanded') !== String(open)) await toggle.click();
  await page.locator('#ml-editor').waitFor({ state: open ? 'visible' : 'hidden' });
}

async function createProject(page, title) {
  await page.locator('#btn-new-project').click();
  await page.locator('#new-project-form button[type="submit"]').click();
  await page.locator('#paper-title-input').fill(title);
  await page.locator('#paper-target-chars').fill('6000');
  if (!await page.locator('#paper-advanced-section').evaluate(node => node.open)) {
    await page.locator('#paper-advanced-section > summary').click();
  }
  await page.locator('#paper-use-references').uncheck();
  await page.locator('#paper-materials-form button[type="submit"]').click();
  await checkStep(page, 'pins');
  await page.locator('#btn-confirm-pins').click();
  const project = await checkStep(page, 'layout');
  assert.equal(new URL(page.url()).hash, '#paper');
  assert.equal(await page.locator('#ml-schools').inputValue(), 'base');
  assert.match(await page.locator('#ml-summary').innerText(), /小四/);
  return project.id;
}

async function switchTo(page, id, step) {
  await page.locator('#active-project-select').selectOption(id);
  await page.waitForFunction(async key => (await import('./storage.js')).getActiveProjectId() === key, id);
  const project = await checkStep(page, step);
  assert.equal(project.id, id);
  return project;
}

async function verifyDocx(page, download, { pt, levels, continuous }) {
  assert.match(download.suggestedFilename(), /\.docx$/);
  const zip = await JSZip.loadAsync(await fs.readFile(await download.path()));
  const files = {};
  for (const entry of zip.file(/^word\/(?:styles|document|settings|header\d+|footer\d+)\.xml$/)) {
    files[entry.name] = await entry.async('string');
  }
  // Read the actual package using the browser's XML parser, including escaped field instructions.
  const info = await page.evaluate(files => {
    const xml = Object.fromEntries(Object.entries(files).map(([name, text]) => {
      const doc = new DOMParser().parseFromString(text, 'application/xml');
      if (doc.querySelector('parsererror')) throw new Error('Invalid XML in ' + name);
      return [name, doc];
    }));
    const nodes = (root, tag) => [...root.getElementsByTagName('w:' + tag)];
    const attr = (node, key = 'val') => node?.getAttribute('w:' + key);
    const doc = xml['word/document.xml'];
    const styles = nodes(xml['word/styles.xml'], 'style');
    const style = id => styles.find(node => attr(node, 'styleId') === id);
    const colors = Object.values(xml).flatMap(file => nodes(file, 'color'));
    const fields = [
      ...nodes(doc, 'instrText').map(n => n.textContent.trim()),
      ...nodes(doc, 'fldSimple').map(n => attr(n, 'instr').trim()),
    ];
    const captions = nodes(doc, 'p').filter(p => nodes(p, 'fldSimple').some(n => /^\s*SEQ\s+[图表]/.test(attr(n, 'instr'))));
    return {
      black: colors.length > 0 && colors.every(c => attr(c) === '000000' && !attr(c, 'themeColor')),
      font: attr(nodes(style('1'), 'rFonts')[0], 'eastAsia'),
      size: Number(attr(nodes(style('1'), 'sz')[0])) / 2,
      toc: fields.find(field => /^TOC\b/.test(field)),
      pages: fields.filter(field => /^PAGEREF\b/.test(field)).length,
      sequences: fields.filter(field => /^SEQ\s+[图表]/.test(field)),
      captions: captions.map(p => p.textContent.trim()),
      headingStyles: ['2', '3', '4'].every(id => style(id) && nodes(doc, 'pStyle').some(n => attr(n) === id)),
      update: attr(nodes(xml['word/settings.xml'], 'updateFields')[0]),
      headers: Object.entries(xml).filter(([name]) => name.includes('/header')).map(([, h]) => h.documentElement.textContent),
    };
  }, files);
  assert.ok(info.black, 'Text styles and explicit text colors must all be black');
  assert.equal(info.font, '仿宋');
  assert.equal(info.size, pt);
  assert.ok(info.headingStyles, 'All three WPS heading styles must be applied to paragraphs');
  assert.ok(info.headers.includes(header), 'Missing or incorrectly escaped header');
  // An empty OOXML OnOffElement means enabled. A missing node yields undefined.
  assert.ok([null, '1', 'true', 'on'].includes(info.update), 'Update fields on open');
  assert.ok(info.toc?.includes('\\o "1-' + levels + '"'), 'Unexpected TOC instruction ' + info.toc);
  assert.ok(info.pages >= 6, 'Expected linked TOC page numbers');
  for (const kind of ['图', '表']) {
    const fields = info.sequences.filter(code => code.includes(kind));
    assert.ok(fields.length >= 2, 'Missing SEQ ' + kind);
    for (const code of fields) assert.equal(/\\s\s+1\b/.test(code), !continuous, code);
    for (const prefix of continuous ? [' 1', ' 2'] : ['2-1', '3-1']) {
      assert.ok(info.captions.some(text => text.startsWith(kind + prefix + ' ')), info.captions.join(' / '));
    }
  }
}

async function run(page) {
  const audit = { errors: [], calls: 0, chapters: [] };
  page.on('pageerror', e => audit.errors.push(e.message));
  await installMock(page, audit);
  page.setDefaultTimeout(15000);
  await page.goto(origin + '/studio-v2/#projects');
  const first = await createProject(page, '基于STM32的环境监测系统');
  const beforeFormat = audit.calls;
  const pick = (key, value) => page.locator('#ml-edit select[data-prop="' + key + '"]').selectOption(value);
  const schools = page.locator('#ml-schools');
  const pageSettings = () => page.locator('#ml-nav').getByRole('button', { name: '页面设置' }).click();
  await setEditorOpen(page, true);
  await pick('cn', '仿宋');
  await pick('pt', '9');
  await pageSettings();
  await page.locator('#ml-style').selectOption('header');
  await page.locator('#ml-edit [data-prop="text"]').fill(header);
  await page.locator('#ml-style').selectOption('num');
  await pick('levels', '2');
  await page.locator('#ml-new').click();
  await page.locator('#ml-name').fill(school);
  await page.locator('#ml-name').press('Enter');
  const template = await schools.inputValue();
  assert.match(template, /^u/);
  await setEditorOpen(page, false);
  const snapshot = (await stored(page)).paper.layout;
  assert.equal(snapshot.id, template);
  assert.equal(snapshot.styles.body.pt, 9);
  assert.ok(Object.keys(snapshot.styles).length >= 27);

  await page.reload();
  await checkStep(page, 'layout');
  assert.equal(await schools.inputValue(), template);
  assert.deepEqual((await stored(page)).paper.layout, snapshot);
  await goToGeneration(page);
  assert.ok((await page.locator('#layout-summary').innerText()).includes(school));
  await page.reload();
  const beforeStart = await checkStep(page, 'generate');
  assert.deepEqual(beforeStart.paper.layout, snapshot);
  assert.equal(audit.calls, beforeFormat, 'Formatting should never start a writing request');
  await page.locator('#btn-start-generation').click();
  await page.waitForFunction(() => document.querySelector('#chapter-list .chapter-row.is-complete')
    || !document.querySelector('#btn-start-generation').disabled, null, { timeout: 30000 });
  if (!await page.locator('#chapter-list .chapter-row.is-complete').count()) {
    assert.fail(JSON.stringify({ audit, message: await page.locator('#generation-message').innerText(), generation: (await stored(page)).paper.generation }));
  }
  await page.locator('#btn-pause-generation').click();
  await page.locator('#btn-start-generation:enabled').waitFor();
  const paused = manuscript(await stored(page));
  assert.equal(paused.status, 'paused');
  assert.ok(Object.keys(paused.chapters).length > 0);
  const pausedCalls = audit.calls;
  await editLayout(page);
  await schools.selectOption('base');
  assert.deepEqual(manuscript(await stored(page)), paused, 'Switching layout reset a paused manuscript');
  await schools.selectOption(template);
  // Going back through the unchanged pins must not invalidate the saved outline.
  await page.locator('#paper-step-nav [data-paper-step="pins"]').click();
  await checkStep(page, 'pins');
  await page.locator('#btn-confirm-pins').click();
  await checkStep(page, 'layout');
  assert.equal(await schools.inputValue(), template);
  assert.deepEqual(manuscript(await goToGeneration(page)), paused);
  assert.equal(audit.calls, pausedCalls, 'Changing steps made a request while paused');

  const [automatic] = await Promise.all([
    page.waitForEvent('download', { timeout: 120000 }),
    page.locator('#btn-start-generation').click(),
  ]);
  const completed = manuscript(await stored(page));
  assert.equal(completed.status, 'completed');
  assert.equal(completed.percent, 100);
  assert.equal(Object.keys(completed.chapters).length, 6);
  assert.equal(audit.chapters.filter(id => id === '2').length, 1, 'Resume repeated a saved chapter');
  await verifyDocx(page, automatic, { pt: 9, levels: 2, continuous: false });

  await page.locator('[data-route="projects"]').first().click();
  const second = await createProject(page, '基于单片机的智能温湿度报警系统');
  assert.notEqual(first, second);
  await schools.selectOption(template);
  assert.deepEqual((await stored(page)).paper.layout, snapshot);
  const calls = audit.calls;
  await setEditorOpen(page, true);
  await pick('pt', '14');
  await page.locator('#ml-manage').click();
  await page.locator('#ml-dialog [data-action="confirm"]').click();
  await page.locator('#ml-dialog [data-action="update"]').click();
  const restored = await switchTo(page, first, 'generate');
  assert.deepEqual(restored.paper.layout, snapshot, 'Updating a template changed another project');
  assert.deepEqual(manuscript(restored), completed);
  await editLayout(page);
  assert.match(await page.locator('#ml-summary').innerText(), /小五/);

  await setEditorOpen(page, true);
  await pick('pt', '10.5');
  await pageSettings();
  await page.locator('#ml-style').selectOption('num');
  await pick('label', ' 1');
  await pick('levels', '3');
  await setEditorOpen(page, false);
  assert.deepEqual(manuscript(await stored(page)), completed, 'Layout edits invalidated the saved manuscript');
  await page.reload();
  const reloaded = await checkStep(page, 'layout');
  assert.equal(reloaded.paper.layout.styles.num.label, ' 1');
  await goToGeneration(page);
  const [manual] = await Promise.all([page.waitForEvent('download'), page.locator('#btn-download-draft').click()]);
  await verifyDocx(page, manual, { pt: 10.5, levels: 3, continuous: true });
  assert.deepEqual(manuscript(await stored(page)), completed);
  const secondRestored = await switchTo(page, second, 'layout');
  assert.equal(secondRestored.paper.layout.styles.body.pt, 14);
  assert.equal(await schools.inputValue(), template);
  const firstRestored = await switchTo(page, first, 'generate');
  assert.deepEqual(firstRestored.paper.layout, reloaded.paper.layout);
  assert.deepEqual(manuscript(firstRestored), completed);
  assert.equal(audit.calls, calls, 'Layout editing or re-download made a new model request');
  assert.deepEqual(audit.errors, []);
  console.log('Passed WPS layout, template snapshots, pause/resume, project isolation and both DOCX downloads.');
}

(async () => {
  const server = spawn(process.execPath, [path.join(__dirname, 'mock-server.mjs'), String(port)], {
    windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'],
  });
  let browser;
  try {
    const [line] = await Promise.race([once(server.stdout, 'data'), once(server, 'exit')]);
    assert.match(String(line), /mock server ready/);
    browser = await chromium.launch({ channel: process.env.WPS_TEST_BROWSER || 'msedge', headless: true });
    await run(await browser.newPage({ viewport: { width: 1360, height: 980 }, reducedMotion: 'reduce', serviceWorkers: 'block' }));
  } finally {
    server.kill();
    await browser?.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
