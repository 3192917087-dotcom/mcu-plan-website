import { allowDemoPart, partPreference, partSuffix, prepareDemoParts } from './scheme-demo.js?v=20261221-4';
// New schemes only. Do not reinterpret imported schematics or saved projects.
import { SCHEME_PARTS } from './scheme-parts-data.js?v=20261221-4';

const parts = new Map(SCHEME_PARTS.map(row => [row.id, row]));
export const partModel = id => parts.get(id).model;
const eligible = row => ['通过', '待审'].includes(row.status) && row.scope !== '制作配套';
const key = text => String(text || '').normalize('NFKC').toUpperCase()
  .replace(/英寸/g, '寸').replace(/[\s_()（）·-]/g, '');
const byName = new Map();
for (const row of SCHEME_PARTS) {
  // Keep the first occurrence of a canonical name, e.g. the two DS1302 uses.
  for (const name of [row.model, row.model.replace(/（[^（）]+）$/, '')]) {
    if (!byName.has(key(name))) byName.set(key(name), row);
  }
}
const requestCodes = text => [...String(text).matchAll(/(?<![a-z0-9])(?:[a-z]{1,12}[-_ ]?\d[a-z0-9]*(?:[-_][a-z0-9]+)*|28BYJ[-_ ]?48)(?![a-z0-9])/gi)];
function specifiedCodes(title, requirements) {
  const result = new Set();
  for (const text of [title, requirements]) {
    for (const line of text.split(/[\n,，。；;]|(?:但|而)(?=是|要|改|用|采)/)) {
      if (/对比|比较|备选|举例|候选|仅供参考|例如|比如/.test(line)) continue;
      for (const m of requestCodes(line)) {
        const before = line.slice(0, m.index), after = line.slice(m.index + m[0].length);
        const code = key(m[0]);
        const rejected = /(?:不用|不要|不选|无需|不需要|禁止|不使用|避免|不采用|取消|代替|替代|去掉|而非|排除|不是)[^，。]{0,10}$/.test(before)
          || /^.{0,5}(?:改用|改成|换成|改为|替换为|不要|取消)/.test(after);
        if (rejected) result.delete(code);
        else result.add(code);
      }
    }
  }
  return result;
}

