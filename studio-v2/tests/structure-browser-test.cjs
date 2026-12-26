const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {spawn}=require('node:child_process');
const path=require('node:path');
const assert=require('node:assert/strict');
const JSZip=require('../vendor/jszip.min.js');
const fs=require('node:fs/promises');
const server=spawn(process.execPath,[path.join(__dirname,'mock-server.mjs'),'8762'],{windowsHide:true});
server.stdout.once('data',async()=>{
 let browser;
 try {
  browser=await chromium.launch({channel:'msedge',headless:true});
  const page=await browser.newPage({viewport:{width:1360,height:950},reducedMotion:'reduce'});
  const errors=[],requests=[],written=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(12000);
  await page.addInitScript(()=>localStorage.setItem('mcu-paper-studio-v2.api-settings',JSON.stringify({provider:'deepseek',apiUrl:'https://mock-api.example/v1/chat/completions',apiKey:'local-test-key',chatModel:'deepseek-flash',reasoningModel:'deepseek-flash'})));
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
    const reply=content=>body.stream
      ? route.fulfill({contentType:'text/event-stream',body:'data: '+JSON.stringify({choices:[{delta:{content},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n'})
      : route.fulfill({json:{choices:[{message:{content}}]}});
    const instruction=body.messages.map(m=>m.content).join('\n');
    if(instruction.includes('学校论文参考目录资料解读员')) {
      const input=body.messages.map(m=>{try{return JSON.parse(m.content)}catch{return {}}}).find(m=>m.referenceMaterial);
      return reply(JSON.stringify({outlineText:input.referenceMaterial,warnings:[]}));
    }
    if(instruction.includes('lockedChapters')) {
      // A six-chapter response with unrelated titles is never authoritative.
      return reply(JSON.stringify({chapters:Array.from({length:6},(_,i)=>({id:String(i+1),title:'错误目录',sections:['1.1 错误标题']}))}));
    }
    if(instruction.includes('目录规划专家')) {
      assert.ok(instruction.includes('referenceUsage') && !instruction.includes('"outlineText"'));
      return reply(JSON.stringify({summary:'固定六章',referenceUsage:[]}));
    }
    if(instruction.includes('论文写作之前一次性理解')) {
      const input=body.messages.map(m=>{try{return JSON.parse(m.content)}catch{return {}}}).find(m=>m.confirmedFacts);
      const functionCoverage=(input?.confirmedFacts?.functions || []).map(f=>({functionId:f.id,implementation:f.name,softwareFocus:f.name,testFocus:f.name}));
      return reply(JSON.stringify({overview:'依据当前项目已确认的实际功能组织写作',functionCoverage,sourceObservations:[],uncertainties:[]}));
    }
    const data=body.messages.filter(m=>m.role==='user').map(m=>{try{return JSON.parse(m.content)}catch{return {}}}).find(d=>d.chapter?.requiredSections);
    if(data?.chapter && data.writingFocus) {
      written.push(data.chapter.id);
      const content=data.chapter.requiredSections.map((heading,i)=>heading+'\n\n'+
        ('本节根据第'+data.chapter.id+'章第'+(i+1)+'节的功能需求讨论系统运行条件、输入输出关系和实际实现过程。').repeat(10)).join('\n\n');
      await new Promise(resolve=>setTimeout(resolve,200));
      return reply(content);
    }
    const r=await page.request.post('http://127.0.0.1:8762/mock/chat',{data:body});
    await reply((await r.json()).choices[0].message.content);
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
    assert.equal(p.paper.outline.length,expected==='signal'?5:6);
  }
  async function create(title,expected){
    if (requests.length) await page.locator('[data-route="projects"]').first().click();
    await page.locator('#btn-new-project').click();
    await page.locator('#new-project-form button[type="submit"]').click();
    await page.locator('#paper-title-input').fill(title);
    await page.locator('.structure-settings').evaluate(e=>e.open=true);
    assert.equal(await page.locator('#structure-school,#structure-mode').count(),0);
    await page.locator('#paper-target-chars').fill('6000');
    await page.locator('#paper-outline-reference').evaluate(el=>{for(let n=el;n;n=n.parentElement) if(n.tagName==='DETAILS')n.open=true;});
    if(title.includes('环境监测')) await page.locator('#paper-outline-reference').fill('第一章 绪论\n第二章 总体方案\n第三章 软硬件设计与实现\n第四章 功能测试\n第五章 总结与展望');
    if(!requests.length) {
      await page.setViewportSize({width:390,height:830});
      const width=await page.locator('.structure-settings').evaluate(e=>[e.scrollWidth,e.clientWidth]);
      assert.ok(width[0]<=width[1]+1,'mobile overflow '+width);
      await page.setViewportSize({width:1360,height:950});
    }
    await page.locator('#paper-use-references').evaluate(el=>{if(el.checked)el.click()});
    await page.locator('#paper-materials-form button[type="submit"]').click();
    await page.locator('#btn-confirm-pins').click();
    await page.locator('[data-paper-panel="layout"] #ml-schools').waitFor();
    assert.ok(await page.locator('#btn-start-generation').isHidden());
    if(!requests.length) {
      for(const width of [390,320]) {
        await page.setViewportSize({width,height:830});
        const nav=await page.locator('#paper-step-nav').evaluate(el=>{
          const steps=Array.from(el.querySelectorAll('[data-paper-step]'));
          return {
            ids:steps.map(n=>n.dataset.paperStep),
            fits:el.scrollWidth<=el.clientWidth+1 && steps.every(n=>{
              const r=n.getBoundingClientRect();
              return r.width>0&&r.left>=0&&r.right<=window.innerWidth+1;
            }),
          };
        });
        assert.deepEqual(nav.ids,['materials','pins','layout','generate']);
        assert.ok(nav.fits,'Paper step navigation overflows at width '+width);
      }
      await page.setViewportSize({width:1360,height:950});
    }
    await page.locator('#btn-layout-next').click();
    await page.locator('[data-paper-panel="generate"] #layout-summary').waitFor();
    await start(expected);
  }
  await create('基于单片机的智能药盒','classic');
  await create('手势调风系统','control');
  await create('基于STM32的环境监测系统','signal');
  await page.reload();
  await start('signal');
  written.length=0;
  await page.locator('#btn-start-generation').click();
  await page.waitForFunction(()=>!document.querySelector('#btn-start-generation').disabled,null,{timeout:90000});
  const p=await stored();
  assert.equal(p.paper.generation.status,'completed',p.paper.generation.lastError);
  assert.equal(p.paper.generation.writingProfile,'deepseek');
  assert.equal(p.paper.outlinePlanning.source,'supplied-local');
  assert.deepEqual(p.paper.outline.map(c=>c.kind),['introduction','overall','implementation','test','conclusion']);
  assert.deepEqual(p.paper.outline[2].roles,['hardware','software']);
  assert.equal(Object.keys(p.paper.chapters).length,5);
  assert.equal(written.at(-1),'1');
  assert.ok(p.paper.outline.every(c=>p.paper.chapters[1].content.includes(c.title)));
  const download=page.waitForEvent('download');
  await page.locator('#btn-download-draft').click();
  const doc=await download;
  const zip=await JSZip.loadAsync(await fs.readFile(await doc.path()));
  const xml=await zip.file('word/document.xml').async('string');
  const text=xml.replace(/<[^>]+>/g,'');
  for(const chapter of p.paper.outline)assert.ok(text.includes(chapter.title),chapter.title);
  assert.match(text,/软硬件设计与实现/);
  assert.doesNotMatch(text,/第6章|系统性能与稳定性测试/);

  // Replace an existing draft with a Word outline whose headings have no
  // literal numbers. Word can provide the numbers as formatting, not text.
  const {Document,Paragraph,HeadingLevel,Packer}=require('../vendor/docx.umd.js');
  const titles=['绪论','系统总体方案','机械结构设计','控制系统硬件设计','控制系统软件设计','系统调试与功能验证','结论与展望'];
  const children=titles.flatMap((text,i)=>{
    const h1=new Paragraph({text,heading:HeadingLevel.HEADING_1});
    return i!==2?[h1]:[h1,
      new Paragraph({text:'外壳与支撑结构',heading:HeadingLevel.HEADING_2}),
      new Paragraph({text:'通风口布置',heading:HeadingLevel.HEADING_3}),
      new Paragraph({text:'传感器安装位置',heading:HeadingLevel.HEADING_3}),
      new Paragraph({text:'装配约束',heading:HeadingLevel.HEADING_2}),
      new Paragraph('要求说明线缆如何避开安装孔。')];
  });
  const buffer=Buffer.from(await (await Packer.toBlob(new Document({sections:[{children}]}))).arrayBuffer());
  await page.click('#paper-step-nav [data-paper-step="materials"]');
  await page.setInputFiles('#paper-outline-file',{name:'自拟目录.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer});
  await page.waitForFunction(()=>!document.querySelector('#btn-analyze-outline-reference').disabled && document.querySelectorAll('#outline-summary li').length===7);
  assert.match(await page.inputValue('#paper-outline-reference'),/3\.1\.2 传感器安装位置/);
  assert.match(await page.inputValue('#paper-outline-reference'),/安装孔/);
  await page.click('#paper-step-nav [data-paper-step="generate"]');
  assert.equal(await page.locator('#chapter-list .chapter-row').count(),7);
  assert.match(await page.innerText('#btn-start-generation'),/7 章/);
  assert.ok(await page.locator('#btn-review-current').isHidden());
  await page.reload();
  assert.equal(await page.locator('#chapter-list .chapter-row').count(),7);
  written.length=0;
  await page.click('#btn-start-generation');
  await page.waitForFunction(()=>!document.querySelector('#btn-start-generation').disabled,null,{timeout:90000});
  const updated=(await stored()).paper;
  assert.equal(updated.generation.status,'completed',updated.generation.lastError);
  assert.deepEqual(updated.outline.map(c=>c.title),titles);
  assert.deepEqual(updated.outline[2].sections,['3.1 外壳与支撑结构','3.1.1 通风口布置','3.1.2 传感器安装位置','3.2 装配约束']);
  assert.equal(updated.previousDraft.paper.outline.length,5);
  assert.equal(updated.outlineHistory.at(-1).outline.length,5);
  assert.deepEqual(written,['2','3','4','5','6','7','1']);
  assert.ok(titles.every(t=>updated.chapters[1].content.includes(t)));
  assert.ok(updated.artifacts.some(a=>a.type==='circuit' && a.chapterId==='4'));
  assert.ok(updated.artifacts.some(a=>a.type==='flowchart' && a.chapterId==='5'));
  assert.ok(updated.artifacts.some(a=>a.type==='test-table' && a.chapterId==='6'));
  const download7=page.waitForEvent('download');
  await page.click('#btn-download-draft');
  const zip7=await JSZip.loadAsync(await fs.readFile(await (await download7).path()));
  const xml7=await zip7.file('word/document.xml').async('string');
  const h1=[...xml7.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map(m=>m[0])
    .filter(p=>/<w:pStyle w:val="(?:2|Heading1)"/.test(p)).map(p=>p.replace(/<[^>]+>/g,''))
    .filter(t=>/^第\s*\d+\s*章/.test(t)).map(t=>t.replace(/^第\s*\d+\s*章\s*/,''));
  assert.deepEqual(h1,titles);
  assert.doesNotMatch(xml7,/软硬件设计与实现|全文共分为[56五六]章|错误目录/);
  // Remove the reference in the same project. Preview and generated Word
  // must both return to six, with the previous seven-chapter copy intact.
  await page.click('#paper-step-nav [data-paper-step="materials"]');
  if(!await page.isVisible('#paper-outline-reference'))await page.click('#edit-outline');
  await page.fill('#paper-outline-reference','');
  await page.click('#paper-step-nav [data-paper-step="generate"]');
  assert.equal(await page.locator('#chapter-list .chapter-row').count(),6);
  assert.match(await page.innerText('#btn-start-generation'),/默认六章/);
  await page.reload();
  assert.equal(await page.locator('#chapter-list .chapter-row').count(),6);
  written.length=0;
  await page.click('#btn-start-generation');
  await page.waitForFunction(()=>!document.querySelector('#btn-start-generation').disabled,null,{timeout:90000});
  const standard=(await stored()).paper;
  assert.equal(standard.generation.status,'completed',standard.generation.lastError);
  assert.equal(standard.outlinePlanning.source,'local-default');
  assert.deepEqual(standard.outline.map(c=>c.kind),['introduction','overall','hardware','software','test','conclusion']);
  assert.ok(standard.outline.every(c=>!c.supplied));
  assert.equal(standard.previousDraft.paper.outline.length,7);
  assert.equal(standard.outlineHistory.at(-1).outline.length,7);
  assert.deepEqual(written,['2','3','4','5','6','1']);
  assert.ok(standard.artifacts.some(a=>a.type==='circuit' && a.chapterId==='3'));
  assert.ok(standard.artifacts.some(a=>a.type==='flowchart' && a.chapterId==='4'));
  assert.ok(standard.artifacts.some(a=>a.type==='test-table' && a.chapterId==='5'));
  const download6=page.waitForEvent('download');
  await page.click('#btn-download-draft');
  const zip6=await JSZip.loadAsync(await fs.readFile(await (await download6).path()));
  const xml6=await zip6.file('word/document.xml').async('string');
  const text6=xml6.replace(/<[^>]+>/g,'');
  assert.doesNotMatch(text6,/机械结构设计|第\s*[7七]\s*章|共分为[7七]章|软硬件设计与实现|传感器安装位置/);
  assert.ok(standard.outline.every(c=>text6.includes(c.title)));
  await page.unrouteAll({behavior:'wait'});
  assert.ok(new Set(requests).size>=3);
  assert.deepEqual(errors,[]);
  console.log('Verified automatic choices, mobile, pause/reload/resume, default six chapters, supplied five chapters, invalid AI fallback, seven styled Word chapters, return to default, previous draft and DOCX.');
 }catch(e){console.error(e);process.exitCode=1;}
 finally{await browser?.close();server.kill();}
});
