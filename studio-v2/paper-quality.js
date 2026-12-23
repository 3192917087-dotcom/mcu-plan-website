import { reconcileImageMarkers } from './image-markers.js?v=20261222-3';
import { hasChapterRole } from './outline-policy.js?v=20261222-3';

export const FIGURE_ARTIFACT_TYPES = new Set([
  'device-image', 'result-image', 'circuit', 'system-framework', 'software-architecture', 'flowchart', 'timing',
]);

export const TABLE_ARTIFACT_TYPES = new Set(['comparison-table', 'pin-table', 'test-table']);

function escapeRegExp(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeNumber(value = '') {
  const match = String(value).replace(/[－—–.．]/g, '-').match(/(\d+)\s*-\s*(\d+)/);
  return match ? `${Number(match[1])}-${Number(match[2])}` : '';
}

function artifactKind(artifact = {}) {
  if (FIGURE_ARTIFACT_TYPES.has(artifact.type)) return 'figure';
  if (TABLE_ARTIFACT_TYPES.has(artifact.type)) return 'table';
  if (artifact.type === 'formula') return 'formula';
  return '';
}

function artifactNumber(artifact = {}, kind = artifactKind(artifact)) {
  if (kind === 'figure') return normalizeNumber(artifact.figureNumber);
  if (kind === 'table') return normalizeNumber(artifact.tableNumber);
  if (kind === 'formula') return normalizeNumber(artifact.formulaNumber);
  return '';
}

function chapterEntries(chapters = {}) {
  return Array.isArray(chapters)
    ? chapters.map((chapter, index) => [String(chapter?.id || index + 1), chapter || {}])
    : Object.entries(chapters || {}).map(([id, chapter]) => [String(chapter?.id || id), chapter || {}]);
}

function nonBodyFigureBlocks(text = '') {
  return [...String(text).matchAll(/【非正文·(?:插图位置|Mermaid(?:图|流程图)?)[：:]\s*([^】]+)】[\s\S]*?【非正文结束】/g)]
    .map(match => ({ text: match[0], label: String(match[1] || '').trim(), start: match.index, end: match.index + match[0].length }));
}

function captionLines(text = '', prefix = '图') {
  const records = [];
  let offset = 0;
  String(text).split('\n').forEach(line => {
    const clean = line.trim();
    const match = clean.match(new RegExp(`^${prefix}\\s*(\\d+)\\s*[-－—–.．]\\s*(\\d+)\\s+(.+)$`));
    if (match && !/[。！？；]$/.test(clean) && !/^(?:中[的，]|所示|表明|显示了|可见)/.test(match[3])) records.push({ number: `${Number(match[1])}-${Number(match[2])}`, title: match[3].trim(), text: clean, start: offset, end: offset + line.length });
    offset += line.length + 1;
  });
  return records;
}

function formulaLines(text = '') {
  const records = [];
  let offset = 0;
  String(text).split('\n').forEach(line => {
    const clean = line.trim();
    const match = clean.match(/[（(]\s*(\d+)\s*[-－—–.．]\s*(\d+)\s*[）)]\s*$/);
    if (match && /[=＝]/.test(clean)) records.push({ number: `${Number(match[1])}-${Number(match[2])}`, text: clean, start: offset, end: offset + line.length });
    offset += line.length + 1;
  });
  return records;
}

function markdownTableBlocks(text = '') {
  const records = [];
  let offset = 0;
  const lines = String(text).split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!/^\s*\|.*\|\s*$/.test(line) || !/^\s*\|\s*:?-{3,}/.test(lines[index + 1] || '')) {
      offset += line.length + 1;
      continue;
    }
    const start = offset;
    let end = start + line.length;
    while (index + 1 < lines.length && /^\s*\|.*\|\s*$/.test(lines[index + 1])) {
      offset += lines[index].length + 1;
      index += 1;
      end = offset + lines[index].length;
    }
    records.push({ start, end });
    offset += lines[index].length + 1;
  }
  return records;
}

export function stripArtifactBlocksForProse(value = '') {
  const mask = matched => String(matched).replace(/[^\n]/g, ' ');
  return String(value)
    .replace(/【非正文(?:·[^】]*)?】[\s\S]*?【非正文结束】/g, mask)
    .replace(/(?:\x60{3}|~~~)[\s\S]*?(?:\x60{3}|~~~)/g, mask)
    .replace(/^[ \t　]*[图表][ \t　]*\d+[ \t　]*[-－—–.．][ \t　]*\d+[ \t　]+[^\n]+$/gm, line=>captionLines(line,line.trim()[0]).length ? mask(line) : line)
    .replace(/^\s*\|.*\|\s*$/gm, mask)
    .replace(/^.*[=＝].*[（(]\s*\d+\s*[-－—–.．]\s*\d+\s*[）)]\s*$/gm, mask);
}

function referencePattern(kind) {
  if (kind === 'formula') return /如\s*式\s*[（(]\s*(\d+)\s*[-－—–.．]\s*(\d+)\s*[）)]\s*所示/g;
  return new RegExp(`如\\s*${kind === 'figure' ? '图' : '表'}\\s*(\\d+)\\s*[-－—–.．]\\s*(\\d+)\\s*所示`, 'g');
}

function kindLabel(kind) {
  return kind === 'figure' ? '图' : kind === 'table' ? '表' : '公式';
}

function expectedReference(kind, number) {
  return kind === 'formula' ? `如式（${number}）所示` : `如${kindLabel(kind)}${number}所示`;
}

function numberPattern(number = '') {
  const [major = '', minor = ''] = normalizeNumber(number).split('-');
  return `${escapeRegExp(major)}\\s*[-－—–.．]\\s*${escapeRegExp(minor)}`;
}

function rawReferencePattern(kind, number) {
  const numbered = numberPattern(number);
  return kind === 'formula'
    ? new RegExp(`式\\s*[（(]\\s*${numbered}\\s*[）)]`, 'g')
    : new RegExp(`${kindLabel(kind)}\\s*${numbered}(?!\\d)`, 'g');
}