// A task-specific cut of the sheet keeps context small. Only the model and
// purpose are given to the generator. No spreadsheet notes or stale pin data.
const base = ['P001','P022','P041','P125','P128','P129','P159','P162','P188'];
const topics = [
  [/温湿度|温度|测温|温控|恒温|供暖|环境|温室|大棚|水温|鱼缸|冷藏|通风|风扇|调风/, 'P172 P297 P298 P299 P361 P170 P173 P300'],
  [/水质|水位|补水|加水|鱼缸|水箱|漏水|供水|抽水|水泵|排水|用水|灌溉|浇[花水]/, 'P164 P167 P347 P349 P355 P243'],
  [/土壤|温室|大棚|农业|灌溉|绿植|花盆|浇[花水]|园艺|种植/, 'P337 P164 P317 P362 P138 P309'],
  [/手势|挥手|调风/, 'P261 P142 P146 P170'],
  [/灯|亮度|光照|照明|窗帘|光敏/, 'P316 P317 P362 P136 P137 P131 P134 P076 P077'],
  [/计时|定时|时钟|打卡|考勤|日期|药盒|喂食|投喂|投食|闹钟|提醒|日历|预约/, 'P080 P083'],
  [/识别|开锁|门禁|电子锁|密码|刷卡|读卡|打卡|考勤|储物柜/, 'P285 P043 P153 P252 P083'],
  [/电磁锁|电磁柜锁|柜锁|锁舌|电控锁|12\s*V/i, 'P175 P189'],
  [/称重|重量|称量|喂食|投喂|投食|定量|电子秤/, 'P272 P153 P142 P146'],
  [/烟雾|火灾|燃气|气体|空气|消防|火焰|粉尘/, 'P322 P323 P324 P170 P141'],
  [/车辆|闸|停车|计数|垃圾桶|开盖|感应|人体|靠近|红外|避障|测距|车位/, 'P235 P243 P237 P246 P153 P238'],
  [/语音|播报|说话|声控|报时/, 'P088 P089 P097 P090 P091'],
  [/小车|小船|循迹|机器人|避障|减速电机|测速/, 'P143 P145 P146 P239 P240 P235 P243 P255 P177'],
  [/电机|舵机|滑轨|窗帘|晾衣|调速|步进|升降|开合|机械臂|风扇|通风/, 'P142 P144 P146 P149 P150 P153 P250 P170 P309'],
  [/定位|轨迹|防丢|导航|GPS|北斗/i, 'P067 P068'],
  [/心率|健康|脉搏|运动|姿态|跌倒|倾斜|计步|震动|振动|防盗/, 'P281 P282 P283 P265 P266 P263'],
  [/串口|总线|转接|协议|多路|电平/, 'P071 P072 P073 P076 P077 P380'],
  [/电压|电流|功率|电量|电表|电位器|电源|采样/, 'P047 P112 P113 P114 P195 P193'],
  [/存储|采集记录|日志|掉电|保存|历史记录/, 'P083 P084 P087'],
];
const groupHints = [
  [/土壤|光合|水质|浊度|酸碱|溶氧|电导|TDS|pH值/i,'农业与水质'],
  [/气体|甲醛|粉尘|一氧化碳|二氧化碳|气敏|颗粒物|空气质量|空气污染|气象站/,'气体与空气'],
  [/风向|风速计|雨量|气象|气压|热电偶|红外测温/,'温湿度与气象'],
  [/采样|模数|ADC|模拟量|数模|波形/i,'采样与转换'],
  [/摄像|拍照|图像|视觉|颜色识别|抓拍/,'视觉模块'],
  [/指纹|刷卡|人脸|门禁|扫码|读卡/,'门禁与识别'],
  [/水位|流量|液位|液体|水压/,'液位与流量'],
  [/蓝牙|无线|联网|物联网|手机|远程|Wi-?Fi|LoRa|4G|ZigBee/i,'无线通信'],
  [/彩屏|触摸屏|液晶屏|显示屏|TFT/i,'显示屏'],
  [/车轮|推杆|减速|转动|机械臂|双极步进|舵机/,'电机与驱动'],
  [/姿态|倾斜|加速度|振动|六轴/,'姿态与运动'],
  [/压力|测力|压差|力矩|平台秤|四角支撑/,'称重与测力'],
  [/编码器|霍尔|磁铁|计数|限位|转速/,'位置与计数'],
  [/灯带|灯光|照明|点阵|指示灯/,'灯光与提示'],
  [/电源|稳压|供电|电池|充电|太阳能/,'电源与供电'],
];
const special = [
  {id:'P261', primary:'PAJ7620U2', other:'APDS9960', match:/PAJ[- ]?7620(?:U2)?|APDS[- ]?9960/gi},
  {id:'P337', primary:'YL69', other:'SEN0193', match:/YL[- ]?69|SEN[- ]?0193/gi},
  {id:'P080', primary:'DS1302', other:'DS3231', match:/DS[- ]?1302|DS[- ]?3231/gi},
];
const is51 = c => /^(?:STC(?:89|90)|AT89|51单片机)/i.test(c);
const is3v = c => /^(?:STM32|ESP32|RP20)/i.test(c);
function matchesSelection(row, policy, text) {
  if (!eligible(row) || !allowDemoPart(row.id,policy.demo)) return false;
  if (row.group === '显示屏' || row.group === '数码与点阵') {
    if (policy.display==='数码管' && !/八位|共阴|一位/.test(text)) return row.id==='P035';
    if (policy.display === 'none') return false;
    if (policy.display !== 'auto') return key(row.model).includes(key(policy.display));
  }
  if (row.group === '无线通信') {
    if (!policy.communicationAllowed) return false;
    if (row.id === 'P057' && /^ESP32/i.test(policy.controller) && !policy.externalWifi) return false;
    if (policy.communication.required.includes('bluetooth') && !policy.communication.required.includes('wifi')
      && policy.cloudMode === 'none' && row.id === 'P057') return false;
    if (policy.communication.required.includes('wifi') && !policy.communication.required.includes('bluetooth')
      && ['P055','P056'].includes(row.id)) return false;
  }
  // The user's standard HX711 purchase is one complete scale assembly.
  if (['P081','P271','P274'].includes(row.id)) return false;
  if (row.id==='P277' && !/力矩|力臂/.test(text)) return false;
  if (row.id==='P273' && !/四角|四只半桥|平台秤/.test(text)) return false;
  if (row.id==='P275' && !/拉力|拉压|全桥/.test(text)) return false;
  if (row.id==='P236' && (policy.proximityDemo || !/热释电原理|热释电运动检测原理/.test(text))) return false;
  if (/^P10[0-3]$|^P099$/.test(row.id) && (policy.adc.forbidden || (policy.adc.switchOnly && !policy.adc.external && !policy.adc.requested))) return false;
  if (row.group==='主控板' && policy.controller!=='auto') {
    if (row.id==='P358' && !/裸片|裸件|DIP[- ]?40/i.test(text)) return false;
    if (policy.controller==='ESP32') return row.id==='P007' || text.includes(row.model);
    return key(row.model).startsWith(key(policy.controller)) || text.includes(row.model);
  }
  if (['P125','P159'].includes(row.id) && is51(policy.controller)) return false;
  if (['P099','P100','P101','P102','P103'].includes(row.id) && is3v(policy.controller)
    && !(policy.adc.external || policy.adc.requested || policy.adc.bits>12 || policy.adc.channels>10)) return false;
  return true;
}

