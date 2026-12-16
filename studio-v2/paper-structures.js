// The school code is a local grouping key only. Only the writing guidance goes to the model.
export const structures = [
  {id:'classic', name:'模块分章', focus:'从总体方案到硬件、软件，最后按功能验证。', guide:'围绕项目中真正需要取舍的器件或接口展开。说明约束怎样影响选型、连接及程序安排，在验证部分对应具体功能。'},
  {id:'scenario', name:'使用场景与需求', focus:'从具体使用场景提出需求，再逐项说明如何验证。', guide:'从本课题的一项具体使用任务切入。交代谁在什么条件下需要什么响应，再将需求、设计决策和可观察的验收条件对应起来。不虚构用户访谈或调查。'},
  {id:'signal', name:'信号与数据流', focus:'沿输入、处理、输出的顺序解释系统如何工作。', guide:'选择项目中一条真实输入信号或操作指令，跟踪其来源、接口、转换或判断过程以及最终响应。按章节职责拆开论述，在验证部分说明各环节可观察的现象。'},
  {id:'integrated', name:'软硬件联合实现', focus:'把电路与程序放在同一章，按接口衔接两部分。', guide:'以外设接口为线索，说明电路提供什么信号、程序如何使用以及两者如何配合。每处只展开当前目录分配的内容，避免重复介绍器件。'},
  {id:'tasks', name:'任务划分与联调', focus:'按运行阶段组织程序，区分单项验证与整机联调。', guide:'从系统启动、一次正常运行和条件改变时的任务顺序展开，结合实际代码描述任务间的数据依赖与输出变化。没有依据时不假定操作系统、并发、中断或故障恢复机制。'},
];

const valid = id => structures.some(s => s.id === id);
export function structureSettings(settings = {}) {
  return {school:String(settings?.school || '').trim().slice(0,60),
    mode:valid(settings?.mode) ? settings.mode : 'auto',
    assigned:valid(settings?.assigned) ? settings.assigned : ''};
}
const groupKey = school => 'mcu-paper-studio-v2.structure.' + school.normalize('NFKC').replace(/\s/g,'').toLowerCase();
const memory = new Map();
function nextIndex(key) {
  let raw;
  try { raw = globalThis.localStorage?.getItem(key); } catch { /* Browser storage may be disabled. */ }
  const n = Number(raw ?? memory.get(key));
  return Number.isSafeInteger(n) && n >= 0 ? n % structures.length : 0;
}
export function structureFor(paper = {}) {
  const s = structureSettings(paper.structure);
  const id = s.mode === 'auto' ? s.assigned : s.mode;
  return structures.find(row => row.id === id) || structures[nextIndex(groupKey(s.school))];
}

// Reserve only at the first outline request, not on form edits, previews or retries.
export async function assignStructure(paper) {
  const s = structureSettings(paper.structure);
  if (s.mode !== 'auto' || s.assigned) return structureFor(paper);
  const key = groupKey(s.school);
  const reserve = () => {
    if (paper.structure?.assigned) return structureFor(paper);
    const index = nextIndex(key);
    paper.structure = {...s, assigned:structures[index].id};
    const next = (index+1) % structures.length;
    memory.set(key,next);
    try { globalThis.localStorage?.setItem(key,String(next)); } catch { /* Keep the session counter. */ }
    return structures[index];
  };
  if (globalThis.navigator?.locks?.request) {
    try { return await navigator.locks.request(key,reserve); } catch { /* Restricted contexts still support local drafting. */ }
  }
  return reserve();
}

const chapterFocus = {
  classic: {introduction:'归纳相关研究各自解决的技术问题，再说明本课题的实现范围。', test:'按模块列出操作与判据，说明单项功能对整体目标的贡献。'},
  scenario: {introduction:'从使用场景中的具体矛盾引出课题，对比文献所面向的场景和适用条件。', software:'以操作触发、条件判断和系统反馈串起一次任务。', test:'沿第二章的需求顺序说明如何判断任务完成，区分正常操作和边界情况。'},
  signal: {introduction:'围绕输入信息的获取和利用评述文献，说明现有方法的适用条件。', hardware:'从信号源追踪到主控接口及输出端，说明各段信号的方向与约束。', software:'围绕变量含义、数据更新条件和分支依据组织说明。', test:'说明改变哪一项输入、观察哪一个输出以及判定依据。'},
  integrated: {introduction:'围绕系统集成中的接口和资源约束梳理文献。', implementation:'每个外设在硬件部分说清电气连接，程序部分只回指所用接口，解释控制动作如何落到实物。', test:'围绕软硬件交界处的输入和输出说明联调方法。'},
  tasks: {introduction:'从项目要完成的任务及其衔接关系引出研究范围。', software:'区分一次性的初始化和循环执行的任务，说明先后依赖。', test:'先隔离单项功能，再说明多项功能连续运行时如何判断结果。'},
};
export function writingFocus(paper, chapter = {}) {
  const style = structureFor(paper);
  return style.guide + (chapterFocus[style.id]?.[chapter.kind] || '') + ' 服从学校目录和本章职责，论据来自当前课题资料。不要写出结构名称或组织指令，不为区分文章而改变事实、引用或测试结果。';
}

