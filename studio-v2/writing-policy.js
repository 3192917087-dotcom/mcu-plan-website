import {evidenceStyle} from './manuscript.js?v=20261223-30';
import {locationGuidance} from './hardware-models.js?v=20261221-4';
// Editorial advice for engineering manuscripts. These rules do not classify authorship.
export const engineeringWritingGuide = [
  '段落从本课题的一项约束、现象或取舍切入。说明具体对象和动作，交代选择理由及适用边界。无需每段套用同一结构。',
  '避免用“随着科技的飞速发展”“众所周知”“值得注意的是”起笔。删去无信息的“至关重要”“奠定坚实基础”“提供有力支撑”“具有广阔应用前景”。不要反复使用“首先、其次、最后”“不仅……而且”“综上所述”或以“本系统通过……实现了……”起段。',
  '按本节职责取材。综述围绕相同问题比较文献，区分题名、摘要和原文的证据范围。选型用相同条件比较备选方案与实际代价。电路写明信号来源和去向。软件解释触发条件、分支、返回路径。验证对应具体操作和可观察响应，结论说明设计边界。不要把其他章节内容搬进本节。',
  '“更加稳定”“显著提高”等比较需要基准、条件和记录。没有记录就写设计依据、预期响应与判定标准，不编造测量结果、验证经历或功能。保持型号、引脚、图表号、引用和程序标识准确。',
  '写清谁在什么条件下做了什么，以及选择这一方法的代价。少用“赋能、深度融合、协同增效、全方位、有效提升、确保了、充分体现、具有重要意义”等概括性评价。相邻段不套用同一句法。主要研究内容按问题和动作组织，少用“在某某方面，研究……”或“从某某角度看，……”长串分项，避免把目录换成一段文字。用实物约束、信号方向和状态变化自然衔接，避免每段开头都用序数、此外、该模块、本系统通过。引用图表时先说清观察对象，每个编号只引出一次，题注后从具体差异写起，不重复报幕。用读数等于阈值时的实际动作说明边界，不用“等号归属”“停止侧”。核对阈值是否生效要选能产生相反动作的输入，交代新旧值的高低和中间测试条件。用多个有序输入检查单调变化。',
].join('\n');

const abstractGuide = '摘要直接交代所解决的具体问题、设计方法和有证据的结论。英文用直接的技术动词，不堆叠 delve into、pivotal、multifaceted、groundbreaking、seamless、underscore 等修饰语，不扩写中文没有的成效。';
export function guideWriting(messages, task) {
  const location = ['hardware','brief','outline','chapter','extras','audit','patch','repair'].includes(task) &&
    messages.some(m=>m.role==='user' && /GPS|GNSS|NEO[- ]?[678]M|ATGM\d+|经纬度|卫星定位|北斗定位|定位模块/i.test(m.content));
  const writing = ['chapter','extras','audit','patch','repair'].includes(task);
  if (!writing && !location && task!=='brief') return messages;
  const advice = !writing ? '' : task === 'audit'
    ? '另检查无基准的效果评价和反复套用的句式。单个词不能判定写作来源。纯措辞建议只作 warning 并标记 repairable 为 false，保留事实和引用。'
    : task === 'extras' ? abstractGuide : engineeringWritingGuide;
  const delivery=writing ? '直接写面向读者的论文内容。摘要、正文、表格和致谢不夹带写作要求、资料清单、提示词、待填占位、审校备注、代办事项或对话回复。图位及绘图代码按约定单独放入非正文块。保留实际问题、技术限制和失败记录。图表分析始终写出具体图号和表号。' : '';
  const guidance=[advice,delivery,(writing || task==='brief')&&evidenceStyle,location && locationGuidance].filter(Boolean).join('\n');
  const [first, ...rest] = messages;
  return first?.role === 'system'
    ? [{ ...first, content: first.content + '\n' + guidance }, ...rest]
    : [{ role: 'system', content: guidance }, ...messages];
}