export function buildPartsSelection(title, requirements, policy) {
  const text = title+'\n'+requirements;
  const requested = specifiedCodes(title, requirements);
  const capacitiveSoil=partPreference(text,/SEN[- ]?0193(?:\s*电容式)?|电容式(?=.{0,5}土壤)|(?<=土壤.{0,6})电容式/i);
  if (capacitiveSoil===false) requested.delete('SEN0193');
  const preferred = new Set(base);
  const exact = new Set();
  const activeGroups = new Set(groupHints.filter(([rx])=>rx.test(text)).map(([,group])=>group));
  const controller = policy.controller;
  if (controller!=='auto') {
    const spec = controller==='ESP32' ? (Array.from(requested).find(s=>s.startsWith('ESP32') && s!=='ESP32') || key(partModel('P007'))) : key(controller);
    requested.add(spec);
  }
  if (policy.display!=='auto' && policy.display!=='none') {
    const row=SCHEME_PARTS.find(r=>key(r.model).includes(key(policy.display)));
    if(row)preferred.add(row.id);
  }
  if (controller==='auto' && policy.communicationAllowed) preferred.add('P007');
  if (is51(controller)) {
    preferred.add('P126');preferred.add('P160');
    if (!policy.adc.switchOnly && !policy.adc.forbidden) preferred.add('P099');
  }
  if (policy.communicationAllowed) {
    preferred.add('P055');preferred.add('P057');
    if (/低功耗蓝牙|\bBLE\b/i.test(text))preferred.add('P056');
  }
  if (policy.proximityDemo)preferred.add('P235');
  if (policy.demo.lightDemo) preferred.add('P136');
  if (policy.demo.powered && !policy.demo.serialLight) preferred.add('P137');
  if (policy.demo.lockMode==='physical') { preferred.add('P175'); preferred.add('P189'); }
  for (const [rx,ids] of topics) if(rx.test(text))for(const id of ids.split(' '))preferred.add(id);
  const shortlist = [];
  const allowedAlternatives={};
  // A specific alternate part number in the request can select one candidate
  // from a multi-part cell. Do not promote a shared controller or board chip.
  for (const row of SCHEME_PARTS) {
    if (!eligible(row) || !row.alternative || !allowDemoPart(row.id,policy.demo)) continue;
    for (const alt of row.alternative.split('、')) {
      const selected=requestCodes(alt).some(m=>{
        const code=key(m[0]);
        return code.length>=4 && requested.has(code) && !byCode.has(code)
          && !key(row.model).includes(code) && !['LCD1602','SSD1306','ESP32','STM32'].includes(code);
      });
      if (selected) { allowedAlternatives[row.id]=alt; break; }
    }
  }
  for (const row of SCHEME_PARTS) {
    if (!matchesSelection(row,policy,text)) continue;
    const codeMatch = requestCodes(row.model).some(m=>requested.has(key(m[0]))) || (row.id==='P007' && /^ESP32$/i.test(controller));
    if (codeMatch || text.includes(row.purpose) || text.includes(row.model)) exact.add(row.id);
    else if (!preferred.has(row.id) && !activeGroups.has(row.group) &&
      !row.purpose.split(/与|及|或|和|、|[（ ）]/).some(w=>w.length>=2&&text.includes(w))) continue;
    shortlist.push(row);
  }
  // Stable worksheet order breaks ties; a matching device has priority over
  // unrelated commonly used parts. Keep alternate models out of default lists.
  const rank = row => exact.has(row.id)?0:preferred.has(row.id)?1:row.status==='通过'?2:row.tier==='常用'?3:row.tier==='按需'?4:5;
  shortlist.sort((a,b)=>rank(a)-rank(b));
  const options={};
  for(const rule of special){
    const row=parts.get(rule.id);
    if(requested.has(rule.other) || (rule.id==='P337' && capacitiveSoil)){
      allowedAlternatives[rule.id]=row.alternative;
    }
  }
  for (const id of Object.keys(allowedAlternatives)) {
    const row=parts.get(id);
    if (row.group==='主控板' && controller!=='auto' && !key(allowedAlternatives[id]).startsWith(key(controller))) {
      delete allowedAlternatives[id];
      continue;
    }
    options[row.purpose]=allowedAlternatives[id];
  }
  for (const row of shortlist.slice(0,72)) {
    const purpose = row.id==='P272' ? '称重套装（含传感器）' : row.purpose;
    options[purpose]=allowedAlternatives[row.id] || row.model;
  }
  return { options, requested:[...requested], allowedAlternatives };
}

