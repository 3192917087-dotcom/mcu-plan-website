// Presentation is independent of evidence. Functional behaviour can be
// described directly. Measurements, failures and limits are separate records.
export const evidenceStyle = '确认方案中的功能按系统已具备的功能写。用具体物理量、界面状态和动作直接说明工作过程，不把功能写成开发计划。实测仅限确有记录的项目，真实故障和限制优先。其余验证写输入、操作、预期响应、判据及异常分支，不推定测试通过。有操作记录时清楚区分设计预期、现场现象和差异。预期栏只写应有响应，不把预期动作标为记录或结论。实测现象另列或在表后单独说明。用具体操作和可观察的判据收束章节，无须追加是否能认定通过的声明。不要议论资料收集、附件缺失、是否收到测试记录、写作规则或后续补填，中英文一致。器件连接按确认分配说明，参数未知时写选取方法或约束，不猜具体值。';
export const abstractBudget = '摘要用三个短段完成。首段约80至100字指出场景和具体难点，第二段约150至175字讲核心机制及取舍，末段约90至110字讲验证方法、判据或有依据的发现。目标360至390字，标点和英文字符计入。相近操作归纳成一个条件，不逐个复述按键、阈值、变量、显示字段和接口。英文对应三段，优先控制在160至225个英文单词。英文用短句，不把数项检查合成一串祈使句或分号长句，不描述材料来源。中文用具体动作写清边界，避免“等号归入某侧”“等号归属”这类编程笔记。英文按语义重新组织，用清楚的主谓句写明控制对象和动作，不照搬中文名词链。例如阈值边界可直接写 When the reading equals the threshold, the pump stops. 动作按实际设计填写。控制联动译作 coordinated control 或直接说明两个输出如何受控，机械连杆才用 mechanical linkage。物理量区分 relative humidity（空气相对湿度）与 relative soil moisture（由探头两点标定的土壤相对湿度）。不要在问题描述中加入系统并未处理的场景困难，不夸大设计范围。';

