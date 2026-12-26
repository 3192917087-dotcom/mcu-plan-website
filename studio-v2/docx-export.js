'use strict';

const {
  AlignmentType,
  Bookmark,
  BorderStyle,
  Document,
  DocumentGridType,
  Footer,
  Header,
  Tab,
  InternalHyperlink,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  LineRuleType,
  NumberFormat,
  NumberedItemReference,
  SimpleField,
  PageBreak,
  PageNumber,
  PageOrientation,
  Packer,
  Paragraph,
  SectionType,
  Table,
  TableCell,
  TableLayoutType,
  TableOfContents,
  TableRow,
  TextRun,
  VerticalAlign,
  VerticalAlignSection,
  WidthType,
  convertMillimetersToTwip,
} = globalThis.docx || {};

if (!Document || !Packer || !Bookmark || !NumberedItemReference || !SimpleField) {
  throw new Error('DOCX 浏览器组件加载失败');
}

const PAGE_WIDTH = convertMillimetersToTwip(210);
const PAGE_HEIGHT = convertMillimetersToTwip(297);
const MARGIN_TOP = convertMillimetersToTwip(25);
const MARGIN_BOTTOM = convertMillimetersToTwip(25);
const MARGIN_LEFT = convertMillimetersToTwip(30);
const MARGIN_RIGHT = convertMillimetersToTwip(25);
const HEADER_DISTANCE = convertMillimetersToTwip(15);
const FOOTER_DISTANCE = convertMillimetersToTwip(17.5);
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT;
const BODY_LINE = 360;
const BODY_FIRST_LINE = 480;
const TABLE_CELL_MARGIN = 100;
const CN_BODY_FONT = '宋体';
const CN_HEADING_FONT = '黑体';
const LATIN_FONT = 'Times New Roman';

const FONT_BODY = { ascii: LATIN_FONT, hAnsi: LATIN_FONT, eastAsia: CN_BODY_FONT, cs: LATIN_FONT };
const FONT_HEADING = { ascii: LATIN_FONT, hAnsi: LATIN_FONT, eastAsia: CN_HEADING_FONT, cs: LATIN_FONT };
const FONT_LATIN = { ascii: LATIN_FONT, hAnsi: LATIN_FONT, eastAsia: LATIN_FONT, cs: LATIN_FONT };
let ACTIVE_REFERENCE_BOOKMARKS = null;

// WPS生成的本科论文模板使用下面这组内置样式身份。仅把样式显示名称写成
// “正文/标题 1”仍可能被WPS当成另一套样式，因此导出时统一改为真实内置ID。
const WPS_BUILTIN_PARAGRAPH_STYLES = [
  { from: 'Normal', to: '1', name: 'Normal' },
  { from: 'Heading1', to: '2', name: 'heading 1' },
  { from: 'Heading2', to: '3', name: 'heading 2' },
  { from: 'Heading3', to: '4', name: 'heading 3' },
  { from: 'Heading4', to: '6', name: 'heading 4' },
  { from: 'Caption', to: '5', name: 'caption' },
];

function cleanText(value, maxLength = 200000) {
  return String(value || '')
    .replace(/\u0000/g, '')
    .replace(/\r\n?/g, '\n')
    .slice(0, maxLength)
    .trim();
}

function normalizedFigureKey(major, minor) {
  return `${Number(major)}-${Number(minor)}`;
}

// Legacy drafts can go directly to this exporter without the online editor.
// Count introductions across chapters. Keep references live for WPS and leave
// diagram source, captions and table contents unchanged.
function normalizeRepeatedFigureIntroductions(value, seen = new Set()) {
  const source = String(value || '').replace(/\r\n?/g,'\n');
  const protectedText=/(【非正文(?:·[^】]*)?】[\s\S]*?【非正文结束】|(?:\x60{3}|~~~)[\s\S]*?(?:\x60{3}|~~~)|^[ \t]*(?:\|.*\||[图表]\s*\d+\s*[-－—–.．]\s*\d+[ \t]+[^\n。]+)[ \t]*$)/gm;
  return source.replace(/【\s*图\s*\d+\s*[-－—–.．]\s*\d+[^】\n]*(?:待插入|待添加|预留)[^】\n]*】/g,'')
    .split(protectedText).map((part,i)=>i%2 ? part : part.replace(
      /如(?:下)?([图表])[ \t]*(\d+)[ \t]*[-－—–.．][ \t]*(\d+)[ \t]*(?:中)?所示/g,
      (full,label,major,minor,offset,text)=>{
        const id=label+normalizedFigureKey(major,minor);
        const after=text.slice(offset+full.length);
        if(after.startsWith('的'))return id+'中';
        if(/^(?:[一两二三四五六七八九十\d]+(?:个|路|组|种|项|条|只|位|台|根|列)|(?:控制|接线|硬件|程序|测试)?(?:电路|流程|参数|条件|接口|端口|信号|引脚|方案|步骤|结构|状态|数据|方法|规则|关系|波形|路径)|GPIO\b)/i.test(after))return id+'中的';
        if(/^可(?:以)?(?:知|看出|发现)/.test(after))return '由'+id;
        if(!seen.has(label)){seen.add(label);return '如'+id+'所示';}
        if(/[，,]/.test(text[offset+full.length]||'') && /(?:^|[。\n])\s*$/.test(text.slice(0,offset)))return '从'+id+'可以看出';
        return '见'+id;
      })).join('').replace(/\n{3,}/g,'\n\n').trim();
}