function issue(id, chapterId, message) {
  return { id, severity: 'blocking', chapterId: String(chapterId || ''), message, source: 'local' };
}

// A title mentioned in prose is not an inserted figure. Test the actual
// caption and its associated figure block / data rows, also for partial exports.
export function missingPlannedItems(chapters = [], artifacts = []) {
  const gaps=[];
  for(const [chapterId, chapter] of chapterEntries(chapters)){
    const body=String(chapter.content || '').trim();
    if (!body || body === '【当前稿说明：本章尚未生成】') continue;
    const blocks=nonBodyFigureBlocks(body);
    const figures=captionLines(body,'图'), tables=captionLines(body,'表');
    const data=markdownTableBlocks(body), formulas=formulaLines(body);
    for(const item of artifacts || []){
      const kind=artifactKind(item), no=artifactNumber(item,kind);
      if(String(item.chapterId)!==chapterId || !kind || !no || item.required===false)continue;
      const captions=(kind==='table'?tables:figures).filter(a=>a.number===no && a.title===item.title);
      const caption=captions[0];
      const found=kind==='formula' ? formulas.filter(row=>row.number===no).length===1 :
        captions.length===1 && (kind==='figure' ?
          blocks.filter(row=>row.end<=caption.start && row.label===caption.text).length===1 :
          data.filter(row=>row.start>caption.end && !body.slice(caption.end,row.start).trim() && body.slice(row.start,row.end).trim().split('\n').length>=3).length===1);
      if(!found)gaps.push(kindLabel(kind)+no+' '+item.title);
    }
  }
  return gaps;
}

export function lostPlannedItems(id, before, after, artifacts) {
  const prior = new Set(missingPlannedItems([{id,content:before}],artifacts));
  return missingPlannedItems([{id,content:after}],artifacts).filter(key=>!prior.has(key));
}

