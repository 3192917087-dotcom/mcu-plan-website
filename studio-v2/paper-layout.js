const markup = `<div id="paper-typeset" aria-label="雄鸡工作室论文排版">
  <svg width="0" height="0" aria-hidden="true" style="position:absolute">
    <defs>
      <symbol id="ml-book" viewBox="0 0 24 24"><path d="m2 8 10-5 10 5-10 5zM6 10v6c3 3 9 3 12 0v-6M22 8v8"/></symbol>
      <symbol id="ml-save" viewBox="0 0 24 24"><path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4zM9 9h6M12 6v6"/></symbol>
      <symbol id="ml-eye" viewBox="0 0 24 24"><path d="M2 12C7 3 17 3 22 12 17 21 7 21 2 12Z"/><circle cx="12" cy="12" r="3.25"/></symbol>
      <symbol id="ml-done" viewBox="0 0 24 24"><path d="m4 12 5 5L20 6"/></symbol>
      <symbol id="ml-undo" viewBox="0 0 24 24"><path d="M4 5v6h6M4 11a8.2 8.2 0 1 1 2 7"/></symbol>
      <symbol id="ml-fit" viewBox="0 0 24 24"><path d="M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5"/></symbol>
      <symbol id="ml-down" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></symbol>
      <symbol id="ml-more" viewBox="0 0 24 24"><path d="M5 12h.1M12 12h.1M19 12h.1" stroke-width="3.6"/></symbol>
      <symbol id="ml-pencil" viewBox="0 0 24 24"><path d="m4 16 12-12 4 4L8 20H4zM13 7l4 4M13 20h7"/></symbol>
      <symbol id="ml-monitor" viewBox="0 0 24 24"><rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></symbol>
    </defs>
  </svg>
    <div class="ml-tools">
      <div class="ml-school">
        <span class="ml-school-icon"><svg class="mi"><use href="#ml-book"/></svg></span>
        <div class="ml-school-title"><label for="ml-schools">学校模板</label><span id="ml-changed"></span></div>
        <div class="ml-pick"><select id="ml-schools" class="cursor-interaction"></select><svg class="mi"><use href="#ml-down"/></svg></div>
        <span id="ml-summary" class="ml-sch-desc"></span>
      </div>
      <div class="ml-actions">
        <button type="button" id="ml-manage" class="ml-action cursor-interaction" hidden aria-label="管理当前模板" title="管理当前模板"><svg class="mi"><use href="#ml-more"/></svg></button>
        <button type="button" id="ml-new" class="ml-action cursor-interaction"><svg class="mi"><use href="#ml-save"/></svg><span>保存为模板</span></button>
        <button aria-expanded="true" aria-controls="ml-editor" type="button" id="ml-apply" class="ml-action cursor-interaction"><svg class="mi"><use href="#ml-down"/></svg>收起设置</button>
      </div>
    </div>
    <div id="ml-dialog" hidden></div>
    <div class="ml-feedback">
      <div id="ml-status" role="status" aria-live="polite"></div>
      <button type="button" id="ml-undo-template" class="ml-link" hidden><svg class="mi"><use href="#ml-undo"/></svg>撤销切换</button>
    </div>
    <div id="ml-warning" class="ml-error" hidden></div>
    <div id="ml-editor">
    <div class="ml-work">
      <section id="ml-controls" class="ml-card" aria-label="手动排版设置">
        <div class="ml-nav" id="ml-nav" role="group" aria-label="排版类别"></div>
        <div class="ml-panel">
          <div id="ml-switch" role="group" aria-label="样式"></div>
          <div id="ml-edit"></div>
        </div>
        <div class="ml-footer"><span id="ml-format-name"></span><button class="ml-link cursor-interaction" type="button" id="ml-revert"><svg class="mi"><use href="#ml-undo"/></svg>还原本项</button></div>
      </section>
      <section class="ml-card ml-preview" aria-label="论文样张">
        <div class="ml-paper-head">
          <h2><svg class="mi"><use href="#ml-eye"/></svg>样张预览<span class="ml-heading-note">仅示意</span></h2>
          <span id="ml-scale">A4</span>
          <button type="button" class="ml-link cursor-interaction" id="ml-expand"><svg class="mi"><use href="#ml-fit"/></svg>放大</button>
        </div>
        <div class="ml-desk"><div id="ml-paper"></div></div>
      </section>
    </div>
    <div class="ml-bottom">
      <span id="ml-store"><svg class="mi"><use href="#ml-monitor"/></svg><span id="ml-loc">模板保存在本机浏览器</span></span>
      <button id="ml-reset" type="button" class="ml-link" hidden>还原整套模板</button>
      <button id="ml-backup" type="button" class="ml-link">备份模板</button>
      <button id="ml-restore" type="button" class="ml-link">恢复模板</button>
      <input id="ml-file" type="file" accept=".json,application/json" hidden>
    </div>
  </div>
</div>`;

const icon=key=>'<svg aria-hidden="true" class="mi"><use href="#ml-'+key+'"/></svg>';
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const clone=v=>JSON.parse(JSON.stringify(v));
const groups=[
  ['正文与标题',['body','h1','h2','h3','h4']],['摘要目录',['cn','cnt','cnk','en','ent','enk','toc','toc1','toc2','toc3','toc4']],
  ['图表文献',['fig','tab','cell','head','eq','ref','ack']],['页面设置',['margins','num','header','coverKind','coverTitle','coverEn']]
];
const labels={body:'正文',h1:'一级标题',h2:'二级标题',h3:'三级标题',cn:'中文摘要正文',cnt:'中文摘要标题',cnk:'中文关键词',en:'英文摘要正文',ent:'英文摘要标题',enk:'英文关键词',toc:'目录标题',toc1:'一级目录',toc2:'二级目录',toc3:'三级目录',fig:'图题',tab:'表题',cell:'表格正文',head:'表头',eq:'公式',ref:'参考文献',ack:'致谢正文',coverKind:'封面 · 论文类型',coverTitle:'封面 · 中文题目',coverEn:'封面 · 英文题目',margins:'页边距与装订',num:'编号与分页',header:'页眉页脚'};
Object.assign(labels,{h4:'四级标题',toc4:'四级目录'});
const defaults={};
const base={cn:'宋体',latin:'Times New Roman',pt:12,bold:false,italic:false,align:'justify',line:'multi',multiple:1.5,exact:20,indent:2,before:0,after:0,spaceUnit:'pt',
  tracking:0,scale:100,position:0,leftChars:0,rightChars:0,hang:false,keepNext:false,keepLines:false,widow:true,breakBefore:false};