function normalizeEnglishKeywords(value) {
  // 只改每个词条的开头，保留词组内部大小写和 pH、iOS、microSD 等惯用写法。
  return String(value || '').trim().replace(
    /(^|[;；,，、\n])([\s"'“‘（(\[]*)([a-z])(?![a-z]*[A-Z])/g,
    (_, separator, prefix, initial) => separator + prefix + initial.toUpperCase(),
  );
}

function normalizePayload(input = {}) {
  const seenIntroductions=new Set();
  const chapters = (Array.isArray(input.chapters) ? input.chapters : [])
    .map((chapter, index) => ({
      id: cleanText(chapter?.id || index + 1, 20),
      title: cleanText(chapter?.title || `第${index + 1}章`, 200),
      content: normalizeRepeatedFigureIntroductions(cleanText(chapter?.content, 300000).replace(/【当前稿说明：本章尚未生成】/g,''),seenIntroductions),
    }))
    .filter(chapter => chapter.content);
  const references = (Array.isArray(input.references) ? input.references : [])
    .map(reference => ({
      authors: Array.isArray(reference?.authors)
        ? reference.authors.map(author => cleanText(author, 100)).filter(Boolean).join('，')
        : cleanText(reference?.authors, 300),
      title: cleanText(reference?.title, 500),
      documentType: cleanText(reference?.documentType || reference?.type, 20).toUpperCase(),
      source: cleanText(reference?.source || reference?.containerTitle || reference?.publication?.containerTitle, 500),
      year: cleanText(reference?.year || reference?.publication?.year, 20),
      volume: cleanText(reference?.volume || reference?.publication?.volume, 50),
      issue: cleanText(reference?.issue || reference?.publication?.issue, 50),
      pages: cleanText(reference?.pages || reference?.publication?.pages, 100),
      institution: cleanText(reference?.institution || reference?.publication?.institution, 500),
      publisher: cleanText(reference?.publisher || reference?.publication?.publisher, 500),
      place: cleanText(reference?.place || reference?.publication?.place, 200),
      formatted: cleanText(reference?.formatted || reference?.formattedCitation || reference?.raw, 2000)
        .replace(/^\s*\[\d+\]\s*/, '').replace(/\s*\[出版信息待补充[：:][^\]]*\]$/, ''),
    }))
    .filter(reference => reference.authors || reference.title || reference.formatted);
  return {
    title: cleanText(input.title || '单片机本科毕业论文', 300),
    titleEn: cleanText(input.titleEn, 500),
    abstractCn: cleanText(input.abstractCn, 10000).replace(/^摘要内容待补充。?$/,''),
    abstractEn: cleanText(input.abstractEn, 15000).replace(/^Abstract pending\.?$/i,''),
    keywords: cleanText(input.keywords, 1000),
    keywordsEn: normalizeEnglishKeywords(cleanText(input.keywordsEn, 1500)),
    acknowledgment: cleanText(input.acknowledgment, 10000),
    chapters,
    references,
  };
}

function bounded(value,min,max,fallback) {
  const n=Number(value);
  return Number.isFinite(n) && n>=min && n<=max ? n : fallback;
}

// Keep all measurements local to this document; simultaneous exports must not share a template.
function paperGeometry(layout,landscape=false) {
  const m=layout?.margins || {}, h=layout?.header || {};
  const cm=(n,lo,hi,def)=>convertMillimetersToTwip(10*bounded(n,lo,hi,def));
  const margin={
    top:cm(m.top,1,6,2.5),bottom:cm(m.bottom,1,6,2.5),
    left:cm(m.left,1,5,3),right:cm(m.right,1,5,2.5),
    header:cm(h.top,.5,4,1.5),footer:cm(h.distance,.5,4,1.75),
    gutter:cm(m.bind,0,2,0),
  };
  return {margin,landscape,width:(landscape?PAGE_HEIGHT:PAGE_WIDTH)-margin.left-margin.right-margin.gutter};
}

function pageSetup({ pageNumbers, geometry } = {}) {
  return {
    size: { width: PAGE_WIDTH, height: PAGE_HEIGHT, orientation: geometry?.landscape?PageOrientation.LANDSCAPE:PageOrientation.PORTRAIT },
    margin: geometry?.margin || {
      top: MARGIN_TOP,
      bottom: MARGIN_BOTTOM,
      left: MARGIN_LEFT,
      right: MARGIN_RIGHT,
      header: HEADER_DISTANCE,
      footer: FOOTER_DISTANCE,
      gutter: 0,
    },
    ...(pageNumbers ? { pageNumbers } : {}),
  };
}

function pageNumberFooter(visible=true,side) {
  // An explicit blank footer breaks inheritance from a preceding numbered section.
  if (!visible) return new Footer({children:[new Paragraph({style:'ThesisPageNumber',children:[]})]});
  return new Footer({
    children: [new Paragraph({
      style: 'ThesisPageNumber',
      ...(side?{alignment:paperAlignment[side]}:{}),
      children: [new TextRun({ children: [PageNumber.CURRENT] })],
    })],
  });
}

function bodyRun(text, options = {}) {
  const run = { text };
  if (options.font) run.font = options.font;
  if (options.size) run.size = options.size;
  if (options.bold) run.bold = true;
  if (options.italics) run.italics = true;
  if (options.superScript) run.superScript = true;

  if (options.break) run.break = options.break;
  return new TextRun(run);
}

function referenceField(number) {
  const bookmarkId = ACTIVE_REFERENCE_BOOKMARKS?.get(Number(number));
  if (!bookmarkId) return null;
  const field = new NumberedItemReference(bookmarkId, String(number), { hyperlink: true, referenceFormat: 'none' });
  // 只保留上标语义，字号继承正文样式，修改WPS“正文”后可同步变化。
  if (Array.isArray(field.root) && field.root[1]) field.root[1] = bodyRun(String(number), { superScript: true });
  return field;
}

// Identify only stand-alone captions, not sentences or drawing instructions.
function parseCaption(line) {
  const text=line.trim().replace(/^#{1,6}\s+(?=[图表])/,'').replace(/^(?:\*\*|【)\s*(.*?)\s*(?:\*\*|】)$/,'$1');
  const found=text.match(/^(图|表)\s*(\d+)(?:\s*[-－—–.．]\s*(\d+))?([\s：:、]+)(.+)$/);
  if (!found) return null;
  const [,kind,major,minor,space,title]=found;
  if (/^(?:中(?:的|可以|给出|显示|，)|所示|表明|显示了|给出[了的]?|可见|为该|可以看出|反映了|说明了|所列|所描述|是本|展示了|描绘了)|[。！？；]$/.test(title)) return null;
  return {kind,major,minor,space,title};
}

function captionKey(kind,first,second,chapter){
  return kind+(second?first+'-'+second:chapter+':'+first);
}

// Keep drawing instructions outside Word, including the cached TOC and image
// metadata. Preserve the numbered slot until its caption has been recovered.
function extractFigureNotes(chapter) {
  const diagrams=new Map();
  const graph=/^[ \t]*(\x60{3}|~{3})[ \t]*mermaid[ \t]*\n([\s\S]*?)^[ \t]*\1[ \t]*$/im;
  const label=/图\s*(\d+)\s*[-－—–.．]\s*(\d+)/;
  const save=(line,source)=>{
    const match=line.match(label);
    if(match&&source?.trim())diagrams.set(normalizedFigureKey(match[1],match[2]),source.trim().split('\n'));
  };
  const content=chapter.content
    .replace(/(【非正文(?:·[^】\n]*)?】)((?:(?!【非正文)[\s\S])*)【非正文结束】/g,(_,marker,body)=>{
      save(marker,body.match(graph)?.[2]);
      return '\n'+marker+'\n';
    })
    // Older drafts can have a Mermaid block directly before its caption.
    .replace(new RegExp(graph.source,'gim'),(block,fence,source,offset,text)=>{
      const after=text.slice(offset+block.length).trimStart().split('\n',1)[0];
      if(parseCaption(after)?.kind==='图')save(after,source);
      return '\n';
    })
    .replace(/【非正文结束】/g,'')
    .replace(/【非正文(?:·[^】\n]*)?】/g,marker=>label.test(marker)?'\n'+marker+'\n':'\n');
  return {content,diagrams};
}

// Work on the export copy only. Some imported drafts contain an image slot
// or Markdown table but no caption paragraph. Recover it before indexing REF.
function prepareCaptionLines(chapter,artifacts) {
  const lines=chapter.content.split('\n');
  const occupied=new Set();
  const fenced=new Set();
  const plans=(artifacts||[]).filter(a=>a.tableNumber&&String(a.chapterId)===chapter.id);
  const nextText=(i,step)=>{
    while(i>=0&&i<lines.length&&!lines[i].trim())i+=step;
    return i;
  };
  const isTable=i=>Boolean(lines[i]?.includes('|')&&lines[i+1]&&isTableSeparator(lines[i+1]));
  let code=false;
  for(let i=0;i<lines.length;i++){
    const line=lines[i].trim();
    if(/^(?:~{3}|\x60{3})/.test(line)){code=!code;fenced.add(i);continue}
    if(code){fenced.add(i);continue}
    const cap=parseCaption(line);
    if(cap)occupied.add(captionKey(cap.kind,cap.major,cap.minor,chapter.id));
  }
  let tableIndex=0;
  for(let i=0;i<lines.length;i++){
    if(fenced.has(i))continue;
    if(/^【非正文/.test(lines[i].trim())){
      const marker=lines[i].trim().match(/^【非正文·(?:插图位置|Mermaid(?:流程)?图?)[：:]\s*图\s*(\d+)\s*[-－—–.．]\s*(\d+)\s*([^】\n]*)】/i);
      lines[i]='';
      if(marker&&marker[3].trim()){
        const key=captionKey('图',marker[1],marker[2],chapter.id);
        if(!occupied.has(key))lines[i]='图'+marker[1]+'-'+marker[2]+' '+marker[3].trim();
        occupied.add(key);
      }
      continue;
    }
    if(!isTable(i))continue;
    const start=i, previous=nextText(i-1,-1);
    const plan=plans[tableIndex++];
    while(lines[i+1]?.includes('|'))i++;
    if(parseCaption(lines[previous]||'')?.kind==='表')continue;
    const after=nextText(i+1,1);
    let title;
    if(parseCaption(lines[after]||'')?.kind==='表'&&!isTable(nextText(after+1,1))){
      title=lines[after].trim();
      lines[after]='';
    }else{
      const refs=Array.from((lines[previous]||'').matchAll(/表\s*(\d+)\s*[-－—–.．]\s*(\d+)/g));
      const ref=refs.reverse().find(m=>m[1]===chapter.id&&!occupied.has('表'+m[1]+'-'+m[2]));
      const planned=String(plan?.tableNumber||'').replace(/^表\s*/,'');
      let number=ref?ref[1]+'-'+ref[2]:planned;
      let index=tableIndex;
      while(!number||occupied.has('表'+number))number=chapter.id+'-'+index++;
      const match=plans.find(a=>String(a.tableNumber).replace(/^表\s*/,'')===number);
      const headers=parseTableRow(lines[start]).map(h=>h.replace(/\*\*/g,'')).filter(h=>h&&h.length<=12);
      const name=cleanText(match?.title,120).replace(/\s+/g,' ')||((headers.slice(0,2).join('与')||chapter.title)+'一览表');
      title='表'+number+' '+name;
      occupied.add('表'+number);
    }
    lines[start]=title+'\n'+lines[start];
  }
  return lines.join('\n');
}

// Index captions in document order so references can precede the object.
function planCaptions(chapters,layout){
  const format=layout?.num?.label??'3-1';
  const continuous=format.trim()==='1';
  const separator=format.includes('.')?'.':format.includes('–')?'–':'-';
  const gap=format.startsWith(' ')?' ':'';
  const targets=new Map(), counters=new Map();
  for(const chapter of chapters){
    let code=false;
    for(const raw of chapter.content.split('\n')){
      if(/^(?:~{3}|\x60{3})/.test(raw.trim())){code=!code;continue}
      if(code)continue;
      const match=parseCaption(raw);
      if(!match)continue;
      const {kind,major,minor}=match;
      const key=captionKey(kind,major,minor,chapter.id);
      if(targets.has(key))continue;
      // Legacy exports can combine excerpts from several chapters.
      const chapterNumber=!layout&&minor?major:chapter.id;
      const group=kind+(continuous?'':chapterNumber);
      const ordinal=(counters.get(group)||0)+1;
      counters.set(group,ordinal);
      const prefix=kind+gap+(continuous?'':chapterNumber+separator);
      targets.set(key,{id:(kind==='图'?'Fig':'Tab')+'Caption'+(targets.size+1),
        number:String(ordinal),prefix,gap:layout?.num?.titleGap,title:match.title,kind,
        code:'SEQ '+kind+' \\* ARABIC'+(continuous?'':' \\s 1')});
    }
  }
  return targets;
}

// Keep cached text for readers that do not calculate fields on open.
// A reference to an absent caption in a partial draft stays ordinary text.
function captionReferences(text,ctx,options={}){
  if(!ctx?.targets?.size)return [bodyRun(text,options)];
  const runs=[];let cursor=0;
  for(const m of text.matchAll(/(图|表)[ \t　]*(\d+)(?:[ \t　]*[-－—–.．][ \t　]*(\d+))?(?!\d|[－—–.．-]\d)/g)){
    const target=ctx.targets.get(captionKey(m[1],m[2],m[3],ctx.chapter));
    if(!target)continue;
    if(m.index>cursor)runs.push(bodyRun(text.slice(cursor,m.index),options));
    runs.push(bodyRun(target.prefix,options),new SimpleField('REF '+target.id+' \\h',target.number));
    cursor=m.index+m[0].length;
  }
  if(cursor<text.length||!runs.length)runs.push(bodyRun(text.slice(cursor),options));
  return runs;
}

function inlineRuns(text, options = {}) {
  const source = cleanText(text, 100000);
  if (!source) return [bodyRun('')];
  const parts = source.split(options.captions?.chapter && String(options.captions.chapter)!=='1'
    ? /(\*\*[^*]+\*\*|(?<![A-Za-z0-9_\]])\[\d+\])/g
    : /(\*\*[^*]+\*\*|\[\d+\])/g).filter(Boolean);
  return parts.flatMap(part => {
    const bold = /^\*\*[^*]+\*\*$/.test(part);
    const citation = /^\[\d+\]$/.test(part);
    if (citation) {
      const number = part.match(/^\[(\d+)\]$/)?.[1];
      const field = referenceField(number);
      if (field) return [bodyRun('[', { superScript: true }), field, bodyRun(']', { superScript: true })];
    }
    return captionReferences(bold ? part.slice(2, -2) : part, options.captions, { ...options, bold: options.bold || bold, superScript: options.superScript || citation });
  });
}

function headingParagraph(text, level, { pageBreakBefore = false, toc } = {}) {
  const runs=inlineRuns(text);
  let children=runs;
  if (toc && level<=toc.depth) {
    const id='PaperToc'+(toc.items.length+1);
    toc.items.push({level,text,id});
    children=[new Bookmark({id,children:runs})];
  }
  return new Paragraph({
    style: 'Heading'+level,
    ...(pageBreakBefore?{pageBreakBefore:true}:{}),
    children,
  });
}

function bodyParagraph(text, options = {}) {
  const style = options.style || 'Normal';
  const paragraph = {
    style,
    children: inlineRuns(text, { bold: options.bold, italics: options.italics, captions: options.captions }),
  };
  // 正文的字号、缩进、行距和对齐完全由段落样式控制，避免直接格式压过WPS样式修改。
  if (options.alignment) paragraph.alignment = options.alignment;
  if (options.keepLines) paragraph.keepLines = true;
  return new Paragraph(paragraph);
}

function figureParagraph(caption,target,options){
  const key=normalizedFigureKey(caption.minor?caption.major:options.captions.chapter,caption.minor||caption.major);
  const number=target.prefix.slice(1).trim()+target.number;
  const title=caption.title;
  const label='图'+number+' '+title;
  const image=options.images?.[key];
  const width=Number(image?.width),height=Number(image?.height);
  const children=[];
  if((image?.data?.byteLength||image?.data?.length) && ImageRun && width>0 && height>0){
    const scale=Math.min(1,(options.width||CONTENT_WIDTH)/15/width,(image.type==='png'?505:330)/width,(image.type==='png'?360:245)/height);
    children.push(new ImageRun({
      type:image.type,data:image.data,
      transformation:{width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))},
      altText:{name:image.name||title,title:label,description:image.credit||'项目资料'},
    }));
    if(image.credit)options.credits.add('图'+number+'　'+image.credit);
  }else if(options.onFigureTask){
    const diagram=options.diagrams.get(key);
    options.onFigureTask({number,title,prompt:diagram?drawingBrief(label,diagram).join('\n'):''});
  }
  // A centered empty paragraph remains editable and moves with the caption.
  return new Paragraph({
    alignment:AlignmentType.CENTER,keepNext:true,indent:{firstLine:0},
    spacing:{before:120,after:100,line:240,lineRule:LineRuleType.AUTO},children,
  });
}

