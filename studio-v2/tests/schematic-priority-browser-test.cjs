// Run against an isolated local preview. All model requests are intercepted.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = 'http://127.0.0.1:' + (Number(process.env.MCU_TEST_PORT) || 8787) + '/';
const fixture = {
  controller:'STM32F103C8T6',
  devices:[{model:'STM32F103C8T6',role:'主控'},{model:'NEO-6M GPS',role:'定位',interfaceType:'UART'},{model:'ATGM336',role:'定位'}],
  functions:[{name:'使用NEO-6M接收经纬度',deviceModels:['NEO-6M']}],
  mappings:[{device:'NEO-6M GPS',signal:'TX',pin:'PA10',interfaceType:'UART'},{device:'ATGM336',signal:'RX',pin:'PA9',interfaceType:'UART'}],
  fixedFacts:[],powerNotes:[],conflicts:[]
};
(async()=>{
  const browser=await chromium.launch({channel:'msedge',headless:true});
  try {
    const ctx=await browser.newContext({viewport:{width:1440,height:960}});
    const calls=[];
    await ctx.addInitScript(()=>localStorage.setItem('mcu-paper-studio-v2.api-settings',JSON.stringify({
      provider:'deepseek',apiUrl:'https://mock-api.example/v1/chat/completions',apiKey:'local-test-key'
    })));
    await ctx.route('**/*',async route=>{
      const request=route.request();
      if(request.url().startsWith(base))return route.continue();
      if(!request.url().startsWith('https://mock-api.example/'))return route.abort();
      calls.push(request.postDataJSON().messages);
      return route.fulfill({json:{choices:[{message:{content:JSON.stringify(fixture)},finish_reason:'stop'}]}});
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(8500);
    page.on('pageerror',e=>console.error(e.message));
    await page.setContent('<h2>GPS 定位电路</h2><p>ATGM336 TX PA10 RX PA9 GND 3V3</p>');
    const buffer=await page.pdf();
    await page.goto(base+'studio-v2/#projects');
    await page.click('#btn-new-project');
    await page.click('#new-project-form button[type=submit]');
    await page.fill('#paper-title-input','基于STM32的定位终端设计');
    await page.fill('#paper-devices','STM32F103C8T6（主控）\nNEO-6M GPS');
    await page.fill('#paper-functions','使用NEO-6M接收经纬度');
    await page.locator('#paper-code-folder').setInputFiles({name:'main.c',mimeType:'text/plain',buffer:Buffer.from('// 过期注释NEO-6M\nvoid USART1_IRQHandler(void) { read_gps(); /* old_pin_XYZ */ }')});
    await page.waitForFunction(()=>document.querySelector('#code-file-summary').textContent.includes('已选 1'));
    await page.locator('#paper-schematic-file').setInputFiles({name:'定位原理图.pdf',mimeType:'application/pdf',buffer});
    await page.waitForFunction(()=>document.querySelectorAll('.crop-grid button').length>0);
    await page.click('#paper-materials-form button[type=submit]');
    await page.waitForSelector('#model-changes:visible');
    const saved=await page.evaluate(async()=>{
      const st=await import('./storage.js');
      const p=await st.getProject(st.getActiveProjectId());
      const {briefInput}=await import('./kimi-workflow.js');
      return {facts:p.paper.factSheet,original:p.paper.materials.devicesText,brief:briefInput(p)};
    });
    assert.match(saved.original,/NEO-6M/);
    assert.equal(saved.facts.devices.filter(d=>d.model==='ATGM336').length,1);
    assert.deepEqual(saved.facts.mappings.map(m=>[m.device,m.pin]),[['ATGM336','PA10'],['ATGM336','PA9']]);
    assert.doesNotMatch(JSON.stringify([saved.brief,calls]),/NEO-6M|过期注释|old_pin_XYZ/);
    assert.match(JSON.stringify(calls),/read_gps/);
    assert.match(JSON.stringify(calls),/独立搜星/);
    assert.match(await page.innerText('#model-changes'),/NEO-6M.*ATGM336/);
    if(process.env.GPS_SCREENSHOT){
      await page.waitForTimeout(3700);
      await page.screenshot({path:process.env.GPS_SCREENSHOT});
    }
    console.log('OK PDF → corrected part, two pins, filtered firmware, writing brief, original proposal retained');
  } finally {await browser.close();}
})().catch(err=>{ console.error(err.message.slice(0,480),err.stack.split('\n').filter(l=>l.includes(' at ')).slice(-2));process.exitCode=1;});

