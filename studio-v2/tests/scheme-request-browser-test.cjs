const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = new URL(process.env.SCHEME_TEST_URL || 'http://127.0.0.1:8765/studio-v2/');
const draft = {
  title:'基于STM32的环境监测系统',
  devices:[{model:'STM32F103C8T6',role:'主控'},{model:'DHT11',role:'温湿度'},{model:'0.96 英寸 OLED',role:'屏幕'},{model:'按键 ×3',role:'参数设置'}],
  functions:['【温湿度采集】DHT11 周期采集温湿度，主控更新当前测量值','【状态显示】OLED 显示温湿度和报警阈值，每次采样后更新。','【参数设置】正常运行时按设置键进入设置，加键调高、减键调低温度上限，长按设置键保存并退出。'],
};
const old=structuredClone(draft);
old.functions[2]='【参数设置】设置模式下按加键调高、减键调低温度阈值，长按设置键保存退出。';
const ok=value=>({content:JSON.stringify(value),finish:'stop'});
const length={content:'',finish:'length'};
const broken={content:'{"devices":[',finish:'length'};
const hold={wait:true};
(async()=>{
  const browser=await chromium.launch({headless:true,channel:'msedge'});
  try {
    const page=await browser.newPage({viewport:{width:1390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
    page.setDefaultTimeout(9000);
    const errors=[],blocked=[];
    page.on('pageerror',err=>errors.push(err.message));
    // Only GET from the studio. Every model response, including a pending one,
    // is synthesized in the test tab without sending any outbound request.
    await page.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin===base.origin && req.method()==='GET')return route.continue();
      blocked.push(url.origin);
      return route.abort();
    });
    await page.addInitScript(()=>{
      const config={provider:'deepseek',apiUrl:'https://api.deepseek.com/chat/completions',apiKey:'mock-only',chatModel:'deepseek-flash',reasoningModel:'deepseek-v4-pro'};
      localStorage.setItem('mcu-paper-studio-v2.api-settings',JSON.stringify(config));
      const net=window.fetch.bind(window);
      window.calls=[];window.reviews=[];window.sequence=[];window.stages=[];window.stopped=0;
      window.fetch=async(url,opts={})=>{
        if(String(url)!==config.apiUrl)return net(url,opts);
        const body=JSON.parse(opts.body), data=JSON.parse(body.messages[1].content);
        const review=body.messages[0].content.includes('你独立复核本科单片机演示方案');
        let item;
        if(review){
          window.reviews.push({model:body.model,think:body.thinking,input:data});
          if(window.sequence[0]?.review)item=window.sequence.shift();
          else {
            const changes=data.checks.some(s=>s.includes('进入参数设置')) ? [{index:3,text:'【参数设置】正常运行时短按设置键进入设置，加键调高、减键调低温度上限，长按设置键保存并退出。'}]:[];
            item={content:JSON.stringify({coverage:data.targets.map(()=>'F1'),fixes:changes,additions:[],issues:[]}),finish:'stop'};
          }
        }else{
          item=window.sequence.shift();
          window.calls.push({model:body.model,think:body.thinking,stream:body.stream,chars:body.messages[0].content.length,requirements:data.additionalRequirements});
        }
        if(!item)throw new Error('Unexpected API call');
        if(item.wait)return new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>{window.stopped++;reject(opts.signal.reason)},{once:true}));
        if(item.status)return Response.json({error:{message:item.error}},{status:item.status,headers:{'Retry-After':'100'}});
        if(item.cut)return new Response('data: '+JSON.stringify({choices:[{delta:{content:item.content}}]})+'\n\n',{headers:{'Content-Type':'text/event-stream'}});
        return Response.json({choices:[{message:{content:item.content,reasoning_content:'private analysis'},finish_reason:item.finish}]});
      };
      addEventListener('DOMContentLoaded',()=>{
        const text=document.getElementById('operation-status-text');
        new MutationObserver(()=>window.stages.push(text.textContent)).observe(text,{subtree:true,childList:true});
      });
    });
    const $=s=>page.locator(s);
    const sequence=async(...queue)=>page.evaluate(q=>{window.calls=[];window.reviews=[];window.stages=[];window.sequence=q},queue);
    const state=()=>page.evaluate(()=>({calls:window.calls,reviews:window.reviews,stages:window.stages,stopped:window.stopped,unused:window.sequence.length}));
    const stored=()=>page.evaluate(async()=>{const db=await import('./storage.js');return (await db.getProject(db.getActiveProjectId())).scheme;});
    const done=()=>page.waitForFunction(()=>!document.getElementById('btn-regenerate-scheme').disabled && !document.querySelector('#scheme-form button[type="submit"]').disabled);
    const generate=()=>$('#scheme-form button[type="submit"]').click();
    const regenerate=()=>$('#btn-regenerate-scheme').click();
    const status=()=>$('#scheme-status').textContent();
    await page.goto(base.href+'#projects');
    await $('#btn-new-project').click();
    await $('input[name="new-project-start"][value="scheme"]').check();
    await $('#new-project-form button[type="submit"]').click();
    await $('#scheme-title-input').fill(draft.title);
    await $('#scheme-controller').selectOption('STM32F103C8T6');
    await $('#scheme-display').selectOption('0.96寸OLED');
    await $('input[name="scheme-count-mode"][value="custom"]').check();
    await $('#scheme-count').fill('3');
    await sequence(hold);
    await generate();
    await $('#btn-stop-scheme').waitFor();
    await page.waitForFunction(()=>parseInt(document.getElementById('scheme-request-time').textContent)>=1);
    assert.notEqual((await stored()).status,'generating');
    for(const width of [1390,375,320]){
      await page.setViewportSize({width,height:840});
      const fits=await $('#operation-status').evaluate(el=>{
        const b=el.getBoundingClientRect();
        return b.left>=0 && b.right<=innerWidth && el.scrollWidth<=el.clientWidth+1 && !el.hidden;
      });
      assert.equal(fits,true,'progress at '+width);
      if(process.env.SCHEME_QA_SCREENSHOTS)await $('#operation-status').screenshot({path:path.join(process.env.SCHEME_QA_SCREENSHOTS,'scheme-progress-'+width+'.png')});
    }
    await $('#btn-stop-scheme').click();
    await done();
    assert.equal((await state()).stopped,1);
    assert.doesNotMatch(await status(),/生成失败|正在生成/);
    assert.equal(await $('#scheme-input-error').isVisible(),false);
    await page.setViewportSize({width:1390,height:900});

    // Optional interpretation can fail. Keep the user's complete text and
    // retry exactly once on the zero-visible-content length case.
    const req='使用 DHT11，温湿度显示，按键设置温度上限。';
    await $('#scheme-requirements').fill(req);
    await sequence(length,length,ok(draft));
    await generate();await done();
    assert.match(await status(),/已生成/);
    const initial=await state();
    assert.equal(initial.calls.length,3);
    assert.equal(initial.reviews.length,1);
    assert.equal(initial.reviews[0].model,'deepseek-v4-pro');
    assert.equal(initial.reviews[0].think.type,'enabled');
    assert.equal(initial.reviews[0].input.additionalRequirements,req);
    assert.ok(initial.calls.every(c=>c.model==='deepseek-flash' && c.think.type==='disabled' && c.stream && c.requirements===req));
    assert.ok(initial.calls[2].chars<initial.calls[1].chars);
    assert.ok(initial.stages.some(s=>/模型输出中断/.test(s)));
    assert.ok(!initial.stages.some(s=>/恢复请求|private analysis/.test(s)));
    const saved=await stored();
    assert.equal(saved.status,'ready');
    assert.match(saved.text,/DHT11/);
    assert.equal(await $('#btn-stop-scheme').isVisible(),false);

    // A stopped regeneration, failed retries or changed settings may not
    // commit a half-written draft over a previously validated result.
    await sequence(hold);
    await regenerate();
    await $('#btn-stop-scheme').click();await done();
    assert.equal((await stored()).text,saved.text);
    assert.match(await status(),/已生成/);
    await sequence(length,broken,length,length);
    await regenerate();await done();
    assert.match(await status(),/失败.*保留/);
    assert.equal((await state()).calls.length,4);
    assert.doesNotMatch(await $('#scheme-preview').textContent(),/正在|恢复请求|余额不足|private analysis/);
    assert.match(await $('#scheme-preview').textContent(),/输出达到上限/);
    assert.equal((await stored()).text,saved.text);
    assert.equal(await $('#btn-copy-scheme').isEnabled(),true);

    await $('[data-scheme-step="input"]').first().click();
    await $('#scheme-requirements').fill('');
    await sequence({status:429,error:'token limit per minute'});
    await generate();await done();
    assert.equal((await state()).calls.length,1);
    assert.match(await $('#scheme-input-error').textContent(),/频繁/);
    assert.equal(await $('#scheme-input-error').isVisible(),true);
    await sequence({status:413,error:'too long'},ok(draft));
    await generate();await done();
    assert.equal((await state()).calls.length,2);
    assert.match(await status(),/已生成/);
    await sequence(ok(old),length);
    await regenerate();await done();
    assert.match(await status(),/已生成/);
    assert.equal((await state()).calls.length,2);
    assert.match((await stored()).text,/正常运行时/);
    // A zero-based edit for F3 would overwrite F2 and duplicate the settings.
    await sequence(ok(draft),{review:true,...ok({coverage:['F1'],fixes:[
      {index:2,text:'【参数设置】正常运行时按设置键进入设置，加键调高、减键调低温度上限，长按设置键保存并退出。'},
    ],additions:[],issues:[]})});
    await regenerate();await done();
    const aligned=await state();
    assert.equal(aligned.calls.length,1);
    assert.equal(aligned.reviews.length,2);
    assert.match(aligned.reviews[1].input.checks.join(' '),/编号与小标题错位/);
    assert.deepEqual(aligned.reviews[1].input.functions,aligned.reviews[0].input.functions);
    assert.match((await stored()).text,/OLED 显示温湿度/);
    assert.match(await status(),/已生成/);
    // The previous delivered plan remains available while the independent
    // review is interrupted. Reload must neither spend tokens nor discard it.
    const beforeReview=await stored();
    const newer=structuredClone(draft);
    newer.functions[0]='【温湿度采集】DHT11采集室内温湿度，主控同步更新读数并检测传感器故障';
    await sequence(ok(newer),{review:true,status:401,error:'no access'});
    await regenerate();await done();
    assert.equal((await state()).reviews.length,1);
    assert.equal((await stored()).text,beforeReview.text);
    assert.equal(await $('#btn-regenerate-scheme').textContent(),'继续复核方案');
    const memory=await page.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.includes('scheme-progress')).map(k=>sessionStorage[k]));
    assert.equal(memory.length,1);
    assert.doesNotMatch(memory[0],/private analysis|mock-only|apiKey|authorization/i);
    await page.reload();
    await $('#btn-new-project').waitFor({state:'attached'});
    await $('[data-scheme-step="result"]').first().click();
    assert.equal((await state()).calls.length,0);
    assert.equal((await state()).reviews.length,0);
    assert.equal(await $('#btn-regenerate-scheme').textContent(),'继续复核方案');
    await sequence({...length,review:true});
    await regenerate();await done();
    assert.equal((await state()).calls.length,0);
    assert.deepEqual((await state()).reviews.map(r=>r.think.type),['enabled','disabled']);
    assert.match((await stored()).text,/传感器故障/);
    assert.equal(await $('#btn-regenerate-scheme').textContent(),'重新生成');
    // Regain connectivity in this tab. The timer may run, but no API
    // request can leave the page while the browser reports offline.
    await sequence(ok(newer));
    await page.context().setOffline(true);
    await page.waitForFunction(()=>!navigator.onLine);
    await regenerate();
    await page.waitForFunction(()=>window.stages.some(s=>s.includes('网络已断开')));
    assert.equal((await state()).calls.length,0);
    await page.context().setOffline(false);
    await done();
    assert.equal((await state()).calls.length,1);
    assert.equal((await state()).reviews.length,1);
    assert.match((await stored()).text,/传感器故障/);
    await sequence(ok(draft),{review:true,wait:true});
    await regenerate();
    await page.waitForFunction(()=>window.reviews.length===1);
    await $('#btn-stop-scheme').click();await done();
    assert.match((await stored()).text,/传感器故障/);
    assert.equal(await $('#btn-regenerate-scheme').textContent(),'重新生成');
    await sequence(ok(draft),{review:true,status:402,error:'no balance'});
    await regenerate();await done();
    await $('[data-scheme-step="input"]').first().click();
    assert.equal(await $('#scheme-resume').isVisible(),true);
    await $('#scheme-title-input').fill('新的环境监测课题');
    assert.equal(await $('#scheme-resume').isVisible(),false);
    assert.equal(await $('#scheme-form button[type="submit"]').textContent(),'生成方案');
    await $('#scheme-title-input').fill(draft.title);
    await $('[data-scheme-step="result"]').first().click();
    await sequence({...ok(draft),cut:true});
    await regenerate();await done();
    assert.match(await status(),/已生成/);
    assert.equal((await state()).calls.length,1);
    const final=await stored();
    assert.match(final.text,/正常运行时/);
    assert.doesNotMatch(final.text,/private analysis/);
    await sequence(hold);
    await regenerate();
    await $('#btn-stop-scheme').waitFor();
    await page.reload();
    await $('[data-scheme-step="result"]').first().click();
    assert.match(await status(),/已生成/);
    assert.equal((await stored()).text,final.text);
    assert.equal(await $('#btn-stop-scheme').isVisible(),false);
    assert.deepEqual(errors,[]);
    assert.deepEqual(blocked,[]);
    console.log('Scheme page passed: progress, cancel, inputs, stream, independent review, interrupted review, reload, resume without re-drafting, changed requirements, old plan protection.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
