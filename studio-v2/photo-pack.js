import {photos} from './photo-index.js?v=20261222-3';

// The index is small. Fetch just the selected views when exporting a document.
export function photoIndex(){return photos;}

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
// Anchor long catalog names. In particular, "28BYJ-48 5 V" is not a new
// part number ending in 485, and a water-proof probe is not a bare sensor.
const catalogLabels=[
  [/^(?:防水)?DS18B20(?:三线|三线制)?(?:防水|防水温度)(?:探头|温度探头|温度传感器)?$/, '防水温度DS18B20探头'],
  [/^28BYJ48(?:5V)?(?:五线|四相五线)?(?:步进电机|步进马达)?$/, '步进电机28BYJ-48'],
  [/^74HC595(?:移位寄存器)?(?:芯片|模块)?$/, '移位寄存器74HC595'],
  [/^LCD1602A?(?:并口)?(?:液晶|液晶屏|显示屏|液晶显示模块)?$/, '液晶LCD1602'],
  [/^(?:6X6MM)?(?:轻触开关|按键|独立按键|按钮)$/, '轻触按键'],
  [/^(?:4X4|四乘四)薄膜矩阵键盘$/, '薄膜矩阵键盘'],
  [/^GL5528(?:光敏电阻)?$/, '光敏电阻'],
  [/^FC28(?:电阻式)?土壤湿度(?:传感器|模块)?$/, '土壤湿度模块'],
  [/^(?:5V)?(?:微型|小型)?直流水泵(?:模块)?$/, '直流水泵'],
  [/^(?:5V)?(?:单路|1路)继电器模块$/, '单路继电器'],
  [/^长柄微动限位开关(?:模块)?$/, '机械限位开关'],
  [/^EC11(?:带按压)?旋转编码器模块$/, '旋转编码器'],
  [/^无源蜂鸣器带驱动模块$/, '无源蜂鸣器模块'],
  [/^红黄绿三色交通灯模块$/, '红黄绿交通灯'],
  [/^(?:两脚)?自锁式直流电源开关$/, '自锁开关'],
  [/^(?:电阻)?分压式(?:直流)?电压检测模块$/, '电压检测模块'],
  [/^(?:白光|白色)LED(?:灯珠)?$/, '白色LED'],
  [/^HX711(?:称重)?(?:模块|套件)$/, '称重梁与HX711套件'],
];
export function packGroup(title,rows){
  const key=normalize(title.replace(/(?:实物图|器件图|照片)$/,'').replace(/[×*]\s*\d+\s*$/,''));
  if(/XLITR|S12SD.*噪|噪.*S12SD/.test(key))return;
  const exact=catalogLabels.find(([pattern])=>pattern.test(key))?.[1];
  if(exact){
    const files=rows.filter(row=>row.module===exact);
    if(files.length)return {id:'local-'+exact,files};
  }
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
  const response=await fetch(new URL('./components/'+row.path,import.meta.url));
  if(!response.ok)return;
  let data=new Uint8Array(await response.arrayBuffer());
  const magic=row.path.endsWith('.jpg')?[255,216,255]:row.path.endsWith('.webp')?[82,73,70,70]:[137,80,78,71];
  if(!magic.every((v,i)=>data[i]===v))return;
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
