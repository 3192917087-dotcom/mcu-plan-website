// The same view feeds preview, clipboard and WPS. The original evidence stays
// in the project so a concise label never overwrites a pin or channel detail.
import { SCHEME_PARTS } from './scheme-parts-data.js?v=20261221-4';

const parts = new Map(SCHEME_PARTS.map(row=>[row.model,row]));
// The fallback serves saved projects that have no usable role. Context-specific
// labels (e.g. two relays attached to different loads) take precedence.
const labels = {
  主控板:'主控',显示屏:'屏幕',数码与点阵:'数字显示',按键与输入:'操作输入',无线通信:'无线通信',
  有线接口:'接口转换',定位与授时:'定位授时',时钟与存储:'数据存储',语音与音频:'音频处理',
  采样与转换:'信号转换',接口扩展:'接口扩展',灯光与提示:'灯光提示',电机与驱动:'动力输出',
  继电器与开关:'通断控制',泵阀与负载:'负载控制',小车与结构:'机械传动',电源与供电:'供电',
  基础元件:'电路配套',接线与调试:'接线调试',红外与测距:'距离检测',位置与计数:'位置检测',
  姿态与运动:'运动检测',称重与测力:'压力检测',生理信号:'生理信号',门禁与识别:'身份识别',
  视觉模块:'图像采集',温湿度与气象:'环境检测',光照与声音:'信号采集',气体与空气:'空气检测',
  农业与水质:'水质检测',液位与流量:'液位检测',电压与电流:'电量检测',
};
const fixed = {
  P053:'手柄输入',P069:'区域识别',P100:'模拟采集',P106:'电压转换',P115:'电源监测',P132:'交通指示',
  P157:'直线执行',P163:'电源开关',P178:'移动底盘',P181:'机械臂',P182:'夹持抓取',P183:'直线移动',
  P184:'皮带输送',P196:'升压供电',P206:'电源滤波',P209:'时钟振荡',P221:'电源接线',P234:'负载测试',
  P265:'加速度',P269:'冲击检测',P305:'红外测温',P373:'电机驱动',P374:'电机驱动',
  P046:'旋转调节',P051:'遥控接收',P052:'遥控发射',P060:'遥控开关',P066:'短信通知',
  P076:'电平转换',P077:'电平转换',P093:'声音采集',P094:'声音采集',P095:'音频放大',P096:'音频放大',
  P101:'模数转换',P103:'模数转换',P104:'数模转换',P105:'数模转换',P107:'阈值比较',P108:'信号放大',
  P109:'信号放大',P110:'波形输出',P111:'频率测量',P124:'脉冲输出',P158:'振动反馈',
  P166:'定量加液',P167:'水路控制',P168:'充气',P169:'气路切换',P172:'雾化加湿',P173:'加热',
  P174:'制冷',P175:'柜门上锁',P177:'移动底盘',P185:'管路连接',P186:'固定电路板',P187:'电路防护',
  P199:'过流保护',P200:'防反接',P205:'电源去耦',P211:'线圈续流',P239:'循迹检测',
  P254:'磁场检测',P255:'转速检测',P267:'方向检测',P270:'弯曲检测',P277:'力矩测量',
  P281:'脉搏采集',P282:'血氧采集',P283:'心率血氧',P284:'心电采集',P289:'扫码识别',P291:'颜色识别',
  P306:'热点定位',P310:'雨量统计',P311:'风速检测',P312:'风向检测',P314:'雷电检测',
  P315:'辐照度',P318:'紫外线',P319:'光强采集',P320:'声音检测',P321:'噪声检测',
  P324:'火焰检测',P325:'甲烷检测',P327:'酒精检测',P328:'一氧化碳',P329:'二氧化碳',
  P330:'甲醛检测',P331:'氨气检测',P332:'硫化氢',P333:'氧气检测',P335:'颗粒物',P336:'粉尘检测',
  P339:'叶面湿度',P341:'酸碱度',P342:'电导率',P343:'溶解固体',P344:'浊度检测',P345:'溶解氧',
  P354:'漏水检测',P355:'流量检测',P356:'流量检测',P357:'水压检测',P365:'一氧化碳',
  P367:'臭氧检测',P369:'积水检测',P379:'时钟校准',P385:'出粮控制',P386:'道闸控制',P387:'窗帘传动',
};
function briefModel(name) {
  // Abbreviate only unambiguous labels. Keep voltages, channels, quantities,
  // board variants and sensor packages such as the waterproof DS18B20.
  const m=name.match(/^([^×]+?)(\s*×\s*\d+)?$/);
  if(!m || !parts.has(m[1]))return name.replace(/[（(]([^（）()]+)[）)]/g,' $1').trim();
  if (/^GL5528.*LM393/i.test(m[1]))return 'GL5528 + LM393'+(m[2]||'');
  const core=m[1].replace(/^((?:ADC0832|GL5528|TCRT5000|YL-69|SEN0193|HC-SR04|ATGM336H|HC-05|APDS-9960|PAJ7620U2|DS1302|DS3231|BH1750|ESP-01S))\s*[^×]*$/i,'$1')
    .replace(/成品稳压适配器$/,'适配器').replace(/单路继电器模块$/,'单路继电器');
  return core.replace(/[（(]([^（）()]+)[）)]/g,' $1').replace(/，带/g,' 带')+(m[2]||'');
}
const short = text => /^[\p{L}\d]{2,5}$/u.test(text) &&
  !/^(?:外设|其他|模块|功能|器件|输入端|输出端|传感器|用于|负责|通过|进行|包含|提供|实现|与)|[的和及与或并为将时后由]$/.test(text);

