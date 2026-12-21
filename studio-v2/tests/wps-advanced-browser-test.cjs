// Offline layout controls. The test browser only receives files from this checkout.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
async function run(){
  const browser=await chromium.launch({channel:'msedge',headless:true});
  try{
    for(const width of [1366,390]){
      const page=await browser.newPage({viewport:{width,height:854},reducedMotion:'reduce'});
      page.setDefaultTimeout(5000);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.route('**/*',async route=>{
        const u=new URL(route.request().url());
        if(u.origin!=='https://layout.invalid')return route.abort();
        if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/paper-layout.css"><div id="app"></div><script type="module">import {mountPaperLayout} from "./paper-layout.js";window.ui=mountPaperLayout(document.getElementById("app"),s=>window.value=s);ui.setProject("p1",null);</script>'});
        if(/^\/paper-layout\.(?:css|js)$/.test(u.pathname))return route.fulfill({path:path.join(__dirname,'..',u.pathname.slice(1))});
        return route.abort();
      });
      await page.goto('https://layout.invalid/');
      const $=selector=>page.locator(selector);
      const field=k=>$('#ml-edit [data-prop="'+k+'"]');
      const pick=(k,v)=>field(k).selectOption(v);
      const fill=async(node,v)=>{await node.fill(v);await node.press('Tab')};
      const adjust=(k,v)=>fill($('#ml-edit [data-adjust="'+k+'"]'),v);
      const tap=k=>field(k).click();
      const model=()=>page.evaluate(()=>window.ui.getLayout());
      const check=async view=>{
        assert.deepEqual(errors,[]);
        assert.ok(await page.evaluate(()=>document.body.scrollWidth<=window.innerWidth+2),view+' overflows '+width);
        if(process.env.WPS_ADV_SHOTS){
          await fs.mkdir(process.env.WPS_ADV_SHOTS,{recursive:true});
          await page.screenshot({path:path.join(process.env.WPS_ADV_SHOTS,view+'-'+width+'.png'),fullPage:true});
        }
      };
      await pick('line','atLeast');
      await fill(field('exact'),'22');
      await $('.ml-advanced summary').click();
      await adjust('pt','12.5');
      await adjust('latin','Cambria Math');
      await fill(field('tracking'),'-0.2');
      await fill(field('scale'),'110');
      await fill(field('leftChars'),'1.5');
      await tap('keepLines');
      assert.equal(await field('pt').inputValue(),'12.5');
      assert.match(await $('#ml-summary').innerText(),/12\.5 磅.*最小值 22/);
      await check('advanced');
      await $('#ml-switch [data-key="h4"]').click();
      await pick('pt','10.5');
      await $('#ml-nav [data-key="margins"]').click();
      await fill(field('landscape'),'3.2、5');
      await tap('grid');await fill(field('gridPitch'),'20');
      await $('#ml-style').selectOption('header');
      await tap('evenOdd');await tap('hideFirst');await tap('chapterTitle');
      await fill(field('evenText'),'学院 & 系');
      await pick('evenSide','left');
      await check('headers');
      await $('#ml-style').selectOption('num');
      await pick('levels','4');await tap('figureList');await tap('tableList');
      await $('#ml-nav [data-key="cn"]').click();
      await $('#ml-style').selectOption('toc4');
      await fill(field('indent'),'3.5');
      const spec=await model();
      assert.equal(spec.body.keepLines,true);assert.equal(spec.body.tracking,-.2);
      assert.equal(spec.body.pt,12.5);assert.equal(spec.body.latin,'Cambria Math');
      assert.equal(spec.margins.landscape,'3.2、5');
      assert.equal(spec.num.levels,'4');assert.equal(spec.toc4.indent,3.5);
      assert.equal(spec.h4.pt,10.5);assert.equal(spec.header.evenText,'学院 & 系');
      assert.equal(spec.header.chapterTitle,true);assert.equal(spec.num.figureList,true);
      await $('#ml-new').click();await $('#ml-name').fill('测试学院');await $('#ml-name').press('Enter');
      const school=await $('#ml-schools').inputValue();
      assert.notEqual(school,'base');
      await page.reload();
      await $('#ml-schools').selectOption(school);
      assert.deepEqual(await model(),spec);
      await check('restored');
      await page.close();
    }
  }finally{await browser.close()}
}
run().then(()=>console.log('Advanced WPS desktop and mobile profile round-trip passed')).catch(e=>{console.error(e);process.exitCode=1});