// Only reconstruct an unambiguous slot, never invent a drawing, result, or
// comparison. The exact section and a matching subject must both exist.
export function restorePhotoSlots(chapter, body, artifacts = []) {
  const plan=artifacts.filter(a=>String(a.chapterId)===String(chapter.id));
  let text=String(body||'');
  const clean=value=>String(value).normalize('NFKC').toLowerCase().replace(/[\s()（）-]/g,'');
  for(const a of plan) {
    if(!['device-image','circuit'].includes(a.type)||!a.sectionId||!a.figureNumber||a.required===false)continue;
    const cap='图'+a.figureNumber+' '+a.title;
    if(nonBodyFigureBlocks(text).some(b=>b.label===cap||b.label===a.title) ||
        captionLines(text).some(c=>c.number===a.figureNumber||c.title===a.title))continue;
    const sections=[...text.matchAll(/^(?:#{1,6}[ \t]*)?(\d+(?:[.．]\d+){1,3})[ \t]+[^\n]+$/gm)];
    const pos=sections.findIndex(h=>h[1].replaceAll('．','.')===String(a.sectionId));
    if(pos<0)continue;
    const section=sections[pos], end=sections[pos+1]?.index??text.length;
    const local=text.slice(section.index,end).trim();
    const subject=clean(a.title.replace(/(?:主控)?(?:最小系统电路图|接口电路图|驱动电路图|器件图|实物图|电路图)$/,''));
    if(!subject || !clean(local).includes(subject) || !local.includes('\n') || /【非正文(?!结束)[^】]*$/.test(local))continue;
    const next=captionLines(text.slice(0,end)).some(c=>Number(c.number.split('-')[1])>=Number(a.figureNumber.split('-')[1]));
    if(next)continue;
    const lead=rawReferencePattern('figure',a.figureNumber).test(text)?'':
      (a.type==='circuit' ? a.title.replace(/图$/,'') : a.title.replace(/器件图$/,'')+'的实物外观')+'如图'+a.figureNumber+'所示。\n\n';
    const block='【非正文·插图位置：'+cap+'】\n【非正文结束】\n\n'+cap;
    text=text.slice(0,end).trimEnd()+'\n\n'+lead+block+'\n\n'+text.slice(end).trimStart();
  }
  return text.trim();
}

export function validateArtifactLedger({ artifacts = [], chapters = {}, outline = [] } = {}) {
  const softwareChapterIds = outline.length ? outline.filter(chapter => hasChapterRole(chapter,'software')).map(chapter => String(chapter.id)) : ['4'];
  const expected = new Map();
  const issues = [];
  const orderedNumbers = new Map();
  const relevant = (artifacts || []).filter(artifact => artifactKind(artifact));

  relevant.forEach((artifact, index) => {
    const kind = artifactKind(artifact);
    const number = artifactNumber(artifact, kind);
    const chapterId = String(artifact.chapterId || '');
    if (!number) {
      issues.push(issue(`artifact-number-missing-${artifact.id || index}`, chapterId, `${artifact.title || '图表公式'}缺少固定编号`));
      return;
    }
    const key = `${kind}:${number}`;
    if (expected.has(key)) issues.push(issue(`artifact-plan-duplicate-${key}`, chapterId, `${kindLabel(kind)}${number}在计划中重复，必须只保留一个`));
    else expected.set(key, { ...artifact, kind, number, chapterId });
    const [major, minor] = number.split('-').map(Number);
    if (String(major) !== chapterId) issues.push(issue(`artifact-number-chapter-${key}`, chapterId, `${artifact.title}编号${number}与第${chapterId}章不一致`));
    const orderKey = `${chapterId}:${kind}`;
    const list = orderedNumbers.get(orderKey) || [];
    list.push({ minor, title: artifact.title, number });
    orderedNumbers.set(orderKey, list);
  });

  orderedNumbers.forEach((list, orderKey) => {
    list.forEach((record, index) => {
      if (record.minor !== index + 1) {
        const [chapterId, kind] = orderKey.split(':');
        issues.push(issue(`artifact-sequence-${kind}-${chapterId}-${index + 1}`, chapterId, `${kindLabel(kind)}编号不连续，${record.title}应为${chapterId}-${index + 1}而不是${record.number}`));
      }
    });
  });

  const references = new Map();
  const firstMention = new Map();
  const visualBlocks = new Map();
  const figureCaptions = new Map();
  const tableCaptions = new Map();
  const equations = new Map();
  const markdownTables = new Map();
  chapterEntries(chapters).forEach(([chapterId, chapter]) => {
    const text = String(chapter?.content || '');
    const prose = stripArtifactBlocksForProse(text);
    for(const match of prose.matchAll(numberedVisual)){
      if(String(Number(match[2]))!==chapterId)continue;
      const key=(match[1]==='图'?'figure':'table')+':'+Number(match[2])+'-'+Number(match[3]);
      if(!firstMention.has(key))firstMention.set(key,{chapterId,index:match.index,text:match[0]});
    }
    ['figure', 'table', 'formula'].forEach(kind => {
      for (const match of prose.matchAll(referencePattern(kind))) {
        const number = `${Number(match[1])}-${Number(match[2])}`;
        const key = `${kind}:${number}`;
        const list = references.get(key) || [];
        list.push({ chapterId, index: match.index, text: match[0] });
        references.set(key, list);
      }
    });
    visualBlocks.set(chapterId, nonBodyFigureBlocks(text));
    figureCaptions.set(chapterId, captionLines(text, '图'));
    tableCaptions.set(chapterId, captionLines(text, '表'));
    equations.set(chapterId, formulaLines(text));
    markdownTables.set(chapterId, markdownTableBlocks(text));
  });

  expected.forEach((artifact, key) => {
    // “图3-2给出…” and “输入通道见表3-2” are full introductions.
    // Count repeated stock phrases independently of ordinary later analysis.
    const refs = references.get(key) || (firstMention.has(key)?[firstMention.get(key)]:[]);
    const label = `${kindLabel(artifact.kind)}${artifact.number}`;
    if (refs.length !== 1) {
      issues.push(issue(`artifact-reference-count-${key}`, artifact.chapterId, refs.length
        ? `${label}的“${expectedReference(artifact.kind, artifact.number)}”出现${refs.length}次，只能出现一次`
        : `${artifact.title || label}缺少正文中的明确编号引用“${label}”`));
    }
    const wrongChapter = refs.find(record => record.chapterId !== artifact.chapterId);
    if (wrongChapter) issues.push(issue(`artifact-reference-chapter-${key}`, wrongChapter.chapterId, `${label}应在第${artifact.chapterId}章引用，当前出现在第${wrongChapter.chapterId}章`));
    const rawRefs = artifact.kind !== 'formula' ? [] : chapterEntries(chapters).flatMap(([chapterId, chapter]) => {
      const prose = stripArtifactBlocksForProse(String(chapter?.content || ''));
      return [...prose.matchAll(rawReferencePattern(artifact.kind, artifact.number))]
        .map(match => ({ chapterId, index: match.index, text: match[0] }));
    });
    if (artifact.kind === 'formula' && rawRefs.length !== 1) {
      issues.push(issue(`artifact-raw-reference-count-${key}`, artifact.chapterId, rawRefs.length
        ? `${label}在正文中共被提及${rawRefs.length}次；公式只能用规范句引用一次，其他位置可用“该式”`
        : `${label}没有在正文中被引用`));
    }

    if (artifact.kind === 'figure') {
      const blocks = (visualBlocks.get(artifact.chapterId) || []).filter(record => {
        const match = record.label.match(/^图\s*(\d+)\s*[-－—–.．]\s*(\d+)\s+(.+)$/);
        return match ? `${Number(match[1])}-${Number(match[2])}` === artifact.number : record.label === artifact.title;
      });
      const captions = (figureCaptions.get(artifact.chapterId) || []).filter(record => record.number === artifact.number && record.title === artifact.title);
      if (blocks.length !== 1) issues.push(issue(`artifact-figure-block-${key}`, artifact.chapterId, `${artifact.title}应有且只有一个非正文图位或Mermaid图块，当前为${blocks.length}个`));
      if (blocks.length === 1 && !new RegExp(`^图\\s*${escapeRegExp(artifact.number)}\\s+${escapeRegExp(artifact.title)}$`).test(blocks[0].label)) {
        issues.push(issue(`artifact-figure-label-${key}`, artifact.chapterId, `${artifact.title}的图位标签必须准确写为“图${artifact.number} ${artifact.title}”`));
      }
      if (captions.length !== 1) issues.push(issue(`artifact-figure-caption-${key}`, artifact.chapterId, `${artifact.title}必须有且只有一个题注“图${artifact.number} ${artifact.title}”`));
      if (blocks.length === 1 && captions.length === 1 && captions[0].start < blocks[0].end) issues.push(issue(`artifact-figure-caption-order-${key}`, artifact.chapterId, `图${artifact.number}题注必须位于图位或Mermaid代码之后`));
      if (refs.length === 1 && blocks.length === 1 && refs[0].chapterId === artifact.chapterId && refs[0].index > blocks[0].start) issues.push(issue(`artifact-figure-reference-order-${key}`, artifact.chapterId, `${'图'+artifact.number}必须在对应图位之前`));
    } else if (artifact.kind === 'table') {
      const captions = (tableCaptions.get(artifact.chapterId) || []).filter(record => record.number === artifact.number && record.title === artifact.title);
      if (captions.length !== 1) issues.push(issue(`artifact-table-caption-${key}`, artifact.chapterId, `${artifact.title}必须有且只有一个表题“表${artifact.number} ${artifact.title}”`));
      if (refs.length === 1 && captions.length === 1 && refs[0].chapterId === artifact.chapterId && refs[0].index > captions[0].start) issues.push(issue(`artifact-table-reference-order-${key}`, artifact.chapterId, `${'表'+artifact.number}必须在对应表题之前`));
      if (captions.length === 1) {
        const allCaptions = tableCaptions.get(artifact.chapterId) || [];
        const nextCaption = allCaptions.find(record => record.start > captions[0].start);
        const tables = (markdownTables.get(artifact.chapterId) || []).filter(record => record.start > captions[0].end && record.start < (nextCaption?.start ?? Infinity) && record.start - captions[0].end < 1000);
        if (tables.length !== 1) issues.push(issue(`artifact-table-data-${key}`, artifact.chapterId, `${artifact.title}表题后必须紧跟且只跟一张可用数据表`));
      }
    } else {
      const displays = (equations.get(artifact.chapterId) || []).filter(record => record.number === artifact.number);
      if (displays.length !== 1) issues.push(issue(`artifact-formula-display-${key}`, artifact.chapterId, `${artifact.title}必须有且只有一个带编号“（${artifact.number}）”的独立公式`));
      if (refs.length === 1 && displays.length === 1 && refs[0].chapterId === artifact.chapterId && refs[0].index > displays[0].start) issues.push(issue(`artifact-formula-reference-order-${key}`, artifact.chapterId, `${expectedReference('formula', artifact.number)}必须在对应公式之前`));
    }
  });

  references.forEach((records, key) => {
    if (expected.has(key)) return;
    const [kind, number] = key.split(':');
    records.forEach(record => issues.push(issue(`artifact-reference-unknown-${kind}-${number}-${record.chapterId}`, record.chapterId, `正文引用了未建立计划的${kindLabel(kind)}${kind === 'formula' ? `（${number}）` : number}`)));
  });

  chapterEntries(chapters).forEach(([chapterId, chapter]) => {
    const prose = stripArtifactBlocksForProse(String(chapter?.content || ''));
    for(const m of prose.matchAll(vagueVisual)){
      const sample=prose.slice(Math.max(0,m.index-10),m.index+14).trim();
      issues.push(issue('artifact-reference-vague-'+chapterId+'-'+m.index,chapterId,
        '第'+chapterId+'章“'+sample+'”未指明图表编号，请按本节实际图表补全编号。没有对应图表时直接说明对象和事实。'));
    }
    for(const m of prose.matchAll(numberedVisual)){
      const kind=m[1]==='图'?'figure':'table', number=Number(m[2])+'-'+Number(m[3]);
      const key=kind+':'+number;
      if(expected.has(key)||references.has(key))continue;
      // A single-chapter repair does not have access to other chapters' plans.
      if(String(Number(m[2]))!==chapterId && chapterEntries(chapters).length===1)continue;
      issues.push(issue('artifact-reference-unknown-'+kind+'-'+number+'-'+chapterId,chapterId,
        '正文引用了未建立计划的'+m[1]+number));
    }
    const unnumbered = [
      ...[...prose.matchAll(/如\s*图\s*所示/g)].map(match => ({ kind: 'figure', index: match.index })),
      ...[...prose.matchAll(/如\s*表\s*所示/g)].map(match => ({ kind: 'table', index: match.index })),
      ...[...prose.matchAll(/如\s*式\s*所示/g)].map(match => ({ kind: 'formula', index: match.index })),
    ];
    unnumbered.forEach((record, index) => {
      issues.push(issue(`artifact-reference-unnumbered-${chapterId}-${record.kind}-${index}`, chapterId, `第${chapterId}章存在未带编号的“如${kindLabel(record.kind)}所示”，必须改为对应的固定编号引用`));
    });
    const unnumberedFormulaLines = prose.split('\n').map(line => line.trim()).filter(line =>
      line.length > 3 && line.length < 220 && /[A-Za-z][A-Za-z0-9_{}]*\s*[=＝]/.test(line) && /[+\-*/×÷%]/.test(line)
      && !/^(?:式中|其中|这里|上述式中|在式中)[，,:：\s]/.test(line)
      && !/[（(]\s*\d+\s*[-－—–.．]\s*\d+\s*[）)]\s*$/.test(line));
    unnumberedFormulaLines.forEach((line, index) => {
      issues.push(issue(`artifact-formula-unnumbered-${chapterId}-${index}`, chapterId, `第${chapterId}章存在未编号公式“${line.slice(0, 48)}”，公式必须纳入软件或控制逻辑计划并使用固定编号`));
    });
    if (!softwareChapterIds.includes(chapterId) && (equations.get(chapterId) || []).length) {
      issues.push(issue(`artifact-formula-wrong-chapter-${chapterId}`, chapterId, `第${chapterId}章出现编号公式，公式应放在目录安排的软件或控制逻辑内容处`));
    }

    (visualBlocks.get(chapterId) || []).forEach((record, index) => {
      const match = record.label.match(/^图\s*(\d+)\s*[-－—–.．]\s*(\d+)\s+(.+)$/);
      if (!match) return;
      const number = `${Number(match[1])}-${Number(match[2])}`;
      const planned = expected.get(`figure:${number}`);
      if (!planned || planned.chapterId !== chapterId) issues.push(issue(`artifact-unplanned-figure-block-${chapterId}-${index}`, chapterId, `正文出现未纳入终稿计划的图${number}“${match[3].trim()}”`));
    });
    (tableCaptions.get(chapterId) || []).forEach((record, index) => {
      const planned = expected.get(`table:${record.number}`);
      if (!planned || planned.chapterId !== chapterId) issues.push(issue(`artifact-unplanned-table-${chapterId}-${index}`, chapterId, `正文出现未纳入终稿计划的表${record.number}“${record.title}”`));
    });
    (equations.get(chapterId) || []).forEach((record, index) => {
      const planned = expected.get(`formula:${record.number}`);
      if (!planned || planned.chapterId !== chapterId) issues.push(issue(`artifact-unplanned-formula-${chapterId}-${index}`, chapterId, `正文出现未纳入终稿计划的公式（${record.number}）`));
    });
    (markdownTables.get(chapterId) || []).forEach((record, index) => {
      const caption = (tableCaptions.get(chapterId) || []).filter(item => item.end < record.start && record.start - item.end < 1000).at(-1);
      const firstTableAfterCaption = caption
        ? (markdownTables.get(chapterId) || []).find(item => item.start > caption.end && item.start - caption.end < 1000)
        : null;
      if (!caption || firstTableAfterCaption?.start !== record.start) issues.push(issue(`artifact-table-without-caption-${chapterId}-${index}`, chapterId, `第${chapterId}章存在没有规范表题的Markdown数据表`));
    });
  });

  const seen = new Set();
  return issues.filter(record => {
    const key = `${record.id}|${record.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Index only body text. Preserve offsets so that diagram code, table cells,
// headings and caption titles never become inputs to the prose rewrites.
const numberedVisual = /([图表])[ \t　]*(\d+)[ \t　]*[-－—–.．][ \t　]*(\d+)/g;
const vagueVisual = /(?:该|此|本|上|下|上述|下述|上面[的]?|下面[的]?|前述)(?:图示|图(?![像形标纸案片谱层库文]|表(?!明|示))|表格|表(?![达面明示征述头盘单带计]))(?![ \t　]*\d)|(?<![\p{L}\d])(?:图|表)(?=中|内|所示)|(?<=[如见由从在按据])(?:图|表)(?=中|内|所示|可知|可见)/gu;

function replaceProse(source, pattern, replacement) {
  const prose = stripArtifactBlocksForProse(source);
  let result = '', cursor = 0;
  for (const match of prose.matchAll(pattern)) {
    const value = replacement(match, prose);
    if (value === undefined) continue;
    result += source.slice(cursor, match.index) + value;
    cursor = match.index + match[0].length;
  }
  return result + source.slice(cursor);
}

function resolveVisualReferences(text, artifacts) {
  const prose = stripArtifactBlocksForProse(text);
  if (!prose.match(vagueVisual)) return text;
  const headings = [...prose.matchAll(/^(?:#{1,6}[ \t]*)?(\d+(?:[.．]\d+){1,3})[ \t　]+\S/gm)];
  const sections = [{index:0}, ...headings].map((h,i)=>({
    start:h.index, end:headings[i]?.index ?? text.length, id:h[1]?.replaceAll('．','.'),
  }));
  const known = new Set(artifacts.map(a=>kindLabel(artifactKind(a))+artifactNumber(a)));
  const anchors = [...prose.matchAll(numberedVisual)].map(m=>({
    start:m.index, label:m[1], number:Number(m[2])+'-'+Number(m[3]),
  }));
  const visible = text.replace(/【非正文(?:·[^】]*)?】[\s\S]*?【非正文结束】|\x60{3}[\s\S]*?\x60{3}/g, m=>m.replace(/[^\n]/g,' '));
  for (const label of ['图','表']) {
    for(const cap of captionLines(visible,label)) anchors.push({...cap,label,caption:true});
  }
  anchors.sort((a,b)=>a.start-b.start);
  return replaceProse(text,vagueVisual, match=>{
    const term=match[0], pos=match.index, label=term.includes('图')?'图':'表';
    const section=sections.find(s=>s.start<=pos && pos<s.end);
    const nearby=anchors.filter(a=>a.label===label && a.start>=section.start && a.start<section.end);
    const previous=nearby.filter(a=>a.start<pos), following=nearby.filter(a=>a.start>pos);
    const forward=term.startsWith('下') || (term===label && /^所示/.test(prose.slice(pos+term.length)));
    const backward=/^(上|前述)/.test(term);
    let target;
    if (forward) target=following.find(a=>a.caption) || following[0];
    else if (backward) target=previous.filter(a=>a.caption).at(-1) || previous.at(-1);
    else {
      target=previous.at(-1);
      const before=previous.at(-2);
      if (target && before && !target.caption && !before.caption && before.number!==target.number &&
          !/[。！？；\n]/.test(prose.slice(before.start,target.start))) return;
      if (!target && new Set(following.map(a=>a.number)).size===1) target=following[0];
    }
    if (!target && !nearby.length && !forward && !backward) {
      const choices=artifacts.filter(a=>kindLabel(artifactKind(a))===label &&
        (!headings.length || (section.id && String(a.sectionId)===section.id)));
      if(choices.length===1) target={number:artifactNumber(choices[0])};
    }
    if (!target?.number || (known.size && !known.has(label+target.number))) return;
    return label+target.number;
  });
}

// In “接入图3-4所示端口” the label modifies a noun. Reducing this
// to “见图3-4” would leave a broken verb phrase. A preceding 由/按/在
// belongs to the syntax of the sentence rather than to the caption.
const visualObject=/^(?:的(?![，。；])|[一两二三四五六七八九十\d]+(?:个|路|组|种|项|条|只|位|台|根|列)|(?:控制|接线|连接|硬件|系统|程序|软件|采样|测试|信号|工作|开关|检测|设置)?(?:电路|流程|路径|时序|结构|接口|端口|引脚|器件|模块|通道|信号|方案|步骤|状态|方法|参数|条件|工况|数据|规则|方式|关系|顺序|动作|结果|判据|数值|区间|支路|回路|波形|变量|总线|电平|操作|配置|原理|框图|过程|曲线|指标|逻辑)|GPIO\b)/i;
function nominalReference(original,id,after){
  if(!visualObject.test(after))return;
  const particle=original.match(/^(?:由|结合|根据)/)?.[0]||'';
  return particle+id+(/^的/.test(after)?'中':'中的');
}

// Only the first introduction before the visual is a “如…所示” sentence.
// Later analysis may still name the figure or table. Offsets are computed on
// masked prose, so a diagram node or table cell can never consume that turn.
function normalizeReferenceVariants(text, kind, number) {
  const esc = numberPattern(number);
  const label = kindLabel(kind);
  const exact = expectedReference(kind, number);
  const formula = kind === 'formula';
  const ref = formula ? '(?:公式|式)[ \\t]*[（(][ \\t]*'+esc+'[ \\t]*[）)]' :
    label+'[ \\t]*'+esc+'(?!\\d)';
  const variant = new RegExp('(?:(?:如+|见|由|结合|根据|参见)[ \\t]*)?'+ref+'[ \\t]*(?:中[ \\t]*)?(?:所示|所列|所展示)(?:[ \\t]*所示)?','g');
  const caption = formula ? formulaLines(text).find(c=>c.number===number) :
    captionLines(text,label).find(c=>c.number===number);
  const marker=kind==='figure' ? nonBodyFigureBlocks(text).find(b=>new RegExp('^图\\s*'+esc+'(?!\\d)').test(b.label)) : null;
  let first=(marker||caption)?.start ?? Infinity;
  const prose=stripArtifactBlocksForProse(text);
  const intro=[...prose.matchAll(formula?variant:new RegExp(ref,'g'))].find(m=>m.index<first);
  if(!intro && Number.isFinite(first)) {
    // If the author wrote the analysis after the diagram, introduce it at
    // the end of the nearest preceding sentence within this section.
    const preceding=text.slice(0,first).trimEnd();
    const last=preceding.slice(preceding.lastIndexOf('\n')+1);
    const lastPos=preceding.length-last.length;
    if(last.length>=8 && /。$/.test(last) && !/^(?:[|#【]|\d+(?:[.．]\d+)+\s)/.test(last)
       && !/如(?:图|表|式).{0,16}所示。$/.test(last) && !new RegExp(ref).test(last)
       && prose.slice(lastPos,preceding.length).trim()===last.trim()) {
      text=preceding.slice(0,-1)+'，'+exact+'。'+text.slice(preceding.length);
      first+=exact.length+1;
    }
  }
  let seen=false;
  text=replaceProse(text,variant,(match,visible)=>{
    const after=visible.slice(match.index+match[0].length);
    if(!formula){
      const phrase=nominalReference(match[0],label+number,after);
      if(phrase)return phrase;
      if(/^可(?:以)?(?:知|看出|发现)/.test(after))return '由'+label+number;
    }
    if (!seen && match.index<first && (!intro || (match.index<=intro.index && intro.index<match.index+match[0].length))) {
      seen=true;
      return exact;
    }
    if (formula) return /^的/.test(after)?'该式':'见该式';
    const id=label+number;
    if (/^的/.test(after))return id+'中';
    if (/^[，,]/.test(after))return '由'+id+'可知';
    if (/^[:：]/.test(after))return id;
    return '见'+id;
  });
  if(formula && seen) {
    let introduced=false;
    text=replaceProse(text,new RegExp(ref,'g'),(match,visible)=>{
      const left=visible.slice(0,match.index);
      const right=visible.slice(match.index+match[0].length);
      if(!introduced && /如$/.test(left) && /^所示/.test(right)){introduced=true;return match[0];}
      return '该式';
    });
  }
  return text;
}

// Keep the stock phrase for at most one figure and one table in a manuscript.
// All further introductions keep the number as live WPS cross-reference text.
export function normalizeOtherChapterReferences(text,chapterId,artifacts=[]){
  const known=new Set(), first={};
  for(const item of artifacts){
    const kind=artifactKind(item),number=artifactNumber(item,kind);
    if(!['figure','table'].includes(kind)||!number)continue;
    const label=kindLabel(kind);
    known.add(label+number);
    first[label] ||= label+number;
  }
  // Restore the number's grammatical role in older, already normalized drafts.
  text=replaceProse(text,/(接入|接至|连接至|接到|接在|送入|引到|接通|采用|沿着|依据|利用|选用|通过|写入|根据|符合|对应于|参照|按|关系|顺序)见([图表]\d+-\d+)(?!\d)/g,(m,visible)=>{
    if(!known.has(m[2]))return;
    const after=visible.slice(m.index+m[0].length);
    const phrase=nominalReference('',m[2],after);
    if(!phrase)return;
    if(/^(?:关系|顺序)$/.test(m[1])){
      if(!/^(?:流程|时序|规则)(?:约束|决定|规定|确定)/.test(after))return;
      return m[1]+'由'+phrase;
    }
    return m[1]+phrase;
  });
  // A neutral introductory comparison can carry the one full table lead-in.
  // Never force it into a caption, a data cell or an analytical cross-reference.
  if(first.表?.startsWith('表'+chapterId+'-')){
    const visible=stripArtifactBlocksForProse(text);
    const at=visible.search(new RegExp(first.表+'(?!\\d)'));
    if(at!==-1 && !visible.includes('如'+first.表+'所示')){
      const start=visible.slice(0,at).match(/[^\n。！？]*$/)[0];
      const sentence=visible.slice(at).match(/^表\d+-\d+对([^，。；：\n]{3,62})作(?:简要|简明|具体)?(?:对比|比较)。/);
      const dimensions=visible.slice(at).match(/^表\d+-\d+从([^，。；：\n]{3,50}(?:方面|角度|维度))比[较对]([^，。；：\n]{3,58})。/);
      const listed=visible.slice(at).match(/^表\d+-\d+(?:列出|给出|梳理|汇总)(?:了)?([^，。；：\n]{3,82}的(?:对比|比较|对照))。/);
      if(!start.trim() && listed && /与|和|、/.test(listed[1]) && text.startsWith(listed[0],at)){
        text=text.slice(0,at)+listed[1]+'如'+first.表+'所示。'+text.slice(at+listed[0].length);
      }else if(!start.trim() && dimensions && /与|和|、/.test(dimensions[2]) && text.startsWith(dimensions[0],at)){
        text=text.slice(0,at)+dimensions[2]+'在'+dimensions[1]+'的对比如'+first.表+'所示。'+text.slice(at+dimensions[0].length);
      }else if(!start.trim() && sentence && /与|和|、/.test(sentence[1]) && text.startsWith(sentence[0],at)){
        text=text.slice(0,at)+sentence[1]+'的对比如'+first.表+'所示。'+text.slice(at+sentence[0].length);
      }else if (/(?:对比|比较|对照)见$/.test(start) && visible[at+first.表.length]==='。' && text.startsWith('见'+first.表+'。',at-1)){
        text=text.slice(0,at-1)+'如'+first.表+'所示'+text.slice(at+first.表.length);
      }
    }
  }
  // In a run of identical introductions, join a flow reference to its
  // branch explanation while retaining the subject and the numbered link.
  const leads=stripArtifactBlocksForProse(text).match(/^[^\n。；，]{2,26}见图\d+-\d+。/gm);
  if(leads?.length>=3){
    text=replaceProse(text,/^([\u3400-\u9fffA-Za-z\d]{2,18}流程)见(图\d+-\d+)。(?=(?:正常|异常|成功|失败|确定|确认|取消|无效|有效)(?:出口|路径|分支))/gm,m=>{
      if(known.has(m[2]) && m[2].startsWith('图'+chapterId+'-'))return '在'+m[2]+'的'+m[1]+'中，';
    });
  }
  // Fold a content-free lead-in into the adjacent operation only when
  // both belong to the same paragraph. Keep captions, quotes and data intact.
  text=replaceProse(text,/(?<![^。！？\n])([^。！？“”【】\n|\[\]]{8,125})。(表\d+-\d+)(?:按场景)?(?:给出|列出|汇总)(?:了)?(?:各(?:项|种)?|测试|各测试)?(?:场景|工况|操作与判据|测试条件|步骤及判据)。(?!\S)/gm,match=>{
    const [,statement,label]=match;
    if(!known.has(label)||!label.startsWith('表'+chapterId+'-')||/[图表]\s*\d|(?:详|参)?见$/.test(statement))return;
    if(!text.startsWith(match[0],match.index))return;
    const clause=statement.match(/^(.*[，；])((?:观察|核对|检查|对照|比较)[^，；]+)$/);
    if(clause)return clause[1]+'按'+label+'的条件'+clause[2]+'。';
    return statement+'（'+label+'）。';
  });
  const used=new Set();
  return replaceProse(text,/如[ \t]*([图表])[ \t]*(\d+)[ \t]*[-－—–.．][ \t]*(\d+)[ \t]*所示/g,(match,visible)=>{
    const id=match[1]+Number(match[2])+'-'+Number(match[3]);
    if(!known.has(id))return;
    const after=visible.slice(match.index+match[0].length);
    const nominal=nominalReference(match[0],id,after);
    if(nominal)return nominal;
    if(id===first[match[1]] && String(Number(match[2]))===String(chapterId) && !used.has(id)){
      used.add(id);
      return '如'+id+'所示';
    }
    if(/^的/.test(after))return id+'中';
    if(/^[，,]/.test(after)&&/(?:^|[。；，！？\n])\s*$/.test(visible.slice(0,match.index)))return '从'+id+'可以看出';
    return '见'+id;
  });
}

// Keep the first image marker and its caption. Never match the prose between two blocks.
export function dedupeImageMarkers(value,artifacts=[]) {
  const seen=new Set(), seenTitles=new Set();
  const uniqueTitles=new Set(artifacts.filter(a=>a.figureNumber && artifacts.filter(b=>b.figureNumber && b.title===a.title).length===1).map(a=>String(a.title||"").trim()));
  return String(value).replace(/【非正文·插图位置[：:]\s*图\s*(\d+)\s*[-－—–.．]\s*(\d+)\s*([^】\n]*)】(?:\s*【非正文结束】)?(?:[ \t]*\n\s*图\s*\1\s*[-－—–.．]\s*\2\s+([^\n]+))?/g,
    (block,chapter,index,title,caption)=>{
      const key=chapter+'-'+index;
      const planned=uniqueTitles.has(title.trim());
      if(!seen.has(key) && !(planned && seenTitles.has(title.trim()))){
        seen.add(key);
        seenTitles.add(title.trim());
        return block;
      }
      const clean=s=>s.replace(/\s+/g,'');
      return caption && clean(caption)!==clean(title) ? '\n图'+key+' '+caption : '';
    });
}

// A generated heading sometimes falls between a formula and its definition.
// Move only an unmistakable first explanatory sentence, leaving the next
// section's implementation text in place. Repeated save/export is idempotent.
function alignFormulaDefinition(text, number) {
  const pattern=new RegExp('^([^\\n|]{1,160}[=＝][^\\n]{1,180}[（(]'+numberPattern(number)+
    '[）)][ \\t]*)\\n+[ \\t]*((?:#{1,6}[ \\t]*)?\\d+(?:[.．]\\d+){1,3}[ \\t]+[^\\n]+)\\n+[ \\t]*(式中[^\\n。]{1,360}。)[ \\t]*', 'gm');
  return text.replace(pattern,'$1\n\n$3\n\n$2\n\n');
}

// Some models close the main loop directly and omit the end-of-cycle
// marker. Split only a unique, unconditional return to the first task.
// Never invent an exit condition or change a decision branch.
function closeMainCycle(block,artifact) {
  if(artifact.type!=='flowchart' || !/主程序|主循环|持续轮询|连续采样/.test(artifact.title))return block;
  return block.replace(/(\x60{3}mermaid\s*\n)([\s\S]*?)(\n\s*\x60{3})/i,(whole,open,code,close)=>{
    if(!/^flowchart\s+TD\s*$/im.test(code) || !code.includes('([开始])'))return whole;
    const defs=[...code.matchAll(/\b([A-Za-z]\w*)\s*([\[({])([^\n\]})]+)/g)];
    const task=defs.find(m=>!/(?:开始|初始化|配置|上电|结束)/.test(m[3]));
    if(!task || task[2]!=='[')return whole;
    const lines=code.split('\n');
    const ret=new RegExp('^\\s*([A-Za-z]\\w*)\\s*-->\\s*'+task[1]+'\\s*;?\\s*$');
    const returns=lines.map((line,i)=>({m:line.match(ret),i})).filter(({m})=>m && defs.some(d=>d[1]===m[1] && d[2]==='[' && d.index>task.index));
    if(returns.length!==1)return whole;
    const {m,i}=returns[0];
    let id='CycleEnd';
    if(code.includes('结束')){
      // Reject a spurious, second unconditional arrow from the first
      // operation to an otherwise unconnected end marker.
      const tail=lines.findIndex(line=>new RegExp('^\\s*'+task[1]+'\\s*-->\\s*([A-Za-z]\\w*)\\(\\[结束\\]\\)\\s*$').test(line));
      if(tail<0 || !lines.some(line=>new RegExp('^\\s*'+task[1]+'\\s*-->\\s*\\w+\\s*\\{').test(line)))return whole;
      id=lines[tail].match(/-->\s*(\w+)/)[1];
      if(code.match(new RegExp('\\b'+id+'\\b','g')).length!==1)return whole;
      lines[tail]='';
    }else if(/\bCycleEnd\b/.test(code))return whole;
    lines[i]=m[1]+' --> '+id+'([结束])\n'+id+' --> '+task[1];
    return open+lines.join('\n').trimEnd()+close;
  });
}

export function synchronizeArtifactPresentation(content = '', artifacts = [], otherPhotos = []) {
  let text = reconcileImageMarkers(String(content || '').replace(/\r\n?/g, '\n'), artifacts, otherPhotos);
  (artifacts || []).forEach(artifact => {
    const kind = artifactKind(artifact);
    const number = artifactNumber(artifact, kind);
    const title = String(artifact.title || '').trim();
    if (!kind || !number || !title) return;
    if (kind === 'formula') text=alignFormulaDefinition(text, number);
    if (kind === 'figure') {
      const titlePattern = escapeRegExp(title);
      const headerPattern = new RegExp(`【非正文·(插图位置|Mermaid(?:图|流程图)?)[：:]\\s*(?:图\\s*\\d+\\s*[-－—–.．]\\s*\\d+\\s*)?${titlePattern}\\s*】`);
      const sameTitle = artifacts.filter(a=>a.title===title && a.figureNumber).length>1;
      const numbered = new RegExp('【非正文·(?:插图位置|Mermaid(?:图|流程图)?)[：:]\\s*图\\s*'+escapeRegExp(number)+'\\s+'+titlePattern+'\\s*】');
      const header = text.match(numbered)?.[0] || (!sameTitle && text.match(headerPattern)?.[0]);
      if (!header) return;
      const headerType = header.match(/^【非正文·([^：:]+)[：:]/)?.[1] || '插图位置';
      const normalizedHeader = `【非正文·${headerType}：图${number} ${title}】`;
      text = text.replace(header, normalizedHeader);
      const blockPattern = new RegExp(`${escapeRegExp(normalizedHeader)}(?:(?!【非正文)[\\s\\S])*?【非正文结束】`);
      const originalBlock = text.match(blockPattern)?.[0];
      if (!originalBlock) return;
      const block=closeMainCycle(originalBlock,artifact);
      if(block!==originalBlock)text=text.replace(originalBlock,()=>block);
      const caption = `图${number} ${title}`;
      const afterIndex = text.indexOf(block) + block.length;
      const before = text.slice(0, afterIndex);
      let after = text.slice(afterIndex);
      const leadingCaption = after.match(/^\s*图\s*\d+\s*[-－—–.．]\s*\d+\s+[^\n]+/);
      if (leadingCaption) after = after.replace(leadingCaption[0], `\n\n${caption}`);
      else after = `\n\n${caption}${after}`;
      text = before + after;
    } else if (kind === 'table') {
      const linePattern = new RegExp(`^\\s*表\\s*\\d+\\s*[-－—–.．]\\s*\\d+\\s+${escapeRegExp(title)}\\s*$`, 'm');
      if (linePattern.test(text)) text = text.replace(linePattern, `表${number} ${title}`);
    }
  });
  text = resolveVisualReferences(dedupeImageMarkers(text,artifacts), artifacts);
  for(const a of artifacts) {
    const kind=artifactKind(a), number=artifactNumber(a);
    if(kind && number)text=normalizeReferenceVariants(text,kind,number);
  }
  return text.replace(/\n{3,}/g, '\n\n').trim();
}

export function mergeFinalQualityIssues(localIssues = [], aiIssues = []) {
  const seen = new Set();
  return [...(localIssues || []), ...(aiIssues || [])]
    .filter(record => record && !record.autoRepaired && record.resolved !== true && !['resolved', 'fixed', 'repaired', 'passed'].includes(record.status) && record.message)
    .filter(record => !isResolvedQualityConclusion(record.message))
    .map(record => record.pendingFinalVerification && !record.verificationReminder
      ? { ...record, severity: 'warning', verificationReminder: true, message: `修改后尚待最终复核：${record.message}` }
      : record)
    .filter(record => {
      const key = `${record.chapterId || ''}|${record.message}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

// DeepSeek偶尔会把“核对正确”的说明也放进issues数组。这里仅排除带有明确
// 正向结论且同时明确表示无问题/无需修改的记录，避免把真正的问题误删。
export function isResolvedQualityConclusion(message = '') {
  const text = String(message).replace(/\s+/g, '').replace(/[，,；;。.!！]+$/g, '');
  if (!text) return false;
  // A positive clause must not hide an unresolved issue later in the same message.
  if (/(?:但是|但|然而|不过|仍|尚|建议|缺少|缺失|遗漏|不一致|未完成|未解决|待确认|待复核|必须|应当|(?<!不)需要)/.test(text)) return false;
  return [
    /(?:与|同).{0,30}(?:事实|方案|确认信息|实际|前文)?.{0,12}(?:一致|相符|吻合).{0,16}(?:无|未发现|不存在)(?:明显)?(?:矛盾|冲突|问题)/,
    /(?:描述|内容|接线|引脚|型号|接口|逻辑).{0,20}(?:正确|一致|相符|吻合).{0,16}(?:无需|不需要)(?:修复|修改|调整)/,
    /(?:无|未发现|不存在)(?:明显)?(?:矛盾|冲突|问题).{0,16}(?:无需|不需要)(?:修复|修改|调整)/,
    /^(?:经核对|核对结果[:：]?)?(?:描述|内容|接线|引脚|型号|接口|逻辑)?(?:正确|一致|相符|吻合)(?:且|，|,)?(?:无需|不需要)(?:修复|修改|调整)$/,
  ].some(pattern => pattern.test(text));
}