for(const name of Object.keys(labels))defaults[name]={...base};
const heading=(pt,align,before,after)=>({...base,cn:'黑体',pt,bold:true,align,indent:0,before,after,keepNext:true});
Object.assign(defaults,{
  h1:heading(16,'center',0,12),h2:heading(14,'left',12,6),h3:heading(12,'left',6,3),h4:heading(12,'left',3,3),
  cnt:heading(16,'center',0,12),ent:heading(16,'center',0,12),toc:heading(16,'center',0,12),
  toc1:{...base,align:'left',bold:true,indent:0},toc2:{...base,align:'left',indent:1},toc3:{...base,align:'left',indent:2},toc4:{...base,align:'left',indent:3},
  cnk:{...base,indent:0,align:'left',before:12,labelFont:'inherit',labelBold:true},
  enk:{...base,indent:0,align:'left',before:12,labelFont:'inherit',labelBold:true},
  fig:{...base,pt:10.5,indent:0,align:'center',multiple:1.25,before:6,after:6,keepLines:true},
  tab:{...base,pt:10.5,indent:0,align:'center',multiple:1.25,before:6,after:6,keepLines:true,keepNext:true},
  cell:{...base,pt:10.5,indent:0,align:'left',multiple:1.25},head:{...base,pt:10.5,indent:0,align:'center',bold:true,multiple:1.25},
  eq:{...base,indent:0,align:'center',before:6,after:6,rightNumber:false},ref:{...base,indent:2,hang:true},
  coverKind:heading(18,'center',0,36),coverTitle:{...heading(22,'center',0,0),multiple:2},coverEn:heading(14,'center',18,0),
  margins:{top:2.5,bottom:2.5,left:3,right:2.5,bind:0,mirror:false,landscape:'',grid:false,gridPitch:20},
  num:{chapter:'第3章',label:'3-1',part:'new',levels:'3',englishTitle:'show',titleGap:'source',headingGap:'source',figureList:false,tableList:false},
  header:{text:'',headPt:9,footerPt:9,headAlign:'center',rule:true,front:'roman',pages:'arabic',side:'center',distance:1.75,top:1.5,scope:'all',font:'宋体',rightTitle:false,hideTocNumber:false,
    evenOdd:false,evenText:'',evenAlign:'center',evenSide:'center',hideFirst:false,chapterTitle:false}
});
const sizes={42:'初号',36:'小初',26:'一号',24:'小一',22:'二号',18:'小二',16:'三号',15:'小三',14:'四号',12:'小四',11:'11 磅',13:'13 磅','10.5':'五号',9:'小五','7.5':'六号','6.5':'小六','5.5':'七号',5:'八号'};
const cnFonts=['宋体','黑体','楷体','仿宋','微软雅黑','等线','方正小标宋简体'];
const latins=['Times New Roman','Arial','Calibri','Cambria','Consolas','Georgia'];
const headerFonts=['宋体','黑体','楷体','仿宋'];
const keywordFonts=['inherit','黑体','宋体'];
const tocEntry=id=>/^toc[1-4]$/.test(id);
const sizeText=pt=>sizes[pt]||pt+' 磅';
const lineHeight=spec=>spec.line==='exact'?spec.exact:spec.line==='atLeast'?Math.max(spec.exact,spec.pt*1.15):spec.pt*spec.multiple;
const gapInPoints=(spec,key)=>spec[key]*(spec.spaceUnit==='line'?lineHeight(spec):1);
const alignments={left:'左对齐',center:'居中',right:'右对齐',justify:'两端对齐'};
const families={'宋体':'SimSun, "Songti SC", serif','黑体':'SimHei, "Microsoft YaHei", sans-serif','楷体':'KaiTi, STKaiti, Kai, serif','仿宋':'FangSong, STFangsong, serif','微软雅黑':'"Microsoft YaHei", "PingFang SC", sans-serif','等线':'DengXian, sans-serif','方正小标宋简体':'"方正小标宋简体", SimSun, serif'};

// School profiles are independent from saved paper settings. Only explicit
// template actions touch the library; changing a paper edits its own snapshot.
const libraryKey='mcu-studio.paper-layout.profiles.v1';
// Keep the historical defaults for imported school deltas. Compact only the
// built-in profile, so older backups and fully formatted projects round-trip.
const baseTemplate={id:'base',name:'本科论文通用格式',diff:{
  toc1:{multiple:1.35},toc2:{multiple:1.35},toc3:{multiple:1.35},toc4:{multiple:1.35},
  en:{multiple:1.25},enk:{multiple:1.25},ref:{keepLines:true},
}};
const own=(obj,k)=>Object.prototype.hasOwnProperty.call(obj,k);
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const cleanName=v=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').trim().replace(/\s+/g,' ').slice(0,40):'';
const validId=id=>typeof id==='string'&&/^u[a-z0-9]{1,42}$/.test(id);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function validSetting(id,k,v){
  if(typeof v!==typeof defaults[id][k])return false;
  if(typeof v==='boolean')return true;
  if(typeof v==='number'){
    if(['pt','headPt','footerPt'].includes(k))return Number.isInteger(v*2)&&v>=5&&v<=72;
    const range={multiple:[.5,5],exact:[1,144],indent:[0,8],before:[0,72],after:[0,72],
      leftChars:[0,12],rightChars:[0,12],tracking:[-5,20],scale:[10,300],position:[-12,12],gridPitch:[8,60],
      top:id==='header'?[.5,4]:[1,6],bottom:[1,6],left:[1,5],right:[1,5],bind:[0,2],distance:[.5,4]}[k];
    return !!range&&Number.isFinite(v)&&v>=range[0]&&v<=range[1];
  }
  if(k==='text'||k==='evenText')return v.length<=50&&!/[\u0000-\u001f\u007f]/.test(v);
  if(k==='landscape')return v.length<=80&&/^[\d ,，、.．]*$/.test(v);
  if(k==='cn'||k==='latin'||k==='font')return v.length<=60&&/^[\p{L}\p{N}][\p{L}\p{N} ._()（）-]*$/u.test(v);
  const choices={cn:cnFonts,latin:latins,align:Object.keys(alignments),line:['multi','exact','atLeast'],
    spaceUnit:['pt','line'],font:headerFonts,scope:['all','body'],englishTitle:['show','hide'],labelFont:keywordFonts,
    chapter:['第3章','第三章','3','3.'],part:['new','flow'],titleGap:['source','full','half'],headingGap:['source','full','half'],levels:['1','2','3','4'],
    evenAlign:['left','center','right'],evenSide:['left','center','right'],
    label:['3-1','3.1',' 3-1',' 3.1','3–1',' 3–1','1',' 1'],front:['hide','arabic','roman','upper'],
    pages:['hide','arabic','roman','upper'],side:['left','center','right'],headAlign:['left','center','right']};
  return !!choices[k]?.includes(v);
}

