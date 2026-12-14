import {photoIndex,packGroup,packedImage} from './photo-pack.js?v=20261214-2';
import {controllerRegion} from './controller-region.js?v=20261214-1';
import { deviceNames, circuitScore, availableCrops, pairCircuits } from './circuit-match.js?v=20261214-2';
import {COMPONENTS} from './component-catalog.js?v=20261213-2';
const norm = text => String(text||'').normalize('NFKC').toUpperCase().replace(/[\s._\-–—·（()）/]/g,'');
const options = COMPONENTS.flatMap(record=>record.aliases.map(alias=>({alias:norm(alias),record}))).sort((a,b)=>b.alias.length-a.alias.length);
export function componentFor(model){
  const key=norm(model);
  if (/MAX30\d+|HC0[56]|HC08|STC89C52RC|SG90[DS]|[四八十3468]路继电器|ESP32S[23]|PICO[W](?!H)|CAMERA/.test(key))return null;
  for(const {alias,record} of options){
    const i=key.indexOf(alias);
    if(i<0) continue;
    if (/^[A-Z0-9]/.test(alias)&&/[A-Z0-9]/.test(key[i-1]||'')) continue;
    if (/[A-Z0-9]$/.test(alias)&&/[A-Z0-9]/.test(key[i+alias.length]||'')&&!/^(OLED|WIFI|IC|RFID|GPS|DC|LCD|SPI|I2C)/.test(key.slice(i+alias.length))) continue;
    return record;
  }
  return null;
}
function hash(s){let n=0; for(const c of s)n=(31*n+c.charCodeAt(0))>>>0;return n;}
export function selectPhoto(group,projectId,storage){
  const key='mcu-studio-views.'+group.id, photos=group.files;
  try{
    const saved=JSON.parse(storage.getItem(key)||'{}');
    const prev=saved.projects?.find(p=>p.id===projectId);
    if(prev&&photos[prev.idx])return photos[prev.idx];
    const idx=Number.isInteger(saved.last)?(saved.last+1)%photos.length:hash(projectId+'-'+group.id)%photos.length;
    storage.setItem(key,JSON.stringify({last:idx,projects:[{id:projectId,idx},...(saved.projects||[])].slice(0,200)}));
    return photos[idx];
  }catch{return photos[hash(projectId+group.id)%photos.length];}
}
function asPng(pic) {
  if (!pic) return;
  return {type:'png',width:pic.width,height:pic.height,data:Uint8Array.from(atob(pic.image.split(',')[1]),c=>c.charCodeAt(0))};
}
export function pickCircuit(artifact,files) {
  const crops=availableCrops(files);
  return asPng(crops[pairCircuits([artifact.title],crops).chosen.get(0)]);
}
// Checked white-background views from the original component directory.
const whiteViews={
  adxl345:'3',bh1750:'34',bluetooth:'124',byj48:'12',dht11:'12',dht11bare:'12',
  ds1302:'14',ds18b20:'2',esp01s:'125',f103:'125',flame:'3',hcsr04:'14',
  infrared:'1',l298n:'1',mfrc522:'2',mpu6050:'31',mq135:'12',mq2:'1',neo6m:'2',
  nrf24:'4',oled096:'135',pulse:'1',sg90:'123',sound:'2',speed:'23',vibration:'1',water:'2',
  dht22:'4',bme280:'1',bmp280:'1',hcsr501:'2',pico:'1',pico2:'1',ds1307:'12'
};
function whiteGroup(title){
  const key=norm(title);
  if(/HC06|HC08|MAX30\d+|XLITR|ATGM|防水|探头|SG90[DS]/.test(key))return;
  const group=/(?:^|[^A-Z0-9])HC05(?![A-Z0-9])/.test(key) ? COMPONENTS.find(g=>g.id==='bluetooth') : componentFor(title);
  const ids=whiteViews[group?.id];
  if(!ids)return;
  const files=group.files.filter(pic=>ids.includes(pic.name.match(/-(\d+)\.jpg$/)?.[1]));
  if(files.length)return {...group,files};
}
export async function paperImages(project){
  const photos=photoIndex();
  const images={},cache=new Map();
  const materials=project.paper.materials;
  const circuits=(project.paper.artifacts||[]).filter(a=>a.type==='circuit' && a.figureNumber && !/PCB|布局|布线/i.test(a.title));
  const crops=availableCrops(materials.schematicFiles);
  const facts=project.paper.factSheet||{};
  const boards=circuits.map(item=>{
    const device=facts.devices?.find(d=>item.sourceFactIds?.includes(d.id));
    return facts.boards?.find(board=>board.id===device?.boardId)?.schematicFilenames;
  });
  const {chosen}=pairCircuits(circuits.map(item=>item.title),crops,(i,crop)=>!boards[i]?.length || boards[i].includes(crop.source));
  for(const item of project.paper.artifacts||[]){
    const key=String(item.figureNumber||'').replace(/^图\s*/,'');
    if(!key)continue;
    try{
      if(item.type==='device-image'){
        const selected=packGroup(item.title,photos);
        if(selected){
          const first=selectPhoto(selected,project.id,localStorage);
          for(const row of [first,...selected.files.filter(pic=>pic!==first)]){
            if(!cache.has(row.path))cache.set(row.path,await packedImage(row).catch(()=>undefined));
            if(cache.get(row.path)){images[key]=cache.get(row.path);break;}
          }
          if(images[key])continue;
        }
        const group=whiteGroup(item.title);
        if(!group) continue;
        const pic=selectPhoto(group,project.id,localStorage);
        if(!cache.has(pic.name)){
          const resp=await fetch(new URL('./components/'+pic.name,import.meta.url));
          if(!resp.ok) continue;
          const data=new Uint8Array(await resp.arrayBuffer());
          if(data[0]!==255||data[1]!==216)continue;
          cache.set(pic.name,{...pic,type:'jpg',data});
        }
        images[key]=cache.get(pic.name);
      }else if(item.type==='circuit'){
        const pic=asPng(crops[chosen.get(circuits.indexOf(item))]);
        if(pic)images[key]=pic;
      }
    }catch(error){console.warn('图位保留',key,error.message);}
  }
  return images;
}

