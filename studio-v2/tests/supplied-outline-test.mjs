import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import * as Prompts from '../prompts.js';
import { canHostFormula, organizationCoverageIssues, referenceTemplateMode } from '../outline-policy.js';
import { branchProblems } from '../paper-logic.js';
import { parseReferenceOutline, effectiveReferenceText, OUTLINE_POLICY_VERSION, applyPlannedOutline, synchronizePaperOrganization, activeChapterRecords, selectionChapter } from '../outline-policy.js';
import { confirmReferenceInterpretation, referenceEditorText, updateReferenceEditorText, validateReferenceInterpretation } from '../reference-import.js';
import { splitDeviceList, parseDeviceLine, expandDeviceRecords, controllerModel } from '../hardware-models.js';
import { devicePlanGroups, separateFunctionNotes } from '../paper-preflight.js';
import { inputStamp, briefInput } from '../kimi-workflow.js';

const headings=['绪论','系统总体方案','机械结构与传动设计','控制系统硬件设计','控制系统软件设计','系统调试与功能验证','总结与展望'];
const numbered=titles=>titles.map((h,i)=>'第 '+(i+1)+' 章 '+h).join('\n');
const original=numbered(headings)
  .replace('绪论','绪论——背景和国内外研究现状。')
  .replace('总体方案','总体方案——说明需求、总体结构。\n再说明关键器件选型与机械控制接口。')
  .replace('机械结构与传动设计','机械结构与传动设计（要建模）\n卷筒与导向结构\n驱动机构：说明传动路线与行程约束\n双向限位装置\n建模及运动仿真')
  .replace('硬件设计','硬件设计——主控最小系统及电机接口。')
  .replace('软件设计','软件设计——说明正反转互锁。\n5.1 系统任务调度\n5.2 行程控制\n5.2.1 上行处理\n5.2.2 下行处理\n5.3 本章小结')
  .replace('功能验证','功能验证——验证两个方向的限位。');
const row='STM32F103C8T6 （主控），0.96寸OLED （显示状态与提示），4×4矩阵键盘（输入、确认与取消），TB6612驱动模块（正反转控制），独立按键（应急停止）';
const models=['STM32F103C8T6','0.96寸OLED','4×4矩阵键盘','TB6612驱动模块','独立按键'];
for(const sep of ['，',',','、',';','；',' + ','\n']) {
  const text=row.replaceAll('，',sep);
  const parts=splitDeviceList(text).map(parseDeviceLine);
  assert.deepEqual(parts.map(p=>p.model),models);
  assert.equal(parts[2].role,'输入、确认与取消');
  assert.equal(controllerModel(text),models[0]);
  const previous={id:'old',...parseDeviceLine(text)};
  const expanded=expandDeviceRecords([previous]);
  assert.deepEqual(expanded.map(p=>p.model),models);
  assert.equal(expanded.at(-1).role,'应急停止');
  assert.equal(new Set(expanded.map(p=>p.id)).size,models.length);
  const normalized=devicePlanGroups([previous,...models],models[0]);
  assert.equal(normalized.length,5);
  assert.deepEqual(normalized.map(p=>p.model),models);
  assert.deepEqual(devicePlanGroups(normalized,models[0]),normalized);
}
for(const one of ['0.96寸OLED（SSD1306，I2C）','直流风扇，带防护网','水位传感器（检测水位（AO、DO），异常报警）','LED（串联限流电阻）','继电器（2路，风扇、补光）']) {
  assert.deepEqual(splitDeviceList(one),[one]);
}
for (const spec of ['5 mm 红外对射发射接收套件，带数字输出 ×2','N20 直流减速电机，6 V 版','2WD 底盘套件，含 TT 电机、车轮、万向轮']) {
  const list='STM32F103C8T6（主控），'+spec+'（车辆运行），3.3 V 继电器（驱动）';
  assert.deepEqual(splitDeviceList(list).map(p=>parseDeviceLine(p).model),['STM32F103C8T6',spec,'3.3 V 继电器']);
}
assert.deepEqual(splitDeviceList('STM32F103C8T6,0.96寸OLED,TB6612FNG'),['STM32F103C8T6','0.96寸OLED','TB6612FNG']);
const restricted='桌面模型只演示功能，不搭载无线功能。';
const normal=['断网后仍能本地操作','不依赖手机APP也能手动停止','停止键优先，换向前先停转','本地无线通信控制'];
assert.deepEqual(separateFunctionNotes([restricted,...normal,'不接入云平台']),{functions:normal,notes:[restricted,'不接入云平台']});
const localOnly={controller:models[0],devices:[models[0],'独立按键'],functions:[restricted,...normal.slice(0,-1)]};
const localFigures=Prompts.buildArtifactPlan({...localOnly,outline:Prompts.buildProjectOutline(localOnly)});
assert.ok(!localFigures.some(a=>a.type==='timing' || a.relatedFunction?.includes('不搭载无线')));
assert.ok(Prompts.factsForWriting(localOnly).fixedFacts.includes(restricted));
const wireless={...localOnly,functions:['蓝牙通信上传湿度数据']};
assert.ok(Prompts.buildArtifactPlan({...wireless,outline:Prompts.buildProjectOutline(wireless)}).some(a=>a.type==='timing'));
const facts={controller:models[0],devices:[{id:'legacy',...parseDeviceLine(row)},...models.map((model,i)=>({model,id:'device-ai-'+i}))],
  functions:[{id:'f1',name:'卷帘升降及换向控制'},{id:'f2',name:'行程限位保护'}],fixedFacts:[],mappings:[]};
