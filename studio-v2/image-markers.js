import { controllerModel, splitDeviceList, parseDeviceLine } from './hardware-models.js?v=20261226-1';
import { isControllerDevice } from './hardware-signals.js?v=20261222-3';
import { resolvePartNames } from './device-alias.js?v=20261226-1';

const picture = /(?:实物照片|实物图片|实物图|实物照|实物|外观图|器件图|图片|照片|photo(?:graph)?|picture|image)\s*$/i;
const circuit = /(?:接口电路图?|最小系统电路图?|电路原理图|原理图|电路图|接线图|circuit diagram|schematic)\s*$/i;
const numberOf = s => String(s || '').replace(/^(?:图|fig(?:ure)?\.?)\s*/i,'').replace(/\s*[-－—–.]\s*/,'-');
const part = s => s.replace(circuit,'').replace(picture,'').replace(/的$/,'').trim();
const kind = s => circuit.test(s) ? 'circuit' : picture.test(s) ? 'device-image' : '';
const promptLine = /^(?:【|\[|（|\()?\s*(?:(?:非正文[·・]?)?(?:插图位置|(?:请)?(?:在?此处|这里|待)?插入|待添加)|insert\s+)\s*[:：]?\s*(.+?)\s*(?:】|\]|）|\))?[。.]?$/i;
const leadingNumber = /^(?:图|fig(?:ure)?\.?)\s*(\d+\s*[-－—–.]\s*\d+)\s*[:：]?\s*/i;
const captionLine = /^(?:图|fig(?:ure)?\.?)\s*(\d+\s*[-－—–.]\s*\d+)\s+(.+)$/i;

// Legacy drafts may have a whole comma-separated BOM as the name of a
// minimum-system diagram. Recover only an unambiguous controller, keeping
// the real schematic's source record when the original plan has both slots.
function repairedTitle(title) {
  const suffix=title.match(/(?:最小系统电路图?|器件图|实物图)$/)?.[0];
  if(!suffix || !/[，,、;；+＋]/.test(title)) return title;
  const parts=splitDeviceList(title.slice(0,-suffix.length));
  if(parts.length<2) return title;
  const controllers=parts.map(parseDeviceLine).filter(part=>isControllerDevice(part));
  return controllers.length===1 ? controllerModel(controllers[0].model)+suffix : title;
}

function readMarker(line) {
  const text = line.trim();
  const match = text.match(promptLine);
  if (!match) return;
  let title = match[1].trim().replace(/^(?:此处|请)?插入\s*[:：]?\s*/, '');
  const number = numberOf(title.match(leadingNumber)?.[1]);
  title = title.replace(leadingNumber,'').replace(/\s+here$/i,'').trim();
  const english = title.match(/^(?:a\s+|an\s+)?(?:photo(?:graph)?|picture|image)\s+of\s+(.+)$/i);
  if (english) title = english[1] + '实物图';
  if (/^.*insert\s/i.test(text) && !kind(title) && /module$/i.test(title)) title += '实物图';
  title=repairedTitle(title);
  if (!title || title.length > 100 || /[。！？；]/.test(title)) return;
  if (!kind(title) && !number && !text.startsWith('【非正文')) return;
  return { title, number, type:kind(title), standard:text.startsWith('【非正文') };
}

export function remapFigureNumbers(text, redirects) {
  if (!redirects.size) return text;
  return text.replace(/(图|Fig(?:ure)?\.?)\s*(\d+)\s*[-－—–.]\s*(\d+)(?!\d)/gi,
    (full,label,chapter,index) => {
      const target = redirects.get(chapter+'-'+index);
      return target ? label + (label === '图' ? '' : ' ') + target : full;
    });
}

// Repair old plans on the download copy only. Move the more specific model
// into the first slot and keep all subsequent figure references aligned.
export function exportFigurePlan(artifacts = [], devices = []) {
  const redirects = new Map(), replacements = new Map(), removed = new Map();
  const repaired=new Set();
  artifacts=artifacts.map(a=>{
    if(!a.figureNumber || !['circuit','device-image'].includes(a.type)) return a;
    const title=repairedTitle(a.title);
    if(title===a.title) return a;
    const clean={...a,title};
    repaired.add(clean);
    return clean;
  });
  const scopes = new Map();
  const boards = new Set(devices.map(d=>d.boardId).filter(Boolean));
  const defaultBoard = boards.size === 1 ? [...boards][0] : '';
  for (const a of artifacts) {
    if (!a.figureNumber || !['device-image','circuit'].includes(a.type)) continue;
    const device = devices.find(d => a.sourceFactIds?.includes(d.id));
    const scope = JSON.stringify([a.chapterId,a.type,device?.boardId || defaultBoard,device?.channel || '']);
    if (!scopes.has(scope)) scopes.set(scope,[]);
    scopes.get(scope).push(a);
  }
  for (const group of scopes.values()) {
    const parts = resolvePartNames(group.map(a => part(a.title)));
    const first = new Map();
    group.forEach((item,i) => {
      const p = parts[i];
      if (p.family === null) return;
      if (!first.has(p.key)) { first.set(p.key,i); return; }
      const j = first.get(p.key);
      const keep = group[j];
      removed.set(item,keep);
      if ((p.specific && !parts[j].specific) || (repaired.has(keep) && !repaired.has(item) && p.specific)) replacements.set(keep,item);
    });
  }
  if (!removed.size) return { artifacts, redirects };
  const result = [], offsets = new Map(), numbers = new Map();
  for (const a of artifacts) {
    const num = numberOf(a.figureNumber);
    if (!num) { result.push(a); continue; }
    const [chapter,index] = num.split('-');
    const offset = offsets.get(chapter) || 0;
    if (removed.has(a)) {
      redirects.set(num, numbers.get(removed.get(a)));
      offsets.set(chapter,offset+1);
      continue;
    }
    const next = offset ? chapter+'-'+(Number(index)-offset) : num;
    if (next !== num) redirects.set(num,next);
    numbers.set(a,next);
    result.push({...(replacements.get(a) || a),figureNumber:next});
  }
  return {artifacts:result,redirects};
}