// Resolve a short model number only when the table gives it a single meaning.
// Do not replace a different chip just because it has the same purpose.
const byCode = new Map();
for (const row of SCHEME_PARTS.filter(eligible)) {
  const m = requestCodes(row.model)[0];
  if (!m || m.index > 6 || m[0].length<4) continue;
  const code=key(m[0]);
  if (byCode.has(code) && byCode.get(code)?.model!==row.model) byCode.set(code,null);
  else byCode.set(code,row);
}
const commonNames = [
  [/^(?:STM32|STM32F103C8T6)(?:最小系统板|开发板|核心板)?$/, 'P001'],
  [/^STC89C52RC/, 'P003'], [/^DHT11(?:温湿度|传感|模块|数字|$)/, 'P297'],
  [/^ESP32(?:S3(?:N16R8)?)?(?:最小系统板|开发板|核心板)?$/, 'P007'],
  [/^(?:0\.96寸?)?(?:OLED|SSD1306)(?!.*(?:1\.3|0\.91))/, 'P022'],
  [/^LCD1602A?(?!.*I[²2]C)/, 'P025'], [/^1\.8寸?TFT/, 'P028'],
  [/^(?:独立|机械|轻触|四路|三路|单路|四个|4路|3路|4个|普通|实体)*(?:按键|按钮)(?:组|模块|开关)?$/, 'P041'],
  [/^ASRPRO/, 'P088'], [/^HC05(?:蓝牙|模块|$)/, 'P055'], [/^(?:MF)?RC522/, 'P285'],
  [/^ATGM336H?(?:北斗|GPS|定位|模块|$)/, 'P067'],
  [/^TB6612(?:FNG)?(?:驱动|电机|模块|双路|$)/, 'P146'], [/^ULN2003A?(?:驱动|步进|模块|$)/, 'P150'],
  [/^SG90(?:舵机|微型|小型|$)/, 'P153'], [/^EEPROM(?:模块)?$/, 'P083'],
  [/^无源蜂鸣器/, 'P127'],
  [/^(?:5V)?(?:微型|直流|小型|潜水)*(?:水泵|潜水泵)(?:模块)?$/, 'P164'],
  [/^(?:5V)?(?:微型|小型|直流|两线|无刷|散热)*风扇(?:模块)?$/, 'P170'],
  [/^(?:5V)?(?:超声波)?(?:加湿器|雾化片|加湿模块)$/, 'P172'],
  [/^TT(?:双轴)?(?:直流)?(?:减速)?电机$/, 'P143'],
  [/^(?:130型?)?(?:小型|微型)?直流小?电机$/, 'P142'],
  [/^(?:5V)?(?:白光)?LED(?:灯板|照明灯|照明模块|灯条|灯珠板)$/, 'P137'],
  [/^(?:3\.3V)?(?:N沟道)?MOS(?:FET|管)?(?:开关|功率|驱动)*(?:模块|板)?$/, 'P162'],
  [/^(?:微动)?限位开关(?:模块)?$/, 'P250'],
];
function findPart(name,role,controller,policy) {
  const k=key(name);
  if (byName.has(k)) return byName.get(k);
  if (/^(?:低电流|小功率|普通|单颗|小型|直插|5MM)*(?:白色?|红色?|绿色?)?(?:光)?LED(?:指示灯|灯珠|小灯|灯)?(?:串联限流电阻|配限流电阻)?$/.test(k))
    return parts.get(/红/.test(k)?'P128':/绿/.test(k)?'P129':'P136');
  if (/^LED(?:灯|指示灯)?(?:红色?|绿色?|白色?)$/.test(k))
    return parts.get(/红/.test(k)?'P128':/绿/.test(k)?'P129':'P136');
  for (const [id,alt] of Object.entries(policy.catalog.allowedAlternatives)) {
    if (k===key(alt) || requestCodes(alt).some(m=>k===key(m[0]))) return {...parts.get(id),model:alt};
  }
  for(const rule of special) {
    if (k.startsWith(rule.other) && !/[A-Z0-9]/.test(k.charAt(rule.other.length))) return {...parts.get(rule.id),model:parts.get(rule.id).alternative};
  }
  if (/^(?:3\.3V|5V)?(?:单路)?(?:带驱动)?继电器(?:模块|板)?$/.test(k))
    return parts.get(/5V/.test(k) || (!/3\.3V/.test(k)&&is51(controller))?'P160':'P159');
  if (/^(?:3\.3V|5V)?(?:有源)?蜂鸣器(?:模块)?$/.test(k))
    return parts.get(/5V/.test(k) || (!/3\.3V/.test(k)&&is51(controller))?'P126':'P125');
  if (/^(?:GL5528)?光敏电阻|^GL5528/.test(k)) return parts.get(/LM393|开关量|数字输出|\bDO\b/i.test(name+' '+role) || policy.adc.switchOnly?'P316':'P362');
  if (/^DS18B20/.test(k)) return parts.get(/防水|水温|液温|鱼缸/.test(name+role)?'P299':'P361');
  if (/HX711/.test(k) && /称重|应变|电子秤/.test(k)) return parts.get('P272');
  if (/^HX711(?:模块|称重|压力|放大|采集|$)/.test(k)) return parts.get('P272');
  if (/^(?:\d+(?:\.\d+)?(?:KG|公斤|千克))?(?:小型电子秤|单点|电阻应变式|应变式)?称重(?:梁|传感器|片|模块|套件)$/.test(k)) return parts.get('P271');
  const alias=commonNames.find(([pattern])=>pattern.test(k));
  if (alias) return parts.get(alias[1]);
  const codes=requestCodes(name);
  if (codes.length===1 && codes[0].index<=6) return byCode.get(key(codes[0][0]));
}

