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

    // Older imports stored the whole parts row as the first device. Only the
    // second slot has a real controller model and a matching saved PDF crop.
    await page.evaluate(async()=>{
      const store=await import('./storage.js?v=20261118-1');
      const p=await store.getProject(store.getActiveProjectId());
      const mcu='STM32F103C8T6';
      const list=mcu+'（主控），0.96寸OLED（工作状态及异常提示），4×4矩阵键盘（输入及确认），AT24C02（参数存储），TB6612驱动模块（电机正反转），继电器（执行机构控制），SW-420（振动采集），有源蜂鸣器（声音提示），LED指示灯（光提示），独立按键';
      p.paper.factSheet.devices=[{id:'row',model:list,role:'输入'},{id:'controller',model:mcu,role:'主控',boardId:'main'}];
      p.paper.factSheet.boards=[{id:'main',schematicFilenames:['control.pdf']}];
      p.paper.materials.schematicFiles=[{name:'control.pdf',text:'U1 STM32F103C8T6 主控最小系统',crops:[{label:mcu+'最小系统',width:1,height:1,
        image:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWQAAAABJRU5ErkJggg=='}]}];
      p.paper.outline=[{id:'3',kind:'hardware',title:'系统硬件设计',sections:['3.1 主控最小系统设计','3.2 电源电路设计']}];
      const titles=[list+'最小系统电路图',mcu+'最小系统电路图','电源电路图'];
      const plan=titles.map((title,i)=>({id:'b'+i,chapterId:'3',sectionId:i===2?'3.2':'3.1',type:'circuit',
        title,figureNumber:'3-'+(i+1),sourceFactIds:[['row','controller','supply'][i]]}));
      p.paper.artifacts=plan;
      const slot=a=>'【非正文·插图位置：图'+a.figureNumber+' '+a.title+'】\n【非正文结束】\n图'+a.figureNumber+' '+a.title;
      const content=['3.1 主控最小系统设计','接口分配如图3-1所示。',slot(plan[0]),'核心板供电与调试接口见图3-2。',slot(plan[1]),
        '3.2 电源电路设计','图3-3给出供电关系。',slot(plan[2])].join('\n\n');
      p.paper.chapters={'3':{id:'3',title:'系统硬件设计',status:'done',content}};
      p.paper.previousDraft=store.draftSnapshot(p);
      await store.saveProject(p);
    });
    await page.reload();
    await page.locator('[data-paper-panel="generate"] #layout-summary').waitFor();
    for(const button of ['#btn-download-draft','#btn-download-previous']) {
      const downloadCircuit=page.waitForEvent('download');
      await page.click(button);
      const docx=await JSZip.loadAsync(await fs.readFile(await (await downloadCircuit).path()));
      const repaired=await docx.file('word/document.xml').async('string');
      const prose=repaired.replace(/<[^>]+>/g,'');
      assert.equal((repaired.match(/<w:drawing>/g)||[]).length,1);
      assert.equal((prose.match(/最小系统电路图/g)||[]).length,1);
      assert.match(prose,/图3-1 STM32F103C8T6最小系统电路图/);
      assert.match(prose,/图3-2 电源电路图/);
      assert.match(prose,/调试接口见图3-1/);
      assert.match(prose,/图3-2给出供电关系/);
      assert.doesNotMatch(prose,/图3-3|独立按键|AT24C02|插图位置/);
      const report=await page.locator('#delivery-report').innerText();
      assert.doesNotMatch(report,/独立按键|STM32F103C8T6最小系统电路图/);
    }
    const before=await page.evaluate(async()=>{
      const s=await import('./storage.js?v=20261118-1');
      const p=await s.getProject(s.getActiveProjectId());
      return [p.paper.artifacts.length,p.paper.artifacts[0].title.includes('AT24C02'),p.paper.chapters['3'].content.includes('图3-3')];
    });
    assert.deepEqual(before,[3,true,true]);
    assert.deepEqual(errors,[]);
    console.log('Browser download verified, one embedded photo, one controller crop, aligned references and intact saved drafts');
  } catch(error){console.error(error);process.exitCode=1;}
  finally {await browser?.close();server.kill();}
});