// Save a caption-free crop. Component, value and pin text must remain part of the schematic.
export async function readCircuitPage(page,content,fileName,pageNumber,devicesText="") {
  const pdf=globalThis.pdfjsLib;
  const native=page.getViewport({scale:1});
  const vp=page.getViewport({scale:Math.min(5,3800/Math.max(native.width,native.height))});
  const texts=content.items.filter(t=>t.str?.trim()).map(t=>{
    const tr=pdf.Util.transform(vp.transform,t.transform);
    const h=Math.hypot(tr[2],tr[3]),x=tr[4],y=tr[5],w=Math.abs(t.width*vp.scale);
    return {x,y,h,w,cx:x+w/2,cy:y-h*.4,t:t.str.trim(),horizontal:Math.abs(tr[0])>Math.abs(tr[1]),slant:tr[2]};
  }).filter(t=>t.h>0&&t.w>0);
  const labels=[];
  for(const token of texts){
    const prev=labels.at(-1);
    if(prev&&Math.abs(prev.y-token.y)<2&&token.x>=prev.x+prev.w-2&&token.x-prev.x-prev.w<Math.max(4,token.h*.65)){
      prev.t+=token.t;prev.w=token.x+token.w-prev.x;prev.cx=prev.x+prev.w/2;prev.h=Math.max(prev.h,token.h);
    }else labels.push({...token});
  }
  const heights=texts.filter(t=>t.horizontal).map(t=>t.h).sort((a,b)=>a-b);
  const typical=heights[Math.floor(heights.length/2)]||0;
  const devices=deviceNames(devicesText);
  const suffix=/^(?:.{1,30}(?:电路|原理图|最小系统|电路图)|.{1,23}\s+(?:Circuit|schematic))$/i;
  const candidates=labels.filter(t=>t.horizontal && t.t.length<=36);
  const prominent=candidates.filter(t=>t.h>=typical*1.6 && (t.t.match(/[\u3400-\u9fff]/g)||[]).length>=2);
  const sizes=prominent.map(t=>t.h).sort((a,b)=>a-b);
  const headingSize=sizes.length>=2?sizes[Math.floor((sizes.length-1)/2)]:Infinity;
  const anchors=candidates.filter(t=>{
    if(suffix.test(t.t))return true;
    if(t.h<typical*1.55 || t.h<headingSize*.78)return false;
    return /[\u3400-\u9fff]{2}/.test(t.t) || /^(?:Bluetooth|Display|Power|Controller|Motor|Driver|Servo|Keys?|LED|PM2[.]5)$/i.test(t.t);
  });
  // For uncaptioned sheets, use distinct component models only when each has
  // a unique printed location. Model text must remain visible in the crop.
  if(!anchors.length && devices.length>=2) {
    const marks=new Set();
    for (const device of devices) {
      const hits=texts.filter(token=>/[a-z]/i.test(token.t) && /\d/.test(token.t) &&
        circuitScore(device,{label:'',notes:token.t})>=120);
      if(hits.length===1)marks.add(hits[0]);
    }
    if(marks.size>=2 && marks.size<=40) {
      for(const m of marks)anchors.push({...m,modelOnly:true});
    }
  }
  if(!anchors.length && texts.length>=2) anchors.push({t:fileName.replace(/\.pdf$/i,''),cx:vp.width/2,cy:vp.height/2});
  if(!anchors.length||anchors.length>40) return [];
  const canvas=document.createElement('canvas');
  canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  await page.render({canvasContext:ctx,viewport:vp,background:'white'}).promise;
  // Some EDA exporters use italic captions on a tinted background.
  for(const a of anchors) if(a.h && !a.modelOnly){
    const pad=Math.ceil(a.h*.08);
    const slant=Math.ceil(Math.min(a.h*.28,Math.abs(a.slant||0)));
    const [r,g,b]=ctx.getImageData(Math.max(0,Math.floor(a.x-pad-2)),Math.floor(a.y-a.h*.48),1,1).data;
    ctx.fillStyle=Math.min(r,g,b)>220?'rgb('+[r,g,b]+')':'#fff';
    ctx.fillRect(Math.floor(a.x-pad),Math.floor(a.y-a.h*1.01),Math.ceil(a.w+2*pad+slant+1),Math.ceil(a.h*1.18+1));
  }
  const W=canvas.width,H=canvas.height,rgba=ctx.getImageData(0,0,W,H).data;
  const ink=(x,y)=>{const i=4*(y*W+x);return Math.min(rgba[i],rgba[i+1],rgba[i+2])<190};
  // Detect the four long sheet edges together. A rectangular symbol alone is not a drawing frame.
  function edge(vertical,reverse){
    const extent=vertical?W:H,length=vertical?H:W;
    for(let d=Math.floor(extent*.065);d>=0;d--){
      const k=reverse?extent-d-1:d;
      let count=0;
      for(let z=0;z<length;z+=3)if(vertical?ink(k,z):ink(z,k))count++;
      if(count>length*.76/3)return d+3;
    }
    return 0;
  }
  const borders=[edge(true,false),edge(true,true),edge(false,false),edge(false,true)];
  const [l,r,t,b]=borders.every(Boolean)?borders:[0,0,0,0];
  const missingController=!anchors.some(a=>/主控|单片机|最小系统|核心板|^Controller$|^MCU$/i.test(a.t));
  const uncaptioned=anchors.every(a=>!a.h || a.modelOnly);
  const parts=uncaptioned ? [] : null;
  const box=missingController && controllerRegion(texts,ink,W,H,[l,r,t,b],parts);
  let regions;
  if(box && parts){
    // Captions may be outlines (no searchable PDF text). Keep only isolated
    // regions with a legible part number or an unambiguous circuit signature.
    regions=[{...box,a:{t:'主控'}}];
    for(const {tokens,...bounds} of parts){
      const words=tokens.map(v=>v.t);
      const label=words.find(w=>/^(?:DHT\d+|MQ-?\d+|ESP-?01S|TB6612(?:FNG)?|INA2\d+|ADC0832|PCF8591|ADS1115|DS18B20|OLED|AMS1117[-\d.V]*|HX711|HC-?0[56]|SG90|PAJ7620U2|L298N)$/i.test(w))
        || anchors.find(a=>a.modelOnly && a.cx>=bounds.left && a.cx<=bounds.right && a.cy>=bounds.top && a.cy<=bounds.bottom)?.t
        || (words.some(w=>/^BUZ\d+$/.test(w)) && '蜂鸣器')
        || (new Set(words.filter(w=>/^K\d+$/.test(w))).size>=2 && '按键')
        || (words.some(w=>/^DC\d+$/.test(w)) && words.some(w=>/^SW\d+$/.test(w)) && '电源开关')
        || (words.includes('LED_5MM') && words.length<18 && 'LED');
      if(!label)continue;
      let top=bounds.top;
      const caption=tokens.find(v=>/^wifi$/i.test(v.t) && v.h>typical*1.55);
      if(caption && tokens.every(v=>v===caption || v.y-v.h>caption.y))top=Math.ceil(caption.y+caption.h*.12);
      regions.push({...bounds,top,a:{t:label}});
    }
  }else{
    if(box)anchors.push({t:'主控',modelOnly:true,h:typical,cx:(box.left+box.right)/2,cy:(box.top+box.bottom)/2,box});
    regions=circuitRegions(anchors,ink,l,t,W-r,H-b).map(region=>region.a.box ? {...region,...region.a.box} : region);
  }
  const crops=[];
  for(const {a,left,right,top,bottom} of regions){
    const inner=texts.filter(token=>token.cx>=left&&token.cx<right&&token.cy>=top&&token.cy<bottom&&
      !anchors.some(h=>h.h && !h.modelOnly && Math.abs(h.y-token.y)<2 && token.x>=h.x-1 && token.x<h.x+h.w));
    let x0=right,y0=bottom,x1=left,y1=top;
    for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
      if(!ink(x,y))continue;
      x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
    }
    if(x1-x0<36||y1-y0<22) continue;
    const out=document.createElement('canvas');
    const factor=Math.min(1,1500/(x1-x0),1100/(y1-y0));
    out.width=Math.ceil((x1-x0+1)*factor)+18;out.height=Math.ceil((y1-y0+1)*factor)+18;
    const c=out.getContext('2d');c.fillStyle='white';c.fillRect(0,0,out.width,out.height);
    c.drawImage(canvas,x0,y0,x1-x0+1,y1-y0+1,9,9,out.width-18,out.height-18);
    crops.push({label:a.t,notes:inner.map(t=>t.t).join(' ').slice(0,1600),page:pageNumber,width:out.width,height:out.height,image:out.toDataURL('image/png')});
  }
  canvas.width=canvas.height=0;
  return crops;
}

