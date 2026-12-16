const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {spawn}=require('node:child_process');
const path=require('node:path');
const assert=require('node:assert/strict');
const server=spawn(process.execPath,[path.join(__dirname,'mock-server.mjs'),'8762'],{windowsHide:true});
server.stdout.once('data',async()=>{
 let browser;
 try {
  browser=await chromium.launch({channel:'msedge',headless:true});
  const page=await browser.newPage({viewport:{width:1360,height:950},reducedMotion:'reduce'});
  const errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(12000);
  await page.addInitScript(()=>localStorage.setItem('mcu-paper-studio-v2.api-settings',JSON.stringify({provider:'compatible',apiUrl:'https://mock-api.example/v1/chat/completions',apiKey:'local-test-key',chatModel:'test-model',reasoningModel:'test-model'})));
  await page.route('**/*',async route=>{
    const req=route.request();
    if(req.method()!=='POST')return route.continue();
    if(!req.url().startsWith('https://mock-api.example/'))return route.abort();
    const body=req.postDataJSON();
    assert.doesNotMatch(JSON.stringify(body),/测试甲校|测试乙校/);
    for(const m of body.messages){
      if(m.role!=='user')continue;
      try{const input=JSON.parse(m.content);if(input.chapter && input.writingFocus)requests.push(input.writingFocus);}catch{}
    }
    const r=await page.request.post('http://127.0.0.1:8762/mock/chat',{data:body});
    await route.fulfill({response:r});
  });
  await page.goto('http://127.0.0.1:8762/studio-v2/#projects');
  const stored=()=>page.evaluate(async()=>{const s=await import('./storage.js?v=20261118-1');return s.getProject(s.getActiveProjectId());});
  async function start(expected) {
    const before=requests.length;
    await page.locator('#btn-start-generation').click();
    for(let i=0;i<85 && requests.length===before;i++)await page.waitForTimeout(120);
    assert.ok(requests.length>before,await page.locator('#generation-message').innerText());
    await page.locator('#btn-pause-generation').click();
    await page.waitForFunction(()=>!document.querySelector('#btn-start-generation').disabled);
    const p=await stored();
    assert.equal(p.paper.structure.assigned || p.paper.structure.mode,expected);
    assert.equal(p.paper.outline[0].structureId,expected);
    assert.equal(p.paper.outline.length,expected==='integrated'?5:6);
  }
  async function create(school,expected,mode='auto'){
    if (requests.length) await page.locator('[data-route="projects"]').first().click();
    await page.locator('#btn-new-project').click();
    await page.locator('#new-project-form button[type="submit"]').click();
    await page.locator('#paper-title-input').fill('基于STM32的环境监测系统');
    await page.locator('.structure-settings').evaluate(e=>e.open=true);
    await page.locator('#structure-school').fill(school);
    await page.locator('#structure-mode').selectOption(mode);
    if(!requests.length) {
      await page.setViewportSize({width:390,height:830});
      const width=await page.locator('.structure-settings').evaluate(e=>[e.scrollWidth,e.clientWidth]);
      assert.ok(width[0]<=width[1]+1,'mobile overflow '+width);
      await page.setViewportSize({width:1360,height:950});
    }
    await page.locator('#paper-use-references').evaluate(el=>{if(el.checked)el.click()});
    await page.locator('#paper-materials-form button[type="submit"]').click();
    await page.locator('#btn-confirm-pins').click();
    await start(expected);
  }
  await create('测试甲校','classic');
  await page.reload();
  await start('classic');
  await create('测试甲校','scenario');
  await create('测试乙校','classic');
  await create('测试甲校','integrated','integrated');
  await create('测试甲校','signal');
  await create('测试甲校','integrated');
  await create('测试甲校','tasks');
  await create('测试甲校','classic');
  await page.unrouteAll({behavior:'wait'});
  assert.equal(new Set(requests).size,5);
  assert.deepEqual(errors,[]);
  console.log('Browser verified auto cycle, independent groups, manual selection, mobile display and resume.');
 }catch(e){console.error(e);process.exitCode=1;}
 finally{await browser?.close();server.kill();}
});