function deviceRole({model='',role=''}, title) {
  const name = parts.has(model) ? model : model.replace(/\s*[×*]\s*\d+\s*$/, '').trim();
  const value = String(role||'').replace(/^[（(]|[）)]$/g,'').trim();
  const row=parts.get(name);
  const purpose = row?.purpose||'';
  const source = value+' '+name+' '+purpose;
  const node=value.match(/^(从控|从机|主机|主板|从板|上位机|下位机)/);
  if(node)return node[1];
  if (/^(主控|单片机主控|核心控制器)/.test(value)||row?.group==='主控板'||(!row && /^(?:STM32|STC(?:8|12|15|89)|AT89|ESP32(?!-CAM)|Arduino|RP2040)/i.test(name))) return '主控';
  if (row?.group==='显示屏'||/OLED|LCD|TFT|数码管|显示屏|点阵屏|墨水屏|彩屏|液晶屏/i.test(name)) return /数码管|点阵/.test(name)?'数字显示':'屏幕';
  // Name the physical measurement before falling back to the switch or sensor inside the module.
  if (/浮球/.test(name))return /缺水|低水位|防干转/.test(value)?'缺水检测':'液位检测';
  if (/超声波|测距/.test(name) && /液位|水位/.test(value))return '液位检测';
  if (row?.id==='P277')return fixed.P277;
  if (/点阵模块/.test(name))return '点阵显示';
  if (/HX711|称重模块/i.test(name)) return /粮仓|粮桶/.test(value)?'余粮称重':/食碗|食盆/.test(value)?'食盆称重':'称重';
  if (/继电器|MOS(?:FET|管)|开关驱动/i.test(name)) {
    const load = value.match(/水泵|风扇|风机|电机|水阀|气泵|阀门|加热|灯光|照明|加湿|门锁|补光|排风|补水|灌溉|浇水|雾化|电磁阀/);
    if (/风扇|风机/.test(value)&&/水泵|加湿|加热/.test(value))return '负载控制';
    if(load)return load[0]+'控制';
    return short(value)?value:'通断控制';
  }
  if (/ESP[- ]?0?1S?|ESP8266|Wi-?Fi/i.test(name)) return '无线通信';
  if (/HC[- ]?0[56]\b|蓝牙|HM-?10/i.test(name)) return '蓝牙通信';
  if (/TCRT[- ]?5000|反射式红外/i.test(name)) return /循迹|寻迹/.test(source)?'循迹检测':/计数/.test(value)?'反射计数':'靠近检测';
  if (/DS18B20/i.test(name)) return /水温|水箱|水体|鱼缸/.test(value+' '+title)?'水温检测':'温度检测';
  if (/DHT\d+|SHT\d+|AHT\d+|温湿度/i.test(name)) return /土壤/.test(name)?'土壤温湿度':'温湿度';
  if (/ADC0?8|ADS1[01]|模数转换/i.test(name)) return '模数转换';
  if (/(?:YL[- ]?69|土壤湿度)/i.test(name))return '土壤湿度';
  if (/按键|按钮|键盘/.test(name)) {
    if (/键盘/.test(name) && /密码/.test(source)) return '密码输入';
    if (short(value)) return value;
    if (/阈值|上下限|上限|下限/.test(value)) return /切换|手动/.test(value)?'参数设置':'阈值设置';
    if (/切换.*模式|模式切换/.test(value))return '模式切换';
    return '手动操作';
  }
  if (/蜂鸣器/.test(name)) return short(value)&&/报警|提醒|提示/.test(value)?value:/警|超限/.test(source)?'声音报警':'声音提示';
  if (/LED|指示灯/i.test(name)) {
    if (/模拟.{0,6}(?:锁|门)|开锁|关锁|拒绝/.test(source)) return /红|拒绝|失败/.test(source)?'拒绝提示':'开锁指示';
    if (/报警|警示|超限/.test(value))return '报警指示';
    if (/拒绝|失败/.test(value))return '拒绝提示';
    if (/灯光提醒|灯光提示|提醒灯|提醒指示|提醒信号/.test(value))return '提醒指示';
    if (/照明|台灯|灯光|亮度|补光|调光/.test(value))return /补光/.test(value)?'补光':'照明';
    return short(value)?value:'状态指示';
  }
  if (/电源适配器|适配器|电池盒|电池组|充电宝|供电模块|电源模块/.test(name))return /水泵|电机|柜锁|风扇/.test(value)?value.match(/水泵|电机|柜锁|风扇/)[0]+'供电':'总电源';
  if (short(value)) return value;
  if (fixed[row?.id]) return fixed[row.id];
  const rules = [
    [/光敏|光照|BH1750|GL55/i,'光照检测'],[/超声波|测距|HC-SR04|VL53L/i,'测距'],
    [/PAJ7620|手势/i,'手势识别'],[/RFID|RC522|刷卡/i,'刷卡识别'],[/指纹/,'指纹识别'],
    [/GPS|北斗|ATGM|NEO-6/i,'卫星定位'],[/DS13[02]|DS3231|实时时钟/i,'时钟计时'],
    [/EEPROM|AT24|存储|SD卡/i,'数据存储'],[/步进.*驱动|ULN2003/i,'步进驱动'],
    [/电机驱动|TB6612|L298|DRV88/i,'电机驱动'],[/步进电机/,'步进执行'],
    [/舵机|SG90|MG996/i,/投喂|出粮|投料/.test(source)?'出粮控制':/道闸|抬杆/.test(source)?'道闸控制':'角度控制'],
    [/直流水泵|潜水泵|水泵/,/浇水|灌溉/.test(source+title)?'浇水':'抽水'],
    [/风扇|风机/,/降温/.test(source)?'通风降温':'通风'],[/直流电机|减速电机/,'动力输出'],
    [/行程开关|限位开关/,'限位检测'],[/干簧管|门磁/,'开合检测'],[/水位|液位/,'液位检测'],
    [/可燃气|燃气|烟雾|MQ-?2\b/i,'气体检测'],[/称重/,'称重'],[/红外/,'红外检测'],
    [/语音识别|ASR/i,'语音识别'],[/语音播放|播报|DFPlayer/i,'语音播报'],[/喇叭|扬声器/,'声音播放'],
    [/电源|稳压|降压/,'稳压供电'],[/无线|通信|通讯/,'数据通信'],[/存储/,'数据存储'],
  ];
  for (const text of [name, value, purpose]) {
    const hit = rules.find(([rx])=>rx.test(text));
    if(hit)return hit[1];
  }
  const core = value.replace(/^(?:用于|负责|实现|进行|实时|系统|提供|检测|采集)+/,'').split(/[，。；、与和及/]/)[0].replace(/(?:传感器|模块|装置|功能|信号|数值|数据)$/,'').trim();
  if(short(core))return core;
  if(short(purpose))return purpose;
  const quantity=source.match(/流量|雨滴|压力|速度|转速|倾角|姿态|心率|血氧|振动|温度|湿度|液温|电流|电压|声音|噪声|距离|烟雾|火焰|气压|颜色|浊度|电量|亮度|酒精/);
  if(quantity)return quantity[0]+'检测';
  if(labels[row?.group])return labels[row.group];
  // Keep a useful, complete verb phrase instead of cutting a sentence at character five.
  const phrase=source.match(/[\p{Script=Han}]{2,3}(?:检测|控制|转换|采集|识别|驱动|调节|报警|监测|测量|提示|供电|传输|处理|计数|保护)/u)?.[0];
  if(phrase&&!/^(?:负责|实现|用于|通过|进行|提供|的|和|对|将)/.test(phrase))return phrase;
  if(/采集|传感|检测|读取|监测|探头/.test(source))return '信号采集';
  if(/控制|驱动|动作|输出|启动/.test(source))return '执行控制';
  return '';
}