// Accept full snapshots or sparse diffs. Backups are rejected as a whole if
// malformed; old project data instead falls back field-by-field to defaults.
function cleanDiff(patch,strict=false){
  const fail=()=>{if(strict)throw new Error('模板数据或格式不受支持')};
  const out={};
  if(!record(patch)){fail();return out}
  if(strict&&Object.keys(patch).some(k=>!own(defaults,k)))fail();
  for(const [id,spec] of Object.entries(defaults)){
    if(!own(patch,id))continue;
    if(!record(patch[id])){fail();continue}
    if(strict&&Object.keys(patch[id]).some(k=>!own(spec,k)))fail();
    for(const k of Object.keys(spec)){
      if(!own(patch[id],k))continue;
      const v=patch[id][k];
      if(!validSetting(id,k,v)||((k==='before'||k==='after')&&patch[id].spaceUnit==='line'&&v>12)){fail();continue}
      if(v!==spec[k])(out[id]??={})[k]=v;
    }
  }
  return out;
}
const expand=diff=>Object.fromEntries(Object.keys(defaults).map(id=>[id,{...defaults[id],...diff[id]}]));
export function resolvePaperLayout(value){
  const style=value?.styles??value?.diff??value;
  return expand(!record(style)||!Object.keys(style).length&&!validId(value?.id)?baseTemplate.diff:cleanDiff(style));
}
function parseLibrary(data,restore=false){
  if(!record(data)||data.format!=='mcu-wps-1'||!Array.isArray(data.library))throw new Error('模板备份格式错误');
  const ids=new Set();
  return data.library.map(t=>{
    const name=cleanName(t?.name);
    if(!name||name!==t.name||(!restore&&(!validId(t.id)||ids.has(t.id))))throw new Error('模板标识无效');
    ids.add(t.id);
    return {id:t.id,name,diff:cleanDiff(t.diff,true)};
  });
}