function captionParagraph(caption,target,separate) {
  const sequence=new SimpleField(target.code,target.number);
  const gap=target.gap==='full'?'　':target.gap==='half'?' ':caption.space;
  // Keep the start of the paragraph OUTSIDE the bookmark: WPS expands a
  // bookmark at offset zero to include a new caption inserted before it.
  const label=new Bookmark({id:target.id,children:[sequence]});
  return new Paragraph({
    style: separate && caption.kind === '表' ? 'ThesisTableCaption' : 'Caption',
    ...(!separate?{keepNext:caption.kind==='表',keepLines:true}:{}),
    children:[bodyRun(target.prefix),label,bodyRun(gap+caption.title)],
  });
}

function formulaParagraph(text,options) {
  const parts=options?.rightNumber&&text.match(/^(.+?)\s*([（(]\s*\d+\s*[-－—–.．]\s*\d+\s*[）)])\s*$/);
  if(parts){
    const width=options.width||CONTENT_WIDTH;
    return new Paragraph({
      style:'ThesisFormula',alignment:AlignmentType.LEFT,indent:{firstLine:0,left:0,right:0},
      tabStops:[{type:'center',position:Math.round(width/2)},{type:'right',position:width}],
      children:[new TextRun({children:[new Tab()]}),...inlineRuns(parts[1]),new TextRun({children:[new Tab()]}),bodyRun(parts[2])],
    });
  }
  return new Paragraph({
    style: 'ThesisFormula',
    children: inlineRuns(text),
  });
}

function abstractParagraphs(text, options = {}) {
  const source = cleanText(text, 20000);
  if (!source) return [];
  const paragraphs = source.split(/\n\s*\n/).map(item => item.trim()).filter(Boolean);
  const normalized = paragraphs.length > 1 ? paragraphs : source.split(/\n/).map(item => item.trim()).filter(Boolean);
  return normalized.map(item => bodyParagraph(item, options));
}

function listParagraph(text, ordered,captions) {
  return new Paragraph({
    style: 'ThesisList',
    numbering: { reference: ordered ? 'thesis-decimal' : 'thesis-bullet', level: 0 },
    children: inlineRuns(text,{captions}),
  });
}

function parseTableRow(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim());
}

function isTableSeparator(line) {
  const cells = parseTableRow(line);
  return cells.length > 1 && cells.every(cell => /^:?-{3,}:?$/.test(cell.replace(/\s/g, '')));
}

function tableFromLines(lines, contentWidth=CONTENT_WIDTH,captions) {
  const rows = lines.map(parseTableRow).filter(row => row.length > 1);
  if (rows.length > 1 && rows[1].every(cell => /^:?-{3,}:?$/.test(cell.replace(/\s/g, '')))) rows.splice(1, 1);
  const columnCount = Math.max(...rows.map(row => row.length));
  // Give short pin labels less space than a column of connection notes.
  // Bound proportions so that narrow columns remain readable in WPS.
  const measure=s=>Array.from(String(s||'')).reduce((sum,ch)=>sum+(/[^\x00-\xff]/.test(ch)?1:.58),0);
  const weights=Array.from({length:columnCount},(_,c)=>{
    const mean=rows.reduce((sum,r)=>sum+Math.min(36,measure(r[c])),0)/rows.length;
    return Math.min(5,Math.sqrt(Math.max(6,mean,measure(rows[0][c]))));
  });
  const total=weights.reduce((s,n)=>s+n,0);
  const widths=weights.map(w=>Math.floor(contentWidth*w/total));
  widths[columnCount-1]+=contentWidth-widths.reduce((s,n)=>s+n,0);
  const compact=rows.length<=4 && rows.every(r=>r.every(c=>measure(c)<55));
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const line = { style: BorderStyle.SINGLE, size: 8, color: '000000' };
  const strong = { style: BorderStyle.SINGLE, size: 12, color: '000000' };
  const tableRows = rows.map((row, rowIndex) => new TableRow({
    tableHeader: rowIndex === 0,
    cantSplit: true,
    children: widths.map((width, cellIndex) => new TableCell({
      width: { size: width, type: WidthType.DXA },
      margins: { top: TABLE_CELL_MARGIN, bottom: TABLE_CELL_MARGIN, left: TABLE_CELL_MARGIN, right: TABLE_CELL_MARGIN },
      verticalAlign: VerticalAlign.CENTER,
      borders: {
        top: rowIndex === 0 ? strong : none,
        bottom: rowIndex === 0 ? line : rowIndex === rows.length - 1 ? strong : none,
        left: none,
        right: none,
      },
      children: [new Paragraph({
        style: rowIndex === 0 ? 'ThesisTableHeader' : 'ThesisTableText',
        ...((rowIndex===0 || (compact&&rowIndex<rows.length-1))?{keepNext:true}:{}),
        children: inlineRuns(row[cellIndex] || '',{captions}),
      })],
    })),
  }));
  return new Table({
    rows: tableRows,
    width: { size: contentWidth, type: WidthType.DXA },
    columnWidths: widths,
    layout: TableLayoutType.FIXED,
    borders: { top: strong, bottom: strong, left: none, right: none, insideHorizontal: none, insideVertical: none },
    margins: { top: TABLE_CELL_MARGIN, bottom: TABLE_CELL_MARGIN, left: TABLE_CELL_MARGIN, right: TABLE_CELL_MARGIN },
  });
}

function numberedHeadingLevel(text, allowCompact = false) {
  const value = cleanText(text, 1000).trim();
  // 一级章标题由 buildPaperDocx() 根据章节记录统一生成。
  // “第1章为绪论……”这类论文组织结构说明是正文，不能进入目录。
  if (/^第\s*[一二三四五六七八九十百\d]+\s*章/.test(value)) return 0;
  if (/^\d+[.．]\d+\s*[Vv](?=\s|[\u3400-\u9fff]|$)/.test(value)) return 0;
  const fourthLevel = allowCompact
    ? /^\d+(?:[.．]\d+){3}(?=\s|[、：:）)]|[\u3400-\u9fff])/
    : /^\d+(?:[.．]\d+){3}(?=\s|[、：:）)])/;
  // A bare IP address at the beginning of ordinary prose is not a subheading.
  if(fourthLevel.test(value)&&!/^(\d{2,}|0)[.．]/.test(value)&&!/[。！？；]$/.test(value))return 4;
  const thirdLevel = allowCompact
    ? /^\d+[.．]\d+[.．]\d+(?=\s|[、：:）)]|[\u3400-\u9fff])/
    : /^\d+[.．]\d+[.．]\d+(?=\s|[、：:）)])/;
  const secondLevel = allowCompact
    ? /^\d+[.．]\d+(?=\s|[、：:）)]|[\u3400-\u9fff])/
    : /^\d+[.．]\d+(?=\s|[、：:）)])/;
  if (thirdLevel.test(value)) return 3;
  if (secondLevel.test(value)) return 2;
  return 0;
}