const order=['检测','控制','操作','显示','报警','通讯','记录','供电'];
const categories=/^(?:【|\[)?(检测|监测|采集|控制|操作|设置|显示|报警|告警|提醒|通信|通讯|记录|供电)(?:功能)?(?:[】\]]\s*|[：:]\s*|\s+[-—]\s*)/;
const names={监测:'检测',采集:'检测',设置:'操作',告警:'报警',提醒:'报警',通信:'通讯'};
function classify(line) {
  const head=line.split(/[，。；,;]/,1)[0];
  const remote=/手机|APP\b|蓝牙|Wi-?Fi|无线|远程|局域网|上报|上传|下发|推送|联网|断网|云端|HC-?05|ESP-?0?1S|MQTT|LoRa|通信|通讯/i;
  const act=/投食|喂食|开帘|关帘|开盖|关盖|启[停动]|开[启关]|闭合|联动|通断|调速|停机|运转|抬杆|落杆|放行|开锁|解锁|上锁|停泵|开泵|照明|亮灯|点亮|熄灭|正转|反转|调光|开合|出粮|投喂|收回|控制(?:电机|灯|继电器|舵机|水泵|风扇|LED)|自动(?:调节|浇水|灌溉|通风|关闭|切换)/i;
  const detect=/检测|采集|测量|测距|读取|监测|识别|测得|感应|采样|称重|计数/;
  const alarm=/报警|告警|警报|提醒|蜂鸣|警示|消音|静音|预警|鸣叫/;
  if (/^(?:报警|蜂鸣器|警报|警示灯)/.test(head))return '报警';
  if (/调高|调低|提高|降低|调节|调速|停机|停止.{0,3}(?:风扇|水泵)/.test(line) && /手势|风扇|档位/.test(line) && !/手机|远程|通过蓝牙|下发/.test(line))return '控制';
  if(remote.test(head)||/上传|下发|手机端|推送至|断网|断连/.test(line))return '通讯';
  if(/^(?:使用|通过|利用)?(?:\d+(?:\.\d+)?\s*英?寸\s*)?(?:OLED|LCD|TFT|屏幕|显示屏|数码管|界面|显示|实时显示)/i.test(head))return '显示';
  if(/^(?:使用|通过|利用)?(?:独立)?(?:加键|减键|模式键|设置键|确认键|按键|按钮|短按|长按|双击|触摸|旋转编码器)/.test(head) &&
     /调整|调高|调低|阈值|上限|下限|模式|设置|去皮|清零|页面|参数|确认|修改|切换|菜单/.test(head) && !/水泵|启停|启动|熄灭/.test(head))return '操作';
  if(/(?:(?:探头|目标|白卡|手指|红外).{0,22}(?:靠近|移开|接近|经过|遮挡)|(?:靠近|接近).{0,15}探头)/.test(head) && !act.test(line))return '检测';
  if(/^(?:使用|通过)?(?:SD卡|存储|记录|保存|查询|统计|导出|历史)/i.test(head))return '记录';
  if(alarm.test(head) && !/启动水泵|启动风扇|停泵|停机|切断电源/.test(head))return '报警';
  if (detect.test(head) && /显示/.test(line) && !act.test(head) && !/启动|吸合|停机|停泵|停止|控制|点亮|投喂|投食|调节|提高|降低|自动/.test(line.split(/[，,]/).slice(1).join('')))return '检测';
  if (/调[高低节].{0,7}(?:转速|风速|亮度|风力)|开灯|关灯/.test(line) || act.test(head) || act.test(line) && !/仅显示|显示.{0,8}(?:启停|启动|开关|通断)状态/.test(line)) return '控制';
  if(alarm.test(line))return '报警';
  if(detect.test(head))return '检测';
  if(remote.test(line))return '通讯';
  if(/显示|屏幕|OLED|LCD/i.test(head))return '显示';
  if(/记录|存储|回看|查询/.test(line))return '记录';
  if(/设置|设定|按键|切换模式|调节阈值|修改/.test(line))return '操作';
  if(detect.test(line))return '检测';
  return '控制';
}