function proseBlocks(value) {
  return String(value || '').replace(/~~~[\s\S]*?(?:~~~|$)|\x60{3}[\s\S]*?(?:\x60{3}|$)/g, '\n')
    .replace(/【非正文[^】]*】[\s\S]*?【非正文结束】|【非正文[^】]*】/g, '\n')
    .split(/\r?\n/).map(line => line.trim())
    .filter(line => line && !/^(?:#|>|!\[|\||【|第[一二三四五六七八九十\d]+章|\d+(?:\.\d+)+\s|[图表]\s*\d+\s*[-－—–.．]\s*\d+(?:\s+|$)|参考文献|\[\d+\]\s)/.test(line));
}

// Isolated transitions and named terms are fine. Flag nearby runs of the
// same introductory pattern, especially lists disguised as prose.
function repeatedLeads(lines){
  const patterns=[
    ['方面',/(?:^|[。；！？])\s*(?:在)?[^，：；。！？\n]{2,15}(?:方面|层面)[，,]/g],
    ['角度',/(?:^|[。；！？])\s*(?:从[^，：；。！？\n]{2,16}(?:角度|方面)(?:来看|看)|(?:就|对|对于)[^，：；。！？\n]{2,16}(?:而言|来说))[，,]/g],
  ];
  const avoid=/\[\d|[“”《》]|实测|现场记录|测得|未通过|实际结果/;
  for(const [name,pattern] of patterns){
    for(const [i,line] of lines.entries()){
      if(avoid.test(line))continue;
      const current=line.match(pattern)?.length || 0;
      if(!current)continue;
      const other=lines[i+1]||'';
      const adjacent=avoid.test(other)?0:other.match(pattern)?.length || 0;
      if(current>=3 || (current>=2 && adjacent>=2)){
        const last=adjacent>=2?other:line;
        return '相邻句反复用“'+name+'”分项。仅精简从“'+line.slice(0,24)+'”到“'+last.slice(-22)+'”的列举段。把反复的分类词和报幕句删去，按输入、处理、反馈或问题与解决方法组织成一至两个连贯段落，篇幅约为原来的七成。各句以具体对象和动作衔接，不用同义连接词替换。保留功能、条件、接口、引用和技术边界，紧接其后的章节安排不要改动。';
      }
    }
  }
  return '';
}

export function styleWarnings(value) {
  const lines = proseBlocks(value);
  const text = lines.join('\n');
  if (!text) return [];
  const notes = [];
  const listIssue=repeatedLeads(lines);
  if(listIssue)notes.push(listIssue);
  const mentions=[...text.matchAll(/[图表]\s*\d+\s*[-－—–.．]\s*\d+\s*(给出|列出|展示|呈现|显示|说明|列举|罗列|反映|概括|汇总|归纳|比较|描述|总结)(?:了)?/g)];
  const verbs=mentions.map(m=>m[1]);
  const repetitive=/(?:图|表)\s*\d+\s*[-－—–.．]\s*\d+\s*(?:是|为)(?:所用|所选|本次|本系统|本课题|选用)?[^。；，\n]{1,28}(?:外观|外形|器件图|实物图|实物照片)(?=[。；，\n]|$)/g;
  if((text.match(repetitive)||[]).length>=3)notes.push('多段重复“图号＋器件外观”。请合并到选型与接口分析中。每幅图前仍有编号，交代该器件在本设计中的作用与取舍，不凭空描述图像细节。');
  const repeatedVerb=verbs.find(verb=>verbs.filter(v=>v===verb).length>=4);
  if(repeatedVerb||mentions.length>=7)
    notes.push('图表引出反复使用“编号＋'+(repeatedVerb||'给出、列出等')+'”，如'+mentions.filter(m=>!repeatedVerb||m[1]===repeatedVerb).slice(0,4).map(m=>m[0]).join('、')+'。保留每个图表前的准确编号，把多数编号融进实际技术分析，例如指出某一信号的去向、阈值两侧的动作或选型差异。不要仅替换动词或套用“见图”。');
  const empty = text.match(/随着.{0,20}(?:飞速发展|日新月异|不断进步|蓬勃发展)|众所周知|毋庸置疑|奠定(?:了)?(?:坚实|扎实)(?:的)?基础|提供(?:了)?(?:强有力|有力|坚实)(?:的)?(?:支撑|保障)|具有(?:十分|极其)?广阔的?应用前景|发挥着?至关重要的作用|具有(?:重要|深远|十分重要)的?(?:意义|理论意义和实践价值)|深度赋能|多维赋能|协同增效|全方位提升|充分彰显|不可或缺的(?:组成部分|重要环节)|具有划时代意义/);
  if (empty) notes.push('“' + empty[0] + '”信息量较少，建议直接说明应用场景、设计约束或实际作用。');
  const claim = text.split(/[。！？\n]/).find(sentence =>
    /(?:显著|大幅|极大地?|全面)(?:提高|提升|改善|降低|减少|增强)|(?:性能|效果)(?:优异|显著)|鲁棒性强/.test(sentence)
    && !/[\d%％]|相比|相较|基准|对照|预计|预期/.test(sentence));
  if (claim) notes.push('请核对“' + claim.slice(0, 34) + (claim.length > 34 ? '…' : '') + '”的比较依据。缺少记录时说明设计目的和判定条件。');
  const repeated = ['综上所述','值得注意的是','不难发现','不可忽视的是','首先','一方面','不仅','此外，','其次，','与此同时，','在此基础上，','由此可见','起到了','有效提升','充分体现','对于本课题而言','简而言之'].find(word =>
    text.split(word).length > (['首先','一方面','不仅','此外，','其次，','在此基础上，'].includes(word) ? 3 : 2));
  const starts = lines.map(line => line.match(/^(?:本系统|该模块|本模块|通过|系统通过)/)?.[0]);
  const consecutive = starts.find((word, i) => word && word === starts[i+1] && word === starts[i+2]);
  if (repeated || consecutive) notes.push('“' + (repeated || consecutive) + '”' + (repeated ? '多次出现' : '连续起段') + '，建议按信号变化、因果或条件关系衔接，合并重复信息。');
  const english = text.match(/\b(?:delv(?:e|es|ed|ing) into|pivotal|multifaceted|groundbreaking|seamless(?:ly)?|underscore[sd]?|meticulous(?:ly)?|notably|remarkably|intricate|comprehensive approach|serves as a testament|in the (?:realm|landscape) of)\b/gi);
  if (english?.length >= 2) notes.push('英文中“' + english.slice(0, 2).join('”“') + '”等修饰较密，建议直接描述研究对象、动作与证据。');
  return notes;
}

