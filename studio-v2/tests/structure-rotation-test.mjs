import assert from 'node:assert/strict';
import {structures, structureFor, assignStructure, writingFocus} from '../paper-structures.js';
import {buildProjectOutline,buildArtifactPlan,buildChapterMessages,buildOutlinePlanMessages, deviceSelectionPlacementIssues} from '../prompts.js';
import {validateOutlineStructure,organizationCoverageIssues,synchronizePaperOrganization,hasChapterRole} from '../outline-policy.js';

const examples=[
  ['智能鱼缸控制系统',['定时投喂','水温检测','水泵换水'],'classic'],
  ['智能药盒',[],'classic'],['智能垃圾桶',[],'classic'],
  ['手势调风系统',[],'control'],['窗帘电机控制',[],'control'],['智能停车场',[],'control'],
  ['智能温室',['温度采集','显示湿度','无线数据上传'],'signal'],
  ['智能温室',['温度采集','根据阈值自动通风','自动补光'],'control'],
  ['冷链运输监测系统',[],'signal'],['环境监测系统',[],'signal'],['空气质量检测系统',[],'signal'],
];
for(const [title,functions,expected] of examples){
  const paper={structure:{school:'旧分组',mode:'integrated',assigned:'tasks'},factSheet:{functions}};
  for(let i=0;i<3;i++){
    assert.equal(structureFor(paper,title).id,expected);
    assert.equal(assignStructure(paper,title).id,expected);
    assert.equal(buildProjectOutline({title,functions})[0].structureId,expected);
  }
}
assert.equal(structures.length,3);
const minimal=buildProjectOutline({targetBodyChars:12000});
assert.deepEqual(minimal.map(c=>c.targetCharacters),[1800,1800,3000,3000,1800,600]);
assert.deepEqual(minimal[5].sections,['6.1 研究总结','6.2 不足与展望']);
assert.equal(minimal[0].sections.filter(s=>/^1\.\d+ /.test(s)).length,5);
assert.equal(minimal[1].sections.filter(s=>/^2\.\d+ /.test(s)).length,4);
assert.ok(!minimal[4].sections.some(s=>/稳定性|结果分析/.test(s)));
const plain={functions:['按键设置报警阈值','OLED显示数据','LED指示灯点亮'],devices:['STC89C52','独立按键','蜂鸣器','LED指示灯','OLED']};
const plan=buildProjectOutline(plain);
const figures=buildArtifactPlan({...plain,outline:plan});
assert.ok(!figures.some(a=>a.type==='comparison-table' && /蜂鸣器|独立按键|指示灯/.test(a.title)));
assert.equal(figures.filter(a=>a.type==='flowchart').length,2);
assert.equal(figures.find(a=>a.title==='主程序流程图').sourceFactIds.length,2);
const facts={controller:'STM32F103C8T6',devices:['STM32F103C8T6','DHT11','继电器','OLED','ESP-01S'].map((model,i)=>({id:'d'+i,model,role:i?'外设':'主控'})),
  functions:['检测温湿度并显示','按键切换工作模式','上传数据到手机','温度过高时启动风扇'].map((name,i)=>({name,id:'f'+i}))};
const signatures=new Set(), focus=new Set();
for (const style of structures) {
 for(const targetBodyChars of [3500,9500,15000,25000]) {
  const materials={sourceNotes:targetBodyChars===9500?'不使用PCB':'',targetBodyChars};
  const outline=buildProjectOutline({...facts,materials,structureId:style.id,targetBodyChars});
  assert.equal(outline.reduce((n,c)=>n+c.targetCharacters,0),targetBodyChars);
  assert.deepEqual(validateOutlineStructure({chapters:outline},'',{facts,materials}),[],style.id);
  assert.deepEqual(deviceSelectionPlacementIssues({outline,facts,targetBodyChars}),[]);
  assert.equal(outline.length,6);
  assert.deepEqual(outline.map(c=>c.kind),['introduction','overall','hardware','software','test','conclusion']);
  assert.deepEqual(outline.map(c=>c.sections),buildProjectOutline({...facts,materials,structureId:style.id,targetBodyChars:15000}).map(c=>c.sections));
  assert.ok(outline[0].sections.some(s=>s.includes('国内研究现状')));
  const artifacts=buildArtifactPlan({outline,...facts,materials,targetBodyChars});
  for (const art of artifacts) {
    const chapter=outline.find(c=>c.id===art.chapterId);
    assert.ok(chapter?.sections.some(section=>section.startsWith(art.sectionId+' ')),style.id+' '+art.title+' '+art.sectionId);
    if(art.type==='flowchart')assert.ok(hasChapterRole(chapter,'software'));
    if(art.type==='circuit')assert.ok(hasChapterRole(chapter,'hardware'));
    if(art.type==='test-table')assert.ok(hasChapterRole(chapter,'test'));
  }
  if(targetBodyChars!==15000)continue;
  signatures.add(outline.map(c=>c.title).join('/'));
  outline[0].structureId=style.id;
  const intro=synchronizePaperOrganization('1.4 论文结构安排\n\n全文只有九章。',outline[0],outline);
  assert.deepEqual(organizationCoverageIssues(intro,outline),[]);
  assert.equal(synchronizePaperOrganization(intro,outline[0],outline),intro);
  const state={structure:{school:'不应发送的学校名',assigned:style.id},factSheet:facts,materials,outline};
  const project={paper:state,title:'智能温控'};
  const result=buildChapterMessages({project,chapter:outline[1],outline,artifacts,completedDigest:''});
  assert.ok(!JSON.stringify(result).includes(state.structure.school));
  const data=JSON.parse(result.at(-1).content);
  assert.equal(data.writingFocus,writingFocus(state));
  focus.add(data.writingFocus);
  const template='第一章 绪论\n1.1 研究背景\n第二章 需求与选型';
  const planning=buildOutlinePlanMessages({facts,title:project.title,materials:{outlineReferenceText:template},structureFocus:style.guide});
  const request=JSON.parse(planning.at(-1).content);
  assert.equal(request.writingFocus,style.guide);
  assert.equal(request.userReferenceOutline,template.replace('第一','第1').replace('第二','第2'));
 }
}
assert.equal(signatures.size,1);
assert.equal(focus.size,3);
console.log('3 automatic writing styles, fixed six chapters, references, figures and prompt checks passed');
