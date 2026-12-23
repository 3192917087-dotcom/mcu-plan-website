import { stripArtifactBlocksForProse } from './paper-quality.js?v=20261223-30';
import { editingTraces, prepareManuscriptProse } from './manuscript.js?v=20261223-30';

// Select prose sentences only. A repeated technical term isn't a repeated
// sentence pattern. Table cells, drawings, formulas and citations stay intact.
const mention=/[图表]\s*\d+\s*[-－—–.．]\s*\d+/g;
const keyOf=token=>token.replace(/\s/g,'').replace(/[－—–.．]/g,'-');
function shape(s) {
  const t=s.replace(mention,'§');
  if(/(?:见|参见)§[。；，]/.test(t))return '句尾见图表';
  if(/(?:由|用|在)§(?:中)?(?:表达|说明|体现|展现|给出|表示|展示|呈现|列出)|§(?:把|将|对|给出|列出|展示|表明|描绘|阐明|展现|描述|比较|汇总|归纳|概括|表示|呈现|记录|核对)/.test(t))return '编号代替技术主语';
  if(/§(?:为|是).{0,35}(?:器件图|实物|外观|外形)/.test(t))return '重复介绍外观';
  if(/(?:若|如果).{2,72}(?:说明|意味着|表明|应检查|应先检查)/.test(t))return '条件反推';
  return '';
}

export function repeatedSentences(value,artifacts=[]) {
  const visible=stripArtifactBlocksForProse(value);
  const labels=new Map();
  for(const a of artifacts) {
    if(a.figureNumber)labels.set('图'+a.figureNumber,a);
    if(a.tableNumber)labels.set('表'+a.tableNumber,a);
  }
  const groups=new Map();
  for(const m of visible.matchAll(/[^。！？\n]+[。！？]/g)) {
    const sentence=m[0].trim();
    if(sentence.length<10 || sentence.length>190 || /[【】|《》“”\[\]]|^(?:第\d+章|\d+(?:\.\d+)+\s)/.test(sentence))continue;
    const category=shape(sentence);
    if(!category || !value.includes(sentence))continue;
    const references=(sentence.match(mention)||[]).map(keyOf);
    if(references.length>1 || references.some(k=>!labels.has(k)))continue;
    const start=m.index+m[0].indexOf(sentence);
    const subject=labels.get(references[0]);
    const title=subject?.title||'';
    const topic=visible.slice(Math.max(0,start-180),start).trimEnd().split(/\n/).at(-1).slice(-94);
    const group=groups.get(category)||[];
    group.push({category,sentence,title,topic,start,kind:subject?.type||''});
    groups.set(category,group);
  }
  // Let one or two short, ordinary citations stand.
  return [...groups.values()].filter(rows=>rows.length>=3)
    .flat().sort((a,b)=>a.start-b.start).slice(0,26);
}

