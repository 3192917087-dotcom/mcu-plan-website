import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolvePaperLayout} from '../paper-layout.js';

const require = createRequire(import.meta.url);
const JSZip = require('../vendor/jszip.min.js');
globalThis.docx = require('../vendor/docx.umd.js');
require('../docx-export.js');

const table = '| 模块 | 信号 |\n|---|---|\n| 按键 | GPIO |';
const chapters = [
  {id:'2',title:'总体方案设计',content:[
    '2.1 系统需求','2.1.1 采集与显示','结构如图2-3所示，接口详见表 2.4。',
    '【非正文·插图位置：图2-3 结构图】','【非正文结束】',
    '信号传输方向如图2-3所示，图2-3中实线表示数据流。',
    '模块与引脚的分配见表2-4。', table,
    '图2-5 所示的接口可用于连接显示模块。','**图 2.5　中文显示模块**',
    '图2-5 中文显示模块','串口参数见表2-8。',table,'表2-8 串口设置',
    '未写完的部分见图2-90。','参考文献[1]。'
  ].join('\n\n')},
  {id:'3',title:'硬件设计',content:[
    '3.1 接口电路','接口见图3-1和表3-1，结构见图2-3。','图3-1 接口电路',table,
    '测量结果见表3-2。','表3-2 测量项目',table
  ].join('\n\n')}
];
const source = JSON.stringify(chapters);
const text = xml => xml.replace(/<[^>]+>/g,'');
const all = (xml,rx) => [...xml.matchAll(rx)].map(match => match[1]);
// Reusing one media file is valid, but each placement needs its own drawing
// identifiers, including when chapter-based caption numbering starts over.
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const sampleImage = { data:pixel, width:1, height:1, type:'png', name:'测试 & 示意图' };
const images = { '2-3':sampleImage, '2-5':sampleImage, '3-1':sampleImage };
const labels = ['3-1','3.1',' 3-1',' 3.1','3–1',' 3–1','1',' 1'];
let passed = 0;
for (const levels of ['1','2','3']) {
  for (const label of labels) {
    const layout = resolvePaperLayout({styles:{num:{levels,label},body:{pt:9,line:'exact',exact:20},header:{text:'毕业设计 & 排版'}}});
    const blob = await PaperDocx.buildPaperDocx({layout,wps:true,title:'自动编号测试',chapters,images,
      references:[{formatted:'文献条目'}],
      artifacts:[{chapterId:'2',tableNumber:'2-4',title:'模块接口分配',type:'pin-table'}]});
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const doc = await zip.file('word/document.xml').async('string');
    const drawings = all(doc, /<wp:docPr\b[^>]*?\bid="(\d+)"/g);
    const pictures = all(doc, /<pic:cNvPr\b[^>]*?\bid="(\d+)"/g);
    assert.equal(drawings.length, 3);
    assert.equal(pictures.length, 3);
    assert.equal(new Set([...drawings, ...pictures]).size, 6, 'Drawing IDs must be unique even for repeated images');
    const rels = await zip.file('word/_rels/document.xml.rels').async('string');
    const embedded = all(doc, /<a:blip\b[^>]*?r:embed="([^"]+)"/g);
    assert.equal(embedded.length, 3);
    for (const id of embedded) assert.ok(rels.includes('Id="' + id + '"'), 'Missing image relationship ' + id);
    const styles = await zip.file('word/styles.xml').async('string');
    assert.equal(JSON.stringify(chapters),source);
    for (const file of zip.file(/^word\/[^/]+\.xml$/)) {
      const xml = await file.async('string');
      for (const tag of all(xml,/(<w:color\b[^>]+>)/g)) assert.equal(tag,'<w:color w:val="000000"/>');
    }
    assert.match(styles,/w:styleId="ThesisTableCaption"/);
    assert.ok(doc.includes('TOC \\h \\o &quot;1-'+levels+'&quot;'));
    assert.equal(all(doc,/w:instr=" PAGEREF (PaperToc\d+)/g).length,[0,3,5,6][levels]);
    assert.equal(all(doc,/<w:tbl()>/g).length,4);
    const starts = all(doc,/<w:bookmarkStart [^>]*w:id="(\d+)"/g);
    const ends = all(doc,/<w:bookmarkEnd w:id="(\d+)"/g);
    assert.equal(new Set(starts).size,starts.length);
    assert.deepEqual(starts.sort(),ends.sort());
    const bookmarks = new Set(all(doc,/<w:bookmarkStart w:name="([^"]+)"/g));
    const refs = all(doc,/w:instr="REF ((?:Tab|Fig)Caption\d+)/g);
    assert.ok(refs.length>=10);
    assert.equal(refs.filter(id=>id==='FigCaption1').length,4);
    for (const ref of refs) assert.ok(bookmarks.has(ref),ref);
    const seq = all(doc,/w:instr="(SEQ [图表][^"]+)"/g);
    const continuous = label.trim()==='1';
    assert.equal(seq.filter(c=>c.startsWith('SEQ 图')).length,3);
    assert.equal(seq.filter(c=>c.startsWith('SEQ 表')).length,4);
    assert.ok(seq.every(c=>c.endsWith('\\s 1')===!continuous));
    const prefix = (c,i) => (label.startsWith(' ')?' ':'') + (continuous?'':c+(label.includes('.')?'.':label.includes('–')?'–':'-')) + i;
    const visible = text(doc);
    assert.doesNotMatch(doc,/插图位置|前述图示|【非正文|Abstract pending|摘要内容待补充/);
    assert.ok(visible.includes('信号传输方向见图'+prefix(2,1)+'，图'+prefix(2,1)+'中实线表示数据流。'));
    for (const item of ['图'+prefix(2,1)+' 结构图','表'+prefix(2,1)+' 模块接口分配',
      '表'+prefix(2,2)+' 串口设置','图'+prefix(2,2)+'　中文显示模块',
      '接口见图'+prefix(3,continuous?3:1)+'和表'+prefix(3,continuous?3:1)+'，结构见图'+prefix(2,1)+'。',
      '表'+prefix(3,continuous?3:1)+' 模块与信号一览表','未写完的部分见图2-90。']) {
      assert.ok(visible.includes(item),item+' missing from '+visible);
    }
    assert.equal(all(doc,/(<w:bookmarkStart w:name="(?:Fig|Tab)Caption\d+" w:id="\d+"\/><w:fldSimple w:instr="SEQ )/g).length,7);
    passed++;
  }
}
assert.equal(resolvePaperLayout({body:{pt:10000},num:{label:'foo'}}).body.pt,12);
assert.equal(resolvePaperLayout({num:{label:'foo'}}).num.label,'3-1');
console.log('WPS DOCX matrix passed',passed);

// A school with Roman-numbered abstracts, a separate unnumbered TOC,
// left and right header text, and native half-line heading spacing.
const splitLayout=resolvePaperLayout({
  num:{englishTitle:'hide',titleGap:'full',headingGap:'full'},
  header:{scope:'body',text:'学校',rightTitle:true,hideTocNumber:true},
  margins:{mirror:true},h2:{spaceUnit:'line',before:.5,after:.5},
  cnk:{labelBold:false,labelFont:'黑体'},
});
const draft=await PaperDocx.buildPaperDocx({title:'测试题目',titleEn:'Sample Title',keywords:'传感器',layout:splitLayout,wps:true,chapters});
const packageFile=await JSZip.loadAsync(await draft.arrayBuffer());
const contents=await packageFile.file('word/document.xml').async('string');
const styleXml=await packageFile.file('word/styles.xml').async('string');
assert.ok((await packageFile.file('word/settings.xml').async('string')).includes('<w:mirrorMargins/>'));
assert.equal((contents.match(/<w:sectPr>/g)||[]).length,4);
assert.equal((contents.match(/<w:headerReference /g)||[]).length,1);
assert.equal((contents.match(/Sample Title/g)||[]).length,1);
assert.match(styleXml,/w:beforeLines="50" w:afterLines="50"/);
assert.ok(text(contents).includes('2.1　系统需求'));
assert.ok(text(contents).includes('图2-1　结构图'));
const header=await packageFile.file(/^word\/header\d+\.xml$/)[0].async('string');
assert.match(header,/学校.*<w:tab\/>.*测试题目/s);
assert.equal((await Promise.all(packageFile.file(/^word\/footer\d+\.xml$/).map(f=>f.async('string')))).filter(value=>value.includes('PAGE')).length,2);