// Only touch individual marker lines and their own optional end tag/caption.
// Never scan through intervening paragraphs looking for the next end tag.
export function reconcileImageMarkers(text, artifacts = [], otherPhotos = []) {
  const lines = text.split('\n'), markers = [];
  const figures = artifacts.filter(a => a.figureNumber);
  const plan = figures.filter(a => ['device-image','circuit'].includes(a.type)).concat(otherPhotos);
  const byNumber = new Map(figures.map(a => [numberOf(a.figureNumber),a]));
  let fenced = false;
  lines.forEach((line,index) => {
    if (/^\s*```/.test(line)) fenced = !fenced;
    if (fenced) return;
    const row = readMarker(line);
    if (!row) return;
    const numbered = byNumber.get(row.number);
    if (numbered && !plan.includes(numbered)) return;
    if (!row.type && !plan.includes(numbered)) return;
    row.type ||= numbered.type;
    markers.push({...row,index});
  });
  if (!markers.length) return text;
  const labels = resolvePartNames([...plan,...markers].map(row => part(row.title)));
  const key = (type,i) => type+'|'+labels[i].key;
  const candidates = new Map();
  plan.forEach((a,i) => {
    const k = key(a.type,i);
    if (!candidates.has(k)) candidates.set(k,[]);
    candidates.get(k).push(a);
  });
  const redirects = new Map(), seen = new Map();
  const nextLine = i => { while (i<lines.length && !lines[i].trim()) i++; return i; };
  markers.forEach((row,i) => {
    const k = key(row.type,plan.length+i);
    const matches = candidates.get(k) || [];
    const planned = matches.length === 1 ? matches[0] : matches.find(a => numberOf(a.figureNumber) === row.number);
    // Distinct planned numbers for equal labels may identify separate boards.
    if (!planned && (matches.length || byNumber.has(row.number))) return;
    const target = planned ? numberOf(planned.figureNumber) : row.number;
    const id = planned ? 'plan:'+target : k;
    const previous = otherPhotos.includes(planned) ? {number:target} : seen.get(id);
    if (!planned && !previous && !row.standard) return;
    if (otherPhotos.includes(planned) && byNumber.has(row.number)) return;
    const number = previous?.number || target;
    if (row.number && number && row.number !== number && !byNumber.has(row.number)) redirects.set(row.number,number);
    let after = nextLine(row.index+1);
    if (lines[after]?.trim() === '【非正文结束】') {
      lines[after] = '';
      after = nextLine(after+1);
    }
    while (after < lines.length) {
      const caption = lines[after].trim().match(captionLine);
      if (!caption || ![row.number,number].includes(numberOf(caption[1]))) break;
      const name = caption[2].trim();
      if (name !== planned?.title && name !== row.title && kind(name) !== row.type) break;
      lines[after] = '';
      after = nextLine(after+1);
    }
    const title = planned?.title || row.title;
    const label = number ? '图'+number+' '+title : title;
    lines[row.index] = previous ? '' : '【非正文·插图位置：'+label+'】\n【非正文结束】' + (number ? '\n\n'+label : '');
    seen.set(id,{number});
  });
  return remapFigureNumbers(lines.join('\n'),redirects);
}

// A different chapter is an owner only if its planned photo is actually
// present. Avoid dropping the only copy in a partial manuscript.
export function placedPhotos(chapters, artifacts) {
  const byChapter = new Map(chapters.map(c => [String(c.id), c.content || '']));
  return artifacts.filter(a => a.type === 'device-image' && a.figureNumber &&
    byChapter.get(String(a.chapterId))?.includes('【非正文·插图位置：图'+numberOf(a.figureNumber)+' '+a.title+'】'));
}
