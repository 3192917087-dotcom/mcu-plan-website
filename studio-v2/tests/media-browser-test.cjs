const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const JSZip = require('../vendor/jszip.min.js');
const srv = spawn(process.execPath,[path.join(__dirname,'mock-server.mjs'),'8758'],{windowsHide:true});
const out=path.join(__dirname,'output');
fs.mkdirSync(out,{recursive:true});
srv.stderr.on('data', data=>console.error(String(data)));
srv.stdout.once('data', async () => {
  let browser;
  try {
    browser=await chromium.launch({channel:'msedge',headless:true});
    const page=await browser.newPage();
    await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8758/')?r.continue():r.abort());
    await page.setContent('<style>@page{size:800px 440px;margin:0}body{display:flex;justify-content:space-between;margin:24px;font-family:Arial,sans-serif}section{text-align:center;width:340px}p{padding:30px;border:3px solid black;font-size:22px}</style><section><h2>DHT11接口电路</h2><p><svg viewBox="0 0 250 130" xmlns="http://www.w3.org/2000/svg"><path d="M0 55H70M0 82H70M175 55H249M124 104V120M110 120H137M114 125H133M118 130H129" fill="none" stroke="#004899" stroke-width="2"/><rect x="70" y="30" width="105" height="74" stroke="#cf4222" stroke-width="2" fill="white"/><text x="78" y="72">DHT11</text><text x="3" y="48">VCC</text><text x="196" y="48">PA1</text><text x="4" y="106">GND</text></svg></p></section><section><h2>OLED接口电路</h2><p>SDA —— OLED —— SCL<br><br>VCC</p></section>');
    const pdf=await page.pdf({preferCSSPageSize:true});
    await page.setContent('<style>@page{size:920px 620px;margin:0}body{margin:15px;display:grid;grid-template-columns:repeat(3,1fr);gap:36px;text-align:center;font:12px Arial}h2{font-size:32px;font-style:italic;margin:4px}p{padding:20px;border:2px solid black;line-height:21px}</style>'+
      ['驱动','屏幕','蓝牙通信','直流电机','手势检测','按键电路'].map((label,i)=>
        '<section><h2>'+label+'</h2><p>VCC '+['TB6612','OLED','HC-05','MD','PAJ7620U2','K27'][i]+'<br>PA'+i+'<br>GND</p></section>').join(''));
    const mixedTitles = await page.pdf({preferCSSPageSize:true});
    await page.setContent('<style>@page{size:900px 400px;margin:0}body{display:flex;justify-content:space-between}p{border:2px solid black;margin:55px;padding:60px}</style><p>U1<br>DHT11<br>PB9</p><p>U2<br>SG90<br>PA1</p>');
    const noTitles=await page.pdf({preferCSSPageSize:true});
    await page.goto('http://127.0.0.1:8758/studio-v2/');
    const groups = await page.evaluate(async buffers=>{
      const {readCircuitPage}=await import('./paper-media.js');
      const result=[];
      for(const data of buffers){
        const pdf=await pdfjsLib.getDocument({data:Uint8Array.from(data)}).promise;
        const page=await pdf.getPage(1);
        const crops=await readCircuitPage(page,await page.getTextContent(),'电路.pdf',1,['DHT11','SG90']);
        result.push(crops.map(({label,notes})=>[label,notes]));
        await pdf.destroy();
      }
      return result;
    },[[...mixedTitles],[...noTitles]]);
    console.log('schematic layouts',groups);
    assert.equal(groups[0].length,6);
    for(const [i,label] of ['驱动','屏幕','蓝牙通信','直流电机','手势检测','按键电路'].entries()){
      const notes=groups[0].find(([name])=>name===label)?.[1] || '';
      assert.deepEqual(notes.match(/PA[0-9]/g),['PA'+i]);
    }
    assert.equal(groups[1].length,2);
    assert.ok(groups[1].some(([,text])=>text.includes('DHT11') && text.includes('PB9') && !text.includes('SG90')));
    const result=await page.evaluate(async (data)=>{
      const {readCircuitPage,paperImages}=await import('./paper-media.js');
      const pdf=await pdfjsLib.getDocument({data:Uint8Array.from(data)}).promise;
      const page=await pdf.getPage(1);
      const crops=await readCircuitPage(page,await page.getTextContent(),'测试.pdf',1);
      const artifacts=[
        {title:'DHT11器件图',type:'device-image',figureNumber:'图2-1'},
        {title:'DHT11接口电路图',type:'circuit',figureNumber:'3-1'},
        {title:'缺图样例',type:'device-image',figureNumber:'3-2'},
      ];
      const images=await paperImages({id:'sample',paper:{materials:{schematicFiles:[{crops}]},artifacts}});
      const body=artifacts.map(a=>{const title=('图'+a.figureNumber.replace('图','')+' '+a.title);return '【非正文·插图位置：'+title+'】\n【非正文结束】\n'+title}).join('\n');
      const flow=['【非正文·Mermaid图：图4-1 主程序流程图】','```mermaid','flowchart TD','A([开始]) --> B[初始化] --> C[采集温度] --> D{超限吗}','D -->|是| E[报警]','D -->|否| F[刷新显示]','E --> F','F --> G([结束])','```','【非正文结束】','图4-1 主程序流程图'].join('\n');
      const tasks=[];
      const blob=await PaperDocx.buildPaperDocx({title:'本地图文导出检查',wps:true,images,onFigureTask:task=>tasks.push(task),chapters:[{id:'2',title:'验证',content:body+'\n'+flow}]});
      const f=new FileReader();
      const url=await new Promise((resolve,reject)=>{f.onload=()=>resolve(f.result);f.onerror=reject;f.readAsDataURL(blob)});
      return {tasks,keys:Object.keys(images),labels:crops.map(c=>c.label),png:crops[0]?.image,doc:url.split(',')[1]};
    }, Array.from(pdf));
    const doc=Buffer.from(result.doc,'base64');
    fs.writeFileSync(path.join(out,'media.docx'),doc);
    const zip=await JSZip.loadAsync(doc);
    const embedded=Object.values(zip.files).find(v=>v.name.endsWith('.png'));
    assert.deepEqual(await embedded.async('nodebuffer'),Buffer.from(result.png.split(',')[1],'base64'),'保留引脚和所有元件文字');
    if(result.png)fs.writeFileSync(path.join(out,'dht11-crop.png'),Buffer.from(result.png.split(',')[1],'base64'));
    const xml=await zip.file('word/document.xml').async('string');
    const words=xml.replace(/<[^>]+>/g,'');
    console.log(result.labels,result.keys,words.slice(-420));
    assert.deepEqual(result.keys,['2-1','3-1']);
    assert.equal(result.labels.length,2);
    assert.equal((xml.match(/<w:drawing>/g)||[]).length,2);
    assert.equal(result.tasks.length,2);
    assert.deepEqual(result.tasks[0],{number:'3-2',title:'缺图样例',prompt:''});
    assert.equal(result.tasks[1].number,'4-1');
    for(const word of ['开始','结束','沿“是”分支','沿“否”分支','返回「采集温度」']) assert.ok(result.tasks[1].prompt.includes(word),word);
    assert.doesNotMatch(xml,/非正文|插图位置|WPS 在线绘图提示|沿“是”分支|采集温度|flowchart TD/);
    assert.match(words,/图3-2 缺图样例/);
    assert.match(words,/图4-1 主程序流程图/);
  } catch(e){console.error(e);process.exitCode=1}
  finally{await browser?.close();srv.kill()}
});