function headingLevelFromLine(line) {
  const value = cleanText(line, 1000).trim();
  const hash = value.match(/^(#{1,6})\s*(\S.*)$/);
  const text = (hash ? hash[2] : value).trim();
  const semanticText = text.replace(/^\*\*(.+)\*\*$/, '$1').trim();
  if (/^第\s*[一二三四五六七八九十百\d]+\s*章/.test(semanticText)) return { level: 0, text };
  const numberedLevel = numberedHeadingLevel(semanticText, Boolean(hash));
  if (numberedLevel) return { level: numberedLevel, text:semanticText };
  // 正式论文标题必须有 N.N 到 N.N.N.N 编号。仅有 Markdown 井号的文字
  // 只作正文处理并去掉井号，避免普通加粗提示意外进入 Word 目录。
  return hash ? { level: 0, text } : null;
}

function compactParagraphLength(value) {
  return String(value || '').replace(/\s+/g, '').length;
}

function sentenceSegments(value) {
  return String(value || '').match(/[^。！？!?；;]+[。！？!?；;]?/g) || [String(value || '')];
}

function splitLongBodyParagraph(value, maximum = 420) {
  const text = cleanText(value, 100000);
  if (!text || compactParagraphLength(text) <= maximum) return text ? [text] : [];
  const output = [];
  let current = '';
  sentenceSegments(text).forEach(sentence => {
    const next = `${current}${sentence}`;
    if (current && compactParagraphLength(next) > maximum) {
      output.push(current.trim());
      current = sentence;
    } else {
      current = next;
    }
  });
  if (current.trim()) output.push(current.trim());
  return output.length > 1 ? output : [text];
}

function drawingBrief(title,lines) {
  const timing=/时序/.test(title)||lines.some(l=>/sequenceDiagram/.test(l));
  const frame=/框架|结构|架构|组成|模块图/.test(title);
  const main=/主程序|主循环|持续轮询|连续采样/.test(title);
  const start='请绘制“'+title+'”，用于 A4 纵向本科论文。白底黑线，中文标签水平居中，线宽统一。图内不画题注、图号、说明文字或装饰。';
  if(timing&&lines.some(l=>/sequenceDiagram/.test(l))) return [start,'参与者横向排列，生命线向下，事件由上至下。调用用实线箭头，应答用虚线，保留原消息顺序、方向及条件。','参与者和消息按以下定义绘制',...lines.filter(l=>!/sequenceDiagram/.test(l))];
  const nodes=new Map(),edges=[];
  const source=lines.join('\n').replace(/(?:flowchart|graph)\s+(?:TD|TB|LR|RL|BT)/ig,'');
  const reduced=source.replace(/([A-Za-z_][\w-]*?)\s*(\(\[[^\]]*\]\)|\[\[[^\]]*\]\]|\[[^\]]*\]|\{[^}]*\}|\([^)]*\))/g,(_,id,box)=>{
    const label=box.replace(/^[\s([{"'“]+|[\s)\]}"'”]+$/g,'').trim();
    const type=frame?'矩形':/^[{]/.test(box)?'菱形判断框':/^(开始|结束|返回|启动)$/.test(label)?'圆角终止框':'矩形处理框';
    nodes.set(id,{type,label});return id+' ';
  });
  for(const line of reduced.split(/[\n;]/)){
    const tokens=line.trim().split(/\s*(<-->|-->|--\s*[^>\n-]+?\s*-->|-\.->|==>)(?:\s*\|([^|]*)\|)?\s*/);
    for(let i=1;i<tokens.length;i+=3){
      const from=tokens[i-1].trim(),to=tokens[i+2]?.trim();
      if(!from||!to)continue;
      edges.push({from,to,branch:tokens[i+1]||tokens[i].replace(/[-=<>.]/g,'').trim(),arrow:tokens[i]==='<-->'?'双向连接':'指向'});
    }
  }
  const brief=[start,timing?'横向通信时序示意图，时间从左到右。首尾设置开始和结束，依次排列各通信阶段，标清发送方和接收方。保留给定的电平、时长和单位，禁止添加未给出的波形参数。':frame?(/软件/.test(title)?'主程序在上，按调用层级向下排列子模块，同层水平对齐。模块均用矩形。':'输入模块排在左侧，主控居中，输出模块在右侧，双向通信模块放在下方。每个模块单独绘制矩形框。'):'主干从上到下。开始、结束各用一个圆角终止框，处理步骤用矩形，条件用菱形。标清每个判断出口，支路就近汇合。'];
  const label=id=>nodes.get(id)?.label||id;
  brief.push('节点清单（编号仅用于连接，成图隐藏编号）');
  for(const [id,n] of nodes)brief.push(id+'　'+n.type+'「'+n.label+'」');
  if(!frame&&!Array.from(nodes.values()).some(n=>n.label==='开始'))brief.push('补入圆角起点「开始」，接首个处理步骤。');
  if(!frame&&!Array.from(nodes.values()).some(n=>n.label==='结束'))brief.push('补入圆角终点「结束」，表示本次调用或本轮处理结束。');
  brief.push('连接顺序与方向');
  const ids=Array.from(nodes.keys());
  for(const e of edges)brief.push(e.from+'「'+label(e.from)+'」'+(e.branch?'沿“'+e.branch+'”分支':'')+e.arrow+e.to+'「'+label(e.to)+'」'+(!frame&&ids.includes(e.to)&&ids.indexOf(e.to)<ids.indexOf(e.from)?'，回线沿图外侧绕行':'')+'。');
  if(!edges.length || edges.some(e=>!nodes.has(e.from)||!nodes.has(e.to)))brief.push('按下方原始拓扑补齐连接，不在图中显示代码。',...lines);
  if(main&&!frame){
    const first=Array.from(nodes.values()).find(n=>!/初始化|开始|上电|配置|启动|结束/.test(n.label));
    brief.push('本流程持续循环。将「结束」用于标注本轮处理的结束边界，下一轮沿外侧回线返回'+(first?'「'+first.label+'」':'主循环首个任务')+'。不重复上电初始化，不添加不存在的退出条件；已有同向回线只画一次。');
  }
  brief.push('逐条核对连线。各框间距一致，箭头对准边缘，分支标签靠近出口，禁止穿过节点或遮挡文字。');
  return brief;
}

function contentBlocks(content,options={}) {
  const lines = cleanText(content, 300000).split('\n');
  const blocks = [];
  const {captions}=options;
  let paragraphLines = [], summarySection = false;
  const flushParagraph = () => {
    const text = paragraphLines.join('').trim();
    // The default layout keeps short chapter summaries with their heading.
    // A saved layout owns paragraph pagination and always takes precedence.
    splitLongBodyParagraph(text).forEach(paragraph => blocks.push(bodyParagraph(paragraph,{
      captions,keepLines:options.keepShortSummary && summarySection && paragraph.length<=300,
    })));
    paragraphLines = [];
  };
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim();
    if (!line) {
      flushParagraph();
      continue;
    }
    if (line.includes('|') && index + 1 < lines.length && isTableSeparator(lines[index + 1])) {
      flushParagraph();
      const tableLines = [line, lines[index + 1]];
      index += 2;
      while (index < lines.length && lines[index].includes('|') && lines[index].trim()) {
        tableLines.push(lines[index]);
        index += 1;
      }
      index -= 1;
      blocks.push(tableFromLines(tableLines,options.width,captions));
      continue;
    }
    const heading = parseCaption(line) ? null : headingLevelFromLine(line);
    if (heading) {
      flushParagraph();
      summarySection=/(?:本章小结|本章总结|章节小结|章节总结|本章小結)\s*$/.test(heading.text);
      const gap=options.headingGap;
      const title=gap==='full'||gap==='half'
        ? heading.text.replace(/^(\d+(?:[.．]\d+){1,3})(?![.．\d])\s*/, '$1'+(gap==='full'?'　':' '))
        : heading.text;
      blocks.push(heading.level > 0 ? headingParagraph(title, heading.level,{toc:options.toc}) : bodyParagraph(heading.text,{captions}));
      continue;
    }
    const ordered = line.match(/^(?:\d+[)）、]\s*|\d+\.\s+)(.+)$/);
    const bullet = line.match(/^[-*+]\s+(.+)$/);
    if (ordered || bullet) {
      flushParagraph();
      blocks.push(listParagraph((ordered || bullet)[1].trim(), Boolean(ordered),captions));
      continue;
    }
    if (/[=＝]/.test(line) && /[（(]\s*\d+\s*[-－—–.．]\s*\d+\s*[）)]\s*$/.test(line)) {
      flushParagraph();
      blocks.push(formulaParagraph(line,options));
      continue;
    }
    const caption=parseCaption(line);
    if(caption){
      const {kind,major,minor}=caption;
      const key=captionKey(kind,major,minor,captions.chapter);
      const target=captions.targets.get(key);
      if(target){
        flushParagraph();
        if(!captions.used.has(key)){
          if(kind==='图')blocks.push(figureParagraph(caption,target,options));
          blocks.push(captionParagraph(caption,target,Boolean(options.toc)));
          captions.used.add(key);
        }
        continue;
      }
    }
    paragraphLines.push(line);
  }
  flushParagraph();
  return blocks;
}

function stripLeadingChapterHeading(content, id, title) {
  const lines = cleanText(content, 300000).split('\n');
  while (lines.length && !lines[0].trim()) lines.shift();
  if (!lines.length) return '';
  const first = lines[0].replace(/^#+\s*/, '').replace(/^\*\*(.+)\*\*$/, '$1').trim();
  const idPattern = String(id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const titlePattern = String(title || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const explicitHeading = new RegExp(`^第\\s*${idPattern}\\s*章(?:\\s+|[、：:]\\s*)?(?:${titlePattern})?\\s*$`);
  if (first === title || explicitHeading.test(first)) lines.shift();
  return lines.join('\n').trim();
}

function frontHeading(text, { english = false, pageBreakBefore = false, style } = {}) {
  return new Paragraph({
    style: style || (english ? 'ThesisFrontHeadingEnglish' : 'ThesisFrontHeading'),
    ...(pageBreakBefore?{pageBreakBefore:true}:{}),
    children: [bodyRun(text)],
  });
}

function keywordParagraph(keywords, { english = false, spec } = {}) {
  const label = spec?.labelFont;
  const font = label && label !== 'inherit'
    ? { ascii:label, hAnsi:label, eastAsia:label, cs:label } : undefined;
  return new Paragraph({
    style: english ? 'ThesisKeywordsEnglish' : 'ThesisKeywords',
    children: [
      new TextRun({ text: english ? 'Keywords: ' : '关键词：', bold: spec?.labelBold !== false, font }),
      bodyRun(keywords),
    ],
  });
}

function englishTitleParagraph(title, { pageBreakBefore = false, cover = false } = {}) {
  return new Paragraph({
    style: cover ? 'ThesisCoverTitleEnglish' : 'ThesisEnglishTitle',
    ...(pageBreakBefore?{pageBreakBefore:true}:{}),
    children: [bodyRun(title)],
  });
}

function referenceParagraph(reference, index) {
  let entry = reference.formatted;
  if (!entry) {
    const head = `${reference.authors}${reference.authors ? '. ' : ''}${reference.title}${reference.documentType ? `[${reference.documentType}]` : ''}`;
    let tail = '';
    if (reference.documentType === 'J') {
      tail = `${reference.source}, ${reference.year}, ${reference.volume}${reference.issue ? `(${reference.issue})` : ''}${reference.pages ? `: ${reference.pages}` : ''}`;
    } else if (reference.documentType === 'D') {
      tail = `${reference.place ? `${reference.place}: ` : ''}${reference.institution || reference.source}, ${reference.year}`;
    } else if (reference.documentType === 'M') {
      tail = `${reference.place ? `${reference.place}: ` : ''}${reference.publisher || reference.source}, ${reference.year}`;
    } else {
      tail = [reference.source || reference.institution || reference.publisher, reference.year, reference.volume, reference.issue, reference.pages].filter(Boolean).join(', ');
    }
    entry = `${head}${tail ? `. ${tail}` : ''}.`.replace(/\s+([,.:])/g, '$1').replace(/\.{2,}$/g, '.');
  }
  const number = index + 1;
  const bookmarkId = `Ref${number}`;
  const sequenceField = new SimpleField(' SEQ ThesisReference ', String(number));
  if (Array.isArray(sequenceField.root) && sequenceField.root[1]) sequenceField.root[1] = bodyRun(String(number));
  const referenceNumber = new Bookmark({ id: bookmarkId, children: [sequenceField] });
  return new Paragraph({
    style: 'ThesisReference',
    children: [
      bodyRun('['),
      referenceNumber,
      bodyRun('] '),
      bodyRun(entry),
    ],
  });
}

function documentStyles() {
  return {
    default: {
      document: {
        run: { font: FONT_BODY, size: 24, color: '000000', language: { value: 'zh-CN', eastAsia: 'zh-CN' } },
        paragraph: { alignment: AlignmentType.JUSTIFIED, indent: { firstLine: BODY_FIRST_LINE }, spacing: { before: 0, after: 0, line: BODY_LINE, lineRule: LineRuleType.AUTO }, widowControl: true },
      },
      heading1: {
        name: '标题 1',
        run: { font: FONT_HEADING, size: 32, bold: true, color: '000000' },
        paragraph: { alignment: AlignmentType.CENTER, keepNext: true, outlineLevel: 0, indent: { firstLine: 0 }, spacing: { before: 0, after: 240, line: BODY_LINE, lineRule: LineRuleType.AUTO } },
      },
      heading2: {
        name: '标题 2',
        run: { font: FONT_HEADING, size: 28, bold: true, color: '000000' },
        paragraph: { alignment: AlignmentType.LEFT, keepNext: true, outlineLevel: 1, indent: { firstLine: 0 }, spacing: { before: 240, after: 120, line: BODY_LINE, lineRule: LineRuleType.AUTO } },
      },
      heading3: {
        name: '标题 3',
        run: { font: FONT_HEADING, size: 24, bold: true, color: '000000' },
        paragraph: { alignment: AlignmentType.LEFT, keepNext: true, outlineLevel: 2, indent: { firstLine: 0 }, spacing: { before: 120, after: 60, line: BODY_LINE, lineRule: LineRuleType.AUTO } },
      },
      heading4: {
        name:'标题 4',
        run:{font:FONT_HEADING,size:24,bold:true,color:'000000'},
        paragraph:{alignment:AlignmentType.LEFT,keepNext:true,outlineLevel:3,indent:{firstLine:0},spacing:{before:60,after:60,line:BODY_LINE,lineRule:LineRuleType.AUTO}},
      },
    },
    paragraphStyles: [
      {
        id: 'Normal',
        name: '正文',
        next: 'Normal',
        quickFormat: true,
        uiPriority: 0,
        run: { font: FONT_BODY, size: 24, color: '000000', language: { value: 'zh-CN', eastAsia: 'zh-CN' } },
        paragraph: { alignment: AlignmentType.JUSTIFIED, indent: { firstLine: BODY_FIRST_LINE }, spacing: { before: 0, after: 0, line: BODY_LINE, lineRule: LineRuleType.AUTO }, widowControl: true },
      },
      {
        id: 'ThesisCoverType',
        name: '论文封面类型',
        basedOn: 'Normal',
        next: 'ThesisCoverTitle',
        quickFormat: true,
        run: { font: FONT_HEADING, size: 36, bold: true, color: '000000' },
        paragraph: { alignment: AlignmentType.CENTER, spacing: { before: 0, after: 720 }, indent: { firstLine: 0 } },
      },
      {
        id: 'ThesisCoverTitle',
        name: '论文封面题目',
        basedOn: 'Normal',
        next: 'ThesisCoverTitleEnglish',
        quickFormat: true,
        run: { font: FONT_HEADING, size: 44, bold: true, color: '000000' },
        paragraph: { alignment: AlignmentType.CENTER, spacing: { before: 0, after: 0, line: 480, lineRule: LineRuleType.AUTO }, indent: { firstLine: 0 } },
      },
      {
        id: 'ThesisCoverTitleEnglish',
        name: '论文封面英文题目',
        basedOn: 'ThesisCoverTitle',
        next: 'Normal',
        quickFormat: true,
        run: { font: FONT_LATIN, size: 28, bold: true, color: '000000', language: { value: 'en-US' } },
        paragraph: { alignment: AlignmentType.CENTER, spacing: { before: 360, after: 0, line: 360, lineRule: LineRuleType.AUTO }, indent: { firstLine: 0 } },
      },
      {
        id: 'ThesisFrontHeading',
        name: '论文前置标题',
        basedOn: 'Normal',
        next: 'Normal',
        quickFormat: true,
        run: { font: FONT_HEADING, size: 32, bold: true, color: '000000' },
        paragraph: { alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 0, after: 240, line: BODY_LINE, lineRule: LineRuleType.AUTO } },
      },
      {
        id: 'ThesisFrontHeadingEnglish',
        name: '论文英文前置标题',
        basedOn: 'ThesisFrontHeading',
        next: 'Normal',
        quickFormat: true,
        run: { font: FONT_LATIN, size: 32, bold: true, color: '000000', language: { value: 'en-US' } },
      },
      {
        id: 'ThesisEnglishTitle',
        name: '论文英文题目',
        basedOn: 'Normal',
        next: 'ThesisFrontHeadingEnglish',
        quickFormat: true,
        run: { font: FONT_LATIN, size: 32, bold: true, color: '000000', language: { value: 'en-US' } },
        paragraph: { alignment: AlignmentType.CENTER, keepNext: true, indent: { firstLine: 0 }, spacing: { before: 0, after: 240, line: BODY_LINE, lineRule: LineRuleType.AUTO } },
      },
      {
        id: 'ThesisKeywords',
        name: '论文关键词',
        basedOn: 'Normal',
        next: 'Normal',
        quickFormat: true,
        paragraph: { alignment: AlignmentType.LEFT, indent: { firstLine: 0 }, spacing: { before: 240, after: 0, line: BODY_LINE, lineRule: LineRuleType.AUTO } },
      },
      {
        id: 'ThesisKeywordsEnglish',
        name: '论文英文关键词',
        basedOn: 'ThesisKeywords',
        next: 'Normal',
        quickFormat: true,
        run: { font: FONT_LATIN, size: 24, color: '000000', language: { value: 'en-US' } },
      },
      {
        id: 'Caption',
        name: '题注',
        basedOn: 'Normal',
        next: 'Normal',
        quickFormat: true,
        run: { font: FONT_BODY, size: 21, color: '000000' },
        paragraph: { alignment: AlignmentType.CENTER, keepNext: true, indent: { firstLine: 0 }, spacing: { before: 120, after: 120, line: 300, lineRule: LineRuleType.AUTO } },
      },
      {
        id: 'ThesisTableText',
        name: '论文表格文字',
        basedOn: 'Normal',
        next: 'ThesisTableText',
        quickFormat: true,
        run: { font: FONT_BODY, size: 21, color: '000000' },
        paragraph: { alignment: AlignmentType.LEFT, indent: { firstLine: 0 }, spacing: { before: 0, after: 0, line: 300, lineRule: LineRuleType.AUTO } },
      },
      {
        id: 'ThesisTableHeader',
        name: '论文表头文字',
        basedOn: 'ThesisTableText',
        next: 'ThesisTableText',
        quickFormat: true,
        run: { bold: true },
        paragraph: { alignment: AlignmentType.CENTER, indent: { firstLine: 0 }, spacing: { before: 0, after: 0, line: 300, lineRule: LineRuleType.AUTO } },
      },
      {
        id: 'ThesisFormula',
        name: '论文公式',
        basedOn: 'Normal',
        next: 'Normal',
        quickFormat: true,
        run: { font: FONT_BODY, size: 24, color: '000000' },
        paragraph: { alignment: AlignmentType.CENTER, indent: { firstLine: 0 }, spacing: { before: 120, after: 120, line: BODY_LINE, lineRule: LineRuleType.AUTO }, keepLines: true },
      },
      {
        id: 'ThesisReference',
        name: '论文参考文献',
        basedOn: 'Normal',
        next: 'ThesisReference',
        quickFormat: true,
        paragraph: { alignment: AlignmentType.JUSTIFIED, indent: { left: BODY_FIRST_LINE, hanging: BODY_FIRST_LINE }, spacing: { before: 0, after: 0, line: BODY_LINE, lineRule: LineRuleType.AUTO } },
      },
      {
        id: 'ThesisList',
        name: '论文列表',
        basedOn: 'Normal',
        next: 'ThesisList',
        quickFormat: true,
        paragraph: { alignment: AlignmentType.JUSTIFIED, indent: { firstLine: 0 }, spacing: { before: 0, after: 0, line: BODY_LINE, lineRule: LineRuleType.AUTO } },
      },
      {
        id: 'ThesisPageNumber',
        name: '论文页码',
        basedOn: 'Normal',
        next: 'Normal',
        run: { font: FONT_LATIN, size: 18, color: '000000' },
        paragraph: { alignment: AlignmentType.CENTER, indent: { firstLine: 0 }, spacing: { before: 0, after: 0 } },
      },
      {
        id: 'ThesisSchemeTitle',
        name: '方案题目',
        basedOn: 'Normal',
        next: 'Heading2',
        quickFormat: true,
        run: { font: FONT_HEADING, size: 40, bold: true, color: '000000' },
        paragraph: { alignment: AlignmentType.CENTER, indent: { firstLine: 0 }, spacing: { before: 0, after: 480 } },
      },
    ],
  };
}

const manualStyles = {
  coverKind:['ThesisCoverType','论文封面类型'],coverTitle:['ThesisCoverTitle','论文封面题目'],coverEn:['ThesisCoverTitleEnglish','论文封面英文题目'],
  body:['Normal','正文'], h1:['Heading1','标题 1'], h2:['Heading2','标题 2'], h3:['Heading3','标题 3'],h4:['Heading4','标题 4'],
  cn:['ThesisAbstractCn','论文中文摘要正文'],en:['ThesisAbstractEn','论文英文摘要正文'],
  cnt:['ThesisFrontHeading','论文中文摘要标题'],ent:['ThesisFrontHeadingEnglish','论文英文摘要标题'],
  cnk:['ThesisKeywords','论文中文关键词'],enk:['ThesisKeywordsEnglish','论文英文关键词'],
  toc:['ThesisContentsHeading','论文目录标题'],toc1:['TOC1','toc 1'],toc2:['TOC2','toc 2'],toc3:['TOC3','toc 3'],toc4:['TOC4','toc 4'],
  fig:['Caption','题注'],tab:['ThesisTableCaption','论文表题'],cell:['ThesisTableText','论文表格文字'],
  head:['ThesisTableHeader','论文表头文字'],eq:['ThesisFormula','论文公式'],
  ref:['ThesisReference','论文参考文献'],ack:['ThesisAcknowledgment','论文致谢正文'],
};
const paperAlignment={left:AlignmentType.LEFT,center:AlignmentType.CENTER,right:AlignmentType.RIGHT,justify:AlignmentType.JUSTIFIED};

function paperStyles(layout,width) {
  const styles=documentStyles();
  if (!layout) return styles;
  const paragraphs=styles.paragraphStyles;
  // Keep normal and heading styles editable, and isolate per-section fonts from global changes.
  styles.default.document.paragraph.indent={firstLine:0};
  for (const [key,[id,name]] of Object.entries(manualStyles)) {
    if(key.startsWith('cover')&&!layout[key])continue;
    const isHeading=/^h[1-4]$/.test(key);
    let style=isHeading?styles.default['heading'+key[1]]:paragraphs.find(style=>style.id===id);
    if (!style) {
      style={id,name,next:'Normal',quickFormat:true};
      paragraphs.push(style);
    }
    const spec=layout[key]||layout.body||{};
    const pt=bounded(spec.pt,5,72,12);
    const twips=n=>Math.round(bounded(n,0,144,0)*20);
    const minimum=spec.line==='atLeast';
    const fixed=bounded(spec.exact,1,144,20);
    const lineHeight=spec.line==='exact' ? fixed : minimum?Math.max(fixed,pt):pt*bounded(spec.multiple,.5,5,1.5);
    // Older readers use the twip fallback. WPS reads native line units below.
    const gap=n=>spec.spaceUnit==='line'?Math.round(bounded(n,0,12,0)*lineHeight*20):twips(n);
    const toTwips=n=>Math.round(n*pt*20);
    const offset=toTwips(bounded(spec.indent,0,8,0));
    const left=toTwips(bounded(spec.leftChars,0,12,0));
    const right=toTwips(bounded(spec.rightChars,0,12,0));
    const hanging=spec.hang??(key==='ref');
    const exact=spec.line==='exact';
    const tocLevel=/^toc[1-4]$/.test(key);
    const font=cleanText(spec.latin||LATIN_FONT,60),cn=cleanText(spec.cn||CN_BODY_FONT,60);
    style.name=name;
    style.basedOn=undefined;
    style.run={
      font:{ascii:font,hAnsi:font,cs:font,eastAsia:cn},
      size:Math.round(pt*2),bold:Boolean(spec.bold),italics:Boolean(spec.italic),color:'000000',
      characterSpacing:Math.round(bounded(spec.tracking,-5,20,0)*20),
      scale:Math.round(bounded(spec.scale,10,300,100)),position:Math.round(bounded(spec.position,-12,12,0)*2),
      language:{value:/^en/.test(key)?'en-US':'zh-CN',eastAsia:'zh-CN'},snapToGrid:Boolean(layout.margins?.grid),
    };
    style.paragraph={
      ...style.paragraph,
      alignment:paperAlignment[spec.align]||AlignmentType.JUSTIFIED,
      // DOCX first-line and hanging indents are mutually exclusive.
      indent:{...(left||hanging||tocLevel?{left:left+(hanging||tocLevel?offset:0)}:{}),...(right?{right}:{}),
        ...(hanging?{hanging:offset}:{firstLine:tocLevel?0:offset})},
      spacing:{
        before:gap(spec.before),after:gap(spec.after),
        line:exact||minimum?twips(fixed):Math.round(bounded(spec.multiple,.5,5,1.5)*240),
        lineRule:exact?LineRuleType.EXACT:minimum?LineRuleType.AT_LEAST:LineRuleType.AUTO,
      },
      ...(tocLevel?{tabStops:[{type:'right',position:width,leader:'dot'}]}:{}),
      keepNext:spec.keepNext??(isHeading||['tab','cnt','ent','toc'].includes(key)),
      keepLines:spec.keepLines??['fig','tab'].includes(key),
      widowControl:spec.widow!==false,pageBreakBefore:Boolean(spec.breakBefore),
    };
  }
  const folio=paragraphs.find(style=>style.id==='ThesisPageNumber');
  folio.paragraph.alignment=paperAlignment[layout.header?.side]||AlignmentType.CENTER;
  folio.basedOn=undefined;
  folio.run.size=Math.round(bounded(layout.header?.footerPt,5,72,9)*2);
  folio.paragraph.spacing.line=240;
  paragraphs.push({id:'ThesisPageHeader',name:'论文页眉',next:'ThesisPageHeader',quickFormat:true,
    run:{font:{...FONT_BODY,eastAsia:layout.header?.font||CN_BODY_FONT},size:Math.round(bounded(layout.header?.headPt,5,72,9)*2),color:'000000'},
    paragraph:{alignment:paperAlignment[layout.header?.headAlign]||AlignmentType.CENTER,indent:{firstLine:0},spacing:{before:0,after:160,line:240,lineRule:LineRuleType.AUTO},
      border:layout.header?.rule===false?undefined:{bottom:{style:BorderStyle.SINGLE,size:4,color:'000000',space:1}}},
  });
  const list=paragraphs.find(style=>style.id==='ThesisList');
  list.paragraph.spacing={...paragraphs.find(style=>style.id==='Normal').paragraph.spacing};
  return styles;
}

function sectionParts(layout,geometry,front,title,{continuation=false,unpaged=false}={}) {
  const h=layout?.header || {};
  const kind=front?h.front:h.pages;
  const formatType=({upper:NumberFormat.UPPER_ROMAN,roman:NumberFormat.LOWER_ROMAN,arabic:NumberFormat.DECIMAL})[kind]
    || (front?NumberFormat.LOWER_ROMAN:NumberFormat.DECIMAL);
  const hide=front && h.scope==='body';
  const dynamic=!front&&h.chapterTitle;
  const headerVisible=!hide&&(dynamic||cleanText(h.text,100)||h.rightTitle||(h.evenOdd&&cleanText(h.evenText,100)));
  const first=Boolean(headerVisible&&!front&&!continuation&&h.hideFirst);
  const blankHeader=()=>new Header({children:[new Paragraph({children:[]})]});
  const makeHeader=even=>{
    const override=even&&cleanText(h.evenText,100);
    const text=override||cleanText(h.text,100);
    const showChapter=dynamic&&!override;
    const right=!override&&!showChapter&&h.rightTitle&&title;
    if(!right&&!showChapter&&!text)return blankHeader();
    return new Header({children:[new Paragraph({
      style:'ThesisPageHeader',
      alignment:right?AlignmentType.LEFT:paperAlignment[even?h.evenAlign:h.headAlign]||AlignmentType.CENTER,
      ...(right?{tabStops:[{type:'right',position:geometry.width}]}:{}),
      children:[showChapter?new SimpleField('STYLEREF 1'):bodyRun(text),...(right?[new TextRun({children:[new Tab()]}),bodyRun(title)]:[])],
    })]});
  };
  const headers=headerVisible?{default:makeHeader(false),...(h.evenOdd?{even:makeHeader(true)}:{}),...(first?{first:blankHeader()}:{})}:undefined;
  const numbered=!unpaged&&kind!=='hide';
  const grid=layout?.margins?.grid?
    {type:DocumentGridType.LINES,linePitch:Math.round(bounded(layout.margins.gridPitch,8,60,20)*20)}:
    {type:DocumentGridType.DEFAULT};
  return {
    properties:{
      type:SectionType.NEXT_PAGE,
      page:pageSetup({geometry,pageNumbers:{...(!continuation?{start:1}:{}),formatType}}),
      ...(first?{titlePage:true}:{}),
      ...(layout?{grid}:front?{}:{grid:{linePitch:BODY_LINE,charSpace:0}}),
    },
    headers,
    footers:{default:pageNumberFooter(numbered),...(h.evenOdd?{even:pageNumberFooter(numbered,h.evenSide)}:{}),
      ...(first?{first:pageNumberFooter(numbered)}:{})},
  };
}

function chapterHeading(chapter,layout){
  if(!layout)return /^第\s*\d+\s*章/.test(chapter.title)?chapter.title:'第'+chapter.id+'章 '+chapter.title;
  const n=chapter.id;
  const title=chapter.title.replace(/^第\s*[\d零一二三四五六七八九十]+\s*章(?:[、：:]|\s)*/,'').replace(/^\d+[.．]?\s+/, '');
  const chinese=['零','一','二','三','四','五','六','七','八','九','十','十一','十二'][Number(n)]||n;
  const prefix=({'第三章':'第'+chinese+'章','3':n,'3.':n+'.'})[layout.num?.chapter]||'第'+n+'章';
  return prefix+'　'+title;
}

// Each cached line links to a real heading. A PAGEREF field lets WPS calculate page
// numbers after repagination without guessing page breaks in the browser.
function contentsField(toc){
  if(!toc)return new TableOfContents('论文目录',{hyperlink:true,headingStyleRange:'1-3',useAppliedParagraphOutlineLevel:true});
  const contentChildren=toc.items.map(({level,text,id})=>new Paragraph({
    style:'TOC'+level,
    children:[
      new InternalHyperlink({anchor:id,children:[bodyRun(text)]}),
      new TextRun({children:[new Tab()]}),
      new SimpleField(' PAGEREF '+id+' \\h '),
    ],
  }));
  return new TableOfContents('论文目录',{hyperlink:true,headingStyleRange:'1-'+toc.depth,contentChildren});
}

// Native TOC \c fields use the same sequence labels as inserted captions.
// Never link these cached rows to the SEQ bookmarks. WPS would discard the
// shared bookmarks on a TOC update and leave all body REF fields broken.
// The native \h and \c switches rebuild links and page numbers on update.
function captionIndex(targets,kind){
  const items=[...targets.values()].filter(item=>item.kind===kind);
  if(!items.length)return [];
  const title=kind==='图'?'插图目录':'表格目录';
  const contentChildren=items.map(({prefix,number,title:label})=>new Paragraph({
    style:'TOC1',children:[bodyRun(prefix+number+'　'+label)],
  }));
  return [frontHeading(title,{pageBreakBefore:true,style:'ThesisContentsHeading'}),
    new TableOfContents(title,{hyperlink:true,captionLabelIncludingNumbers:kind,contentChildren})];
}

// Keep the source chapter intact. Only split on a recognized numbered heading
// outside a code block. A parent section applies to all of its subheadings.
function pageSegments(content,chapter,landscape){
  const startsWithSection=number=>landscape.some(id=>number===id||number.startsWith(id+'.'));
  if(!landscape.length||startsWithSection(chapter))return [{content,wide:landscape.length>0}];
  const segments=[{lines:[],wide:false}];
  let code=false;
  for(const line of content.split('\n')){
    const text=line.trim();
    if(/^(?:~{3}|\x60{3})/.test(text))code=!code;
    if(!code&&/^(?:#+\s*)?(?:\*\*)?\d+[.．]\d+/.test(text)){
      const heading=headingLevelFromLine(text);
      if(heading?.level){
        const number=heading.text.match(/^\d+(?:[.．]\d+)+/)[0].replaceAll('．','.');
        const wide=startsWithSection(number);
        if(wide!==segments.at(-1).wide)segments.push({lines:[],wide});
      }
    }
    segments.at(-1).lines.push(line);
  }
  if(segments.length>1&&!segments[0].lines.some(line=>line.trim()))segments.shift();
  return segments.map(({lines,wide})=>({wide,content:lines.join('\n')}));
}

function numberingConfig() {
  const paragraph = { indent: { left: 720, hanging: 360 }, spacing: { before: 0, after: 0, line: BODY_LINE, lineRule: LineRuleType.AUTO } };
  return {
    config: [
      { reference: 'thesis-bullet', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph } }] },
      { reference: 'thesis-decimal', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph } }] },
    ],
  };
}

