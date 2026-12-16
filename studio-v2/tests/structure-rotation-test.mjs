import assert from 'node:assert/strict';
import {structures, structureFor, assignStructure, writingFocus} from '../paper-structures.js';
import {buildProjectOutline,buildArtifactPlan,buildChapterMessages,buildOutlinePlanMessages, deviceSelectionPlacementIssues} from '../prompts.js';
import {validateOutlineStructure,organizationCoverageIssues,synchronizePaperOrganization,hasChapterRole} from '../outline-policy.js';

const values=new Map();
globalThis.localStorage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
const paper=school=>({structure:{school,mode:'auto'}});
const ids=structures.map(s=>s.id);
const a=paper('甲校');
for(let i=0;i<5;i++)assert.equal(structureFor(a).id,ids[0]);
assert.equal(values.size,0);
assert.equal((await assignStructure(a)).id,ids[0]);
assert.equal((await assignStructure(structuredClone(a))).id,ids[0]);
assert.equal((await assignStructure(paper('乙校'))).id,ids[0]);
assert.equal((await assignStructure({structure:{mode:'signal',school:'甲校'}})).id,'signal');
for(let i=1;i<=ids.length;i++)assert.equal((await assignStructure(paper(' 甲 校 '))).id,ids[i%ids.length]);
assert.equal((await assignStructure(paper('乙校'))).id,ids[1]);
assert.equal((await assignStructure(paper(''))).id,ids[0]);
assert.equal((await assignStructure(paper(''))).id,ids[1]);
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
  assert.equal(outline.length,style.id==='integrated'?5:6);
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
assert.equal(signatures.size,5);
assert.equal(focus.size,5);
console.log('5 outline variants, 20 plans, rotation, reference and prompt checks passed');
