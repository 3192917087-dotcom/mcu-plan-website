const { chromium }=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {spawn}=require('node:child_process');
const path=require('node:path');
const fs=require('node:fs/promises');
const assert=require('node:assert/strict');
const JSZip=require('../vendor/jszip.min.js');
const server=spawn(process.execPath,[path.join(__dirname,'mock-server.mjs'),'8759'],{windowsHide:true});
server.stdout.once('data',async()=>{
  let browser;
  try {
    browser=await chromium.launch({channel:'msedge',headless:true});
    const page=await browser.newPage({acceptDownloads:true});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>route.request().method()==='POST'?route.abort():route.continue());
    page.setDefaultTimeout(9000);
    await page.goto('http://127.0.0.1:8759/studio-v2/#projects');
    await page.locator('#btn-new-project').click();
    await page.locator('#new-project-form button[type="submit"]').click();
    await page.locator('#paper-title-input').waitFor();
    await page.waitForFunction(()=>document.querySelector('#project-save-status')?.dataset.state==='saved');
    await page.evaluate(async()=>{
      const store=await import('./storage.js?v=20261118-1');
      const p=await store.getProject(store.getActiveProjectId());
      p.title='旧稿图位复测';
      p.paper.step='generate';
      delete p.paper.layout;
      Object.assign(p.paper.factSheet,{controller:'STM32F103C8T6',analyzedAt:'old',confirmedAt:'old',
        devices:[{id:'w',model:'WiFi模块'},{id:'m',model:'ESP-01S'}]});
      p.paper.outline=[{id:'2',title:'器件选型',kind:'overall',sections:['2.1 通信模块']}];
      p.paper.artifacts=['WiFi模块器件图','ESP-01S器件图','独立缺图样例器件图'].map((title,i)=>({
        id:'a'+i,chapterId:'2',type:'device-image',figureNumber:'2-'+(i+1),title,sourceFactIds:[['w','m','x'][i]]}));
      const content=p.paper.artifacts.map(a=>'选型说明如图'+a.figureNumber+'所示。\n【非正文·插图位置：图'+a.figureNumber+' '+a.title+'】\n【非正文结束】\n图'+a.figureNumber+' '+a.title).join('\n\n正文必须保留。\n\n');
      p.paper.chapters={'2':{id:'2',title:'器件选型',status:'done',content:content+'\n[Insert WiFi module photo here]\n（此处插入ESP01S实物图）'}};
      await store.saveProject(p);
    });
    await page.reload();
    await page.locator('[data-paper-panel="generate"] #layout-summary').waitFor();
    assert.ok(await page.locator('#paper-layout').isHidden());
    assert.ok(await page.locator('#btn-edit-layout').isVisible());
    const download=page.waitForEvent('download');
    await page.locator('#btn-download-draft').click();
    const doc=await download;
    const zip=await JSZip.loadAsync(await fs.readFile(await doc.path()));
    const xml=await zip.file('word/document.xml').async('string');
    const words=xml.replace(/<[^>]+>/g,'');
    assert.equal((xml.match(/<w:drawing>/g)||[]).length,1,words.slice(-480));
    assert.equal((words.match(/正文必须保留/g)||[]).length,2);
    assert.doesNotMatch(xml,/插图位置|【非正文|（非正文）/);
    assert.equal((words.match(/图2-2 独立缺图样例器件图/g)||[]).length,1);
    assert.match(words,/图2-1 ESP-01S器件图/);
    assert.doesNotMatch(words,/此处插入|Insert WiFi|图2-3|WiFi模块器件图/);
    const count=await page.evaluate(async()=>{
      const s=await import('./storage.js?v=20261118-1');
      return (await s.getProject(s.getActiveProjectId())).paper.artifacts.length;
    });
    assert.equal(count,3);
    assert.deepEqual(errors,[]);
    console.log('Browser download verified, one embedded photo and one unfilled caption, saved draft intact');
  } catch(error){console.error(error);process.exitCode=1;}
  finally {await browser?.close();server.kill();}
});