const groupNames = {
  检测:'数据采集', 控制:'运行控制', 操作:'按键操作', 显示:'状态显示',
  报警:'异常报警', 通讯:'数据通讯', 记录:'数据记录', 供电:'电源管理',
};

// A saved scheme can predate feature titles. Use only objects and actions
// already in each line, without inventing thresholds, interfaces or hardware.
function actionHeading(kind,line) {
  if(kind==='检测'){
    if(/温湿度|温度.{0,5}湿度/.test(line))return '温湿度检测';
    if(/光照|亮度|光敏/.test(line))return '光照检测';
    if(/土壤湿度/.test(line))return '湿度检测';
    if(/水温|温度/.test(line))return /水温/.test(line)?'水温检测':'温度检测';
    if(/水位|液位/.test(line))return '液位检测';
    if(/重量|称重/.test(line))return '重量检测';
    if(/手势/.test(line))return '手势识别';
    if(/刷卡|卡号/.test(line))return '刷卡识别';
    if(/靠近|接近/.test(line))return '靠近检测';
  }
  if(kind==='控制'){
    if(/亮度|调光|灯光|照明|白色\s*LED/i.test(line)){
      if(/手动模式|亮度键|加键|减键/.test(line))return '手动调光';
      if(/光照|自动模式/.test(line))return '自动调光';
      return '灯光控制';
    }
    if(/风扇|风机/.test(line)&&!/水泵/.test(line))return '风扇控制';
    if(/水泵|浇水|灌溉/.test(line)&&!/风扇/.test(line))return '水泵控制';
    if(/投食|投喂|出粮/.test(line))return '投喂控制';
    if(/窗帘|开帘|关帘/.test(line))return '窗帘控制';
  }
  if(kind==='操作'){
    if(/切换.{0,7}模式|模式.{0,6}切换/.test(line))return '模式切换';
    if(/阈值|上限|下限/.test(line))return '阈值设置';
  }
  if(kind==='显示'&&/OLED|LCD|屏幕/i.test(line))return '屏幕显示';
  if(kind==='报警'&&/消音|解除/.test(line))return '报警与解除';
  if(kind==='通讯'){
    if(/蓝牙|HC-?0[56]/i.test(line))return '蓝牙通讯';
    if(/局域网|热点|Wi-?Fi/i.test(line))return '无线通讯';
  }
  return groupNames[kind];
}