const fixture=text=>({title:'基于单片机的桌面卷帘控制器',factRevision:'rev',paper:{factSheet:structuredClone(facts),materials:{outlineReferenceText:text,targetBodyChars:12000},generation:{},outline:[],artifacts:[],chapters:{},outlinePlanning:{}}});
const planFor=(value,extra={})=>Prompts.buildProjectOutline({...facts,materials:{outlineReferenceText:value},targetBodyChars:12000,...extra});
const ref=parseReferenceOutline(original);
assert.ok(ref.complete);
assert.deepEqual(ref.chapters.map(c=>c.title),headings);
assert.equal(parseReferenceOutline(ref.rawText).rawText,ref.rawText);
const clean=validateReferenceInterpretation({outlineText:ref.rawText.replace(/^【.*$/gm,''),warnings:[]},original);
assert.match(clean.outlineText,/传动路线与行程约束/);
assert.match(clean.outlineText,/机械控制接口/);
assert.doesNotMatch(clean.outlineText,/第3章 .*要建模/);
assert.match(clean.outlineText,/【章节方向：3】要建模/);
const stale={outlineReferenceText:original,outlineReferenceAnalysis:{version:3,status:'ready',inputText:original,outlineText:numbered(headings.filter((_,i)=>i!==2))}};
assert.equal(referenceEditorText(stale),ref.rawText);
assert.equal(effectiveReferenceText(stale),ref.rawText);
const edited=ref.rawText.replace('机械结构与传动设计','机构设计与运动分析').replace('行程约束','行程限制');
assert.ok(updateReferenceEditorText(stale,edited));
assert.equal(effectiveReferenceText(stale),edited);
assert.equal(briefInput({...fixture(''),paper:{...fixture('').paper,materials:stale}}).referenceOutline,edited);
Object.assign(stale.outlineReferenceAnalysis,confirmReferenceInterpretation(edited));
delete stale.outlineReferenceAnalysis.draftText;
assert.equal(referenceEditorText(stale),edited);
assert.equal(effectiveReferenceText(stale),edited);