// If the whole paper is over budget, shorten repetitions in unusually long
// chapters first. Protect citations, numbered objects and all recorded data.
export function expansionParagraphs(value,limit=10) {
  const visible=stripArtifactBlocksForProse(value);
  const rows=[];
  for(const m of visible.matchAll(/^[^|\n]{142,380}。$/gm)){
    const sentence=m[0].trim();
    if(sentence.length<142 || /(?:第[一二三四五六\d]章.{1,65}){2}|[\[\]【】《》]|[图表式]\s*[（(]?\d+\s*[-－.．]|式中|变量|实测|实际测量|测得|观察到|记录表明|未通过|现场|测试结果|故障|[=＝]|^\d+(?:\.\d+)+\s/.test(sentence))continue;
    const start=m.index+m[0].indexOf(sentence);
    if(value.slice(start,start+sentence.length)!==sentence)continue;
    rows.push({sentence,start,kind:'paragraph',category:'重复说明'});
  }
  return rows.sort((a,b)=>b.sentence.length-a.sentence.length).slice(0,limit).sort((a,b)=>a.start-b.start);
}

export function proseReviewMessages(title,rows,firstTable) {
  if(rows[0]?.kind==='paragraph')return [
    {role:'system',content:'你是工程论文编辑，给精简版论文撰写正文。根据每段材料写一份独立的精简版。每段用三个短句讲清主要技术依据、动作、条件与限制，约130个汉字。删除次要铺垫、常识和同义说明。保留retain、actions内的技术词、否定、比较方向和异常处理，不增添测试结论。不要沿原段逐句删词，用自己的话重新组织为一个短段落，不能说“本段”“原文”。只返回JSON {"summaries":[{"id":"P1","condensed":"新的短段落。"}]}。'},
    {role:'user',content:JSON.stringify({title,paragraphs:rows.map((row,i)=>({id:'P'+(i+1),
      retain:invariantWords(row.sentence).split('|').filter(Boolean),
      actions:operationWords(row.sentence).split('|').filter(Boolean),text:row.sentence}))})}
  ];
  const guidance=[
    '在具体器件、端口或路径名词后括注编号，然后写其用途或状态。例“继电器触点（图3-6）串接在负载回路中。”',
    '用编号限定句中的对象位置。例“图3-7中的两条总线分别承担数据与时钟传输。”',
    '先说明具体选择或动作，句末括注编号。例“传感器输出送入转换器（图3-8）。”',
    '以信号或操作为主语，让编号出现在宾语之前。例“控制电平沿图3-9中的信号线传到模块输入端。”'
  ];
  const items=rows.map(({sentence,topic,kind,title},i)=>({
    sentence,topic,
    use: kind==='result-image'?'功能照片只用于辨认界面或执行部件。只引用编号，不能写成“图中记录了某结果”。':
      kind==='device-image'?'仅用于辨认器件外观。不要写照片能说明控制效果或程序行为。':
      kind==='test-table'?'保留原测试工况和核对判据，不给出实测结论。':kind==='circuit'?'只阐明原有连接、端口或电流路径，不新增接法。':'',
    reference:sentence.match(mention)?.[0]||'',
    focus:sentence.includes(firstTable)&&firstTable?'首次比较必须用“对比如'+firstTable+'所示”。':sentence.match(mention)?guidance[i%guidance.length]:'保留条件句和判断依据，不添加编号。',
  }));
  return [
    {role:'system',content:'你是本科电子工程论文编辑。仅改写反复套用句法的句子，将图表编号嵌入叙述，读者能由此找到具体的信号、条件或差异。保持器件型号、数值、单位、引脚、触发条件、等号、否定、异常与先后次序。用技术对象作主语，说明信号从哪里到哪里、通断时发生什么。比起逐个介绍图与表，优先写具体关系。不要统一替换为“图中”“由图可知”“图号+把/将/给出/展示”“若…说明…”等新套话。器件照片只反映实物，不能证明程序、时序或功能，可把图号放在本句对应型号后面的括号里。测试只保留原有判据，不添加观察或因果结论。尽量删去重复修饰，每项只写一个句子，不引入新事实。topic仅供理解，不复制。示例只规定编号在句内的位置，严禁照抄示例器件、数值与功能。电源、地、信号不要合并为同一连接，不能把电源、地写成接到信号引脚。原句是条件判断时保留“若/如果/一旦”或“在…情况下”的条件标识，不将排查方法写成故障已发生，不把风险写成结论。禁止展开图名表名。不得使用“见图”“见表”“由图…表达”“由表…说明”“图表+把/将/列出”。杜绝把多个句子统一替换为一种句式。就近标明reference，不要连续使用同一种连接词。每一条只执行自身focus中关于引用的要求。可保留少数自然的原句。只返回JSON {"summary":"修改范围","patches":[{"find":"sentence字段的原句","replace":"修改后一整句"}]}，不要返回段落、表格或代码。'},
    {role:'user',content:JSON.stringify({title,items})}
  ];
}

const operationWords=s=>(s.match(/开启|开通|关闭|启动|停止|闭合|吸合|断开|释放|熄灭|点亮|鸣响|停转|升高|降低|增大|减小|高于|低于|等于|大于|小于|短按|长按/g)||[]).join('|');

function invariantWords(s) {
  return (s.replace(mention,'').match(/(?:[A-Za-z][A-Za-z0-9]*(?:[-_][A-Za-z0-9]+)*|\d+(?:\.\d+)?(?:\s*(?:℃|°C|%|％|[A-Za-z]+))?)/g)||[])
    .map(w=>w.replace(/\s/g,'')).join('|');
}

// A short, request-local identifier avoids asking the model to echo several
// pages verbatim. Expand it only against the original selection, never against
// the current document or against unrelated free text returned by the model.
export function resolveParagraphEdits(rows,patches) {
  if(!Array.isArray(rows)||!Array.isArray(patches))return [];
  const keys=new Map();
  for(const item of patches){
    const key=item?.id;
    if(typeof key!=='string'||!/^P[1-9]\d*$/.test(key))continue;
    keys.set(key,keys.has(key)?null:item.condensed);
  }
  return rows.flatMap(({sentence,kind},index)=>{
    const replace=keys.get('P'+(index+1));
    if(kind!=='paragraph'||typeof replace!=='string')return [];
    return [{find:sentence,replace}];
  });
}

export function applyProseReview(value,rows,patches,firstTable='') {
  if(!Array.isArray(patches)||!rows.length)return value;
  const indexed=new Map(patches.map(p=>[p?.find,p?.replace]));
  const used=new Set(), constructions=new Map();
  let text=value;
  for(const {sentence:old,start,kind} of [...rows].reverse()){
    const paragraph=kind==='paragraph';
    const raw=indexed.get(old);
    if(typeof raw!=='string' || !raw || raw===old || raw.length<Math.max(8,old.length*.48) || raw.length>old.length*1.45+12
      || !/^[^！?？!|【】\[\]\r\n\x60]+。$/.test(raw) || text.slice(start,start+old.length)!==old)continue;
    if(paragraph ? raw.length<100 || raw.length>=old.length : raw.slice(0,-1).includes('。'))continue;
    const next=prepareManuscriptProse(raw).trim();
    const before=(old.match(mention)||[]).map(keyOf), after=(next.match(mention)||[]).map(keyOf);
    if(!next || used.has(next) || text.includes(next) || before.join()!==after.join() || invariantWords(old)!==invariantWords(next))continue;
    const conditions=t=>(t.match(/(?:如果|若|一旦|倘若|假如|在[^，。；]{1,32}的情况下)/g)||[]).length;
    if(conditions(old)!==conditions(next))continue;
    if(/(?:功能展示图|功能测试表|联动测试表|接口电路图|实物图|选型对比表)\d|(?:如图|如表)所示|记录了|展示了|表明了|证明|证实|观察到|实验证明|测试结果|呈现了|由此可知|根据资料|所示所示/.test(next))continue;
    if(kind==='result-image' && /反映了|观察到|现场|验证结果|显示了|实际运行|测试结果|测试中/.test(next))continue;
    if(/(?:如[图表].{1,8}所示)/.test(next) && (!firstTable || !next.includes('如'+firstTable+'所示')))continue;
    if(/(?:[此该上下一]图|[此该上下]表(?!示|面|达|明)|图中|表中|实测|测试通过|测试表明|验证了|证明了|显著|资料|待补|应插入|未提供|推测)/.test(next)||editingTraces(next).length)continue;
    // Do not accept a linguistic improvement that changes a boundary,
    // silently drops a failure, or turns an expected effect into an observed one.
    const guards=[/不|未|无|仅|只|禁止|没有|不得/,/高于|大于|超过|[>＞]/,/低于|小于|[<＜]/,/等于|等号|不超过|不低于|[≥≤]/,/或|任一/,/停止|停机|关断|关闭|断开|熄灭/,/故障|失效|失败|超时|异常/,/预计|预期|应当|应能|应为/];
    if(guards.some(re=>re.test(old)!==re.test(next)))continue;
    if(operationWords(old)!==operationWords(next))continue;
    const syntax=shape(next);
    if(syntax && (constructions.get(syntax)||0)>=2)continue;
    if(syntax)constructions.set(syntax,(constructions.get(syntax)||0)+1);
    used.add(next);
    text=text.slice(0,start)+next+text.slice(start+old.length);
  }
  return text;
}