function mergeScaleKit(devices,scaleItems) {
  if (!scaleItems.length) return;
  const specialKit=devices.some(d=>/HX711/i.test(d.model) && !scaleItems.includes(d));
  if (specialKit && scaleItems.every(d=>!d.model.includes('HX711'))) {
    for (const item of scaleItems) devices.splice(devices.indexOf(item),1);
    return;
  }
  const quantity = Math.max(...scaleItems.map(d=>Number(d.model.match(/(?:[×*]|(?<![A-Za-z])[xX])\s*(\d+)$|(\d+)\s*套$/)?.slice(1).find(Boolean))||1));
  const distinctPlaces = scaleItems.some(d=>/粮仓|料仓/.test(d.role)) && scaleItems.some(d=>/食盆|食碗/.test(d.role));
  const count = distinctPlaces && scaleItems.filter(d=>d.model.includes('HX711')).length>=2 ? Math.max(2,quantity) : quantity;
  const first=scaleItems[0];
  first.model=partModel('P272') + (count>1?' ×'+count:'');
  first.role = count===2 && distinctPlaces ? '分别检测粮仓和食盆的重量'
    : scaleItems.map(d=>d.role).find(r=>r && /重量|余量|去皮|称量|称重|净重/.test(r) && !/称重梁|传感器|桥路|放大|转换|HX711/.test(r)) || '称重';
  for (const item of scaleItems.slice(1)) devices.splice(devices.indexOf(item),1);
}

