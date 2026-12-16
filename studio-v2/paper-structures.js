// Fixed chapter identities keep the planner, writing requests and export in sync.
export const chapterTitles = ['绪论','系统总体方案设计','系统硬件设计','系统软件设计','系统调试与功能测试','总结与展望'];
export const structures = [
  {id:'classic', name:'常规模块式', focus:'按独立功能介绍实现，逐项对照需求验证。',
    guide:'按项目各项实际任务组织正文。同类接口一起说明，每项功能突出一个设计取舍。软件按任务串联相关器件，测试按功能核对。'},
  {id:'signal', name:'数据采集与处理式', focus:'跟踪数据从采集到显示、判断或上传的过程。',
    guide:'围绕实际采集的物理量，交代来源、单位、更新条件及其用途。沿采集、处理、显示、判断或传输的真实顺序论述，只写有依据的环节和算法。'},
  {id:'control', name:'控制逻辑与运行模式式', focus:'围绕触发条件、运行状态和执行动作展开。',
    guide:'以实际操作或输入变化为起点，说明触发条件、状态变化和输出动作。只在项目具备时讨论优先级、互锁、模式切换和恢复条件。'},
];

export function structureSettings(settings = {}) {
  return { assigned: structures.some(s=>s.id===settings?.assigned) ? settings.assigned : '' };
}

// Prefer concrete functions over a broad title such as “智能温室”.
export function chooseStructure({title='', functions=[], devices=[], materials={}}={}) {
  const feature = functions.map(f=>typeof f==='string'?f:[f?.name,f?.source,f?.description].filter(Boolean).join(' ')).join('\n') || materials.functionsText || '';
  const parts = devices.map(d=>typeof d==='string'?d:[d?.model,d?.role].join(' ')).join(' ') || materials.devicesText || '';
  const motion = /调速|调风|风速调节|开合|正反转|换挡|档位切换|循迹|避障|开闸|落闸|调光|恒温|温控|闭环|联动控制|自动(?:灌溉|浇水|通风|补光|调节|调节风速)/;
  const mode = /手动.{0,12}自动|自动.{0,12}手动|模式切换|切换.{0,6}模式|远程控制/;
  const actuator = /电机|风扇|舵机|水泵|继电器|加热|阀门|窗帘|道闸|通风|灌溉|补光/;
  const monitor = /监测|检测|测量|监控|采集|预警|报警|上传|数据记录/;
  const controlled = /窗帘|风扇|灌溉|晾衣|停车场|调节系统|道闸|电机控制|温度控制|PID/i;
  if (motion.test(title) || controlled.test(title)) return 'control';
  if (motion.test(feature) || (mode.test(feature) && actuator.test(feature+' '+parts))) return 'control';
  if (/鱼缸|药盒|垃圾桶/.test(title) && !monitor.test(title)) return 'classic';
  if (monitor.test(title) || (monitor.test(feature) && !/投喂|喂食|控制|驱动|调节|启停|开关/.test(feature))) return 'signal';
  if (actuator.test(parts) && /控制|启动|启停|调节|驱动/.test(feature)) return 'control';
  return 'classic';
}

export function structureFor(paper={}, title) {
  const id = title === undefined && paper.structure?.assigned ||
    chooseStructure({ ...paper.factSheet, title:title ?? paper.title, materials:paper.materials });
  return structures.find(s=>s.id===id) || structures[0];
}

export function assignStructure(paper, title='') {
  const style = structureFor(paper,title);
  paper.structure = { assigned:style.id };
  return style;
}

export function writingFocus(paper, chapter={}) {
  const style = structureFor(paper);
  const emphasis = {
    classic:{software:'将共同实现一个功能的输入、处理与输出连起来解释。',test:'说明各项功能的验证条件和可观察响应。'},
    signal:{software:'解释采样和更新之间的关系，程序没有滤波、校准或重传时不补写。',test:'说明如何改变输入，对照本地读数和实际存在的输出。'},
    control:{software:'解释何时进入、维持和退出某个状态，以及程序如何处理后续指令。',test:'按操作先后核对执行动作，说明哪些条件下应保持不动。'},
  };
  return style.guide + (emphasis[style.id][chapter.kind] || '') +
    '只展开本章职责范围内的内容。目录、项目事实和证据优先，不在正文提及写作策略。';
}

// Number after grouping. Only subdivide when there is more than one distinct topic.
export function shapeOutline({hardware, software, tests, selection, hasRecords}) {
  const groups = [
    ['课题研究背景及意义',['国内外研究现状',['国内研究现状','国外研究现状']],'主要研究内容','论文结构安排'],
    ['系统功能需求分析','系统总体方案设计',['主要器件选型',selection]],
    ['主控最小系统设计','电源电路设计',...hardware],
    ['软件总体设计与主程序流程',...software],
    ['系统调试与测试条件',...tests,...(hasRecords?['测试结果分析']:[])],
    ['研究总结','不足与展望'],
  ];
  const kinds = ['introduction','overall','hardware','software','test','conclusion'];
  return groups.map((items,i)=>{
    const id=String(i+1), sections=[];
    if (i<5) items.push('本章小结');
    items.forEach((entry,j)=>{
      const [heading,children]=Array.isArray(entry)?entry:[entry,[]];
      const number=id+'.'+(j+1);
      sections.push(number+' '+heading);
      const topics=[...new Set(children)];
      if(topics.length>1) topics.forEach((name,k)=>sections.push(number+'.'+(k+1)+' '+name));
    });
    return {id,kind:kinds[i],title:chapterTitles[i],sections};
  });
}