function replaceStyleReference(xml, from, to) {
  const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let output = xml.replace(new RegExp(`w:styleId="${escaped}"`, 'g'), `w:styleId="${to}"`);
  ['pStyle', 'basedOn', 'next', 'link'].forEach(tag => {
    output = output.replace(new RegExp(`(<w:${tag}\\b[^>]*w:val=")${escaped}("[^>]*\\/?>)`, 'g'), `$1${to}$2`);
  });
  return output;
}

function canonicalizeWpsStyleDefinitions(stylesXml) {
  let output = stylesXml;
  WPS_BUILTIN_PARAGRAPH_STYLES.forEach(({ from, to, name }) => {
    output = replaceStyleReference(output, from, to);
    const styleBlock = new RegExp(`(<w:style\\b[^>]*w:styleId="${to}"[^>]*>[\\s\\S]*?<w:name w:val=")[^"]*("\\/>)`);
    output = output.replace(styleBlock, `$1${name}$2`);
  });
  return output;
}

// The bundled docx writer only supports twips. Preserve them as a fallback
// and also supply WPS/Word with native character-based indentation.
function addWpsMeasurements(xml,layout){
  const index=new Map(Object.entries(manualStyles).map(([key,[id]])=>{
    const canonical=WPS_BUILTIN_PARAGRAPH_STYLES.find(style=>style.from===id);
    return [canonical?.to||id,key];
  }));
  return xml.replace(/<w:style\b[^>]*w:styleId="([^"]+)"[^>]*>[\s\S]*?<\/w:style>/g,(block,id)=>{
    if(id==='1')block=block.replace('<w:style ','<w:style w:default="1" ');
    const key=index.get(id);
    if(!key)return block.replace('<w:ind w:firstLine="0"', '<w:ind w:firstLineChars="0" w:firstLine="0"');
    const spec=layout[key]||layout.body;
    if(spec?.spaceUnit==='line'){
      const b=Math.round(bounded(spec.before,0,12,0)*100);
      const a=Math.round(bounded(spec.after,0,12,0)*100);
      block=block.replace('<w:spacing ','<w:spacing w:beforeLines="'+b+'" w:afterLines="'+a+'" ');
    }
    const chars=Math.round(bounded(spec?.indent,0,8,0)*100);
    const hanging=spec?.hang??(key==='ref');
    const toc=/^toc[1-4]$/.test(key);
    const left=Math.round(bounded(spec?.leftChars,0,12,0)*100)+(hanging||toc?chars:0);
    const right=Math.round(bounded(spec?.rightChars,0,12,0)*100);
    const attrs=(left||hanging||toc?'w:leftChars="'+left+'" ':'')+
      (hanging?'w:hangingChars="'+chars+'"':'w:firstLineChars="'+(toc?0:chars)+'"')+
      (right?' w:rightChars="'+right+'"':'');
    return block.replace('<w:ind ','<w:ind '+attrs+' ');
  });
}