// Find gaps in the actual drawing, within each subregion. A tall MCU in one column
// must not prevent independent row cuts in the columns on its left and right.
function circuitRegions(anchors,ink,left,top,right,bottom) {
  const result=[];
  function nearby(a,dir) {
    const dx=Math.max(a.h*1.4,a.w*.45);
    const start=Math.round(a.cy);
    const lo=Math.max(left,Math.floor(a.cx-dx)),hi=Math.min(right,Math.ceil(a.cx+dx));
    for(let y=start;y>=top&&y<bottom;y+=dir){
      let count=0;
      for(let x=lo;x<hi;x++)if(ink(x,y) && ++count>=3) return y;
    }
  }
  let vote=0;
  const points=anchors.map(a=>{
    if(!a.h || a.modelOnly || anchors.length===1)return {a,x:a.cx,y:a.cy};
    const above=nearby(a,-1), below=nearby(a,1);
    const up=above===undefined?Infinity:a.cy-above,down=below===undefined?Infinity:below-a.cy;
    vote+=Math.sign(up-down)||0;
    return {a,x:a.cx,y:a.cy,above,below,up,down};
  });
  for(const p of points){
    if(!p.up && !p.down)continue;
    const below=Math.abs(vote)>=points.length*.6?vote>0:p.up>p.down;
    const target=below?p.below:p.above;
    if(target!==undefined && Math.abs(target-p.y)<p.a.h*4) p.y=target+(below?1:-1)*p.a.h*.32;
  }
  function visit(group,x0,y0,x1,y1) {
    if(group.length===1){
      result.push({a:group[0].a,left:x0,top:y0,right:x1,bottom:y1});
      return;
    }
    const cols=new Uint32Array(x1-x0), rows=new Uint32Array(y1-y0);
    // A gap between letters or between a part and its designator is not a gutter.
    // Bridge it only on the same scan line, leaving staggered columns independent.
    const bridge=Math.max(6,Math.round(Math.min(...group.map(p=>p.a.h))*.65));
    const lastRow=new Int32Array(cols.length).fill(-bridge-1);
    for(let y=y0;y<y1;y++){
      let lastX=-bridge-1;
      for(let x=x0;x<x1;x++)if(ink(x,y)){
        cols[x-x0]++;rows[y-y0]++;
        if(x-lastX<=bridge)for(let k=lastX+1;k<x;k++)cols[k-x0]++;
        const lastY=lastRow[x-x0];
        if(y-lastY<=bridge)for(let k=lastY+1;k<y;k++)rows[k-y0]++;
        lastRow[x-x0]=y;
        lastX=x;
      }
    }
    let best;
    for(const [axis,hist,origin] of [['x',cols,x0],['y',rows,y0]]){
      const ordered=group.slice().sort((a,b)=>a[axis]-b[axis]);
      for(let i=1;i<ordered.length;i++){
        // Keep a caption and the first row of its own drawing on the same side.
        const lo=axis==='y'?Math.max(...ordered.slice(0,i).map(p=>Math.max(p.y,p.a.cy))):ordered[i-1].x;
        const hi=axis==='y'?Math.min(...ordered.slice(i).map(p=>Math.min(p.y,p.a.cy))):ordered[i].x;
        const span=hi-lo;
        if(span<Math.max(30,Math.min(ordered[i-1].a.h,ordered[i].a.h)*1.5))continue;
        const margin=Math.min(span*.18,Math.max(10,Math.min(ordered[i-1].a.h,ordered[i].a.h)*.45));
        const start=Math.max(1,Math.ceil(lo+margin-origin)),end=Math.min(hist.length-2,Math.floor(hi-margin-origin));
        for(let k=start;k<=end;k++){
          const begin=k;
          if(!hist[k])while(k<end && hist[k+1]===0)k++;
          const cut=origin+Math.round((begin+k)/2);
          const score=hist[k] ? -100-hist[k]-Math.abs(cut-(lo+hi)/2)*.04 :
            (k-begin+1)+Math.min(span*.02,18);
          if(!best||score>best.score)best={axis,cut,score,order:ordered,i};
        }
      }
    }
    if(!best || (best.score<0 && group.some(point=>point.a.modelOnly)))return;
    const {axis,cut,order,i}=best;
    if(axis==='x'){
      visit(order.slice(0,i),x0,y0,cut,y1);
      visit(order.slice(i),cut,y0,x1,y1);
    }else{
      visit(order.slice(0,i),x0,y0,x1,cut);
      visit(order.slice(i),x0,cut,x1,y1);
    }
  }
  visit(points,left,top,right,bottom);
  return result.sort((a,b)=>anchors.indexOf(a.a)-anchors.indexOf(b.a));
}
