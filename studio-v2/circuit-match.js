// Labels are often functional ("温湿度采集电路") while the parts list uses a model number.
// A match is useful for placing an illustration, never evidence for assigning a pin.
const compact = value => String(value || '').normalize('NFKC').toUpperCase().replace(/[\s._\-–—·（()）/]/g,'');
const shortName = value => compact(value).replace(/最小系统|接口电路图|硬件电路|外围电路|原理图|电路图|电路|模块|接线图/g,'');
const functions = [
  ['模数转换',/ADC08(?:0[489]|3[1248])|PCF8591|ADS1[01]1[035]|模数转换|AD转换|ADC电路/],
  ['称重',/HX711|称重|重量采集/],
  ['反射式红外',/TCRT5000|红外反射|反射式红外/],
  ['定位',/ATGM\d+|NEO(?:M)?[6789]|GPS|GNSS|北斗|卫星定位/],
  ['限位', /限位|行程开关/], ['矩阵键盘', /矩阵键|MATRIXKEY/], ['按键', /按键|独立键|按钮/],
  ['显示', /屏幕|显示|OLED|LCD|TFT|数码管|SSD1306|SH1106/], ['温湿度', /温湿度|湿温度|DHT\d|AHT\d|SHT\d|AM230/],
  ['测温',/温度|DS18B20|NTC|测温/], ['光照', /光照|光敏|BH1750|照度|光强/],
  ['时钟', /时钟|DS130[27]|DS3231|RTC/], ['蜂鸣',/蜂鸣|BUZZER|声光报警/], ['继电器',/继电器|RELAY/],
  ['电机驱动',/L298|L293|TB6612|ULN2003|电机驱动|驱动电机|^驱动(?:电路)?$/],
  ['电机',/直流电机|步进电机|风扇|马达|^电机$/], ['手势', /手势|PAJ7620|APDS9960/],
  ['红外',/红外电路|ITR20001|红外检测|红外传感|红外对射|红外测速/],
  ['舵机',/舵机|SG90|MG995|MG996/], ['超声波', /超声波|HCSR04/],
  ['人体感应',/人体|热释电|HCSR501/], ['红外避障',/红外避障|红外对管|红外寻迹/],
  ['蓝牙',/蓝牙|BLUETOOTH|HC0[56]/], ['无线网络',/WIFI|ESP8266|ESP01S/],
  ['烟雾',/烟雾|MQ2(?!\d)/], ['火焰',/火焰|FLAME/], ['水位',/水位|液位/],
  ['土壤',/土壤|湿土/], ['姿态',/MPU6050|姿态|陀螺仪/], ['语音',/语音|ASRPRO/],
  ['主控',/主控|最小系统|核心板|单片机|STM32|STC\d+|AT89|ARDUINO|ESP32/],
  ['电源',/电源|供电|稳压|AMS1117/], ['粉尘',/PM25|粉尘|颗粒物|GP2Y1010/], ['指示灯',/指示灯|发光二极管|^LED(?:电路|接口|原理图|$)/],
];
function family(text) {
  return functions.find(([,pattern])=>pattern.test(compact(text)))?.[0] || '';
}
function models(value) {
  const raw=String(value||'').normalize('NFKC').toUpperCase();
  return [...new Set((raw.match(/[A-Z][A-Z0-9]*(?:[-_][A-Z0-9]+)*/g)||[])
    .map(compact).filter(token=>token.length>=3 && /\d/.test(token)
      && !/^(?:P[A-K]?|D|A|GPIO|ADC|PWM|USART|UART|TIM|SPI|R|C|K|J|U|CN|LED|SW|Q|V|GND|VCC|IO)\d+[A-Z]?$|^I2C$/.test(token)))];
}
export function deviceNames(input='') {
  const lines=Array.isArray(input)?input:String(input).split(/[\n;；]|[、,，](?![^()（）]*[)）])/);
  return [...new Set(lines.map(item=>String(typeof item==='string'?item:item?.model || item?.name || '')
    .replace(/^\s*(?:[-*•]|\d+\s*[.、)）:：](?!\d))\s*/,'').trim()).filter(line=>line && !/^\d+$/.test(line)))];
}
export function circuitScore(name,pic) {
  if (/PCB|布局|布线/i.test(name)) return 0;
  const key=shortName(name), label=shortName(pic.label), notes=compact(pic.notes);
  const a=models(name), b=models(pic.label+' '+(pic.notes||''));
  const same=a.some(model=>b.includes(model) || b.some(other=>{
    const shorter=model.length<other.length?model:other;
    return shorter.length>=5 && /\d/.test(shorter) && (model.startsWith(other)||other.startsWith(model)) &&
      /^[A-Z]+\d?$/.test((model.length>other.length?model:other).slice(shorter.length));
  }));
  // A connector label or a generic function must not outweigh conflicting model numbers.
  const conflict=a.some(model=>b.some(other=>model!==other && model.match(/^[A-Z]+/)[0]===other.match(/^[A-Z]+/)[0]));
  if(!same && conflict) return 0;
  const kind=family(name), other=family(pic.label)||family(pic.notes);
  if (!same && kind && other && kind!==other) return 0;
  const match=kind && other===kind;
  if (key.length>=2 && key===label) return 140+(same?10:0);
  if (same) return 120+(match?10:0);
  if (key.length>=2 && label.includes(key)) return 100;
  if (key.length>=3 && notes.includes(key)) return 92;
  if (label.length>=2 && key.includes(label)) return 85;
  if (match) return 75;
  return 0;
}

export function availableCrops(files=[]) {
  return files.flatMap(file=>(file.crops||[]).filter(pic=>/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(pic?.image))
    .map(pic=>({...pic,source:file.name})));
}

// Assign only mutual, unique best matches. Leave equal candidates for manual review.
export function pairCircuits(names, crops, allowed = () => true) {
  const scores=names.map((name,i)=>crops.map(pic=>allowed(i,pic)?circuitScore(name,pic):0));
  // A repeated request in the same scope has one owner. Different board
  // filters and different channels still compete independently.
  const owners=new Set();
  scores.forEach((row,i)=>{
    const key=compact(names[i])+'|'+row.join(',');
    if(owners.has(key))row.fill(0);
    owners.add(key);
  });
  const chosen=new Map(), used=new Set();
  for(let i=0;i<names.length;i++){
    const row=scores[i], best=Math.max(0,...row), j=row.indexOf(best);
    if(!best || row.lastIndexOf(best)!==j)continue;
    if(scores.some((other,k)=>k!==i && other[j]>=best))continue;
    chosen.set(i,j);used.add(j);
  }
  return {chosen,used};
}