// Each entry is a heading, or a heading with children. Number only after grouping.
export function shapeOutline(id, base, {deviceGroups, workflows, scenes, selection, short, hasRecords, pcb}) {
  if (!valid(id) || id === 'classic') return base;
  const result = [];
  function chapter(kind,title,items) {
    const id = String(result.length+1);
    const sections = [];
    items.filter(Boolean).forEach((entry,i)=>{
      const [text,children] = Array.isArray(entry) ? entry : [entry,[]];
      const root = id+'.'+(i+1);
      sections.push(root+' '+text);
      if (!short || kind === 'introduction' || kind === 'overall') {
        [...new Set(children)].forEach((name,j)=>sections.push(root+'.'+(j+1)+' '+name));
      }
    });
    result.push({id,kind,title,sections});
  }
  const review = ['国内外研究现状',['国内研究现状','国外研究现状','现有研究评述']];
  const pick = ['关键器件选型',selection];
  const {sensors,actuators,displays} = deviceGroups;
  const input = sensors.length && ['输入与采集电路',sensors.map(n=>n+'接口电路')];
  const output = actuators.length && ['输出与驱动电路',actuators.map(n=>n+'驱动电路')];
  const interaction = displays.length && ['显示与交互接口电路',displays.map(n=>n+'接口电路')];
  const hw = ['主控最小系统与供电电路',input,output,interaction];
  const logic = workflows.map(name=>name+'程序');
  const tests = scenes.map(name=>name+'验证');
  const analysis = hasRecords ? '测试记录与结果分析' : '功能边界与判定依据';
  const close = (...sections) => chapter('conclusion','结论与展望',sections);
  if (id === 'scenario') {
    chapter('introduction','绪论',['应用背景与实际问题',review,'研究目标与任务','论文结构安排']);
    chapter('overall','应用需求与系统方案',['使用场景与操作过程','功能需求与验证条件','系统总体结构与工作原理',pick]);
    chapter('hardware','功能模块的硬件实现',hw);
    chapter('software','系统运行流程与功能实现',['软件任务划分','初始化与主程序流程',['功能响应程序设计',logic]]);
    chapter('test','场景验证与需求分析',['验证环境与初始条件',['典型场景功能验证',tests],analysis,'功能需求的覆盖范围']);
    close('设计目标与完成情况','适用范围及改进方向');
  } else if (id === 'signal') {
    chapter('introduction','绪论',['研究背景与意义',review,'技术路线与研究内容','论文组织结构']);
    chapter('overall','信息处理需求与总体设计',['输入信息与输出要求',pick,'系统总体框架','信息传递与工作原理']);
    chapter('hardware','信号通路与接口电路',['供电与接口电平','主控最小系统电路',input,interaction,output]);
    chapter('software','数据处理与输出逻辑',['软件结构与数据关系','主程序与信息更新',['输入处理与功能逻辑',logic],'输出更新条件']);
    chapter('test','输入输出关系验证',['验证方法与观测条件',['输入变化与输出响应验证',tests],analysis]);
    close('主要工作与结论','设计局限及后续工作');
  } else if (id === 'integrated') {
    chapter('introduction','绪论',['课题背景与应用意义',review,'主要研究内容','论文结构安排']);
    chapter('overall','系统方案与模块划分',['功能需求与设计约束','总体结构及模块分工',pick,'系统工作过程']);
    chapter('implementation','软硬件设计与实现',[...hw,pcb && 'PCB电路板设计','软件结构与任务划分','初始化与主程序流程',['功能程序设计',logic]]);
    chapter('test','系统集成与功能测试',['调试条件与模块连接',['系统功能验证',tests],analysis]);
    close('设计工作总结','可改进之处');
  } else {
    chapter('introduction','绪论',['课题背景及研究意义',review,'问题分析与主要工作','论文结构安排']);
    chapter('overall','任务分析与系统设计',['运行任务与功能需求','系统总体结构与任务分配',pick,'各模块的协作关系']);
    chapter('hardware','主控及外围硬件设计',['主控最小系统电路','电源与基础电路',interaction,input,output]);
    chapter('software','程序组织与任务执行',['软件结构与任务划分','上电初始化与主循环',['功能任务程序设计',logic],'任务之间的数据传递']);
    chapter('test','模块调试与整机验证',['调试环境与方法','单项功能调试',['整机运行与功能验证',tests],analysis]);
    close('系统实现与主要结论','后续改进方向');
  }
  return result;
}
