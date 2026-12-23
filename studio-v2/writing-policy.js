import {locationGuidance} from './hardware-models.js?v=20261221-4';
// Editorial advice for engineering manuscripts. These rules do not classify authorship.
export const engineeringWritingGuide = [
  '段落从本课题的一项约束、现象或取舍切入。说明具体对象和动作，交代选择理由及适用边界。无需每段套用同一结构。',
  '避免用“随着科技的飞速发展”“众所周知”“值得注意的是”起笔。删去无信息的“至关重要”“奠定坚实基础”“提供有力支撑”“具有广阔应用前景”。不要反复使用“首先、其次、最后”“不仅……而且”“综上所述”或以“本系统通过……实现了……”起段。',
  '按本节职责取材。综述围绕相同问题比较文献，区分题名、摘要和原文的证据范围。选型用相同条件比较备选方案与实际代价。电路写明信号来源和去向。软件解释触发条件、分支、返回路径。验证对应具体操作和可观察响应，结论说明设计边界。不要把其他章节内容搬进本节。',
  '“更加稳定”“显著提高”等比较需要基准、条件和记录。没有记录就写设计依据、预期响应与判定标准，不编造测量结果、验证经历或功能。保持型号、引脚、图表号、引用和程序标识准确。',
].join('\n');

const abstractGuide = '摘要直接交代所解决的具体问题、设计方法和有证据的结论。英文用直接的技术动词，不堆叠 delve into、pivotal、multifaceted、groundbreaking、seamless、underscore 等修饰语，不扩写中文没有的成效。';
export function guideWriting(messages, task) {
  const location = ['hardware','brief','outline','chapter','extras','audit','patch','repair'].includes(task) &&
    messages.some(m=>m.role==='user' && /GPS|GNSS|NEO[- ]?[678]M|ATGM\d+|经纬度|卫星定位|北斗定位|定位模块/i.test(m.content));
  const writing = ['chapter','extras','audit','patch','repair'].includes(task);
  if (!writing && !location) return messages;
  const advice = !writing ? '' : task === 'audit'
    ? '另检查无基准的效果评价和反复套用的句式。单个词不能判定写作来源。纯措辞建议只作 warning 并标记 repairable 为 false，保留事实和引用。'
    : task === 'extras' ? abstractGuide : engineeringWritingGuide;
  const delivery=writing ? '直接写面向读者的论文内容。摘要、正文、表格和致谢不夹带写作要求、资料清单、提示词、待填占位、审校备注、代办事项或对话回复。图位及绘图代码按约定单独放入非正文块。保留实际问题、技术限制和失败记录。图表分析始终写出具体图号和表号。' : '';
  const guidance=[advice,delivery,location && locationGuidance].filter(Boolean).join('\n');
  const [first, ...rest] = messages;
  return first?.role === 'system'
    ? [{ ...first, content: first.content + '\n' + guidance }, ...rest]
    : [{ role: 'system', content: guidance }, ...messages];
}

function proseBlocks(value) {
  return String(value || '').replace(/~~~[\s\S]*?(?:~~~|$)|\x60{3}[\s\S]*?(?:\x60{3}|$)/g, '\n')
    .replace(/【非正文[^】]*】/g, '\n')
    .split(/\r?\n/).map(line => line.trim())
    .filter(line => line && !/^(?:#|>|!\[|\||【|第[一二三四五六七八九十\d]+章|\d+(?:\.\d+)+\s|[图表]\s*\d|参考文献|\[\d+\]\s)/.test(line));
}

export function styleWarnings(value) {
  const lines = proseBlocks(value);
  const text = lines.join('\n');
  if (!text) return [];
  const notes = [];
  const empty = text.match(/随着.{0,20}(?:飞速发展|日新月异|不断进步)|众所周知|毋庸置疑|奠定(?:了)?(?:坚实|扎实)(?:的)?基础|提供(?:了)?(?:强有力|有力|坚实)(?:的)?(?:支撑|保障)|具有(?:十分|极其)?广阔的?应用前景/);
  if (empty) notes.push('“' + empty[0] + '”信息量较少，建议直接说明应用场景、设计约束或实际作用。');
  const claim = text.split(/[。！？\n]/).find(sentence =>
    /(?:显著|大幅|极大地?|全面)(?:提高|提升|改善|降低|减少|增强)|(?:性能|效果)(?:优异|显著)|鲁棒性强/.test(sentence)
    && !/[\d%％]|相比|相较|基准|对照|预计|预期/.test(sentence));
  if (claim) notes.push('请核对“' + claim.slice(0, 34) + (claim.length > 34 ? '…' : '') + '”的比较依据。缺少记录时说明设计目的和判定条件。');
  const repeated = ['综上所述', '值得注意的是', '不难发现', '不可忽视的是', '首先', '一方面', '不仅'].find(word =>
    text.split(word).length > (['首先','一方面','不仅'].includes(word) ? 3 : 2));
  const starts = lines.map(line => line.match(/^(?:本系统|该模块|本模块|通过|系统通过)/)?.[0]);
  const consecutive = starts.find((word, i) => word && word === starts[i+1] && word === starts[i+2]);
  if (repeated || consecutive) notes.push('“' + (repeated || consecutive) + '”' + (repeated ? '多次出现' : '连续起段') + '，建议按信号变化、因果或条件关系衔接，合并重复信息。');
  const english = text.match(/\b(?:delv(?:e|es|ing) into|pivotal|multifaceted|groundbreaking|seamless(?:ly)?|underscores?|meticulous(?:ly)?)\b/gi);
  if (english?.length >= 2) notes.push('英文中“' + english.slice(0, 2).join('”“') + '”等修饰较密，建议直接描述研究对象、动作与证据。');
  return notes;
}