export function mountPaperLayout(host,onChange){
  host.innerHTML=markup;
  const root=host.querySelector('#paper-typeset');
  const el=key=>root.querySelector('#ml-'+key);
  const locate=k=>groups.findIndex(g=>g[1].includes(k));
  let projectId=null,selected='base',selectedName=baseTemplate.name;
  let library=[],section='body',draft=expand(baseTemplate.diff),dialog=null,editing=true;
  let previousLayout=null;
  let renderingControls=false;
  let cache='',pendingLibrary=false,blocked=false;
  const list=()=>[baseTemplate,...library];
  const lookup=id=>list().find(t=>t.id===id);
  const current=()=>lookup(selected)||{id:selected,name:selectedName,diff:{}};
  const changed=()=>!equal(cleanDiff(draft),current().diff);
  const say=(message,error=false)=>{
    el('status').toggleAttribute('data-error',error);
    el('status').textContent=message;
  };
  function loadTemplates(){
    try{
      const raw=localStorage.getItem(libraryKey);
      library=raw?parseLibrary(JSON.parse(raw)):[];
      cache=raw;
      blocked=false;
    }catch{
      blocked=true;
      cache=null;
    }
    locationStatus();
  }
  function locationStatus(){
    el('loc').toggleAttribute('data-error',blocked||pendingLibrary);
    el('loc').textContent=blocked||pendingLibrary?'模板仅保留在当前页面，请及时备份':'模板保存在当前浏览器';
  }
  function saveTemplates(){
    pendingLibrary=true;
    try{
      if(blocked||localStorage.getItem(libraryKey)!==cache)throw new Error();
      const payload=JSON.stringify({format:'mcu-wps-1',library});
      localStorage.setItem(libraryKey,payload);
      cache=payload;
      pendingLibrary=false;
      locationStatus();
      return true;
    }catch{
      locationStatus();
      say('浏览器无法保存模板或模板库已变更。请先备份模板，刷新后恢复。',true);
      return false;
    }
  }
  function newId(){
    return 'u'+Date.now().toString(36)+Math.random().toString(36).slice(2,12);
  }
  function persist(){
    if(projectId===null||projectId===undefined)return;
    const value={version:1,id:selected,name:selectedName,adjusted:changed(),styles:clone(draft)};
    onChange(value,projectId);
  }
  function selectTemplates(){
    const box=el('schools'),active=lookup(selected);
    box.replaceChildren();
    if(!active)box.add(new Option(selectedName+'（本篇保留）',selected));
    box.add(new Option(baseTemplate.name,baseTemplate.id));
    if(library.length){
      const group=document.createElement('optgroup');
      group.label='我的学校模板';
      for(const item of library)group.append(new Option(item.name,item.id));
      box.append(group);
    }
    box.value=selected;
    box.title=current().name;
    el('manage').hidden=!active||selected==='base';
    el('new').querySelector('span').textContent=el('manage').hidden?'保存为模板':'另存为模板';
  }
  function summary(){
    const body=draft.body;
    const line=body.line==='multi'?body.multiple+' 倍行距':(body.line==='atLeast'?'最小值 ':'固定 ')+body.exact+' 磅';
    el('summary').textContent=body.cn+' '+sizeText(body.pt)+' · '+line+' · '+draft.num.levels+' 级目录';
    const dirty=changed();
    el('changed').textContent=lookup(selected)&&dirty?'本篇已调整':'';
    el('reset').hidden=!dirty||!lookup(selected);
    const h=draft.header,m=draft.margins;
    const crowded=((h.text||h.rightTitle||h.chapterTitle||(h.evenOdd&&h.evenText))&&h.top+h.headPt*.05>m.top)||((h.pages!=='hide'||h.front!=='hide')&&h.distance+h.footerPt*.04>m.bottom);
    el('warning').textContent=crowded?'页眉或页脚接近正文。若按学校尺寸设置，可保留并在 WPS 中核对分页。':'';
    el('warning').hidden=!crowded;
  }
  function editMode(on){
    editing=on;
    el('editor').hidden=!on;
    el('apply').innerHTML=icon('down')+(on?'收起设置':'展开设置');
    el('apply').setAttribute('aria-expanded',String(on));
    if(!on)enlarge(false);
    closePanel();controls();
  }
  function setProject(id,value){
    const next=resolvePaperLayout(value);
    const nextId=validId(value?.id)?value.id:'base';
    if(projectId===id&&selected===nextId&&equal(next,draft))return;
    const switching=id!==projectId;
    clearUndo();
    projectId=id;
    if(!pendingLibrary)loadTemplates();
    draft=next;selected=nextId;selectedName=lookup(selected)?.name||cleanName(value?.name)||'当前论文格式';
    if(switching)section='body';
    selectTemplates();editMode(switching||editing);say('');
  }
  function clearUndo(){
    previousLayout=null;
    el('undo-template').hidden=true;
  }
  function undoTemplate(){
    if(!previousLayout||previousLayout.projectId!==projectId)return clearUndo();
    ({selected,selectedName,draft}=previousLayout);
    selectedName=lookup(selected)?.name||selectedName;
    clearUndo();
    closePanel();selectTemplates();controls();persist();
    say('已恢复切换前的排版。');el('schools').focus();
  }
  function choose(id){
    const item=lookup(id);
    if(!item)return;
    // Keep one project-local snapshot. A saved or newly edited format
    // starts a fresh action and must never be overwritten by stale undo.
    previousLayout={projectId,selected,selectedName,draft:clone(draft)};
    const undo=el('undo-template');
    undo.hidden=false;
    undo.lastChild.textContent=selected===id?'撤销还原':'撤销切换';
    selected=id;selectedName=item.name;draft=expand(item.diff);
    closePanel();selectTemplates();controls();persist();
    say('本篇已应用「'+item.name+'」。');
  }

  const opt=(items,val)=>items.map(item=>{
    const [value,label]=Array.isArray(item)?item:[item,item];
    return '<option value="'+esc(value)+'"'+(String(value)===String(val)?' selected':'')+'>'+esc(label)+'</option>';
  }).join('');
  function field(caption,inside,full=false){
    return '<label class="ml-field'+(full?' ml-wide':'')+'"><span>'+caption+'</span>'+inside+'</label>';
  }
  function pick(k,items,label){
    const pair=k==='headAlign'&&draft.header.rightTitle;
    return '<div class="ml-box"><select aria-label="'+label+'" data-prop="'+k+'" class="cursor-interaction"'+(pair?' disabled':'')+'>'+opt(items,pair?'left':draft[section][k])+'</select>'+icon('down')+'</div>';
  }
  const choice=(k,caption,items,full=false)=>field(caption,pick(k,items,caption),full);
  const number=(k,label,unit,max=48,min=0,step=.5)=>field(label,'<div class="ml-box"><input type="number" aria-label="'+label+'" inputmode="decimal" data-prop="'+k+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+draft[section][k]+'"><span class="ml-unit">'+unit+'</span></div>');
  const sizeAdjust=(k,label)=>number(k,label,'磅',72,5).replace('data-prop=','data-adjust=');
  const fontAdjust=(k,label)=>field(label,'<div class="ml-box"><input type="text" maxlength="60" data-adjust="'+k+'" value="'+esc(draft[section][k])+'"></div>');
  const withCurrent=(k,options)=>options.some(item=>(Array.isArray(item)?item[0]:item)===draft[section][k])?options:
    [[draft[section][k],typeof draft[section][k]==='number'?sizeText(draft[section][k]):draft[section][k]],...options];
  const group=(title,inputs)=>'<h3>'+title+'</h3><div class="ml-grid">'+inputs+'</div>';
  const btn=(label,attrs,cl='')=>'<button type="button" class="cursor-interaction '+cl+'" '+attrs+'>'+label+'</button>';
  const token=(k,label,content,value)=>btn(content,'data-prop="'+k+'" data-id="'+value+'" aria-label="'+label+'" title="'+label+'" aria-pressed="'+(draft[section][k]===value)+'"','ml-token');
  const toggle=(k,label,wide=false)=>{
    const enabled=draft[section][k];
    return btn((enabled?'✓ ':'')+label,'data-prop="'+k+'" data-id="true" aria-label="'+label+'" aria-pressed="'+enabled+'"','ml-action ml-toggle'+(wide?' ml-wide':''));
  };
  const seg=(items)=>items.map(t=>btn(labels[t],'data-key="'+t+'" aria-pressed="'+(t===section)+'"')).join('');
  function controls(){
    const g=locate(section),active=draft[section],keys=groups[g][1];
    const expanded=el('edit').querySelector('details[open]')?' open':'';
    const advanced=(title,html)=>'<details class="ml-advanced"'+expanded+'><summary>'+title+'</summary>'+html+'</details>';
    el('nav').innerHTML=groups.map(([label,sections],i)=>btn(label,'data-key="'+(g===i?section:sections[0])+'" aria-pressed="'+(i===g)+'"')).join('');
    el('switch').innerHTML=g===0?'<div class="ml-seg">'+seg(keys)+'</div>':
      '<div class="ml-box"><select class="cursor-interaction" id="ml-style" aria-label="当前样式">'+opt(keys.map(k=>[k,labels[k]]),section)+'</select>'+icon('down')+'</div>';
    let form='';
    if(section==='margins'){
      form=group('A4 纸张 · 210 × 297 mm',number('top','上边距','cm',6,1,.1)+number('bottom','下边距','cm',6,1,.1)
        +number('left',active.mirror?'内侧边距':'左边距','cm',5,1,.1)+number('right',active.mirror?'外侧边距':'右边距','cm',5,1,.1))
        +group('装订',number('bind',active.mirror?'内侧装订线':'左侧装订线','cm',2,0,.1)+toggle('mirror','双面镜像页边距'));
      if(active.mirror)form+='<p class="ml-tip">样张展示偶数页。内侧及装订线在偶数页靠右，奇数页靠左。</p>';
      form+=group('分节与网格',field('横向排版的章节编号','<div class="ml-box"><input type="text" maxlength="80" data-prop="landscape" placeholder="例如 3.2、5，留空则全部纵向" value="'+esc(active.landscape)+'"></div>',true)
        +toggle('grid','启用行网格')+(active.grid?number('gridPitch','行网格跨度','磅',60,8):''));
      form+='<p class="ml-tip">按编号匹配整章或小节，切换方向时另起一页，页码连续。样张保留纵向，分页与网格请在 WPS 核对。</p>';
    }else if(section==='header'){
      const places=[['left','左侧'],['center','居中'],['right','右侧']];
      const fontSizes=[7.5,9,10.5,11,12,14,16].map(n=>[n,sizes[n]]);
      form=group('页眉',field(active.rightTitle?'页眉左侧文字':'页眉文字','<div class="ml-box"><input type="text" maxlength="50" placeholder="'+(active.rightTitle?'左侧可留空':'留空不显示页眉')+'" data-prop="text" value="'+esc(active.text)+'"></div>',true)
        +toggle('rightTitle','页眉右侧显示论文题目',true)
        +choice('scope','页眉显示范围',[['all','摘要起显示'],['body','正文起显示']])+choice('headAlign','页眉对齐',places)
        +choice('font','页眉字体',withCurrent('font',headerFonts))+choice('headPt','页眉字号',withCurrent('headPt',fontSizes))
        +number('top','页眉距顶端','cm',4,.5,.05)
        +toggle('rule','页眉下划线'));
      const pages=[['roman','i, ii, iii'],['upper','I, II, III'],['arabic','1, 2, 3'],['hide','不显示']];
      form+=group('页码',choice('front',active.hideTocNumber?'摘要页码':'摘要与目录',pages)+choice('pages','正文页码',pages)+choice('side','页码位置',places)+choice('footerPt','页码字号',withCurrent('footerPt',fontSizes))+number('distance','页脚距底端','cm',4,.5,.05)+toggle('hideTocNumber','目录不显示页码'));
      form+=group('首页与奇偶页',toggle('hideFirst','正文首页隐藏页眉')+toggle('evenOdd','奇偶页不同')
        +toggle('chapterTitle','正文页眉显示当前章标题',true)
        +(active.evenOdd?field('偶数页页眉文字','<div class="ml-box"><input type="text" maxlength="50" data-prop="evenText" placeholder="留空沿用奇数页内容" value="'+esc(active.evenText)+'"></div>',true)
          +choice('evenAlign','偶数页眉对齐',places)+choice('evenSide','偶数页码位置',places):''));
      if(active.chapterTitle)form+='<p class="ml-tip">动态章标题替代正文页眉文字和右侧题目。摘要及目录仍按上方设置显示。</p>';
      if(active.evenOdd)form+='<p class="ml-tip">样张显示偶数页。指定偶数页文字后，该页仅显示指定文字。双面排版时 WPS 可能补空白页，让重新编号的章节从奇数页开始。</p>';
      form+=advanced('自定义页眉字体与字号',group('本机字体与字号',fontAdjust('font','页眉字体全名')+sizeAdjust('headPt','自定页眉字号')+sizeAdjust('footerPt','自定页码字号')));
    }else if(section==='num'){
      const gaps=[['source','沿用原稿'],['full','一个汉字'],['half','半角空格']];
      form=group('章节编号',choice('chapter','章标题格式',['第3章','第三章','3','3.'])+choice('label','图表编号',['3-1','3.1',' 3-1',' 3.1','3–1',' 3–1','1',' 1'].map(v=>[v,'图'+v+(v.trim()==='1'?' · 全文':' · 分章')]))+choice('part','新章节起始位置',[['new','另起一页'],['flow','接上文']])+choice('levels','目录显示级别',[['1','一级目录'],['2','二级目录'],['3','三级目录'],['4','四级目录']])+choice('titleGap','图表编号与题名间距',gaps)+choice('headingGap','小节编号与标题间距',gaps));
      form+=group('自动目录',toggle('figureList','生成插图目录')+toggle('tableList','生成表格目录'));
      form+='<p class="ml-tip">分章编号在每章重新从 1 开始。全文编号跨章连续，图片和表格分别计数。在 WPS 中插入题注后，请更新域和全部目录。</p>';
      if(active.figureList||active.tableList)form+='<p class="ml-tip">已有题注时自动建立对应目录。首次打开请在 WPS 中更新域，计算实际页码。</p>';
      form+=group('英文摘要',choice('englishTitle','英文摘要上方的论文题目',[['show','显示英文题目'],['hide','省略英文题目']],true));
    }else{
      const sizeOptions=Object.keys(sizes).sort((a,b)=>b-a).map(n=>[+n,sizes[n].includes('磅')?sizes[n]:sizes[n]+' · '+n+' 磅']);
      const typeButtons='<div class="ml-field"><span>字形</span><div class="ml-tokens">'+token('bold','加粗','<b style="font:700 17px Georgia">B</b>',true)+token('italic','斜体','<em style="font:italic 17px Georgia">I</em>',true)+'</div></div>';
      const alignButtons=Object.keys(alignments).map(a=>{
        const start={left:3,center:6,right:9,justify:3}[a],end=a==='justify'?21:start+12;
        return token('align',alignments[a],'<svg class="mi" viewBox="0 0 24 24"><path d="M3 4h18M'+start+' 9H'+end+'M3 14h18M'+start+' 19H'+end+'"/></svg>',a);
      }).join('');
      const lines=[['multi','倍数行距'],['exact','固定值'],['atLeast','最小值']];
      form=group('字体',choice('cn','中文字体',withCurrent('cn',cnFonts))+choice('latin','英文与数字',withCurrent('latin',latins))+choice('pt','字号',withCurrent('pt',sizeOptions))+typeButtons);
      if(section==='cnk'||section==='enk'){
        const name=section==='cnk'?'关键词':'Keywords';
        form+=group('“'+name+'”标签',choice('labelFont','标签字体',keywordFonts.map(f=>f==='inherit'?[f,'跟随本段']:f))
          +'<div class="ml-field"><span>标签字形</span>'+token('labelBold','标签加粗','<b>B</b> 加粗',true)+'</div>');
      }
      const byLine=active.spaceUnit==='line';
      const spacing=(key,label)=>byLine?number(key,label,'行',12,0,.25):number(key,label,'磅',72);
      form+=group('段落','<div class="ml-field"><span>对齐方式</span><div class="ml-tokens">'+alignButtons+'</div></div>'
        +number('indent',active.hang?'悬挂缩进':tocEntry(section)?'左侧缩进':'首行缩进','字符',8)+choice('line','行距',lines)
        +(active.line==='multi'?number('multiple','行距倍数','倍',5,.5,.05):number('exact',active.line==='exact'?'固定行距':'最小行距','磅',144,1)));
      form+='<div class="ml-spacing">'+choice('spaceUnit','间距单位',[['pt','磅'],['line','行']])+spacing('before','段前')+spacing('after','段后')+'</div>';
      if(section==='eq')form+=group('公式编号',toggle('rightNumber','公式居中，已有编号靠右',true));
      form+=advanced('自定字号、字距与分页',
        group('字体细节',sizeAdjust('pt','自定义字号')+number('tracking','字距增减','磅',20,-5,.1)
          +number('scale','字符缩放','%',300,10,1)+number('position','位置升降','磅',12,-12)
          +fontAdjust('cn','中文字体全名')+fontAdjust('latin','英文字体全名'))
        +'<p class="ml-tip">字号以 0.5 磅为单位。字体须在本机安装。负数表示紧缩或降低，缩放和分页请以 WPS 为准。</p>'
        +group('缩进',(!tocEntry(section)?number('leftChars','左侧缩进','字符',12):'')+number('rightChars','右侧缩进','字符',12)
          +(!tocEntry(section)?toggle('hang','改用悬挂缩进',true):''))
        +group('换行与分页',toggle('keepNext','与下段同页')+toggle('keepLines','段中不分页')+toggle('widow','孤行控制')+toggle('breakBefore','段前分页')));
    }
    // Removing a focused number input can dispatch change before it is
    // detached. Do not write its old value into a new style or unit.
    renderingControls=true;
    try{el('edit').innerHTML=form}finally{renderingControls=false}
    sync();
  }
  function sync(){
    const s=draft[section];

    const old=expand(current().diff);
    el('revert').disabled=equal(old[section],s);
    el('format-name').textContent=s.pt?labels[section]+' · '+s.cn+' '+sizeText(s.pt):'A4 · '+(draft.margins.landscape.trim()?'分节横排':'纵向');
    summary();
    if(editing)paper();
  }
  function block(id,html,focus=true){
    const s=draft[id];
    const node=document.createElement('button');
    node.type='button';node.dataset.style=id;node.className='cursor-interaction'+(section===id&&focus?' ml-current':'');
    node.setAttribute('aria-label','编辑'+labels[id]);node.innerHTML=html;
    const indent=s.indent+'em';
    Object.assign(node.style,{fontFamily:'"'+s.latin+'", '+(own(families,s.cn)?families[s.cn]:'"'+s.cn+'", serif'),fontSize:(s.pt/12)+'em',fontWeight:s.bold?'700':'400',fontStyle:s.italic?'italic':'normal',textAlign:s.align,
      textIndent:tocEntry(id)?'0':s.hang?'-'+indent:indent,paddingLeft:(s.leftChars+(s.hang||tocEntry(id)?s.indent:0))+'em',paddingRight:s.rightChars+'em',
      letterSpacing:s.tracking/s.pt+'em',top:-s.position/s.pt+'em',
      lineHeight:lineHeight(s)/s.pt,marginTop:(gapInPoints(s,'before')/s.pt)+'em',marginBottom:(gapInPoints(s,'after')/s.pt)+'em'});
    return node.outerHTML;
  }
  function keywordBlock(id,values){
    const s=draft[id],label=id==='cnk'?'关键词：':'Keywords: ';
    const font=s.labelFont==='inherit'?'inherit':families[s.labelFont];
    const tag='<span style="font-family:'+esc(font)+';font-weight:'+(s.labelBold?'700':'400')+'">'+label+'</span>';
    return block(id,tag+values);
  }
  function paper(){
    const g=locate(section),m=draft.margins,h=draft.header,n=draft.num;
    const chapter=n.chapter+'　系统硬件设计';
    const headingGap=n.headingGap==='half'?' ':'　';
    const page=g===1?h.front:h.pages;
    const no=h.hideTocNumber&&section.startsWith('toc')?'':({hide:'',upper:g===1?'II':'XII',roman:g===1?'ii':'xii',arabic:g===1?'2':'12'}[page]||'');
    const figure='<svg aria-label="温室监测系统的信号传输框图" viewBox="0 0 310 61" width="100%" style="display:block;margin:13px auto 4px" xmlns="http://www.w3.org/2000/svg"><g fill="none" stroke="#000" stroke-width="1.1"><rect x="1" y="13" width="72" height="40"/><rect x="103" y="13" width="104" height="40"/><rect x="237" y="13" width="72" height="40"/><path d="M73 33h29m-5-4 5 4-5 4m110-4h29m-5-4 5 4-5 4"/></g><g text-anchor="middle" style="font:12px SimSun,serif" fill="#000"><text x="37" y="30">温湿度</text><text x="37" y="44">采集模块</text><text x="155" y="30">STM32F103</text><text x="155" y="44">主控模块</text><text x="273" y="30">OLED</text><text x="273" y="44">显示模块</text></g></svg>';
    const frame=figure+block('fig','图'+n.label+(n.titleGap==='half'?' ':'　')+'温湿度采集与显示框图');
    const first='温室环境监测系统采用 STM32F103 作为主控芯片。温湿度传感器通过单总线传输采样数据，主控完成校验后，将温度和相对湿度显示在 OLED 屏幕上。';
    const sample=block('h1',chapter)+block('h2','3.1'+headingGap+'温湿度采集电路')+block('body',first)+block('h3','3.1.1'+headingGap+'传感器接口设计')+
      block('body','传感器的数据端通过上拉电阻与电源相连，空闲时总线保持高电平。信号传输过程如图'+n.label+' 所示。',false)+frame;
    let content=section==='h4'?block('h2','3.1'+headingGap+'温湿度采集电路')+block('h3','3.1.1'+headingGap+'传感器接口设计')
      +block('h4','3.1.1.1'+headingGap+'数据线连接')+block('body',first)+frame:sample;
    const cover=section.startsWith('cover');
    const englishTitle='Design of a Greenhouse Monitoring System Based on STM32';
    const chineseTitle='基于 STM32 的温室环境监测系统设计';
    if(cover)content='<div style="margin:auto 0">'+block('coverKind','本科毕业设计（论文）')+block('coverTitle',chineseTitle)+block('coverEn',englishTitle)+'</div>';
    else if(g===1){
      if(section.startsWith('toc')){
        const row=(id,text,no)=>block(id,'<span style="display:flex;align-items:baseline;gap:.4em;"><span>'+text+'</span><span style="flex:1;border-bottom:1px dotted"></span><span>'+no+'</span></span>');
        content=block('toc','目&nbsp; 录')+row('toc1',n.chapter.replace('3','1').replace('三','一')+'　绪论',1);
        if(+n.levels>=2)content+=row('toc2','1.1'+headingGap+'课题背景与意义',1)+row('toc2','1.2'+headingGap+'国内外研究现状',2);
        content+=row('toc1',n.chapter.replace('3','2').replace('三','二')+'　系统总体设计',6)+row('toc1',chapter,12);
        if(+n.levels>=2)content+=row('toc2','3.1'+headingGap+'温湿度采集电路',12);
        if(+n.levels>=3)content+=row('toc3','3.1.1'+headingGap+'传感器接口设计',12)+row('toc3','3.1.2'+headingGap+'采样时序',13);
        if(+n.levels>=4)content+=row('toc4','3.1.2.1'+headingGap+'起始信号',13);
        if(+section.slice(-1)>+n.levels)content+='<div style="margin-top:2em;text-align:center">当前目录只显示 '+n.levels+' 级</div>';
      }else if(section.startsWith('en')){
        content=(n.englishTitle==='show'?'<div class="ml-english-title">'+englishTitle+'</div>':'')
          +block('ent','Abstract')+block('en','The greenhouse monitoring system uses an STM32 microcontroller to collect temperature and relative humidity readings from a digital sensor. The controller checks each reading before updating the display. Operators can set upper and lower limits using the buttons on the front panel.')+keywordBlock('enk','STM32; Greenhouse monitoring; Temperature; Humidity');
      }else content=block('cnt','摘&nbsp; 要')+block('cn',first+'工作人员可通过按键设置温度和湿度的上下限。当测量值超出设置范围时，系统通过声光提示提醒工作人员查看当前环境参数。')+keywordBlock('cnk','温室监测；单片机；温湿度采集');
    }else if(g===2){
      const cells=(id,items)=>block(id,'<span style="display:grid;grid-template-columns:1.25fr 1fr 1fr;padding:0.25em 0">'+items.map(x=>'<span>'+x+'</span>').join('')+'</span>');
      const table=block('tab','表'+n.label+(n.titleGap==='half'?' ':'　')+'模块接口分配')+'<div style="border-block:1.6px solid currentColor">'+cells('head',['功能模块','接口','主控引脚'])+'<div style="border-top:1px solid">'+cells('cell',['温湿度采集','DATA','PA1'])+cells('cell',['显示时钟','SCL','PB6'])+cells('cell',['显示数据','SDA','PB7'])+'</div></div>';
      if(section==='ref')content=block('h1','参考文献')+block('ref','[1] STMicroelectronics. STM32F103x8, STM32F103xB datasheet [Z]. DS5319, Rev 20, 2025.');
      else if(section==='ack')content=block('h1','致　谢')+block('ack','感谢指导老师在电路设计和论文修改过程中给予的指导。每次讨论采样时序和接口分配，都让我对软硬件之间的配合有了更具体的认识。');
      else if(section==='eq'){
        const formula='T̅ = (T₁ + T₂ + … + Tₙ) / n';
        const sampleEq=draft.eq.rightNumber?'<span class="ml-numbered-eq"><span>'+formula+'</span><span>（3-1）</span></span>':formula+'　（3-1）';
        content=block('h2','3.2'+headingGap+'采样数据处理')+block('body','为减小读数的短时波动，主控对连续采集的有效温度值取算术平均值。')+block('eq',sampleEq)+block('body','式中，n 为有效采样次数，Tₙ 为第 n 次测得的温度。');
      }
      else content=block('h2','3.1'+headingGap+'温湿度采集电路')+frame+'<div style="height:1.4em"></div>'+table;
    }else if(section==='num'&&n.part==='flow')content='<div style="margin-bottom:1em">以上为系统总体设计与模块选型。</div>'+content;
    // One centimetre occupies 1/21 of the A4 sheet width. Reserve room when
    // a large header or footer would otherwise collide with the example.
    const cm=v=>(v*100/21)+'cqw';
    const mirror=m.mirror&&!cover,inside=m.left+m.bind;
    const sides='--ot:'+cm(m.top)+';--ob:'+cm(m.bottom)+';--ol:'+cm(mirror?m.right:inside)+';--or:'+cm(mirror?inside:m.right)+';';
    const even=h.evenOdd&&h.evenText.trim();
    const dynamic=h.chapterTitle&&g!==1;
    const primary=even||(dynamic?chapter:h.text.trim());
    const pair=!even&&!dynamic&&h.rightTitle;
    const showHeader=!cover&&(primary||pair)&&(h.scope==='all'||g!==1);
    const headText=pair?'<span>'+esc(primary)+'</span><span>'+chineseTitle+'</span>':esc(primary);
    const headerFamily=own(families,h.font)?families[h.font]:'"'+h.font+'", serif';
    const head=showHeader?'<div class="ml-sheet-top'+(pair?' ml-sheet-pair':'')+'" style="font-family:&quot;Times New Roman&quot;,'+esc(headerFamily)+';font-size:'+(h.headPt/12)+'em;text-align:'+(pair?'left':h.evenOdd?h.evenAlign:h.headAlign)+';border-bottom-width:'+(h.rule?1:0)+'px;margin-top:'+cm(h.top-m.top)+';margin-bottom:max(.35em,calc('+cm(m.top-h.top)+' - 1.6em - '+(h.rule?1:0)+'px))">'+headText+'</div>':'';
    const foot=!cover&&no?'<div class="ml-page-no" style="font-size:'+(h.footerPt/12)+'em;bottom:'+cm(h.distance)+';text-align:'+(h.evenOdd?h.evenSide:h.side)+'">'+no+'</div>':'';
    const reserve=foot?'padding-bottom:max(var(--ob),calc('+cm(h.distance)+' + '+(h.footerPt/12*1.4)+'em));':'';
    el('paper').innerHTML='<div class="ml-page" style="'+sides+reserve+'">'+head+content+foot+'</div>';
    el('scale').textContent=section==='num'?'目录 '+n.levels+' 级':'A4';
  }
  const closePanel=()=>{dialog=null;el('dialog').hidden=true;el('dialog').replaceChildren()};
  function show(kind){
    const host=el('dialog');
    host.hidden=false;dialog={kind};
    const name=esc(current().name),saved=library.some(t=>t.id===selected);
    const cancel=btn('取消','data-action="cancel"','ml-action');
    const act=(text,action,cl='')=>btn(text,'data-action="'+action+'"','ml-action '+cl);
    const fieldName=(label,initial)=>field(label,'<div class="ml-box"><input type="text" id="ml-name" maxlength="40" value="'+esc(initial)+'" placeholder="例如：江城大学 · 电气学院 · 2027 届" autocomplete="off"></div>');
    let html='';
    if(kind==='new'||kind==='rename'){
      html='<form>'+fieldName(kind==='new'?'新模板名称':'修改模板名称',kind==='new'?'':current().name)+'<div class="ml-dactions">'+cancel+'<button type="submit" class="ml-action ml-primary cursor-interaction">'+(kind==='new'?'保存并选用':'保存名称')+'</button></div></form><div role="alert"></div>';
    }else if(kind==='manage'&&saved){
      html='<h2>'+name+'</h2><div class="ml-dactions">'+(changed()?act('更新原模板','confirm','ml-primary'):'')+act('重命名','rename')+act('删除模板','remove','ml-danger')+cancel+'</div>';
    }else if(kind==='confirm'&&saved){
      const from=expand(current().diff);
      const changedKeys=Object.keys(labels).filter(k=>!equal(from[k],draft[k])).map(k=>labels[k]);
      html='<h2>更新「'+name+'」？</h2><p>将替换'+changedKeys.join('、')+'的设置。已应用到其他论文的格式保持不变。</p><div class="ml-dactions">'+cancel+act('确认更新','update','ml-primary')+'</div>';
    }else if(kind==='remove'&&saved){
      html='<h2>删除「'+name+'」？</h2><p>当前排版会保留，之后仍可存为其他模板。</p><div class="ml-dactions">'+cancel+act('删除模板','delete','ml-danger')+'</div>';
    }
    host.innerHTML=html;
    if(el('name'))el('name').focus();
  }
  function formChange(node,end){
    if(renderingControls||!root.contains(node))return;
    const prop=node.dataset.prop||node.dataset.adjust,style=draft[section];
    if(!prop||!own(style,prop))return;
    let value=node.value;
    if(node.type==='number'){
      const x=node.valueAsNumber;
      if(!Number.isFinite(x)||x<Number(node.min)||x>Number(node.max)){
        if(!end)return;
        node.value=style[prop];say('可填写 '+node.min+' 到 '+node.max+' 之间的数值');return;
      }
      value=x;
      if(['pt','headPt','footerPt','position','scale'].includes(prop)){
        const units=prop==='scale'?1:2;
        value=Math.round(x*units)/units;
        if(end)node.value=value;
      }
    }else if(node.tagName==='BUTTON'){
      value=typeof style[prop]==='boolean'?!style[prop]:node.dataset.id;
    }else if(typeof style[prop]==='number')value=Number(value);
    if(!validSetting(section,prop,value)){
      if(end){node.value=style[prop];say('输入无效，已保留原设置。',true)}
      return;
    }
    if(style[prop]===value)return;
    if(prop==='spaceUnit'){
      // Convert the existing spacing for this style rather than treating
      // e.g. 12 points as a 12-line gap when the unit changes.
      for(const key of ['before','after']){
        const next=gapInPoints(style,key)/(value==='line'?lineHeight(style):1);
        style[key]=Math.min(value==='line'?12:72,Math.round(next*100)/100);
      }
    }
    clearUndo();closePanel();style[prop]=value;
    if(node.dataset.adjust){
      const select=el('edit').querySelector('select[data-prop="'+prop+'"]');
      if(select){
        for(const previous of select.querySelectorAll('[data-custom]'))previous.remove();
        if(!Array.from(select.options).some(o=>o.value===String(value))){
          const opt=new Option(typeof value==='number'?sizeText(value):value,String(value));
          opt.dataset.custom='true';select.add(opt,0);
        }
        select.value=String(value);
      }
    }else{
      const manual=el('edit').querySelector('[data-adjust="'+prop+'"]');
      if(manual)manual.value=value;
    }
    if(prop==='line'||prop==='spaceUnit'||node.classList.contains('ml-toggle')){
      controls();el('edit').querySelector('[data-prop="'+prop+'"]').focus();
    }
    else{
      if(node.tagName==='BUTTON')el('edit').querySelectorAll('button[data-prop="'+prop+'"]').forEach(b=>b.setAttribute('aria-pressed',String(value)===b.dataset.id));
      sync();
    }
    persist();
    say('调整已用于本篇，学校模板保持不变。');
  }
  root.addEventListener('input',e=>{
    if(e.target.tagName==='INPUT'&&(e.target.dataset.prop||e.target.dataset.adjust))formChange(e.target,false);
  });

  function changeSection(id){
    if(locate(id)<0)return;
    section=id;
    closePanel();controls();
  }
  function refreshLibrary(text){
    closePanel();selectTemplates();controls();
    if(saveTemplates())say(text);
  }
  root.addEventListener('change',event=>{
    const node=event.target;
    if(node===el('schools'))choose(node.value);
    else if(node===el('style'))changeSection(node.value);
    else if(node.dataset.prop||node.dataset.adjust)formChange(node,true);
  });
  el('dialog').addEventListener('submit',event=>{
    event.preventDefault();
    const field=el('name');
    if(!field)return;
    const name=cleanName(field.value),rename=dialog.kind==='rename';
    const exists=list().some(t=>t.name.toLowerCase()===name.toLowerCase()&&(!rename||t.id!==selected));
    if(!name||exists){
      el('dialog').querySelector('[role=alert]').textContent=exists?'名称已存在，请加上学院或届别区分。':'请填写模板名称。';
      field.focus();return;
    }
    clearUndo();selectedName=name;
    if(rename)current().name=name;
    else{
      selected=newId();
      library.unshift({id:selected,name,diff:cleanDiff(draft)});
    }
    refreshLibrary((rename?'模板已重命名为 ':'已保存并选用 ')+name);
    persist();el('schools').focus();
  });
  function enlarge(on){
    root.classList.toggle('ml-large',on);
    el('expand').innerHTML=icon(on?'pencil':'fit')+(on?'返回编辑':'放大');
    el('expand').setAttribute('aria-pressed',String(on));
  }
  function backup(){
    if(!library.length){say('可先保存一套学校模板，再进行备份。');return}
    const json=JSON.stringify({format:'mcu-wps-1',library},null,2);
    const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));
    const link=document.createElement('a');
    link.href=url;link.download='论文排版模板备份.json';
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    say('已导出 '+library.length+' 套学校模板。');
  }
  el('file').addEventListener('change',async()=>{
    const input=el('file'),file=input.files?.[0];
    input.value='';
    if(!file)return;
    try{
      if(file.size>8*1024*1024)throw new Error();
      const items=parseLibrary(JSON.parse(await file.text()),true);
      if(!items.length)throw new Error();
      // This restores the shared library only, even if the user changed
      // projects while the file was being read. No existing name is replaced.
      const names=new Map(list().map(t=>[t.name.toLowerCase(),t.diff]));
      const pending=[];
      for(const item of items){
        let name=item.name,index=1;
        while(names.has(name.toLowerCase())&&!equal(names.get(name.toLowerCase()),item.diff)){
          name=item.name.slice(0,28)+'（副本'+index+++'）';
        }
        if(names.has(name.toLowerCase()))continue;
        names.set(name.toLowerCase(),item.diff);
        pending.push({id:newId(),name,diff:item.diff});
      }
      if(!pending.length){say('相同模板已存在。');return}
      library.unshift(...pending);
      selectTemplates();
      if(saveTemplates())say('已恢复 '+pending.length+' 套模板，已有模板保持不变。');
    }catch{say('请使用排版工具导出的有效 JSON 备份文件（8 MB 以内）。',true)}
  });
  root.addEventListener('click',event=>{
    const b=event.target.closest('button');
    if(!b||!root.contains(b))return;
    const d=b.dataset;
    if(d.prop)return formChange(b,true);
    if(d.key)return changeSection(d.key);
    if(d.style){
      if(root.classList.contains('ml-large'))enlarge(false);
      changeSection(d.style);
      if(root.clientWidth<685)el('controls').scrollIntoView({block:'nearest'});
      return;
    }
    if(b===el('apply'))return editMode(!editing);
    if(b===el('expand'))return enlarge(!root.classList.contains('ml-large'));
    if(b===el('reset'))return choose(selected);
    if(b===el('undo-template'))return undoTemplate();
    if(b===el('revert')){
      clearUndo();closePanel();draft[section]=expand(current().diff)[section];controls();persist();
      say('已还原'+labels[section]+'。');return;
    }
    if(b===el('new'))return show('new');
    if(b===el('manage'))return dialog?.kind==='manage'?closePanel():show('manage');
    if(b===el('backup'))return backup();
    if(b===el('restore'))return el('file').click();
    if(d.action==='cancel'){closePanel();el('schools').focus();return}
    if(d.action==='update'&&dialog?.kind==='confirm'){
      clearUndo();current().diff=cleanDiff(draft);
      refreshLibrary('已更新学校模板 '+current().name+'。其他论文的排版保持不变。');
      return;
    }
    if(d.action==='delete'&&dialog?.kind==='remove'){
      clearUndo();library=library.filter(item=>item.id!==selected);
      selected='base';selectedName=baseTemplate.name;
      refreshLibrary('已删除模板，当前排版已保留。');persist();return;
    }
    if(d.action)show(d.action);
  });
  root.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    if(dialog){closePanel();el('schools').focus()}
    else if(root.classList.contains('ml-large'))enlarge(false);
    else if(editing){editMode(false);el('apply').focus()}
  });
  window.addEventListener('storage',event=>{
    if((event.key!==libraryKey&&event.key!==null)||pendingLibrary)return;
    loadTemplates();closePanel();selectTemplates();controls();
    say('另一页面的模板库已更新，本篇排版不变。');
  });
  loadTemplates();selectTemplates();editMode(true);
  return {setProject,getLayout:()=>clone(draft)};
}
