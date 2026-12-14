// The supplemental photos stay on this browser. Only the curated archive is accepted.
const archiveSHA='35b9f4bae7acd1af2a04152d12947a04820e13e6149fa4e3aee2a5a475f8c2c0';
const storeName='assets';
function openPhotos(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('mcu-plan-studio-photos',1);
    req.onupgradeneeded=()=>req.result.createObjectStore(storeName);
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>resolve(req.result);
  });
}
async function get(key){
  const db=await openPhotos();
  try {
    return await new Promise((resolve,reject)=>{
      const req=db.transaction(storeName).objectStore(storeName).get(key);
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
  }finally{db.close();}
}
export async function photoIndex(){
  try{return await get('index') || [];}catch{return [];}
}
async function importPack(file){
  const error='请选择原始的「白底模块实物图.zip」，无需解压或重新压缩。';
  if(file.size!==16143501)throw Error(error);
  const bytes=await file.arrayBuffer();
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  if(Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')!==archiveSHA)throw Error(error);
  const zip=await globalThis.JSZip.loadAsync(bytes);
  const root='白底模块实物图/';
  const rows=JSON.parse(await zip.file(root+'图片来源.json').async('string'));
  const data=new Map();
  for(const row of rows){
    const binary=await zip.file(root+row.path).async('uint8array');
    data.set(row.path,binary);
  }
  const db=await openPhotos();
  try{
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(storeName,'readwrite');
      tx.oncomplete=resolve;
      tx.onabort=()=>reject(Error('保存失败，请检查浏览器可用空间。'));
      const store=tx.objectStore(storeName);
      store.clear();
      for(const [key,bytes] of data)store.put(bytes,key);
      store.put(rows,'index');
    });
  }finally{db.close();}
  return rows;
}

const normalize=s=>s.normalize('NFKC').toUpperCase().replace(/[-_×\s.]/g,c=>c==='×'?'X':'');
const extra={
  '语音识别ASRPRO':['ASRPRO','ASR-PRO'],'摄像头HuskyLens':['HuskyLens'],
  '主控STM32F103C8T6':['STM32F103C8T6'],'温湿度DHT11裸件':['DHT11裸件'],'0.96英寸OLED':['0.96寸OLED','OLED0.96'],
  '温度DS18B20模块':['DS18B20'],'防水温度DS18B20探头':['防水DS18B20','DS18B20防水','DS18B20探头'],
  '热释电人体感应':['HC-SR501'],'读卡MFRC522':['RC522'],'电机驱动TB6612FNG':['TB6612'],'电机驱动ULN2003':['ULN2003A'],
  '语音播报JQ8900-16P':['JQ8900','JQ8900-16P'],'手势识别PAJ7620U2':['PAJ7620U2'],
  '4x4矩阵按键':['4x4矩阵键盘'],'土壤湿度模块':['土壤湿度传感器'],'pH检测':['pH传感器'],
  'AMS1117-5V稳压模块':['AMS1117-5V降压模块','AMS1117-5V'],'AMS1117-3.3V稳压模块':['AMS1117-3.3V'],
  '电导率检测转换板':['电导率转换板'],'TDS水质检测':['TDS水质传感器','TDS传感器'],
  '扬声器':['喇叭'],'直流水泵':['水泵'],'红绿双色LED_L-59EGW':['红绿双色LED','L-59EGW'],
  '电压检测模块':['分压式电压传感器'],'单路继电器':['1路继电器'],'双路继电器':['2路继电器','两路继电器'],
  '四路继电器':['4路继电器'],'声音检测':['声音传感器'],'雨滴传感器':['雨滴模块'],
  '红外避障':['红外避障模块'],'红外发射接收对管':['红外对管'],'霍尔开关A3144系列':['A3144E'],
  '滑动电位器':['滑动变阻器'],'紫外线GUVA-S12SD':['GUVA-S12SD'],'门磁传感器MC-38':['MC-38'],
  '反射式红外ITR20001-T':['ITR20001/T'],'液晶LCD1602':['1602液晶'],'电容式土壤湿度':['电容式土壤湿度传感器'],
  '1.8英寸TFT':['1.8寸TFT'],'光照BH1750':['GY30'],
  '按键模块':['独立按键模块'],'光敏电阻模块':['光敏电阻传感器'],'5V有源蜂鸣器':['有源蜂鸣器'],
  '气泵':['微型气泵'],'力矩检测':['力矩传感器'],'火焰检测':['火焰传感器'],'直流风扇驱动L9110':['L9110风扇模块']
};
export function packGroup(title,rows){
  const key=normalize(title.replace(/(?:实物图|器件图|照片)$/,''));
  if(/XLITR|S12SD.*噪|噪.*S12SD/.test(key))return;
  let winner,score=0;
  for(const name of new Set(rows.map(r=>r.module))){
    const token=name.match(/[A-Za-z][A-Za-z0-9]*(?:[-.][A-Za-z0-9]+)*/)?.[0];
    const model=token && /\d/.test(token) && token.length>=3 && !/裸件|套件|探头|芯片|AMS1117|晶振|防水|^51/.test(name) ? [token] : [];
    for(const alias of [name,...model,...(extra[name]||[])]){
      const a=normalize(alias);
      const pos=key.indexOf(a);
      if(pos<0 || a.length<2)continue;
      if(/(?:DHT11|DHT22|DS18B20)/.test(a) && /裸件|探头|防水/.test(key) && !/裸件|探头|防水/.test(name))continue;
      const modelKey=/^[A-Z0-9]/.test(a);
      if(modelKey && (/[A-Z0-9]/.test(key[pos-1]||'') || /[A-Z0-9]/.test(key[pos+a.length]||'') && !/^(GPS|OLED|WIFI|RFID)/.test(key.slice(pos+a.length))))continue;
      if(!modelKey && /[A-Z]{2,}\d/.test(key) && !/[A-Z]{2,}\d/.test(a))continue;
      if(!modelKey && a!==key && ![a+'模块',a+'传感器',a+'检测模块'].includes(key))continue;
      const rank=(a===key ? 100 : 0)+(a===normalize(name)?10:0)+a.length;
      if(rank>score){score=rank;winner=name;}
    }
  }
  if(!winner)return;
  return {id:'local-'+winner,files:rows.filter(r=>r.module===winner)};
}
export async function packedImage(row){
  let data=await get(row.path);
  if(!data)return;
  const type=row.path.endsWith('.jpg')?'jpg':'png';
  if(row.path.endsWith('.webp')){
    const bitmap=await createImageBitmap(new Blob([data],{type:'image/webp'}));
    const canvas=document.createElement('canvas');
    canvas.width=bitmap.width;canvas.height=bitmap.height;
    canvas.getContext('2d').drawImage(bitmap,0,0);
    bitmap.close();
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    data=new Uint8Array(await blob.arrayBuffer());
  }
  return {name:row.module,width:row.width,height:row.height,type,data};
}

export function mountPhotoPack(){
  const input=document.querySelector('#photo-pack'),state=document.querySelector('#photo-pack-state');
  const show=rows=>{if(rows.length)state.textContent='已启用 '+new Set(rows.map(row=>row.module)).size+' 组 · '+rows.length+' 张，导出 Word 时自动配图';};
  photoIndex().then(show);
  input.onchange=async()=>{
    const file=input.files[0];
    if(!file)return;
    input.disabled=true;
    state.textContent='正在本地核对并保存图片…';
    try{show(await importPack(file));}
    catch(err){state.textContent=err.message+' 已有图片不受影响。';}
    finally{input.value='';input.disabled=false;}
  };
}