// A feature often mentions other functions as side effects. Prefer a
// specific heading over a keyword in the body when determining the order.
function featureCategory(name, fallback) {
  if (/蓝牙|局域网|Wi-?Fi|无线|远程|断网|上传|收发|通[信讯]/i.test(name)) return '通讯';
  if (/检测|采集|监测|测量|识别|验证|称重|测距/.test(name)) return '检测';
  if (/显示|指示|屏显/.test(name)) return '显示';
  if (/报警|警报|告警|消音|提醒|预警/.test(name)) return '报警';
  if (/设置|模式切换|按键操作|参数调节|阈值调节|去皮/.test(name)) return '操作';
  if (/调光|调速|开灯|关灯|投食|投喂|控制|停机|开合|限位|联动/.test(name)) return '控制';
  return fallback;
}

function featureName(label,line,suggested) {
  const text=String(suggested||'').trim();
  if (/^[\p{L}\d·+\-]{3,8}$/u.test(text) && !/^(?:功能|功能点|第?[一二三四五六七八九十\d]+项|(?:检测|控制|显示|通讯|通信|报警|操作|记录)功能)/.test(text)) return text;
  return actionHeading(label,line);
}

export function presentScheme(data={}) {
  const devices=(data.devices||[]).map(d=>({model:briefModel(String(d.model||'').trim()),fullModel:d.model,role:deviceRole(d,data.title||'')})).filter(d=>d.model);
  const buckets=new Map();
  for (const [index,item] of (data.functions||[]).entries()) {
    let line=String(typeof item==='string'?item:item?.name||item?.description||'').trim();
    const tag=line.match(categories)?.[1];
    line=line.replace(categories,'').trim();
    if(!line)continue;
    const label=names[tag]||tag||classify(line);
    const name=featureName(label,line,data.functionTitles?.[index]);
    if(!buckets.has(name))buckets.set(name,{label:data.functionTitles?.[index]===name?featureCategory(name,label):label,heading:name+'：',lines:[]});
    buckets.get(name).lines.push(line.replace(/[，；,;。]+$/,'')+'。');
  }
  const groups=[...buckets.values()].sort((a,b)=>order.indexOf(a.label)-order.indexOf(b.label));
  // Do not lose an LED wiring constraint when it originally lived only in role.
  if((data.devices||[]).some(d=>/^(?:红色|绿色|白色)?\s*LED\b/i.test(d.model)&&/GPIO|IO\s*口/i.test(d.role)&&/限流电阻/.test(d.role)) &&
      !(data.functions||[]).some(f=>/限流电阻/.test(f?.name||f))) {
    const lines=groups.flatMap(({lines})=>lines.map((text,i)=>({text,i,lines})));
    const match=lines.find(({text})=>/(?:LED|指示灯|灯光|照明).{0,12}(?:点亮|熄灭|调亮|亮度|升一档|开关)|(?:点亮|调节|调暗|熄灭).{0,8}(?<!O)LED\b/i.test(text))
      || lines.find(({text})=>/白色\s*LED|红色\s*LED|绿色\s*LED|(?<!O)LED\b|指示灯|灯光/i.test(text));
    if(match)match.lines[match.i]=match.text.replace(/。$/,'。LED 经限流电阻接 GPIO。');
  }
  return {title:data.title,devices,groups};
}

export const deviceText = d => d.model+(d.role?'（'+d.role+'）':'');
export function compactSchemeText(data) {
  const view=presentScheme(data);
  return [view.title,'','器件',view.devices.map(deviceText).join('、'),'','功能',
    ...view.groups.flatMap(group=>group.lines.map((line,i)=>(i?'　'.repeat(group.heading.length):group.heading)+line))].join('\n');
}