export function prepareSchemeParts(result,policy) {
  const issues=[];
  const devices=result.devices;
  const catalog=policy.catalog;
  const controller=devices.find(d=>/主控/.test(d.role))?.model || policy.controller;
  const seen=new Set();
  const scaleItems=[];
  for (const d of devices) {
    const model=String(d.model||'').trim();
    const suffix=model.match(partSuffix)?.[0] || '';
    const name=suffix?model.slice(0,-suffix.length):model;
    const row=byName.get(key(model)) || findPart(name,d.role||'',controller,policy);
    if (row && eligible(row)) {
      d.model=row.model+(key(model)===key(row.model)?'':suffix);
      if (row.group==='主控板' && /^ESP32/i.test(row.model) && policy.controller==='ESP32'
        && row.id!=='P007' && !catalog.requested.includes(key(row.model))) issues.push('ESP32 主控默认采用 '+partModel('P007'));
      if (['P271','P272','P274'].includes(row.id)) scaleItems.push(d);
      seen.add(row.id);
    } else if (row || !requestCodes(name).some(m=>catalog.requested.includes(key(m[0])))) {
      issues.push('“'+model+'”'+(row?'是制作工具，不能充当方案器件':'未匹配选型表，请从 catalog.options 逐字复制合适的型号，功能描述同步修改'));
    }
  }
  mergeScaleKit(devices,scaleItems);
  prepareDemoParts(result,policy,partModel);
  const add=(id,role)=>devices.push({model:partModel(id),role});
  if (seen.has('P137') && !policy.demo.lightDemo && !devices.some(d=>/MOS|继电器|LED驱动|灯板驱动/i.test(d.model))) {
    if (policy.demo.explicitRelay && !policy.demo.explicitMos && !policy.demo.otherLoad &&
      !/调光|调节亮度|PWM/i.test(result.functions.join('\n'))) {
      add(is51(controller)?'P160':'P159','控制白光 LED 通断');
    } else if (!policy.demo.noMos) add('P162','控制白光 LED 负载');
    else issues.push('已排除 MOS 管，请按白光 LED 负载及控制方式列出适配的驱动模块');
  }
  if (seen.has('P175') && !policy.demo.stateLock && !seen.has('P189')) add('P189','单独为 12 V 柜锁供电');
  if (seen.has('P177') && seen.has('P143')) {
    const kit=devices.find(d=>d.model===partModel('P177'));
    const motors=devices.filter(d=>d.model.startsWith(partModel('P143')));
    if (kit && motors.length===1 && (/[×*x]\s*2$|2个$/i.test(motors[0].model) || /两只|左右/.test(motors[0].role))) {
      kit.role='套件内两台 TT 电机分别驱动左右车轮';
      devices.splice(devices.indexOf(motors[0]),1);
    }
  }
  return [...new Set(issues)];
}

export function catalogIssues({devices,functions},policy) {
  if (!policy.catalog) return [];
  const issues=[];
  const all=[...devices.map(d=>d.model+' '+(d.role||'')),...functions].join('\n');
  for (const rule of special) {
    const override=policy.catalog.allowedAlternatives[rule.id];
    if ([...all.matchAll(rule.match)].some(m=>key(m[0])===(override?rule.primary:rule.other)))
      issues.push('清单、用途和功能统一使用'+(override||partModel(rule.id))+'，按实际接口描述');
  }
  for(const [id,alt] of Object.entries(policy.catalog.allowedAlternatives)) {
    if (special.some(rule=>rule.id===id)) continue;
    if (devices.some(d=>key(d.model)===key(partModel(id)))) issues.push('该用途已明确指定 '+alt+'，请同步更新器件及功能描述');
  }
  for (const clause of all.split(/[，。；,;\n]/)) {
    if (/DS[- ]?1302/i.test(clause) && /I[²2]C|IIC|SDA|SCL/i.test(clause) && !/OLED|显示|BH1750|EEPROM|温湿度|手势/i.test(clause))
      issues.push('DS1302 时钟模块使用三线串行接口 CE、I/O、SCLK');
    if (/YL[- ]?69.{0,8}电容式|电容式.{0,8}YL[- ]?69|SEN0193.{0,8}电阻式/i.test(clause))
      issues.push('土壤湿度模块的采集原理与选型不符，请核对电阻式和电容式');
  }
  if (/ESP32[- ]?S3/i.test(all) && /经典蓝牙|蓝牙串口透传|\bSPP\b/i.test(all) && !/HC[- ]?0[56]/i.test(all))
    issues.push('ESP32-S3 片内蓝牙采用 BLE，经典蓝牙串口需外接 HC-05');
  return [...new Set(issues)];
}