export function frontLanguageIssues(value={},facts={}) {
  const en=[value.abstractEn,value.keywordsEn,value.titleEn].join(' ');
  const issues=[];
  // Flag long enumerations rather than splitting a technical sentence at
  // punctuation. The bilingual editor can rephrase it with its context.
  const english=String(value.abstractEn||'');
  const words=text=>(text.match(/\b[A-Za-z]+(?:[-'][A-Za-z]+)*\b/g)||[]).length;
  if(words(english)>260 || (words(english)>170 && english.split(/[.!?\n]+/).some(sentence=>words(sentence)>55)))
    issues.push('英文摘要篇幅或单句过长。依据中文原意独立写成约180至210词，每句表达一个动作或条件，拆开分号长串，不用祈使句列操作步骤。保留验证方式和真实结果的区别。');
  const power=[facts?.powerNotes,facts?.fixedFacts,...(facts?.functions||[]).map(f=>f?.source||f?.name||f),
      ...(facts?.devices||[]).map(f=>f?.model||f?.name||f)].flat().filter(Boolean).join(' ');
  if(/(?:外部|外接|外置)\s*\d+(?:\.\d+)?\s*(?:V|伏)|(?:直流|外接)电源输入/i.test(power)&&
     !/备用电源|不间断电源|电池|超级电容|抗跌落|断电保护|双电源|电源切换|欠压保护|UPS\b|掉电保存|宽压输入|稳压保护/i.test(power)&&
     (/(?:解决|应对|针对|克服)[^。！？\n]{0,78}(?:供电|市电|电源)(?:和网络|与网络|条件)?(?:不足|不稳定|不稳|频繁中断|中断)/.test(value.abstractCn||'')||
     /\b(?:address|tackle|overcome)\b[^.!?\n]{0,140}\b(?:unstable|unreliable|intermittent) (?:external )?(?:electricity|power|mains)\b/i.test(en)))
    issues.push('摘要将供电问题列为系统解决的目标。已确认供电条件是外部直流输入，区分网络失联与电源中断。请删去中英文中未由设计措施支持的供电目标，保留已有本地工作能力及限制。');
  if(/\b(?:equality (?:is |being )?(?:assigned|attributed|classified|included|belong(?:s|ing)?) (?:to|on|in)|(?:the |a )(?:stop|shutdown|stopping|start|turn-off) side|threshold equality attribution|equality sign belongs|disconnection operation)\b/i.test(en)||
      /等号(?:归入|归属|划归|落在|属于)/.test(value.abstractCn||''))
    issues.push('中英文摘要有编程笔记式直译。直接说明输入达到边界时输出如何变化，去掉“等号归属”“stop side”一类表述；断网写清本地哪些功能继续运行。');
  if(/\b(?:actuator linkage|threshold linkage|linkage control|independent linkage)\b/i.test(en) && !/机械连杆|连杆机构|机械联动|铰链/.test(value.abstractCn||''))
    issues.push('英文摘要或英文关键词把电子控制联动译作机械联动。改为 coordinated control、threshold-based control 等符合功能的表达，英文题目也要对应。');
  if(/土壤/.test(value.abstractCn||'') && /(?:标定|探头|相对干湿|相对含水|干湿两点)/.test(value.abstractCn||'') && /\bsoil relative humidity\b/i.test(en))
    issues.push('英文摘要中土壤探头的标定读数用 relative soil moisture，空气相对湿度用 relative humidity。核对英文关键词与物理量。');
  return issues;
}

const blocks = /(【非正文(?:·[^】]*)?】[\s\S]*?【非正文结束】|\x60{3}[\s\S]*?(?:\x60{3}|$)|~~~[\s\S]*?(?:~~~|$))/gi;
const compact = s => String(s || '').replace(/\s+/g, '');
const sourceNouns = /(?:资料|材料|课题|用户|附件|文件|图纸|原理图|接线图|电路图|源程序|源代码|程序代码|项目代码|实物照片|实验记录|测试记录|测量记录|标定记录|测量数据|试验数据|数据记录|实验数据|测试数据|实测|实物图|测试报告|记录表|测量仪器数据)/;
const missing = /(?:并?未(?:能)?(?:提供|给出|附带|上传|提交|包含|附上|获得)|未见|没有(?:提供|附带|给出)?|缺少|缺乏|暂无|尚无|暂缺|无(?=真实|具体|实测|测试|测量|实验|原理图|源程序|程序文件)|待(?:补充|上传|提供|完善|测量|实测|填写))/;
const deferred = /^(?:(?:当前|本(?:文|章|次|课题|设计))?[暂尚还]时?[未不](?:做|作|进行|给出|提供|填写|列出|讨论|展开|记录|涉及|考虑|生成|描述|评价|统计|验证|测试|实测|确定|实现|支持)|(?:待测|待实测|待验证|暂不填写|待补充|暂不提供|暂无数据)$)/;
const fault = /(?:实际(?:观察|发现|测得|出现)|实测(?:为|显示|发现)|未通过|不合格|出现故障|异常重启|未(?:启动|吸合|响应|动作|熄灭)|误报|超时|丢包|过热|掉线|损坏|精度不足|失效|无法(?:开|关|启动|连接)|\d+(?:\.\d+)?\s*(?:℃|°C|%|毫秒|次|m[sAV]|[VA])|\[\d+\])/i;
// A missing input at run time is an engineering condition, not a note about
// manuscript preparation. Never drop a conditional branch from the design.
const operationalCondition = /(?:数据|输入|信号|结果|反馈|有效帧|读数|通信|消息)(?:缺失|丢失|无效|为零|中断|未更新|不可用)?(?:时|后|期间|之前|的情况下)|(?:串口|传感器|数据端|网关|仪表|采集端|接收端|终端|模块|设备).{0,14}未提供(?:有效|实时|测量|采样|测试)?数据/;
// “转换尚未完成时” is a runtime condition, not an unfinished thesis or
// implementation. Exclude only a timed operation with a conditional suffix.
// Never remove a failure statement or alter the manuscript in this check.
export function mentionsUnfinishedWork(text='') {
  const prose=String(text).replace(/(?:转换|采样|计数|计时|采集|数据接收|数据发送|发送|读取|写入|传输|刷新|初始化|按键消抖|动作|复位)(?:操作|过程|阶段|任务)?(?:尚未|没有|并未)(?:完全)?完成(?=时|前|之前|期间|的情况下|就|便|则)/g,'');
  return /(?:尚未|未能|没有|并未)(?:完全)?(?:实现|完成|验证|测试)|功能未完成|系统未完成/.test(prose);
}

const sourceClause = value => {
  if(operationalCondition.test(value))return false;
  if(/^(?:(?:本章|本文|本次|上述分析|以上内容)均?)?(?:不|未)(?:使用|列出|列示|采用|涉及|引用|填入|给出|讨论|报告)(?:尚?未(?:记录|测量|实测|提供|验证|确认)|不存在|假设|虚构|编造)的?(?:实际|具体|原始)?(?:测试|测量|实测|试验|实验)?(?:数值|数据|记录|结果|结论)$/.test(value.trim()))return true;
  if(/^(?:未记录实测(?:数据|结果)?|未(?:经|进行)(?:实测|测试)|没有实测记录)的(?:场景|功能|项目)(?:仅|只)?(?:写|列|说明|列出|描述|给出|按预期).{0,15}(?:判据|判定标准|预期响应|验证方法|验证过程|判定)$/.test(value.trim()))return true;
  if(/^(?:无(?:实际|测量|测试|实测)?记录的(?:部分|项目|场景)|其余(?:项目|场景|功能|部分))(?:仅|只|均)?(?:按|以)(?:功能|操作|预期|验证|判据|响应|判定|条件|方法|测试|和|与|、|相应|现象|标准|步骤|行为|形式|进行){1,18}(?:写作|叙述|撰写|说明|组织|表达|表示|描述|表述|呈现|编写|给出)$/.test(value.trim()))return true;
  const s=value.trim().replace(/^(?:需要说明的是|需要指出的是|由于|鉴于|因为|因此|因|在|根据|考虑到|且|但|故而|所以|故|目前|当前|该课题|该项目|本次|本项目|本设计|本课题|本章|本节|本文|本次课题|所给|现有|相关|尚(?=未)|暂时|还|并|中|的|提供的|可用|实际|原始|真实|正式|课题|用户|资料|材料|文件|附件|文档|项目|系统设计|输入|本研究|实验部分|设计阶段|测试阶段|验证阶段|硬件部分|软件部分|[，,\s])+/,'');
  if(/^(?:本|原|当前|所给)?(?:题目|任务书|方案|资料|材料)(?:中)?(?:未指定|未给定|未规定)(?:具体|固定|统一|明确)?(?:采样|刷新|更新|扫描|测量|定时|通信|转换|发送|控制)?(?:周期|间隔|频率|时长)$/.test(value.trim()))return true;
  if (/^(?:受资料(?:与条件)?限制|(?:未|尚未)形成实测记录的项目只说明判定依据|系统仍有若干未完成核验的环节|(?:本文|本节|本章)?(?:仅|只)(?:说明|描述|列出)(?:预期结果|预期响应|预期现象))$/.test(value.trim()))return true;
  if (/^(?:传感器|模块|设备|仪器|总线|串口|芯片|接口|服务端|终端|网关|控制器|主控|系统|通信|网络|程序|软件|硬件|采集端|显示屏|电路|本机|驱动器|器件)/.test(s)) return false;
  if (/^(?:待测|待实测|待验证|待补充|暂无数据|暂不填写|未提供(?:数据|记录)?|无(?:实验|测试|实测|测量)?数据)$/.test(s))return true;
  if (fault.test(s) || /(?:时$|时[，,则就会]|期间|情况下|以后|之前|未按|不再|未收到|不能|无法|致使|导致|不合格|失败|故障|异常|不支持|接口|入口|功能|信号|命令|分组|权限|数据帧|保护|重试|断线|断开|恢复|等待|丢失|断电|未收到)/.test(s)) return false;

  if (/^(?:未提供|未给出|未列出|暂缺|没有提供|未附上|缺少|缺乏|尚无|未见|未形成|未取得|未获得)(?:可用的?|确切的?|详细的?|相关的?|具体的?|完整的?|实际的?|真实的?|本项目的?|连续的?)*(?:实测|测量|测试|试验|实验|调试|校准|标定)?(?:数据|结果|记录|报告|数值|文件|附图|图纸|原理图|程序|源程序|源代码|附件|实物照片|波形|照片)(?:(?:和|与|及|、)(?:实际|实测|测试|测量|实验|试验|实物|电路|连接)?(?:数据|记录|程序|源代码|源程序|原理图|接线图|电路图|报告|照片|图片|图纸|图)){0,8}(?:等资料)?$/.test(s))return true;
  if (/^(?:由于|因|鉴于|本文|本次|本课题|资料|现有|目前|项目|图纸|用户|附件|课题|方案|材料).{0,12}(?:未给出|未提供|未列出|未注明|缺乏|缺少).{0,38}(?:记录|规格|参数|型号|容量|电流|压降|数值|阻值|电压|亮度|转速|尺寸|波形|频率|读数|测量值)(?:等信息)?$/.test(value.trim()))return true;
  if (deferred.test(s) || /^(?:暂不|尚不)(?:分析|介绍|作答|赘述|补充|评价|阐述|作出|开展|说明|阐明|列示|涉及|考察|展开|填写)/.test(s))return true;
  if (/^(?:尚未|未|没有)(?:形成|取得|进行|完成|开展|记录|获得)(?:实际|相关|样机|实物|本次|对比|系统|功能|具体)*(?:实测结论|实测数据|实测结果|实测|测量|测试|试验|实验)(?:记录|验证|工作)?$/.test(s))return true;
  if (/^(?:现有|实际|原始|使用者|项目|测试|参考|配套|相关|正式|有效|详细|完整|真实|具体|试验|功能|系统的)?(?:测试|实际|实验|测量|实测|试验)?(?:数据|结果|记录|原理图|程序|源代码|源码|图纸|数据表)(?:暂时|尚|暂)?(?:未提供|缺失|暂缺|未给出|待补充|未上传|不全|不足)$/.test(s))return true;
  if (!missing.test(s)||!sourceNouns.test(value))return false;
  return /^(?:未|无|不|在|尚无|暂|缺|并未|没有|待)/.test(s) && !/无法|必须|应当|可能|导致|否则|影响|则|时[才就会]|故障|异常|缺少.*(?:保护|权限|硬件功能)/.test(s);
};

function formalSentence(raw) {
  if(/^(?:上述|以上)(?:内容|各项|说明)(?:为|仅为|均为)(?:验证方法|测试步骤|预期响应)(?:与|及|和)(?:判定依据|判据|预期响应|判断依据)，实际(?:响应|情况|结果)以现场(?:操作|测试|测量)为准[。！]?$/.test(raw.trim()))return '';
  if (!raw.trim() || !/其余(?:功能|项目|场景|部分)|无记录|未|不|暂|缺|待|没有|尚无|无(?:测|实|数|记|原|具|真)|资料|课题|编辑|补齐|补充|填入/.test(raw)) return raw;
  const end=raw.match(/[。！？]$/)?.[0]||'';
  const original=end?raw.slice(0,-1):raw;
  if (/^(?:待机|待命|待唤醒)|^\s*[\[（(]?\d+[)）\].、\s]/.test(original)) return raw;
  if (/^(?:上述|以上|本章|本节|本次)(?:内容|表格|描述|所列|各项)?(?:只|仅)?(?:为|给出|列出|说明|描述).{0,20}(?:预期(?:结果|响应|现象)|判定标准|验证方法)[，；](?:不能|无法|不应|并不)(?:据此)?(?:认定|视为|表明|代表|说明|证明).{0,18}(?:测试|通过|实测结果|实测结论)$/.test(original.trim()) && !fault.test(original))return '';
  if(/^(?:上述|以上|各项|本系统的)?(?:功能|验证|内容)(?:均)?以(?:功能)?方案与(?:接口|硬件|软件)设计为依据，验证判据按操作与预期响应的对应关系组织$/.test(original.trim()))return '';
  // Keep a real observation even in a sentence with an authoring aside.
  // Recast the exception only when it is explicitly attributed to a record.
  const aside=original.match(/^(?:[^，；。]*(?:按设计逻辑|预期响应)[^，；。]*，)?除((?:\d+(?:\.\d+)*节|现场|操作|试验|测试)?记录的[^，；。]+)外，其余(?:项目|功能|场景)(?:未形成|缺少|无)(?:实测|测量|测试)记录(?:，(?:不能|无法)据此判定.{1,10}通过)?$/);
  if(aside)return aside[1].replace('记录的','记录了')+end;
  const parts=original.split(/([，；])/);
  const kept=[];
  let removed=false;
  for(let i=0;i<parts.length;i+=2){
    let s=parts[i];
    const test=s.trim();
    if(removed && /^(?:因此|因而|故|所以)?(?:本章|本次|本课题|本文|本节)?(?:暂不|尚未|不作|不对|不进行|仅给出|不再讨论).{0,12}(?:定量|实测|性能|统计|定量分析|实测数据|数值结论)/.test(test)&&!fault.test(test))continue;
    const editorial=/^(?:需要说明的是|需要指出的是)$/.test(test) && sourceClause(parts[i+2]||'') ||
      /^(?:并?不(?:将|把).{0,14}(?:设计目标|预期响应|设计要求|期望结果).{0,14}(?:写成|表述为|作为|当作|视为)|不依赖未提供的|(?:请|可|需|应|后续工作可先|后续再|后续可)?(?:补齐|补充|填入|填写|补录)(?:实测|测试|测量|原理图|源程序|实验记录))/.test(test);
    if (editorial || sourceClause(test)){
      removed=true;
      continue;
    }
    if(removed && !kept.length && /^(?:因此|因而|所以|故而|故)?(?:不代表|无法据此确认|不能确认|不能据此说明|不作定量评价)/.test(test)&&!/实际|实测|现场|观察|未通过/.test(test))continue;
    if(removed && !kept.length)s=s.replace(/^\s*(?:因此|因而|所以|故而|故|为此|则|但|而|且|同时)(?=.{4})/,'');
    if (!s.trim())continue;
    kept.push((kept.length?parts[i-1]:'')+s);
  }
  if(!removed)return raw;
  const result=kept.join('').replace(/^本文仅给出/,'本文给出').replace(/^本章仅给出/,'本章给出');
  return result?result+end:'';
}

function englishScope(line) {
  return line.replace(/(^|[.!?]\s+)(?:the )?(?:available|provided|supplied|submitted|source) (?:materials?|documents?|files?) (?:contain(?:s)? no|do(?:es)? not (?:include|provide|contain)) [^.;,]{1,90}(?:[,.]\s*(?:so |thus |therefore,? )?)([a-z])/gi,(_,start,c)=>start+c.toUpperCase())
    .replace(/(?:;\s*|[.]\s+)whether the design meets the requirements must be confirmed after testing[^.]*\./gi,'.')
    .replace(/(^|[.!?]\s+)(?:the )?(?:measured |experimental |actual |test )*(?:data|results|measurements|records)(?: (?:were|are|have been)) not (?:available|provided|supplied|included|given)(?: in (?:the )?(?:materials|source files|documents))?\.\s*/gi,'$1')
    .replace(/(^|[.!?]\s+)(?:(?:since|as|because)\s+(?:there\s+(?:are|were)\s+)?(?:no\s+(?:(?:actual|real|measured|test|measurement|experimental|field|physical|experimental test|empirical)\s+)*(?:records?|data|results?|measurements?|logs?)\s+(?:(?:are|were|have been|had been)\s+)?(?:available|supplied|provided|given|included|submitted)|(?:measurement|experimental|test|measured|actual)\s+(?:records?|data|results?)\s+(?:are|were|have been)\s+not\s+(?:available|provided|given|supplied))|(?:in the absence of|without)\s+(?:(?:actual|real|measured|test|measurement|experimental|field|physical|empirical)\s+)*(?:records|data|results|measurements))[, ]+\s*([a-z])/gi,
    (_,prefix,c)=>prefix+c.toUpperCase())
    .replace(/(^|[.!?]\s+)no\s+(?:(?:test|experimental|measured|measurement|actual)\s+)*(?:data|records?|results?|measurements?)\s+(?:(?:are|were|have been)\s+)?(?:provided|supplied|available|given|included)[.]\s*/gi,'$1')
    .replace(/[;,]\s*(?:and\s+)?(?:the )?design (?:objectives|goals) are not (?:presented|reported|described) as (?:obtained |actual |measured )?(?:test |experimental )?results(?=\.)/gi,'');
}

// Only separate paragraphs at sentence boundaries. Never split a number,
// a caption, a table, an equation or the content of a drawing instruction.
export function splitLongParagraph(line, limit=380) {
  if(compact(line).length<=limit || /^\s*(?:\||【|#|图\s*\d+[-.]\d+\s|表\s*\d+[-.]\d+\s|\d+(?:\.\d+)+\s)/.test(line))return line;
  const sentences=line.match(/[^。！？]+(?:[。！？]+[”’」]?|$)/g)||[];
  if(sentences.length<2 || sentences.join('')!==line)return line;
  const chunks=[];
  let buf='';
  let remaining=compact(line).length;
  for(const sentence of sentences) {
    const n=compact(buf).length, add=compact(sentence).length;
    const target=Math.ceil(remaining/Math.max(1,Math.ceil(remaining/limit)));
    if(buf && (n+add>limit || (remaining>limit && n>=90 && Math.abs(target-n)<Math.abs(target-n-add) && remaining-n>=85))) {
      chunks.push(buf.trim());remaining-=n;buf='';
    }
    buf+=sentence;
  }
  if(buf.trim())chunks.push(buf.trim());
  return chunks.join('\n\n');
}

// Very short discourse fillers only. Never replace an isolated technical
// term (e.g. “显著性检验”, “反馈闭环”) or edit quoted material.
function trimFillers(line){
  if(/[“”「」]|《.*》|https?:\/\//.test(line))return line;
  return line
    .replace(/(取决于(?:具体|实际)?(?:器件|模块|元件)(?:规格|型号|参数))，不能把某一款的参数当作该类器件的共性/g,'$1')
    .replace(/(整机[^，。；]{0,8}共地)，不把([^，。；]{1,20})描述为完全电气隔离/g,'$1，$2之间未形成完全电气隔离')
    .replace(/(原始码|采样值|相对值|换算结果|读数)，不能直接写成/g,'$1，不能直接等同于')
    .replace(/(应(?:实测|测量)[^，。；]{2,24}后调整)，不能直接照搬固定阻值/g,'$1')
    .replace(/不根据原理图连接代替版图核验/g,'原理图的连通性检查不能替代版图核验')
    .replace(/(确定|说明|明确)等于阈值时的归属/g,'$1读数等于阈值时的输出状态')
    .replace(/(确定了[^，。；\n]{4,138}(?:方案|接法|设计|器件|组合|器件选型))，为后续[^，。；\n]{2,20}(?:提供了?依据|奠定了?基础)。/g,'$1。')
    // Keep the actual engineering reason, omit generic suitability claims
    // addressed to the author. Teaching applications have a different scope.
    .replace(/(工具链成熟|开发资料齐全|采购方便|成本较低|接线简单|结构简单|易于调试)，(?:较为|比较|非常)?(?:适合|适用于|便于)(?:本科生?|本科阶段)(?:的|进行|完成|开展)*(?:方案实现|课题实现|毕业设计|毕设|项目实现)(?:与调试|和调试|的实现)?。/g,'$1。')
    .replace(/(总线|传感器|控制器|继电器|微处理器|微控制器|电源模块|单片机)\1+(?=[\u3400-\u9fff，。；]|$)/g,'$1')
    .replace(/(^|[。！？])(\s*)(?:(?:值得(?:注意|一提|强调)的是|需要特别指出的是|毋庸置疑|众所周知|不难发现|不难看出|综上所述|总而言之|显而易见|由此不难看出|从某种意义上来说|在此背景下)[，,]\s*)+(?=[^，。！？]{2,})/g,'$1$2')
    .replace(/^(\s*)(?:It is (?:important|worthwhile|crucial) to note that |It is worth noting that |Notably, |In conclusion, )([a-z])/i,(_,sp,c)=>sp+c.toUpperCase());
}

// A reference above the table remains a field. When several follow-up
// paragraphs use the same lead, start with the operation instead. Work only
// on proposal tables with their own caption, introductory reference and row.
function trimTableLeads(text){
  const ordinary=text.split(blocks).map((s,i)=>i%2?'\n':s).join('');
  if((ordinary.match(/^表\d+-\d+中[^\n。；：]{1,48}：/gm)||[]).length<3)return text;
  const seen=new Set(),cited=new Set();
  for(const line of ordinary.split('\n')){
    const caption=line.match(/^(表\d+-\d+)[ \t　]+[^。！？；\n]+$/);
    if(caption){if(seen.has(caption[1]))cited.add(caption[1]);continue;}
    if(!/^\s*(?:\||【|#|\d+[.．])/.test(line)&&/[。！？]$/.test(line)){
      for(const id of line.match(/表\d+-\d+/g)||[])seen.add(id);
    }
  }
  return text.split(blocks).map((part,i)=>i%2?part:part.replace(
    /^(表\d+-\d+)[ \t　]+[^。\n]+\n(?:[ \t]*\n)*((?:[ \t]*\|[^\n]+\|[ \t]*\n)+)(?:[ \t]*\n)*(表\d+-\d+)中([^：。；\n]{2,48})：([^\n]+)/gm,
    (match,id,table,lead,focus,body)=>{
      if(id!==lead || !cited.has(id) || !/预期/.test(table) ||
        /实测|观察到|现场|实际(?:响应|结果|现象)|记录表明|[《》“”\[\]]/.test(match))return match;
      const row=focus.match(/^([^，、]{2,14})一行用于(确认|验证|核对|检查|区分)(.+)$/);
      const pair=focus.match(/^([^，、]{2,8})与([^，、]{2,8})两条路径的观察点不同$/);
      const key=focus.match(/^([^，、]{2,14})一行是判定重点$/);
      let revised;
      const reversed=row?.[1].replace(/^(断开|连接|启动|关闭|开启|恢复|切换)(.{2,8})$/,'$2$1');
      if(row && (table.includes(row[1]) || table.includes(reversed))){
        if(/^先(?:记录|按|将|使|读取|检查)/.test(body) && row[2]!=='区分')
          revised='为'+row[2]+row[3]+'，'+body;
        else revised=row[1].replace(/测试$/,'')+'测试用于'+row[2]+row[3]+'。'+body;
      }else if(pair && body.includes(pair[1]) && body.includes(pair[2]))revised=body;
      else if(key && body.slice(0,30).includes(key[1]))revised=body;
      if(!revised || revised.replace(/[^\u3400-\u9fffA-Za-z0-9]/g,'').length<80)return match;
      return match.slice(0,match.length-lead.length-focus.length-body.length-2)+revised;
    }
  )).join('');
}

// Intended responses need enough initial state to reproduce the operation.
// Never infer a missing observation or edit a measurement, diagram or quote.
export function prepareVerificationCases(value,software=''){
  const text=trimTableLeads(String(value??''));
  const relay=/继电器/.test(text) && /触点/.test(text) && !/固态继电器|\bSSR\b/.test(text);
  const limited=/(?:编辑值|设置值|调节值|参数值|加减操作|调整参数)[^。！？\n]{0,40}(?:限幅|到达[上下]限|超过.{0,6}范围.{0,10}不再)/.test(software);
  const observed=/(?:实测|实录|现场记录|实际(?:观察|现象|结果|记录|测得)|未通过|[“”「」《》]|\[\d+\])/;
  function terms(s){
    if(!relay||observed.test(s)||/常闭|转换触点/.test(s))return s;
    return s.replace(/继电器(应|需|仍应)闭合(?=[，。；、]|$)/g,'继电器$1吸合')
      .replace(/触点(应|需|仍应)?释放(?=[，。；、]|$)/g,'触点$1断开');
  }
  return text.split(blocks).map((part,i)=>{
    if(i%2)return part;
    let header;
    return part.split('\n').map(line=>{
      if(!/^\s*\|.*\|\s*$/.test(line)){
        header=null;
        if(/^\s*(?:【|#|[图表]\s*\d+\s*[-－.．]\s*\d+\s+[^。]*$|\d+[.．])/.test(line)||observed.test(line))return line;
        const directions=limited?line.replace(/在(?:限值|上下限|边界)处(?:继续)?按加键(?:或|和)减键(?=，(?:当前)?(?:编辑值|参数值|数值|设定值)(?:应|均应)?(?:不再变化|不变|保持不变))/g,
          '在上限按加键、在下限按减键'):line;
        return terms(directions);
      }
      const cells=line.split('|');
      if(!header){
        const name=re=>cells.findIndex(v=>re.test(v.trim()));
        header={length:cells.length,state:name(/^(?:前置(?:状态|条件)|初始(?:状态|条件))$/),action:name(/^(?:测试)?操作(?:步骤)?$/),response:name(/^预期(?:响应|现象|结果|动作)$/),observed:observed.test(line)||/实际|记录|测量值/.test(line)};
        return line;
      }
      const {length,state,action,response}=header;
      if(header.observed||length!==cells.length||response<1||observed.test(line))return line;
      const expect=cells[response].trim();
      if(state>0 && action>0 && !/未能|没有|不会|不再|不应|未(?:保留|显示|沿用|保持)|无(?:上次|历史|有效)|首次上电|冷启动|初次启动/.test(line)){
        const pre=cells[state].trim(),op=cells[action].trim();
        const set=(k,s)=>{cells[k]=cells[k].replace(cells[k].trim(),()=>s);};
        if(/(?:保留|沿用|维持|保持|显示)(?:最近|上次|前一次|最后)(?:一次)?有效(?:读数|值|数据|帧)/.test(expect) &&
           /^(?:断开|拔掉|拔出)[\w\u4e00-\u9fff .-]{1,24}(?:信号线|数据线|传感器|探头|连接线)$/.test(pre) &&
           /^(?:保持|等待|持续).{1,10}周期$/.test(op)){
          set(state,'已取得该通道的有效读数');
          set(action,pre+'，'+op);
        }
        if(/^(?:页面|网页|客户端|上位机)(?:已打开|已连接)$/.test(pre) &&
           /(?:保持|保留|沿用|显示)(?:上次|最近|最后)(?:一次)?(?:成功|有效)/.test(expect) &&
           /断开|中断|失败|断网|超时/.test(op))set(state,pre.replace(/已(?:打开|连接)$/,'已显示一组有效数据'));
        if(limited && /^(?:进入|处于)?(?:设置|编辑)(?:状态|模式|界面)$/.test(pre) &&
           /加键|减键|加减键|递增键|递减键/.test(op) && /(?:编辑值|设置值|参数值|数值).{0,6}(?:增减|增加|减小|升高|降低)/.test(expect) &&
           !/边界|限值|上限|下限|超出|越界|不再|不应|不变|循环|回绕/.test(line))
          set(state,pre+'，当前值位于上下限之间');
      }
      if(expect)cells[response]=cells[response].replace(expect,()=>terms(expect));
      return cells.join('|');
    }).join('\n');
  }).join('');
}

export function prepareManuscriptProse(value,{paragraphs=true}={}){
  return String(value??'').replace(/\r\n?/g,'\n').split(blocks).map((part,index)=>{
    if(index%2)return part;
    return part.split('\n').map(line=>{
      if (/^\s*(?:【|#|(?:图|表)\s*\d+\s*[-.－]\s*\d+\s|\d+(?:\.\d+)+\s|\[\d+\]\s)/.test(line))return line;
      if (/^\s*\|.*\|\s*$/.test(line))return line.split('|').map(v=>/^(?:暂不(?:填写|提供|测量|测试)|未提供(?:(?:实测|测量|测试)?(?:数据|记录))?|暂无(?:数据)?|待(?:测|测试|实测|补充|验证|填|填写)|未实测)$/.test(v.trim())?' — ':v
        .replace(/^(\s*)等号(?:归入|归|划入)(停止|启动|关闭|断开)(?:一)?侧(\s*)$/,'$1等于阈值时$2$3')
        .replace(/等号不构成异常/,'等于阈值时不触发异常')
        .replace(/^(\s*)应仅([^，。；|]{2,14})显示变化(\s*)$/,'$1仅$2的显示值应变化$3')).join('|');
      let s=line.replace(/(?:，|；)?(?:但)?(?:本次)?(?:暂不|尚不)(?:给出|填写|列出|提供|作出)(?:相关|具体|实际|定量|实测|测量|实验|测试)*(?:数据|结果|结论|数值)(?=。|$)/g,'');
      // Handle inline editorial qualifications before clause segmentation.
      // Never turn a failed observation into a success or discard the reason.
      s=s.replace(/(?:，|；)?(?:但)?在未完成实物检查前不能据此认定(.{2,12})满足要求(?=。|$)/g,'，$1需结合负载条件核验')
        .replace(/(?:，|；)?(?:因此)?(?:本|该)(接口|部分|章节)只能说明(?:连接关系与校核方向|设计方案|设计思路)，不能据此认定已满足(.{2,12})条件/g,'，$2还受$1实际承载能力的限制')
        .replace(/(?:，|；)?([\u4e00-\u9fa5、]{2,20})不在缺少[\u4e00-\u9fa5]{0,10}记录时预先指定(?=。|$)/g,'；$1由实际结构约束确定')
        .replace(/(?:暂时|暂)(?=不(?:支持|具备|涉及|考虑|允许))/g,'目前')
        .replace(/暂不(?=开启|启动|执行|报警|关断|关闭|更新|输出|保存|上报|接收|响应|改变|写入|触发|允许|驱动|发送)/g,'不');
      if(!/[“”「」《》]/.test(s)){
        s=s.replace(/(进入|转入|归入)(释放|吸合)(风扇|水泵|排风机|抽风机|气泵|电机)分支/g,
          (_,verb,action,load)=>verb+load+(action==='吸合'?'启动':'停止')+'分支')
          .replace(/等于阈值(?:时)?(?:归入|划入|归到)停止(?:一)?侧(?=[，。；]|$)/g,
            (_,at,text)=>(at===0||/[，；。！？：]\s*$/.test(text.slice(0,at))?'读数':'')+'等于阈值时停止运行')
          .replace(/(读数|测量值|采样值)\1+(?=(?:高于|超过|低于|等于|大于|小于)(?:当前)?阈值)/g,'$1')
          .replace(/(风扇|水泵|电机|风扇和水泵|风扇、水泵)处于停止(?:一)?侧/g,'$1保持停止状态')
          .replace(/(?:当前)?等号归属规则/g,'阈值相等时的处理规则')
          .replace(/的等号归属一致/g,'在边界处的处理方式一致')
          .replace(/(串口[^。！？]{0,20})发送与接收相互顶住/g,'$1两个发送端相连，接收端缺少有效信号')
          .replace(/(P[A-Z]\d+|GPIO|引脚)(?:的)?灌出或拉出电流超限/g,'$1的输出电流超过允许值')
          .replace(/(按[^，。；]{0,18}(?:继电器|驱动)[^，。；]{0,10}有效电平)设置停止侧/g,'$1预置负载停止时的输出电平')
          .replace(/土壤相对湿度，土壤量由模拟电压/g,'土壤相对湿度，后者由模拟电压')
          .replace(/按确认分配接入/g,'按接口分配接入')
          .replace(/(保持|维持|给出的是)停止(?:一)?侧(?=[，。；]|$)/g,'$1停止状态');
      }
      if(/[A-Za-z]{4}/.test(s))s=englishScope(s);
      s=trimFillers(s.replace(/[^。！？\n]+[。！？]?/g,formalSentence));
      s=s.replace(/^[。！？]+$/,'').replace(/^([，；])+/,'');
      return paragraphs?splitLongParagraph(s):s;
    }).join('\n');
  }).join('').replace(/\n{3,}/g,'\n\n').trim();
}

export function editingTraces(value) {
  const text=String(value||'').replace(blocks,'\n');
  const traces=[];
  for (const s of text.split(/[。！？\n]/)){
    if(operationalCondition.test(s))continue;
    if(sourceClause(s)||/(?:受资料与条件限制|无(?:测试|实测|测量)?记录的(?:项目|场景|部分)(?:按|以)|未形成实测记录|未完成核验|未给出.{0,24}(?:型号|参数|记录)|未提供.{0,28}(?:电流|参数|型号|电压|测量记录)|(?:由于|本课题|本次|资料|本文|项目|目前|尚未)未?提供数据|在缺少.{0,10}记录时|未见实测|暂不对.{0,15}进行|尚无实测|材料中没有|待实测|测试数据待填|(?:尚未|没有|未(?:能)?|暂未)(?:提供|上传|提交|给出|包含|附上)(?:任何|相关|完整|具体|实际|相应|对应|真实|正式|可用|本课题|的)*(?:原理图|源程序|实测|测试数据|测试记录|实验数据|实验记录|测量数据|试验数据|实物|接线图)|(?:由于|鉴于|课题|资料|文件|当前|用户|本文|本章|本次|现有)(?:尚|暂时)?(?:无|缺乏|缺少|没有|未形成)(?:具体|实际|真实|正式|相关)?(?:测试记录|原理图|实测|测试数据|试验数据|测量记录|测量数据)|资料(?:中|里)?(?:没有|未见|不足)|暂不(?:提供|展开|测量|实测|讨论|分析|统计|验证|测试|给出|填写|作|实现)|[待需]补(?:齐|充)(?:实测|结果|图纸|程序|原理图)|未形成实测结论|未获得实测|未进行(?:实测|实物测试)|\b(?:no (?:actual |measured |test |experimental )*(?:data|records|measurements|results) (?:are|were|have been) (?:provided|given|available)|(?:data|records|results) (?:were|are) not (?:provided|supplied|available))\b)/i.test(s)){
      traces.push(s.trim().slice(0,88));
    }
  }
  return traces.slice(0,4);
}

export function prepareFrontMatter(value) {
  if(!value||typeof value!=='object')return value;
  const result={...value};
  for(const key of ['abstractCn','abstractEn','acknowledgment']){
    if(typeof value[key]==='string')result[key]=prepareManuscriptProse(value[key],{paragraphs:false});
  }
  return result;
}

export function fitRevision(before,after,oldIssues,newIssues) {
  if(!after||!['titleEn','abstractCn','abstractEn','keywords','keywordsEn','acknowledgment'].every(key=>
    !String(before?.[key]??'').trim() || (typeof after[key]==='string'&&after[key].trim().length>0)))return false;
  const category=s=>String(s).replace(/当前约\d+字/g,'长度').replace(/(?:有|存在)编辑痕迹[：:].*/,'存在编辑痕迹');
  const prior=oldIssues.map(category);
  if(newIssues.some(item=>!prior.includes(category(item))))return false;
  const distance=s=>Math.max(0,300-compact(s).length,compact(s).length-500);
  const delta=distance(after.abstractCn)-distance(before.abstractCn);
  if(delta>0)return false;
  return newIssues.length<oldIssues.length || (newIssues.length===oldIssues.length && delta<0);
}

// Rewrite only the English paragraphs. The model cannot overwrite a checked
// Chinese abstract or change the title, authorship, or keyword pairs.
export function englishAbstractJob(value,problems){
  if(problems?.length!==1 || !problems[0].includes('英文摘要篇幅或单句过长'))return null;
  const cn=String(value.abstractCn||'').trim();
  const paragraphs=cn.split(/\n\s*\n/.test(cn)?/\n\s*\n/:/\n/).map(v=>v.trim()).filter(Boolean);
  if(paragraphs.length<2||paragraphs.length>3)return null;
  const draft=String(value.abstractEn||'').trim().split(/\n+/).map(s=>s.trim()).filter(Boolean);
  const english=draft.length===paragraphs.length && draft.every(t=>/\b[a-z]{3,}\b/i.test(t));
  const limits=paragraphs.length===3?[35,100,45]:[89,92];
  const inputs=(english?draft:paragraphs).map((source,i)=>({id:'P'+(i+1),maxWords:limits[i],source}));
  const safeguards=[
    [/(?:参数|设置|改动|阈值|修改).{0,24}确认/, /confirm|save|accept/i,'confirmation before applying edits'],
    [/取消(?:键|修改|设定|操作|设置|阈值)|确认或取消/,/cancel|discard|abandon|revert/i,'cancelled edits'],
    [/消音|静音|消声/,/silenc|mut(?:e|ing)|acknowledg/i,'muting behaviour'],
    [/(?:恢复|正常).{0,8}(?:解除|清除|复位)|(?:报警|告警).{0,12}(?:解除|复位)/,/clear|resets?|return.{0,16}normal|recover|resolve/i,'conditions for clearing the alarm'],
    [/只读/,/read[- ]only|view[- ]only|view.{0,8}only|cannot (?:control|alter|change)/i,'read-only access'],
    [/断网|(?:网络|无线|热点|通信|连接|蓝牙|WiFi).{0,5}(?:断开|中断)|断开(?:网络|无线|热点|通信|连接)|失联/i,/disconnect|loss|offline|unavailable|unaffected|without.{0,20}(?:network|connection)|fails?/i,'operation after disconnection'],
    [/(?:两路|各路|各通道).{0,18}(?:独立|单独)/,/independent|separate/i,'independent channels'],
    [/实测.{0,24}(?:未能|失败|不合格)|观察到.{0,12}未/,/fail|did not|could not|unable|remained (?:off|unlit)|error|fault/i,'reported failure'],
  ].filter(([ch,en])=>ch.test(cn)&&en.test(value.abstractEn));
  const shape=inputs.length===3?'Use two sentences for P1, seven for P2 and two or three for P3.':'Use four or five sentences per paragraph.';
  return {
    paragraphs:inputs,required:safeguards.map(t=>t[1]),
    messages:[
      {role:'system',content:'Write a 180-word English abstract for a technical paper based on the notes. '+shape+' Write fresh sentences, not excerpts. Cut repetition and group related actions. Use direct verbs, concrete subjects and natural terminology. Describe the problem, device operation and verification method in the present tense. Preserve each condition in retainMeaning, distinct quantities, comparison directions, measured failures and limits. Keep expected responses distinct from actual measurements. Never invent a trial or a result. One point per sentence, at most 22 words. No semicolons, instructions, headings, lists or commentary. Skip boilerplate like "This work designs", "channels are judged" or "verification uses correspondence as a criterion". Return only JSON with one condensed paragraph for each id: {"summaries":[{"id":"P1","condensed":"..."}]}.'},
      {role:'user',content:JSON.stringify({title:value.titleEn,keywords:value.keywordsEn,retainMeaning:safeguards.map(t=>t[2]),paragraphs:inputs})},
    ],
  };
}
export function assembleEnglishAbstract(job,reply){
  const rows=reply?.summaries;
  if(!Array.isArray(rows)||rows.length!==job.paragraphs.length)return '';
  const result=job.paragraphs.map(({id})=>{
    const raw=rows.find(r=>r?.id===id)?.condensed;
    if(typeof raw!=='string')return '';
    const text=raw.trim().replace(/\s+/g,' ');
    if(/[\u3400-\u9fff{}<>]|(?:^|\s)(?:P\d+|abstract|keywords?)\s*[:：]|^(?:the following|here is|please |I have )/i.test(text)||
       !/[.!?]$/.test(text) || (text.match(/[a-z]+/ig)||[]).length<12)return '';
    return text;
  });
  if(result.some(t=>!t)||new Set(result).size!==result.length)return '';
  const text=result.join('\n\n');
  if(job.required?.some(test=>!test.test(text)))return '';
  return (text.match(/[a-z]+/ig)||[]).length>=110?text:'';
}

export function frontRepairPlan(before,problems=[]){
  const len=compact(before.abstractCn).length;
  const excessive=len>500;
  return {
    measuredChineseLength:len,
    direction:excessive?'先提炼主题，重新写三个短段，不按旧句逐句压缩。至少删去'+(len-405)+'个字符，删除相同功能的第二次说明、操作枚举、材料来源与写作说明。':len<300?'围绕一个工作矛盾和一项验证判据补全三个自然段，勿堆砌背景。':'保留正确事实和合格篇幅，修正所列问题。核对中英文内容，题目与关键词对应。',
    priorities:problems.slice(0,5), paragraphTargets:[90,165,105], englishMaxWords:225
  };
}
