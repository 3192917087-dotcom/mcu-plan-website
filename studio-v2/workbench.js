// Project launcher. The circuit illustration is local, with no third-party calls.
function drawChip() {
  const host = document.querySelector('.chip-art');
  if (!host) return;
  const ns = 'http://www.w3.org/2000/svg';
  const tag = (parent, name, attrs) => {
    const el = document.createElementNS(ns,name);
    for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
    parent.append(el); return el;
  };
  const svg=tag(host,'svg',{viewBox:'0 0 600 350',fill:'none','aria-hidden':true});
  const defs=tag(svg,'defs',{});
  for (const [id,colors] of Object.entries({case:['#8ed0ff','#4a89fc','#2847c4','#749dff'],die:['#415fdd','#192f78','#0d1750'],pin:['#d7ecff','#62a9ff','#b4f5ff'],edge:['#3265fc','#52e1ff','#989eff']})) {
    const g=tag(defs,'linearGradient',{id:'pcb-'+id,x1:0,y1:0,x2:1,y2:1});
    colors.forEach((color,i)=>tag(g,'stop',{offset:i/(colors.length-1),'stop-color':color}));
  }
  const frame=tag(svg,'g',{transform:'translate(320 170) scale(1 .64) rotate(-38)'});
  const rect=(parent,size,y,fill,stroke,rx=14)=>tag(parent,'rect',{x:-size/2,y:y-size/2,width:size,height:size,rx,fill,stroke,'stroke-width':1.5});
  for(let side=0;side<4;side++){
    const g=tag(frame,'g',{transform:'rotate('+side*90+')'});
    for(let i=0;i<14;i++){
      const p=-84+i*13,sign=i%2?-1:1,lead=132+((i*7+side)%5)*21,delta=(i-6)*12;
      const hot=(i+side)%4===0;
      tag(g,'path',{d:'M'+p+' -90V-'+lead+'l'+delta+' -'+Math.abs(delta)+'v-'+(64+i%4*22),fill:'none',stroke:hot?'#80f6ff':'#508dff','stroke-width':hot?2.8:1.6,opacity:hot?.9:.55});
      tag(g,'circle',{cx:p+delta,cy:-lead-Math.abs(delta)-64-i%4*22,r:hot?4.5:3,stroke:hot?'#cfffff':'#6bbafa','stroke-width':1.8,fill:hot?'#5feaf6':'#122c6f'});
      tag(g,'rect',{x:p-3.3,y:-121,width:7,height:27,rx:2,fill:'url(#pcb-pin)'});
      if (hot) tag(g,'path',{d:'M'+p+' -'+(lead-10)+'v-14',stroke:'#f4fcff','stroke-width':3,class:'spark',style:'animation-delay:'+sign*i*.16+'s'});
    }
  }
  for(let j=0;j<15;j++) rect(frame,204,-j,'#162a81',j%5===0?'#4973d8':'none');
  rect(frame,204,-15,'url(#pcb-case)','#afddff');
  rect(frame,188,-15,'url(#pcb-die)','#bbd6ff');
  rect(frame,173,-15,'none','#4b73d8');
  tag(frame,'circle',{cx:-71,cy:55,r:5,fill:'#84f5fe'});
  const label=tag(frame,'g',{transform:'translate(0 -14)',fill:'#edfbff','text-anchor':'middle','font-family':'Arial, sans-serif'});
  tag(label,'text',{y:2,'font-weight':800,'font-size':46,'letter-spacing':1}).textContent='MCU';
  tag(label,'text',{y:27,'font-size':12,'letter-spacing':5,fill:'#95d6ff'}).textContent='STUDIO';
}
export function filterProjects() {
  const input=document.getElementById('studio-search');
  if(!input) return;
  const q=input.value.toLowerCase().trim();
  let found=0;
  document.querySelectorAll('#project-grid article').forEach(card=>{
    card.hidden=!card.querySelector('h2').textContent.toLowerCase().includes(q);
    if (!card.hidden) found++;
  });
  document.getElementById('no-matches').hidden=!q||!!found;
}
export function mountWorkbench(open) {
  drawChip();
  document.querySelectorAll('[data-launch]').forEach(el=>el.addEventListener('click',()=>open(el.dataset.launch)));
  const search=document.getElementById('studio-search');
  search.addEventListener('input',filterProjects);
  document.addEventListener('keydown',e=>{
    if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.closest('textarea,input,select,dialog,[contenteditable]')&&search.offsetWidth&&!document.querySelector('dialog[open]')){
      e.preventDefault();search.focus();
    }
  });
  document.querySelectorAll('[data-sample]').forEach(item=>item.addEventListener('click',()=>{
    const input=document.getElementById('scheme-title-input');
    input.value='基于STM32的'+item.dataset.sample+'设计';
    input.dispatchEvent(new Event('input',{bubbles:true})); input.focus();
  }));
}
