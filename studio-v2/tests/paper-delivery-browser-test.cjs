const { chromium }=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {spawn}=require('node:child_process');
const path=require('node:path');
const fs=require('node:fs/promises');
const assert=require('node:assert/strict');
const JSZip=require('../vendor/jszip.min.js');
const server=spawn(process.execPath,[path.join(__dirname,'mock-server.mjs'),'8794'],{windowsHide:true});
server.stdout.once('data',async()=>{
  let browser;
  try {
    browser=await chromium.launch({channel:'msedge',headless:true});
    const page=await browser.newPage({acceptDownloads:true});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>route.request().method()==='POST'?route.abort():route.continue());
    page.setDefaultTimeout(9000);
    await page.goto('http://127.0.0.1:8794/studio-v2/#projects');
    await page.locator('#btn-new-project').click();
    await page.locator('#new-project-form button[type="submit"]').click();
    await page.locator('#paper-title-input').waitFor();
    await page.waitForFunction(()=>document.querySelector('#project-save-status')?.dataset.state==='saved');
    await page.evaluate(async()=>{
      const store=await import('./storage.js?v=20261118-1');
      const p=await store.getProject(store.getActiveProjectId());
      p.title='温室环境调控系统';
      Object.assign(p.paper,{step:'generate',titleEn:'Greenhouse environment control',
        abstractCn:'本文讨论温度采集与通风控制。',abstractEn:'The design links temperature measurement to ventilation.',
        keywords:'温室；环境监测；风扇控制',keywordsEn:'greenhouse; environmental monitoring; WiFi; STM32',
        acknowledgment:'感谢指导教师在调试过程中给予的帮助。'});
      Object.assign(p.paper.factSheet,{controller:'STM32F103C8T6',analyzedAt:'old',confirmedAt:'old',devices:[]});
      p.paper.outline=[{id:'4',title:'软件设计',kind:'software',sections:['4.1 通风控制']}];
      p.paper.artifacts=[{chapterId:'4',sectionId:'4.1',id:'fig4',type:'flowchart',figureNumber:'4-1',title:'通风控制流程图'},
        {chapterId:'4',sectionId:'4.1',id:'tbl4',type:'comparison-table',tableNumber:'4-1',title:'控制条件'}];
      const content=[
        '4.1 通风控制','以下是修改后的论文正文。','通风控制过程如下图所示，周期采样时读取温度。',
        '【非正文·Mermaid图：图4-1 通风控制流程图】','\x60\x60\x60mermaid','flowchart TD',
        'A([开始]) --> B[读取温度]','B --> C{超过上限？}','C -->|是| D[启动风扇]','D --> E([结束])','C -->|否| E','\x60\x60\x60','【非正文结束】',
        '图4-1 通风控制流程图','该图中判断分支由温度值决定。控制条件如表4-1所示。',
        '表4-1 控制条件','| 条件 | 响应 |\n|---|---|\n| 温度高于上限 | 启动风扇 |',
        '该表中列出了启动条件。由上表可知，采样过程参与决策。','【编辑提示：此段定稿前删除】',
        '实测时风扇未启动，检查后发现接线松动。缓存区内的采样值为 buf[0] 和 buf[1]。','【此处插入截图】',
      ].join('\n\n');
      p.paper.chapters={'4':{id:'4',title:'软件设计',kind:'software',status:'complete',content,inputRevision:p.factRevision}};
      await store.saveProject(p);
    });
    await page.reload();
    await page.locator('#btn-download-draft').waitFor();
    const download=page.waitForEvent('download');
    await page.locator('#btn-download-draft').click();
    const doc=await download;
    const zip=await JSZip.loadAsync(await fs.readFile(await doc.path()));
    const xml=await zip.file('word/document.xml').async('string');
    const words=xml.replace(/<[^>]+>/g,'');
    assert.doesNotMatch(xml,/修改后的论文|此段定稿|插入截图|非正文|绘图提示|flowchart TD|该图|该表|上表|下图|前述图示|占位|WPS 在线/);
    assert.doesNotMatch(words,/参考文献/);
    assert.match(words,/实测时风扇未启动/);
    assert.match(xml,/buf\[0\] 和 buf\[1\]/);
    assert.match(words,/Greenhouse; Environmental monitoring; WiFi; STM32/);
    assert.match(words,/图4-1中判断分支/);
    assert.match(words,/表4-1中列出了/);
    assert.equal((xml.match(/w:instr="REF FigCaption\d+/g)||[]).length,2);
    assert.equal((xml.match(/w:instr="REF TabCaption\d+/g)||[]).length,3);
    const report=page.locator('#delivery-report');
    assert.ok(await report.isVisible());
    assert.match(await report.innerText(),/图4-1.*通风控制流程图/);
    await report.locator('details summary').click();
    const prompt=await report.locator('textarea').inputValue();
    for (const token of ['开始','结束','读取温度','沿“是”分支','沿“否”分支'])assert.ok(prompt.includes(token),token);
    await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.copied=value}}}));
    await report.getByRole('button',{name:'复制绘图提示'}).click();
    await report.getByText('已复制',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.copied),prompt);
    assert.ok(await page.evaluate(async()=>{
      const s=await import('./storage.js?v=20261222-3');
      const p=await s.getProject(s.getActiveProjectId());
      return p.paper.chapters['4'].content.includes('flowchart TD') && p.paper.chapters['4'].content.includes('【编辑提示');
    }));
    assert.deepEqual(errors,[]);
    console.log('WPS download, numbered REF fields, original draft and drawing instructions verified');
  } catch(error){console.error(error);process.exitCode=1;}
  finally {await browser?.close();server.kill();}
});