// The bundled writer reuses numeric bookmark IDs. Pair start/end tags
// independently of the public names used by TOC, REF and PAGEREF.
function uniqueBookmarkIds(xml){
  let id=0;
  const open=[];
  return xml.replace(/<w:bookmark(Start|End)\b[^>]*>/g,(tag,kind)=>{
    if(kind==='Start')open.push(++id);
    const next=kind==='Start'?id:open.pop();
    return next===undefined?tag:tag.replace(/\bw:id="\d+"/,'w:id="'+next+'"');
  });
}

async function packWpsCompatibleDocx(doc,layout) {
  if (!Packer.compiler?.compile) throw new Error('DOCX样式转换组件不可用');
  const zip = Packer.compiler.compile(doc);
  const xmlPaths = Object.keys(zip.files).filter(path => path.startsWith('word/') && path.endsWith('.xml'));
  // The bundled writer emits the same wp:docPr and pic:cNvPr IDs for every
  // picture. Number placements across the package, leaving r:embed, bookmarks
  // and caption sequences intact even when two placements share one image.
  let drawingId = 0;
  await Promise.all(xmlPaths.map(async path => {
    const file = zip.file(path);
    if (!file) return;
    let xml = await file.async('string');
    xml = xml.replace(/(<(?:wp:docPr|pic:cNvPr)\b[^>]*?\sid=")\d+"/g,
      (_, prefix) => prefix + (++drawingId) + '"');
    if (path === 'word/styles.xml') {
      xml = canonicalizeWpsStyleDefinitions(xml);
      if(layout)xml=addWpsMeasurements(xml,layout);
    }
    else WPS_BUILTIN_PARAGRAPH_STYLES.forEach(({ from, to }) => { xml = replaceStyleReference(xml, from, to); });
    if(path==='word/document.xml'){
      // docx adds two otherwise empty paragraphs around the end of a TOC.
      // The inherited body leading can move the section break onto a blank
      // page. Compact these empty carriers only. Do not change actual rows.
      const compactEnd='<w:snapToGrid w:val="0"/><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>';
      xml=uniqueBookmarkIds(xml)
        .replace(/<w:p>(<w:r><w:fldChar w:fldCharType="end"\/><\/w:r><\/w:p><\/w:sdtContent><\/w:sdt>)/g,
          '<w:p><w:pPr>'+compactEnd+'</w:pPr>$1')
        .replace(/(<\/w:sdt><w:p><w:pPr>)(?=<w:sectPr>)/g,'$1'+compactEnd);
    }
    if(path==='word/settings.xml'&&layout?.margins?.mirror){
      xml=xml.replace('<w:evenAndOddHeaders','<w:mirrorMargins/><w:evenAndOddHeaders');
    }
    // Include built-in theme-coloured headings, link text and visited links.
    if(!path.startsWith('word/theme/')){
      xml=xml.replace(/<w:color\b[^>]*\/>/g,'<w:color w:val="000000"/>')
        .replace(/<w:u\b[^>]*w:val="single"[^>]*\/>/g,'<w:u w:val="none"/>');
      if(path==='word/styles.xml'&&!xml.includes('w:styleId="FollowedHyperlink"')){
        xml=xml.replace('</w:styles>','<w:style w:type="character" w:styleId="FollowedHyperlink"><w:name w:val="FollowedHyperlink"/><w:rPr><w:color w:val="000000"/><w:u w:val="none"/></w:rPr></w:style></w:styles>');
      }
    }
    zip.file(path, xml);
  }));
  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    compression: 'DEFLATE',
  });
}

