import assert from 'node:assert/strict';
import {draftSnapshot, validateProjectBackup} from '../storage.js';

const source={
  id:'source', title:'温湿度检测', schemaVersion:29,
  paper:{
    previousDraft:{title:'历史稿'},outlineHistory:[{title:'更早的目录'}],
    outline:[{id:'1',title:'绪论'},{id:'2',title:'总体设计'}],
    chapters:{'1':{content:'第一章原文',status:'complete'},'2':{content:'第二章原文',status:'complete'},'3':{content:'过期章节'}},
    factSheet:{devices:[{model:'DHT11'}]},
    generation:{status:'completed'},quality:{issues:[]},abstractCn:'摘要原文',
    materials:{codeText:'program',codeFiles:[{name:'main.c'}],sourceDocumentText:'document',
      schematicFiles:[{name:'original.pdf',text:'text',crops:[{name:'sensor'}]}]},
    layout:{name:'学校格式'},referenceRecords:[{title:'文献'}],
    artifacts:[{title:'接口电路图'}],
  }
};
validateProjectBackup(source);
validateProjectBackup({schemaVersion:1,materials:{devicesText:'DHT11'}});
assert.throws(()=>validateProjectBackup({format:'mcu-wps-1',library:[]}),/学校排版模板/);
for(const invalid of [null,[],{}, {title:'其他文件'}, {schemaVersion:29,paper:{chapters:[]}},
  {schemaVersion:29,paper:{materials:{},outline:[null]}}]){
  assert.throws(()=>validateProjectBackup(invalid),/备份内容无效/);
}
const before=draftSnapshot(source);
source.title='电机控制';
source.paper.chapters['1'].content='第一章新版';
source.paper.chapters['2'].status='stale';
source.paper.materials.schematicFiles[0].crops[0].name='other';
source.paper.layout.name='新格式';
source.paper.artifacts.length=0;
source.paper.referenceRecords[0].title='新文献';
assert.equal(before.title,'温湿度检测');
assert.deepEqual(Object.keys(before.paper.chapters),['1','2']);
assert.equal(before.paper.chapters['1'].content,'第一章原文');
assert.equal(before.paper.layout.name,'学校格式');
assert.equal(before.paper.artifacts[0].title,'接口电路图');
assert.equal(before.paper.referenceRecords[0].title,'文献');
assert.deepEqual(before.paper.materials,{schematicFiles:[{name:'original.pdf',crops:[{name:'sensor'}]}]});
assert(!before.paper.previousDraft && !before.paper.outlineHistory);
const partial=draftSnapshot(source,{omitStale:true});
assert.deepEqual(Object.keys(partial.paper.chapters),['1']);
assert.equal(partial.paper.abstractCn,undefined);
source.paper.chapters['1'].status='stale';
assert.equal(draftSnapshot(source,{omitStale:true}),null);
console.log(JSON.stringify({status:'passed',paidApiCalls:0}));
