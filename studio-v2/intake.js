import {resolveModels} from './hardware-models.js?v=20261221-4';
import { deviceNames, availableCrops, pairCircuits } from './circuit-match.js?v=20261214-2';
// Keep advanced inputs accessible without putting every field on the first screen.
const byId=id=>document.getElementById(id);
export function mountIntake() {
  const toggle=byId('toggle-import'),target=byId('intake-import');
  const choose=key=>{
    target.querySelectorAll('[data-import-choice]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.importChoice===key)));
    target.querySelectorAll('[data-import-box]').forEach(el=>el.hidden=el.dataset.importBox!==key);
  };
  toggle.addEventListener('click',()=>{
    target.hidden=!target.hidden;
    toggle.setAttribute('aria-expanded',String(!target.hidden));
    choose(byId('paper-scheme-source').options.length>1?'saved':'external');
  });
  target.querySelectorAll('[data-import-choice]').forEach(el=>el.addEventListener('click',()=>choose(el.dataset.importChoice)));
  const editor=byId('uploaded-outline');
  const showOutline=()=>{editor.hidden=false;editor.open=true;};
  byId('edit-outline').addEventListener('click',()=>{showOutline();byId('paper-outline-reference').focus()});
  byId('paper-outline-file').addEventListener('change',showOutline,{capture:true});
  for(const id of ['paper-code-folder','paper-project-folder'])byId(id).addEventListener('change',()=>{
    byId('uploaded-program').hidden=false;
    byId('uploaded-program').open=true;
  },{capture:true});
  const modal=byId('circuit-dialog');
  byId('close-circuit').addEventListener('click',()=>modal.close());
  modal.addEventListener('close',()=>byId('large-circuit').removeAttribute('src'));
  for(const input of document.querySelectorAll('.intake-files input[type=file]')){
    const tile=document.querySelector('label[for="'+input.id+'"]');
    tile.tabIndex=0;tile.setAttribute('role','button');input.tabIndex=-1;
    tile.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();input.click()}});
  }
}
export function showCircuitPreviews(files, devicesText, projectTopology) {
  const host=byId('circuit-previews');
  const open=host.querySelector('details')?.open || false;
  const crops=availableCrops(files);
  host.replaceChildren();
  host.hidden=!files.length;
  if(!files.length)return;
  if(!crops.length){
    const note=document.createElement('p'); note.className='circuit-note';
    note.textContent='已提取图纸文字，未找到独立电路图。重新选择同一份 PDF 可更新截图。';
    host.append(note);return;
  }
  const resolution=resolveModels({schematicFiles:files,devicesText:typeof devicesText==='string'?devicesText:'',projectTopology});
  const names=deviceNames(resolution.devicesText || devicesText);
  const {chosen,used}=pairCircuits(names,crops);
  const panel=document.createElement('details');
  panel.open=open;
  const summary=document.createElement('summary');
  summary.textContent='检查 '+crops.length+' 张电路图'+(names.length?' · 已匹配 '+chosen.size+'/'+names.length+' 项器件':' · 可填写器件清单核对');
  panel.append(summary);
  if(resolution.changes.length){
    const note=document.createElement('p');note.className='circuit-note';
    note.textContent='分析时按原理图采用　'+resolution.changes.map(c=>c.from+' → '+c.to).join('、');
    panel.append(note);
  }
  const missing=names.filter((_,i)=>!chosen.has(i));
  if(missing.length){
    const hint=document.createElement('p'); hint.className='circuit-note needs-review';
    hint.textContent='未单独匹配的器件有 '+missing.join('、')+'。共用电路或无独立电路的器件可忽略。';
    panel.append(hint);
  }
  const hint=document.createElement('p'); hint.className='circuit-note';
  hint.textContent='点击放大检查。重新选择相同 PDF 可更新截图，已核对的引脚会保留。';
  panel.append(hint);
  const row=document.createElement('div');row.className='crop-grid';
  const pairs=Array.from(chosen,([i,j])=>[crops[j],names[i]]);
  for(const [j,crop] of crops.entries())if(!used.has(j))pairs.push([crop,'']);
  for(const [crop,device] of pairs){
    const btn=document.createElement('button');btn.type='button';
    const img=document.createElement('img');img.src=crop.image;img.alt='';img.loading='lazy';
    const label=document.createElement('span');label.textContent=device||crop.label;
    btn.append(img,label);
    if(names.length){
      const source=document.createElement('small');
      source.textContent=device?'原图 · '+crop.label:'未对应清单';
      btn.append(source);
    }
    btn.addEventListener('click',()=>{
      byId('large-circuit').src=crop.image;
      byId('circuit-name').textContent=crop.label+' · '+crop.source+' · 第 '+crop.page+' 页';
      byId('circuit-dialog').showModal();
    });
    row.append(btn);
  }
  panel.append(row);host.append(panel);
}