async function buildPaperDocx(input) {
  const data = normalizePayload(input);
  for(const chapter of data.chapters){
    Object.assign(chapter,extractFigureNotes(chapter));
    chapter.content=prepareCaptionLines(chapter,input.artifacts).trim();
  }
  data.chapters=data.chapters.filter(chapter=>chapter.content);
  if (!data.title) throw new Error('论文题目不能为空');
  if (data.chapters.length < 1) throw new Error('论文正文不能为空');
  ACTIVE_REFERENCE_BOOKMARKS = new Map(data.references.map((_, index) => [index + 1, `Ref${index + 1}`]));

  const layout=input.layout && typeof input.layout==='object' ? input.layout : null;
  const geometry=layout?paperGeometry(layout):undefined;
  const toc=layout?{items:[],depth:Math.round(bounded(layout.num?.levels,1,4,3))}:null;
  const cnStyle={style:layout?'ThesisAbstractCn':'Normal'};
  const enStyle={style:layout?'ThesisAbstractEn':'Normal'};
  const coverChildren = [
    new Paragraph({
      style: 'ThesisCoverType',
      children: [bodyRun('本科毕业设计（论文）')],
    }),
    new Paragraph({
      style: 'ThesisCoverTitle',
      children: [bodyRun(data.title)],
    }),
    ...(data.titleEn ? [englishTitleParagraph(data.titleEn, { cover: true })] : []),
  ];

  const frontChildren=[];
  if(data.abstractCn||data.keywords){
    frontChildren.push(frontHeading('摘  要'));
    if(data.abstractCn)frontChildren.push(...abstractParagraphs(data.abstractCn,cnStyle));
    if(data.keywords)frontChildren.push(keywordParagraph(data.keywords, {spec:layout?.cnk}));
  }
  if(data.abstractEn||data.keywordsEn){
    const showEnglishTitle=data.titleEn && layout?.num?.englishTitle!=='hide';
    if(showEnglishTitle)frontChildren.push(englishTitleParagraph(data.titleEn,{pageBreakBefore:!!frontChildren.length}));
    frontChildren.push(frontHeading('Abstract',{english:true,pageBreakBefore:!showEnglishTitle&&!!frontChildren.length}));
    if(data.abstractEn)frontChildren.push(...abstractParagraphs(data.abstractEn,enStyle));
    if(data.keywordsEn)frontChildren.push(keywordParagraph(data.keywordsEn,{english:true,spec:layout?.enk}));
  }

  const bodySections=[];
  const landscape=String(layout?.margins?.landscape||'').slice(0,80).replaceAll('．','.').split(/[、，,\s]+/)
    .filter(number=>/^\d+(?:\.\d+){0,3}$/.test(number));
  function bodySection(wide){
    if(bodySections.at(-1)?.wide!==wide){
      const section=wide?paperGeometry(layout,true):geometry;
      bodySections.push({wide,width:section?.width,children:[],
        ...sectionParts(layout,section,false,data.title,{continuation:bodySections.length>0})});
    }
    return bodySections.at(-1);
  }
  const credits=new Set();
  const targets=planCaptions(data.chapters,layout),used=new Set();
  data.chapters.forEach((chapter, index) => {
    const heading=chapterHeading(chapter,layout);
    const content=stripLeadingChapterHeading(chapter.content,chapter.id,chapter.title);
    pageSegments(content,chapter.id,landscape).forEach(({content,wide},part)=>{
      const {children,width}=bodySection(wide);
      if(!part)children.push(headingParagraph(heading,1,{pageBreakBefore:index>0&&children.length>0&&layout?.num?.part!=='flow',toc}));
      children.push(...contentBlocks(content,{images:input.images,keepShortSummary:input.keepShortSummary,diagrams:chapter.diagrams,onFigureTask:input.onFigureTask,credits,toc,headingGap:layout?.num?.headingGap,
        width,rightNumber:layout?.eq?.rightNumber,captions:{targets,used,chapter:chapter.id}}));
    });
  });
  const bodyChildren=(data.references.length||data.acknowledgment||credits.size)?bodySection(false).children:[];
  if (data.references.length) {
    bodyChildren.push(headingParagraph('参考文献', 1, { pageBreakBefore: bodyChildren.length>0,toc }));
    data.references.forEach((reference, index) => bodyChildren.push(referenceParagraph(reference, index)));
  }
  if (data.acknowledgment) {
    bodyChildren.push(headingParagraph('致  谢', 1, { pageBreakBefore: bodyChildren.length>0,toc }));
    if(layout)bodyChildren.push(...abstractParagraphs(data.acknowledgment,{style:'ThesisAcknowledgment'}));
    else bodyChildren.push(bodyParagraph(data.acknowledgment));
  }

  if(credits.size){
    bodyChildren.push(headingParagraph('图片来源与许可',1,{pageBreakBefore:bodyChildren.length>0,toc}));
    for(const entry of credits)bodyChildren.push(bodyParagraph(entry,{captions:{targets}}));
  }
  // The table of contents may require a blank footer while abstracts use Roman numerals.
  const separateContents=layout?.header?.hideTocNumber && layout.header.front!=='hide';
  const contentsChildren=[
    frontHeading('目  录',{pageBreakBefore:!separateContents&&!!frontChildren.length,style:layout?'ThesisContentsHeading':undefined}),
    contentsField(toc),
    ...(layout?.num?.figureList?captionIndex(targets,'图'):[]),
    ...(layout?.num?.tableList?captionIndex(targets,'表'):[]),
  ];
  if(!separateContents)frontChildren.push(...contentsChildren);
  const doc = new Document({
    creator: '单片机方案与论文工作台',
    lastModifiedBy: '单片机方案与论文工作台',
    title: data.title,
    subject: '本科毕业设计（论文）',
    description: '按本科论文通用版式生成的可编辑 DOCX 文档',
    styles: paperStyles(layout,geometry?.width),
    numbering: numberingConfig(),
    evenAndOddHeaderAndFooters:Boolean(layout?.header?.evenOdd),
    features: { updateFields: true },
    sections: [
      {
        properties: {
          type: SectionType.NEXT_PAGE,
          verticalAlign: VerticalAlignSection.CENTER,
          page: pageSetup({geometry}),
          ...(layout?{grid:{type:DocumentGridType.DEFAULT}}:{}),
        },
        children: coverChildren,
      },
      ...(frontChildren.length?[{...sectionParts(layout,geometry,true,data.title),children:frontChildren}]:[]),
      ...(separateContents?[{...sectionParts(layout,geometry,true,data.title,{unpaged:true}),children:contentsChildren}]:[]),
      ...bodySections,
    ],
  });
  try {
    return await packWpsCompatibleDocx(doc,layout);
  } finally {
    ACTIVE_REFERENCE_BOOKMARKS = null;
  }
}