const outline=planFor(original);
assert.deepEqual(Prompts.suppliedPlanIssues(outline,ref),[]);
assert.deepEqual(outline.map(c=>c.title),headings);
assert.deepEqual(outline.map(c=>c.kind),['introduction','overall','mechanical','hardware','software','test','conclusion']);
assert.deepEqual(outline[4].sections,['5.1 系统任务调度','5.2 行程控制','5.2.1 上行处理','5.2.2 下行处理','5.3 本章小结']);
assert.ok(outline[2].sections.includes('3.2 驱动机构'));
assert.ok(outline[2].sections.every(h=>!/电路|单片机|程序/.test(h)));
assert.equal(outline.reduce((n,c)=>n+c.targetCharacters,0),12000);
const data=fixture(original);
data.paper.outline=outline;
const artifacts=Prompts.buildArtifactPlan({...facts,outline,materials:data.paper.materials});
data.paper.artifacts=artifacts;
for(const [type,id] of Object.entries({'comparison-table':'2','system-framework':'2',circuit:'4','software-architecture':'5',flowchart:'5','test-table':'6','result-image':'6'})) {
 const rows=artifacts.filter(a=>a.type===type);
 assert.ok(rows.length && rows.every(a=>a.chapterId===id && outline[Number(id)-1].sections.some(h=>h.startsWith(a.sectionId+' '))),type);
}
assert.equal(artifacts.filter(a=>/最小系统电路图/.test(a.title)).length,1);
assert.equal(artifacts.find(a=>/最小系统电路图/.test(a.title)).title,'STM32F103C8T6最小系统电路图');
// A technical section can require a relationship without moving it to
// software. Omit it for qualitative material and the original fixed chapters.
const calc=original.replace('要建模','要建模及推导运动学关系');
const withNumbers=value=>Prompts.buildArtifactPlan({...facts,outline:planFor(value),materials:{outlineReferenceText:value}}).filter(a=>a.type==='formula');
assert.deepEqual(withNumbers(calc).map(a=>a.chapterId),['3']);
assert.deepEqual(withNumbers(calc.replace('要建模','不要公式，仅定性说明')),[]);
assert.deepEqual(withNumbers(original),[]);
assert.ok(canHostFormula(outline[2]) && !canHostFormula(outline[5]));
assert.deepEqual(planFor('').filter(canHostFormula).map(c=>c.id),['4']);
const interlocks=['上升或下降指令控制电机，停止键优先，换向前先停转','到位后禁止同向继续运行，可反向退出','双限位同时有效时立即停机，解除异常后等待重新按键'];
const motion=structuredClone(outline);
motion[4].sections=['5.1 主程序','5.2 本地按键处理','5.3 上下限位输入判断','5.4 双限位冲突与处理','5.5 正反转互锁'];
motion[5].sections=['6.1 换向互锁测试','6.2 上下限位测试','6.3 双限位异常测试'];
const rows=Prompts.buildArtifactPlan({...facts,outline:motion,functions:interlocks});
const subcharts=rows.filter(a=>a.type==='flowchart'&&a.title!=='主程序流程图');
assert.deepEqual(subcharts.map(a=>[a.title,a.sectionId]),[['行程限位与方向约束流程图','5.3'],['限位异常与恢复处理流程图','5.4'],['换向互锁与驱动控制流程图','5.5']]);
assert.deepEqual(rows.filter(a=>a.type==='test-table').map(a=>a.sectionId),['6.1','6.2','6.3']);
assert.match(subcharts[1].branchGuide,/解除、释放/);
const path1='\x60\x60\x60mermaid\nflowchart TD\nA([开始]) --> B[先停转并保持间隔]\nB --> C[反向驱动]\nC --> D([结束])\n\x60\x60\x60';
assert.match(branchProblems(path1,subcharts[2]).join(''),/停转等待/);
assert.deepEqual(branchProblems(path1.replace('B --> C','B --> F{保护解除且有指令}\nF -- 否 --> D\nF -- 是 --> C'),subcharts[2]),[]);
assert.deepEqual(branchProblems(path1,{}),[]);
const messages=Prompts.buildOutlinePlanMessages({facts,materials:data.paper.materials});
assert.equal(JSON.parse(messages.at(-1).content).lockedChapters.length,7);
assert.doesNotMatch(JSON.stringify(messages),/固定六章|第三章硬件|固定6章/);
for(const chapter of outline){
 const messages=Prompts.buildChapterMessages({project:data,chapter,outline,artifacts,completedDigest:''});
 const payload=JSON.parse(messages.at(-1).content);
 assert.equal(payload.chapter.id,chapter.id);
 assert.equal(payload.contentRouting.length,7);
 assert.deepEqual(payload.chapter.requiredSections,chapter.sections);
 assert.doesNotMatch(JSON.stringify(messages),/实际六章|固定六章|第二章。PCB|1\.4交代/);
 assert.ok(payload.referenceContract.requirements.every(u=>u.chapterId===chapter.id));
 if(chapter.id==='1') assert.equal(payload.paperOrganization.chapterCount,7);
 if(chapter.id==='3') assert.match(JSON.stringify(payload.referenceContract),/传动路线与行程约束/);
 if(chapter.id==='5') assert.match(JSON.stringify(payload.referenceContract),/正反转互锁/);
}
const intro=synchronizePaperOrganization('1.4 论文结构安排\n\n全文共分为六章，第三章是硬件。\n\n1.5 本章小结\n\n结束。',outline[0],outline);
assert.ok(headings.every(title=>intro.includes(title)));
assert.doesNotMatch(intro,/六章|第三章是硬件/);
assert.equal(synchronizePaperOrganization(intro,outline[0],outline),intro);

