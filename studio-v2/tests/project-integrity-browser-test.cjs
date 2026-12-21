// Local Playwright regression. All POSTs are intercepted, including connection tests.
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const JSZip = require('../vendor/jszip.min.js');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const port = process.env.PROJECT_TEST_PORT || '8796';
const origin = 'http://127.0.0.1:' + port;
const errors = [];
const calls = [];
let rejectPro = false;
let rejectAnalysis = false;

async function saved(page) {
  await page.waitForFunction(() => document.getElementById('project-save-status').dataset.state === 'saved');
}
function stored(page,id) {
  return page.evaluate(async key => {
    const store = await import('./storage.js');
    return key ? store.getProject(key) : store.listProjects();
  },id);
}
async function newProject(page,name='') {
  await page.click('.nav-item[data-route=projects]');
  await page.click('#btn-new-project');
  await page.fill('#new-project-name',name);
  await page.click('#new-project-form button[type=submit]');
  await page.waitForSelector('#paper-title-input');
  await saved(page);
  return page.inputValue('#active-project-select');
}
async function open(context) {
  const page = await context.newPage();
  page.setDefaultTimeout(11500);
  page.on('pageerror',error => errors.push(error.message));
  page.on('dialog',dialog => dialog.accept());
  await page.goto(origin+'/studio-v2/#projects');
  await page.waitForFunction(() => document.getElementById('project-summary').textContent.includes('全部项目'));
  return page;
}
async function upload(page,source) {
  await page.setInputFiles('#project-import-file',{name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(source))});
}
async function restore(page,source) {
  const prior = await page.inputValue('#active-project-select');
  await upload(page,source);
  await page.waitForFunction(id=>document.getElementById('active-project-select').value!==id,prior);
  await saved(page);
  return page.inputValue('#active-project-select');
}
async function download(page,selector) {
  const [record]=await Promise.all([page.waitForEvent('download'),page.click(selector)]);
  return fs.readFile(await record.path());
}
async function text(page,selector) {
  const zip=await JSZip.loadAsync(await download(page,selector));
  return zip.file('word/document.xml').async('string');
}
const card=(id,action)=>'[data-project-id="'+id+'"] [data-project-action="'+action+'"]';
async function run(context) {
  await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===origin && req.method()==='GET')return route.continue();
    if(!['mock-api.example','api.deepseek.com'].includes(url.hostname)||req.method()!=='POST')return route.abort();
    const {model}=req.postDataJSON();
    calls.push(model);
    if(rejectAnalysis && model==='qa')return route.fulfill({status:403,json:{error:{message:'Analysis unavailable'}}});
    if(rejectPro && model==='deepseek-v4-pro')return route.fulfill({status:403,json:{error:{message:'No access'}}});
    const facts={controller:'STM32F103C8T6',devices:[{model:'STM32F103C8T6',role:'主控'},{model:'DHT11',role:'温湿度采集'}],
      functions:[{name:'采集温湿度'}],mappings:[{device:'DHT11',signal:'DATA',pin:'PA2'}]};
    const content=url.hostname==='mock-api.example' ? JSON.stringify(facts) : 'OK';
    return route.fulfill({json:{choices:[{message:{content},finish_reason:'stop'}]}});
  });
  await context.addInitScript(()=>localStorage.setItem('mcu-paper-studio-v2.api-settings',JSON.stringify({
    provider:'compatible',apiUrl:'https://mock-api.example/v1/chat/completions',apiKey:'local-test-only',chatModel:'qa',reasoningModel:'qa'})));
  const page=await open(context);
  const id=await newProject(page);
  const oldTitle='STM32环境监测系统';
  await page.locator('#paper-title-input').pressSequentially(oldTitle);
  await saved(page);
  const draft=await stored(page,id);
  assert.equal(draft.name,oldTitle);
  assert.equal(await page.textContent('#active-project-select option:checked'),oldTitle);
  await page.fill('#paper-title-input','');
  await saved(page);
  await page.reload();
  await page.waitForSelector('#paper-title-input');
  assert.equal((await stored(page,id)).title,'');
  assert.equal(await page.inputValue('#paper-title-input'),'');
  draft.scheme.title=oldTitle;
  draft.paper.step='generate';
  draft.paper.materials.useReferencesInPaper=false;
  draft.paper.materials.functionsText='采集温湿度';
  draft.paper.factSheet.analyzedAt=draft.paper.factSheet.confirmedAt=new Date().toISOString();
  draft.paper.outline=[{id:'1',title:'绪论',kind:'introduction',sections:[]}];
  draft.paper.generation.status='completed';
  const body='原稿记录温湿度传感器的连接方式。';
  draft.paper.chapters={'1':{id:'1',title:'绪论',kind:'introduction',status:'complete',content:'1.1 说明\n\n'+body,inputRevision:draft.factRevision}};
  const fid=await restore(page,draft);
  await page.click('.nav-item[data-route=scheme]');
  const newTitle='基于51的智能小车设计';
  await page.fill('#scheme-title-input',newTitle);
  await saved(page);
  await page.click('.nav-item[data-route=paper]');
  const revised=await stored(page,fid);
  assert.equal(revised.scheme.title,newTitle);
  assert.equal(revised.title,oldTitle);
  const original=await text(page,'#btn-download-draft');
  assert(original.includes(oldTitle)&&original.includes(body)&&!original.includes(newTitle));
  await page.click('.rail-step[data-paper-step=materials]');
  rejectAnalysis=true;
  await page.click('#paper-materials-form button[type=submit]');
  await page.waitForSelector('#hardware-analysis-status.is-error');
  assert.equal((await stored(page,fid)).paper.generation.status,'completed');
  assert((await text(page,'#btn-download-draft-top')).includes(body));
  rejectAnalysis=false;
  await page.click('#paper-materials-form button[type=submit]');
  await page.waitForSelector('#btn-confirm-pins');
  await saved(page);
  const {paper}=await stored(page,fid);
  assert.equal(paper.outline.length,1);
  assert.equal(paper.chapters['1'].status,'stale');
  assert.equal(paper.generation.status,'stale');
  assert.equal(paper.previousDraft.title,oldTitle);
  assert(!paper.previousDraft.paper.materials.codeFiles);
  await page.reload();
  await page.waitForSelector('#btn-confirm-pins');
  assert((await text(page,'#btn-download-draft-top')).includes(body));
  await page.click('.rail-step[data-paper-step=materials]');
  await page.fill('#paper-title-input',newTitle);
  await saved(page);
  const previous=await text(page,'#btn-download-draft-top');
  assert(previous.includes(oldTitle)&&previous.includes(body)&&!previous.includes(newTitle));
  const updated=await stored(page,fid);
  updated.paper.step='generate';
  updated.paper.chapters['1'].content='1.1 新稿\n\n新版小车的运行状态。';
  updated.paper.chapters['1'].status='complete';
  updated.paper.generation.status='paused';
  await restore(page,updated);
  const fresh=await text(page,'#btn-download-draft');
  const older=await text(page,'#btn-download-previous');
  assert(fresh.includes(newTitle)&&fresh.includes('新版小车的运行状态')&&!fresh.includes(body));
  assert(older.includes(oldTitle)&&older.includes(body)&&!older.includes(newTitle));
  // Recover a project exported by a prior version with a missing outline.
  draft.paper.outline=[];
  const legacy=await restore(page,draft);
  assert.equal((await stored(page,legacy)).paper.outline.length,1);
  assert((await text(page,'#btn-download-draft-top')).includes(body));
  const a=await newProject(page,'项目甲');
  await page.fill('#paper-title-input','重命名课题');
  await page.fill('#paper-devices','DHT11');
  await newProject(page,'项目乙');
  assert.equal((await stored(page,a)).name,'项目甲');
  assert.equal((await stored(page,a)).paper.materials.devicesText,'DHT11');
  const other=await open(context);
  await other.click(card(a,'open'));
  await other.fill('#paper-devices','DHT22');
  await saved(other);
  await page.click('.nav-item[data-route=projects]');
  const backup=JSON.parse(await download(page,card(a,'export')));
  assert.equal(backup.paper.materials.devicesText,'DHT22');
  assert(!JSON.stringify(backup).includes('local-test-only'));
  await page.click(card(a,'open'));
  await page.fill('#paper-devices','DHT22 updated');
  await saved(page);
  await other.fill('#paper-devices','other edits');
  await other.waitForSelector('#btn-backup-unsaved');
  const conflicted=JSON.parse(await download(other,'#btn-backup-unsaved'));
  assert.equal(conflicted.paper.materials.devicesText,'other edits');
  assert.equal((await stored(page,a)).paper.materials.devicesText,'DHT22 updated');
  await other.close();
  const before=(await stored(page)).length;
  await upload(page,{format:'mcu-wps-1',library:[]});
  await page.waitForFunction(()=>document.body.textContent.includes('这是学校排版模板'));
  assert.equal((await stored(page)).length,before);
  const fallback=await restore(page,conflicted);
  conflicted.paper.generation.status='running';
  conflicted.paper.step='generate';
  const tmp=await restore(page,conflicted);
  assert.equal((await stored(page,tmp)).paper.generation.status,'paused');
  await page.click('.nav-item[data-route=projects]');
  await page.click(card(tmp,'delete'));
  await page.waitForFunction(id=>document.getElementById('active-project-select').value===id,fallback);
  await saved(page);
  assert.equal((await stored(page,fallback)).paper.step,'materials');
  assert.equal(await page.getAttribute('#paper-step-nav .is-active','data-paper-step'),'materials');
  await page.click('#api-connection-status');
  await page.selectOption('#deepseek-mode','mixed');
  await page.fill('#api-key','local-test-only');
  const beforeTest=calls.length;
  await page.click('#btn-test-api');
  await page.waitForSelector('#btn-test-api:enabled');
  assert.deepEqual(calls.slice(beforeTest).sort(),['deepseek-flash','deepseek-v4-pro']);
  assert.match(await page.textContent('#api-test-status'),/连接成功/);
  rejectPro=true;
  await page.click('#btn-test-api');
  await page.waitForSelector('#btn-test-api:enabled');
  assert.match(await page.textContent('#api-test-status'),/连接失败.*deepseek-v4-pro/);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({status:'passed',mockedModels:calls,paidApiCalls:0}));
}

(async()=>{
  const server=spawn(process.execPath,[path.join(__dirname,'mock-server.mjs'),port],{windowsHide:true,stdio:['ignore','pipe','inherit']});
  let browser;
  try {
    const [line]=await Promise.race([once(server.stdout,'data'),once(server,'exit')]);
    assert.match(String(line),/mock server ready/);
    browser=await chromium.launch({channel:'msedge',headless:true});
    await run(await browser.newContext({acceptDownloads:true,serviceWorkers:'block',reducedMotion:'reduce'}));
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch(error=>{ console.error(error,errors);process.exitCode=1; });