async function buildSchemeDocx(input = {}) {
  const title = cleanText(input.title || '单片机项目设计方案', 300);
  const devices = (Array.isArray(input.devices) ? input.devices : []).map(item => ({ model: cleanText(item?.model, 200), role: cleanText(item?.role, 200).replace(/^(?:外设|外围设备|外围器件)$/,'') })).filter(item => item.model);
  const functions = (Array.isArray(input.functions) ? input.functions : []).map(item => cleanText(typeof item === 'string' ? item : item?.name || item?.description, 1000)).filter(Boolean);
  const groups = Array.isArray(input.groups) ? input.groups : [];
  const labelWidth = 120 + 240 * Math.min(10,Math.max(4,...groups.map(g=>String(g.heading||g.label||'').length)));
  const grouped = groups.flatMap(group=>
    (Array.isArray(group.lines)?group.lines:[]).map((line,index)=>new Paragraph({
      style:'Normal',indent:{left:labelWidth,hanging:labelWidth},spacing:{before:index===0?100:0,after:0},
      tabStops:[{type:'left',position:labelWidth}],
      children:[...(index===0?[bodyRun(cleanText(group.heading||group.label,12),{bold:true})]:[]),
        new TextRun({children:[new Tab()]}),bodyRun(cleanText(line,1000))],
    })));
  const children = [
    new Paragraph({ style: 'ThesisSchemeTitle', children: [bodyRun(title)] }),
    headingParagraph('器件', 2),
    new Paragraph({style:'Normal',indent:{firstLine:0},children:[bodyRun(devices.map(item => item.model+(item.role?'（'+item.role+'）':'')).join('、') || '器件清单待补充。')]}),
    headingParagraph('功能', 2),
    ...(grouped.length ? grouped : functions.length ? functions.map(item => listParagraph(item, true)) : [bodyParagraph('功能要求待补充。')]),
  ];
  const doc = new Document({
    creator: '单片机方案与论文工作台',
    lastModifiedBy: '单片机方案与论文工作台',
    title,
    subject: '单片机项目设计方案',
    description: '可在WPS或Word中继续编辑的DOCX方案文档',
    styles: documentStyles(),
    numbering: numberingConfig(),
    sections: [{ properties: { page: pageSetup() }, children }],
  });
  return packWpsCompatibleDocx(doc);
}

globalThis.PaperDocx = {
  buildPaperDocx,
  buildSchemeDocx,
  normalizePayload,
  normalizeEnglishKeywords,
  normalizeRepeatedFigureIntroductions,
  thesisLayout: {
    page: 'A4 portrait',
    marginsMm: { top: 25, bottom: 25, left: 30, right: 25, header: 15, footer: 17.5 },
    body: '小四宋体/Times New Roman，1.5倍行距，首行缩进2字符',
    styles: ['WPS内置正文（ID 1）', 'WPS内置标题1/2/3（ID 2/3/4）', 'WPS内置题注（ID 5）', 'ThesisTableText', 'ThesisFormula', 'ThesisReference'],
    tables: '标准三线表（顶线、表头线、底线）',
  },
};
