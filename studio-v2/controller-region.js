// Logistic fit on 26 labelled controller crops and 227 other regions.
// A high score identifies a picture only. It cannot establish pin connections.
export function controllerScore(tokens) {
  const words = new Set(tokens.flatMap(v=>v.t.toUpperCase().split(/\s+/)));
  const pins = [...words].filter(v=>/^P(?:[A-G]\d{1,2}|[0-3]\.\d)(?:\/.*)?$/.test(v));
  const ports = new Set(pins.map(v=>v.slice(0,2))).size;
  const special = [...words].filter(v=>/^(RST|NRST|SWD|VBAT|XTAL1|XTAL2|BOOT0)$/.test(v)).length;
  const numbers = [...words].filter(v=>/^\d+$/.test(v) && +v>=10 && +v<=48).length;
  if(pins.length<10 || !special || ports<2) return 0;
  const z = 2.762676*pins.length/32 + .616946*ports/4 + 3.367030*special/3 + 2.626971*numbers/31 - 5.468633;
  return 1/(1+Math.exp(-z));
}

export function controllerRegion(texts,ink,width,height,borders,parts=null) {
  if(controllerScore(texts)<.8) return;
  const unit=width/1600, margin=Math.round(25*unit);
  const [l,r,t,b]=borders.map(v=>Math.max(margin,v));
  const found=[];
  function visit(left,top,right,bottom,depth) {
    if(depth>18 || right-left<25*unit || bottom-top<24*unit) return;
    const tokens=texts.filter(v=>v.x>=left-3*unit && v.x<=right+2*unit && v.y>=top && v.y<=bottom+5*unit);
    const score=controllerScore(tokens);
    if(!parts && score<.8) return;
    const cols=new Uint8Array(right-left),rows=new Uint8Array(bottom-top);
    for(let y=top;y<bottom;y++)for(let x=left;x<right;x++)if(ink(x,y))cols[x-left]=rows[y-top]=1;
    let gap=27*unit,cut,axis;
    function extent(hist,offset,dir) {
      let first,last;
      for(let i=0;i<hist.length;i++)if(hist[i]){
        first??=i;
        if(i-last>gap){gap=i-last;cut=offset+Math.floor((i+last)/2);axis=dir;}
        last=i;
      }
      return [first+offset,last+offset+1];
    }
    const [x0,x1]=extent(cols,left,'x'),[y0,y1]=extent(rows,top,'y');
    if(!(x1>x0 && y1>y0))return;
    if(axis==='x'){
      visit(x0,y0,cut,y1,depth+1);visit(cut,y0,x1,y1,depth+1);
    }else if(axis==='y'){
      visit(x0,y0,x1,cut,depth+1);visit(x0,cut,x1,y1,depth+1);
    }else if(x1-x0<width*.58 && y1-y0<height*.72){
      const bounds={left:x0,right:x1,top:y0,bottom:y1};
      if(score>=.8)found.push(bounds);
      else if(parts && tokens.length>=3)parts.push({...bounds,tokens});
    }
  }
  visit(l,t,width-r,height-b,0);
  if(found.length===1)return found[0];
}
