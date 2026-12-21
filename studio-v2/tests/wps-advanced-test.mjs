import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {resolvePaperLayout} from '../paper-layout.js';
const require=createRequire(import.meta.url);
const JSZip=require('../vendor/jszip.min.js');
globalThis.docx=require('../vendor/docx.umd.js');
require('../docx-export.js');

const layout=resolvePaperLayout({
  body:{pt:12.5,line:'atLeast',exact:21,cn:'宋体',latin:'Arial',tracking:.4,scale:95,position:.5,
    leftChars:1,rightChars:1.5,widow:false,keepLines:true},
  h4:{pt:11.5,keepNext:false,breakBefore:true},
  header:{text:'本科毕业设计',headPt:10,front:'upper',scope:'body',evenOdd:true,evenText:'电气与信息工程学院',
    evenAlign:'left',evenSide:'left',side:'right',hideFirst:true,chapterTitle:true},
  margins:{landscape:'2.2',mirror:true},
  num:{levels:'4',figureList:true,tableList:true},
  eq:{rightNumber:true},
});
const input={title:'温室环境监测系统排版样稿',abstractCn:'本文使用温湿度数据演示系统的采集和显示过程。',
  titleEn:'Greenhouse Monitor',abstractEn:'A demonstration of data acquisition and display.',keywords:'控制器；采集；显示',
  keywordsEn:'controller, monitoring, display',wps:true,layout,chapters:[
    {id:'1',title:'绪论',content:'1.1 课题背景\n\n传感器采集环境数据，显示屏呈现结果。'},
    {id:'2',title:'系统设计',content:[
      '2.1 系统总体设计','读数通过单线接口传输，见图2-1。','图2-1 采集与显示框图','2.2 测量数据传输',
      '2.2.1 接口设计','**2.2.1.1 接口连接**','控制器引脚分配见表2-1。','表2-1 模块引脚分配',
      '| 器件 | 信号 |\n|---|---|\n| 温度传感器 | DATA |','T = A + B （2-1）',
      '2.3 控制流程','程序在触发采集后刷新画面。','192.168.1.1 为本例网关地址。'
    ].join('\n\n')},
    {id:'3',title:'硬件设计',content:'3.1 主控接口\n\n显示器通过 I2C 与主控连接，见图3-1。\n\n图3-1 主控连接电路图'}
  ],references:[{formatted:'示例资料 [M]. 2025.'}],acknowledgment:'感谢指导老师。'};
const legacy=resolvePaperLayout({styles:{body:{pt:9,line:'exact',exact:18},ref:{indent:2}}});
assert.equal(legacy.body.pt,9);
assert.equal(legacy.ref.hang,true);
assert.equal(legacy.num.levels,'3');
assert.equal(legacy.header.evenOdd,false);
assert.equal(legacy.body.scale,100);
assert.equal(resolvePaperLayout({body:{cn:'bad;font}',scale:-1,pt:99}}).body.cn,'宋体');
const layouts=[layout,resolvePaperLayout({margins:{landscape:'2、3',grid:true,gridPitch:18},
  num:{figureList:true},header:{text:'学校',hideTocNumber:true,evenOdd:true,evenText:'学院'},body:{hang:true,indent:1.5,tracking:-.2,position:-1}}),legacy];
for(const [i,spec] of layouts.entries()){
  const blob=await PaperDocx.buildPaperDocx({...input,layout:spec});
  const bytes=new Uint8Array(await blob.arrayBuffer());
  if(process.env.WPS_ADV_OUT){
    await mkdir(process.env.WPS_ADV_OUT,{recursive:true});
    await writeFile(join(process.env.WPS_ADV_OUT,'school-'+(i+1)+'.docx'),bytes,{flag:'wx'});
  }
  const zip=await JSZip.loadAsync(bytes);
  const xml=await zip.file('word/document.xml').async('string');
  const styleXml=await zip.file('word/styles.xml').async('string');
  const settings=await zip.file('word/settings.xml').async('string');
  const headers=(await Promise.all(zip.file(/^word\/header\d+.xml/).map(f=>f.async('string')))).join('');
  const style=id=>styleXml.match(new RegExp('<w:style\\b[^>]*w:styleId="'+id+'"[^>]*>[\\s\\S]*?<\\/w:style>'))?.[0]||'';
  const body=style('1'),h4=style('6');
  const sections=xml.match(/<w:sectPr>[\s\S]*?<\/w:sectPr>/g);
  const styles=Array.from(styleXml.matchAll(/<w:style\b[^>]*w:styleId="([^"]+)"/g),m=>m[1]);
  assert.equal(styles.length,new Set(styles).size);
  assert.doesNotMatch(styleXml,/w:color w:val="(?!000000)/);
  assert.match(h4,/w:name w:val="heading 4"/);
  assert.match(xml,/w:pStyle w:val="6"/);
  assert.equal((xml.match(/w:pStyle w:val="6"/g)||[]).length,1);
  if(i===0){
    assert.equal(sections.length,5);
    assert.match(xml,/TOC \\h \\o &quot;1-4&quot;/);
    assert.match(xml,/TOC \\c &quot;图&quot;/);
    assert.match(xml,/TOC \\c &quot;表&quot;/);
    assert.doesNotMatch(xml,/(?:PAGEREF |w:anchor=")(?:Fig|Tab)Caption/);
    assert.match(xml,/w:pStyle w:val="TOC4"/);
    assert.match(xml,/w:tab w:val="center"/);
    assert.match(sections[2],/w:titlePg/);
    assert.match(sections[2],/w:start="1"/);
    assert.match(sections[3],/w:orient="landscape"/);
    assert.doesNotMatch(sections.slice(3).join(''),/w:pgNumType[^>]*w:start=|w:titlePg/);
    assert.match(sections[4],/w:orient="portrait"/);
    assert.match(settings,/<w:evenAndOddHeaders\/>/);
    assert.match(settings,/w:mirrorMargins/);
    assert.match(headers,/STYLEREF 1/);
    assert.match(headers,/电气与信息工程学院/);
    assert.match(body,/w:sz w:val="25"/);
    assert.match(body,/w:spacing w:val="8"/);
    assert.match(body,/w:w w:val="95"/);
    assert.match(body,/w:position w:val="1"/);
    assert.match(body,/w:lineRule="atLeast"/);
    assert.match(body,/w:line="420"/);
    assert.match(body,/w:leftChars="100"/);
    assert.match(body,/w:rightChars="150"/);
    assert.match(body,/w:keepLines\//);
    assert.match(body,/w:widowControl w:val="false"/);
    assert.match(h4,/w:pageBreakBefore\//);
    assert.match(h4,/w:keepNext w:val="false"/);
  }else if(i===1){
    assert.match(xml,/w:linePitch="360"/);
    assert.match(body,/w:hangingChars="150"/);
    assert.match(body,/w:position w:val="-2"/);
    assert.match(body,/w:spacing w:val="-4"/);
    assert.equal((xml.match(/w:orient="landscape"/g)||[]).length,1);
    assert.doesNotMatch(xml,/TOC \\c &quot;表&quot;/);
  }else{
    assert.equal(sections.length,3);
    assert.doesNotMatch(xml,/w:orient="landscape"|TOC \\c|w:pStyle w:val="TOC4"/);
    assert.match(body,/w:lineRule="exact"/);
    assert.match(body,/w:sz w:val="18"/);
  }
}
console.log('WPS advanced layouts passed, including legacy profile and figure/table indexes.');