const mixed=original.replace('机械结构与传动设计','机械加工工艺与传动设计');
assert.equal(referenceTemplateMode(mixed),'');
assert.equal(planFor(mixed).length,7);
assert.equal(referenceTemplateMode('第一章 绪论\n第二章 机械加工工艺\n第三章 结论'),'other');
const elsewhere=numbered(headings).replace('第 2 章 系统总体方案','第 2 章 系统总体方案\n2.1 需求分析\n2.2 系统设计与论文结构安排\n2.3 本章小结');
const alternate=planFor(elsewhere);
assert.ok(!alternate[0].sections.some(s=>/论文结构安排/.test(s)));
assert.equal(alternate[1].organizesPaper,true);
assert.equal(Prompts.chapterContext(data,alternate[0],alternate).paperOrganization,null);
assert.equal(Prompts.chapterContext(data,alternate[1],alternate).paperOrganization.chapterCount,7);
const narrative='2.1 需求分析\n根据传动机构的安装位置确定引线方向。\n2.2 系统设计与论文结构安排\n主板与执行板之间通过接插件相连。全文共分为六章，各章安排如下。\n第一章讨论旧选题。\n第三章介绍旧硬件。\n2.3 本章小结\n确定了两块板的接口。';
const overview=synchronizePaperOrganization(narrative,alternate[1],alternate);
assert.match(overview,/主板与执行板之间通过接插件相连/);
assert.match(overview,/全文共分为7章/);
assert.doesNotMatch(overview,/六章|旧硬件|旧选题/);
assert.equal(synchronizePaperOrganization(overview,alternate[1],alternate),overview);
assert.deepEqual(organizationCoverageIssues(overview,alternate,alternate[1]),[]);
assert.deepEqual(organizationCoverageIssues('研究内容',alternate,alternate[0]),[]);
assert.doesNotMatch(synchronizePaperOrganization('1.1 研究内容\n研究卷帘行程。\n全文共分为六章。\n第一章介绍背景。',alternate[0],alternate),/六章|第一章介绍/);
const noInventoryHeading={...outline[0],sections:['1.1 课题背景','1.2 主要研究内容','1.3 本章小结']};
const singleLines=synchronizePaperOrganization('1.1 课题背景\n现场卷帘使用要求。\n1.2 主要研究内容\n分析卷筒尺寸。全文共六章。\n第三章早已改动。\n1.3 本章小结\n本章简述课题背景。',noInventoryHeading,outline);
assert.equal(synchronizePaperOrganization(singleLines,noInventoryHeading,outline),singleLines);
assert.match(singleLines,/分析卷筒尺寸/);
assert.doesNotMatch(singleLines,/六章|早已改动/);
assert.ok(noInventoryHeading.sections.every(s=>singleLines.includes(s)));
for(const titles of [
  ['绪论','系统设计与实现','结论'],
  ['引言','系统方案','软硬件设计与验证','结语'],
  ['绪论','总体设计','软硬件设计与实现','功能测试','结论'],
  ['绪论','系统原理与设计','软件设计','硬件电路设计','系统测试','结论与后续工作'],
  headings,
  ['绪论','需求分析','总体方案与器件选型','机械设计','软件设计','硬件电路','联调与测试','结论'],
  ...[9,10,11,12].map(n=>[...headings.slice(0,5),...Array.from({length:n-7},(_,i)=>'专题研究与应用'+String.fromCharCode(65+i)),...headings.slice(-2)])
]){
 const value=numbered(titles);
 const own=planFor(value);
 assert.deepEqual(own.map(c=>c.title),titles);
 assert.equal(own.reduce((n,c)=>n+c.targetCharacters,0),12000);
 assert.deepEqual(Prompts.suppliedPlanIssues(own,parseReferenceOutline(value)),[]);
 const saved=fixture(value).paper;
 applyPlannedOutline(saved,own,'time');
 saved.chapters=Object.fromEntries(own.map(c=>[c.id,{...c,content:'原正文'}]));
 applyPlannedOutline(saved,outline,'time2');
 assert.ok(activeChapterRecords(saved).every(c=>outline.some(row=>row.id===c.id && row.title===c.title)));
 assert.ok(saved.outlineHistory?.length);
}
// A secondary topic can precede or follow the main system chapter. None of
// these names should become the owner of the MCU loop or its circuit by order.
const ordinary=['绪论','系统总体方案设计','控制系统硬件设计','单片机软件设计','系统调试与功能测试','总结与展望'];
const topics=['需求分析与可行性论证','关键技术与设计原理','机械结构安全设计','机构及运动仿真','通信协议与数据格式','上位机交互界面','调节算法设计','硬件开发环境与工具','上位机软件设计','手机端程序设计','电路仿真分析','成本及应用局限','结构与材料选择','独立PCB设计','系统建模与仿真验证','机械机构单元实验','机械结构与工艺校核'];
for(const topic of topics)for(let index=1;index<ordinary.length;index++){
 const titles=ordinary.slice();
 titles.splice(index,0,topic);
 const value=numbered(titles),own=planFor(value);
 const art=Prompts.buildArtifactPlan({...facts,outline:own,materials:{outlineReferenceText:value}});
 const at=name=>own.find(c=>c.id===art.find(a=>a.title.includes(name))?.chapterId)?.title;
 assert.deepEqual(own.map(c=>c.title),titles);
 assert.equal(at('最小系统电路图'),ordinary[2],topic);
 assert.equal(art.filter(a=>a.title.includes('最小系统电路图')).length,1);
 assert.equal(at('主程序流程图'),ordinary[3],topic);
 assert.equal(at('功能测试表'),ordinary[4],topic);
 assert.equal(at('PCB布局与布线图'),topic.includes('PCB')?topic:ordinary[2],topic);
 assert.equal(own.reduce((n,c)=>n+c.targetCharacters,0),12000);
}
const sole=planFor(numbered(['绪论','总体方案设计','硬件与PCB设计','单片机与上位机软件设计','测试','总结']));
assert.ok(sole[2].roles.includes('hardware') && sole[3].roles.includes('software'));
const variants=[
  '一、绪论\n二、需求分析\n三、总体设计\n四、硬件设计\n五、软件设计\n六、测试\n七、结论',
  '1. 绪论\n2. 需求分析\n3. 总体设计\n4. 硬件设计\n5. 软件设计\n6. 测试\n7. 结论',
  '1 绪论\n2 需求分析\n3 总体设计\n4 硬件设计\n5 软件设计\n6 测试\n7 结论',
  '第一章 绪论\n第二章 需求分析\n第三章 总体设计\n第四章 硬件设计\n第五章 软件设计\n第六章 测试\n结论',
];
for(const value of variants){
 const own=planFor(value);
 assert.equal(own.length,7,value);
 assert.equal(own.at(-1).title,'结论');
 assert.equal(selectionChapter(own).id,'3');
 assert.equal(own[1].kind,'requirement');
}
const noSummary=numbered([...headings.slice(0,-1),'运行成本与维护']);
assert.equal(planFor('全文共七章\n'+noSummary).length,7);
assert.equal(planFor('全文共分成七个章节\n'+noSummary).length,7);
assert.equal(planFor(numbered(headings.slice(0,-1))+'\n结论与展望').at(-1).title,'结论与展望');
const clipped='全文共七章\n'+numbered(headings.slice(0,-1));
assert.equal(parseReferenceOutline(clipped).complete,false);
assert.equal(parseReferenceOutline(clipped).minimumChapterCount,7);
assert.equal(parseReferenceOutline(effectiveReferenceText({outlineReferenceText:clipped,outlineReferenceAnalysis:{inputText:clipped,status:'ready',outlineText:numbered(headings)}})).complete,false);
for(const fragment of ['',clipped,'第二章 需求分析\n第三章 程序设计\n第四章 总结','第一章 绪论\n第二章 系统方案','仅供参考\n第一章 绪论\n第三章 系统设计\n第四章 结论','正文小四，一级标题黑体']){
 const defaultOutline=planFor(fragment);
 assert.equal(defaultOutline.length,6);
 assert.deepEqual(Prompts.fixedOutlineIssues(defaultOutline),[]);
}
const bad=Prompts.normalizeSuppliedPlan({chapters:[
 {id:'3',title:'系统硬件设计',sections:['3.1 硬件','3.2 供电']},
 {id:'5',title:headings[4],sections:['5.1 恶意重排']},
 {id:'4',title:headings[3],sections:['1.1 电路','4.1 设备']},
]},outline,ref);
assert.deepEqual(bad.chapters,outline);
const ok=Prompts.normalizeSuppliedPlan({chapters:[
 {id:'3',title:headings[2],sections:['3.1 卷筒结构','3.2 传动机构运动关系','3.3 本章小结']}
]},outline,ref);
assert.equal(ok.suggested,1);
assert.ok(ok.chapters[2].sections.includes('3.2 传动机构运动关系'));
assert.deepEqual(ok.chapters[4].sections,outline[4].sections);
const src=await fs.readFile(new URL('../app.js',import.meta.url),'utf8');
function extract(name){
 const i=src.search(new RegExp('(?:async )?function '+name+'\\('));
 assert.ok(i>=0,name);
 return src.slice(i,i+1+src.slice(i+1).search(/\n(?:async )?function /));
}
const context=fixture(original);
const app=vm.createContext({
 project:context,Prompts,OUTLINE_POLICY_VERSION,parseReferenceOutline,effectiveReferenceText,applyPlannedOutline,inputStamp,nowIso:()=> 'time',
 paperApiConfig:()=>({provider:'deepseek',chatModel:'deepseek-flash'}),paperWritingMessages:m=>m,
 desiredBodyChars:()=>12000,parseJsonResponse:JSON.parse,saveGenerationCheckpoint:async()=>{},
});
vm.runInContext(['planOutlineForPaper','normalizeOutlinePlanResult','outlinePlanIssues','missingRequiredHeadings','suppliedOutlineState'].map(extract).join('\n'),app);
let calls=0;
app.callAi=async(messages,opts)=>{calls++;assert.equal(opts.task,'outline-sections');throw new Error('模拟超时');};
context.paper.outline=planFor('');
context.paper.chapters={3:{title:'原硬件设计',id:'3',content:'保留的第三章'}};
assert.equal(vm.runInContext('suppliedOutlineState(project.paper).pending',app),true);
await vm.runInContext('planOutlineForPaper({aborted:false})',app);
assert.equal(context.paper.outline.length,7);
assert.equal(context.paper.outlineHistory[0].chapters[3].content,'保留的第三章');
assert.equal(context.paper.chapters[3],undefined);
assert.equal(context.paper.outlinePlanning.source,'supplied-local');
assert.equal(vm.runInContext('suppliedOutlineState(project.paper).pending',app),false);
await vm.runInContext('planOutlineForPaper({aborted:false})',app);
assert.equal(calls,1);
const detailed=outline.map(c=>'第'+c.id+'章 '+c.title+'\n'+c.sections.join('\n')).join('\n');
context.paper.materials.outlineReferenceText=detailed;
await vm.runInContext('planOutlineForPaper({aborted:false})',app);
assert.equal(calls,1,'完整小节无需模型重新规划');
assert.equal(context.paper.outlinePlanning.source,'supplied');
assert.deepEqual(context.paper.outline.map(c=>c.sections),outline.map(c=>c.sections));
const written=outline[4].sections.map(h=>h+'\n\n叙述本项设计的依据和步骤。');
app.chapter=outline[4];
app.content=written.join('\n\n');
assert.equal(vm.runInContext('missingRequiredHeadings(chapter,content).length',app),0);
app.content=written.reverse().join('\n\n');
assert.ok(vm.runInContext('missingRequiredHeadings(chapter,content).length',app)>0);
console.log('Verified supplied 3–12 chapter outlines, role routing, local recovery, frozen sections, references, chapter context and multi-device input.');
