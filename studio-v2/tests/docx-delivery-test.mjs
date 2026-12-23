import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolvePaperLayout} from '../paper-layout.js';

const require=createRequire(import.meta.url);
const JSZip=require('../vendor/jszip.min.js');
globalThis.docx=require('../vendor/docx.umd.js');
require('../docx-export.js');

const graph=['~~~mermaid','flowchart TD','A([开始]) --> B[采集温度] --> C([结束])','~~~'].join('\n');
const chapters=[
  {id:'1',title:'不应出现的空章节',content:'【当前稿说明：本章尚未生成】'},
  {id:'2',title:'不应出现的说明章节',content:'【非正文·说明】\n内部说明\n【非正文结束】'},
  {id:'4',title:'软件设计',content:[
    '系统主循环如图4-5所示。','【图4-5 待插入】',
    '【非正文·Mermaid流程图：图4-5 主程序流程图】','内部说明',graph,'【非正文结束】',
    '传感器读取步骤如图4-5所示。','图4-5 主程序流程图','图4-5 主程序流程图',
    '【非正文·插图位置：图4-6 界面照片】','仅供本地操作员查看','【非正文结束】',
    '图4-6 界面照片','温控步骤见图4-9。',graph,'图4-9 温控流程图','系统自动更新温度显示。',
  ].join('\n')},
];
const snapshot=JSON.stringify(chapters);
const references=[{formatted:'示例文献[J]. [出版信息待补充：页码]'}];
for(const label of ['3-1',' 3.1','1']){
  const tasks=[];
  const layout=resolvePaperLayout({num:{label,figureList:true},header:{hideTocNumber:true}});
  const blob=await PaperDocx.buildPaperDocx({
    layout,chapters,references,title:'交付稿检查',
    abstractCn:'摘要内容待补充。',abstractEn:'Abstract pending.',onFigureTask:task=>tasks.push(task),
  });
  assert.equal(JSON.stringify(chapters),snapshot);
  const zip=await JSZip.loadAsync(await blob.arrayBuffer());
  const xml=await zip.file('word/document.xml').async('string');
  const words=xml.replace(/<[^>]+>/g,'');
  assert.doesNotMatch(xml,/非正文|插图位置|待插入|内部说明|操作员|尚未生成|不应出现|摘要内容待补充|Abstract pending|出版信息待补充|flowchart|mermaid|采集温度|请绘制/i);
  assert.match(words,/系统自动更新温度显示/);
  assert.match(words,/示例文献\[J\]/);
  assert.equal((xml.match(/w:instr="SEQ 图/g)||[]).length,3);
  assert.equal((xml.match(/w:instr="REF FigCaption1/g)||[]).length,2);
  assert.equal((xml.match(/<w:sectPr>/g)||[]).length,3);
  const paragraphs=Array.from(xml.matchAll(/<w:p>.*?<\/w:p>/gs),m=>m[0]);
  const captions=paragraphs.filter(p=>p.includes('w:instr="SEQ 图'));
  assert.equal(captions.length,3);
  for(const caption of captions){
    const blank=paragraphs[paragraphs.indexOf(caption)-1];
    assert.match(blank,/<w:keepNext/);
    assert.doesNotMatch(blank,/<w:t[ >]/);
  }
  const prefix=label==='1'?'':label.includes('.')?'4.':'4-';
  assert.deepEqual(tasks.map(t=>t.number),[1,2,3].map(n=>prefix+n));
  assert.deepEqual(tasks[1],{number:prefix+'2',title:'界面照片',prompt:''});
  for(const task of [tasks[0],tasks[2]]){
    assert.equal(typeof task.prompt,'string');
    assert.match(task.prompt,/请绘制.*\n[\s\S]*采集温度/);
  }
  assert.match(tasks[0].prompt,/持续循环/);
}
console.log('Clean DOCX, editable figure slots, drawing tasks and source draft checks passed.');
