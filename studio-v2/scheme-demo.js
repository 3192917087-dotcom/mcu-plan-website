// New schemes only. Separate the student's demonstration from any explicitly
// requested power hardware. The same decisions guide retrieval and retries.
const light = /(?<!O)LED|灯和|灯与|灯光|台灯|夜灯|照明|路灯|车灯|车尾灯|尾灯|转向灯|警示灯|感应灯|开灯|亮灯|关灯|灯亮|灯灭|调光|灯板|灯带|补光灯|指示灯|流水灯|信号灯|交通灯|红绿灯|声光报警/i;
const lock = /门禁|开锁|上锁|门锁|电磁(?:柜|门)?锁|电控锁|电子锁|密码锁|柜锁|锁舌|智能锁/;
const powerLight = /(?:大功率|高功率|高亮灯板|功率型|[1-9]\d*(?:\.\d+)?\s*W\b).{0,6}(?:灯|LED)|灯板(?:驱动|供电|控制器)|(?:用|接|选|带|驱动|保留|需要)(?:低压|直流|照明|白光|LED|的|实际|真实|实物|成品|单色|小型|的灯光|外置|外接|\s)*灯板|灯条(?!件)|灯带|灯环(?!境)|灯珠板|灯组供电|植物补光|补光灯板|(?:5|12|24)\s*V\s*(?:白光|白色)?\s*(?:LED|灯)|(?:LED|灯珠)\s*\d+(?:\.\d+)?\s*W/i;
const smartLight = /WS281[12]|SK6812|可编程彩灯|寻址灯|灯环(?!境)|灯带|点阵|跑马灯模块/i;
export const pumpAction = /(?<!不)(?<!不能)(?<!不许)(?<!不自动)(?:开泵|启泵|停泵|关泵|泵启停|启停泵|启动泵|关闭泵|停止泵|泵启动|泵停止|泵开启|泵关闭|泵吸水|泵补水)/;
const motorLoad = /风扇|风机|水泵|电机|马达|继电器负载|电磁阀|阀门|水阀|加热|雾化|加湿|喷灌|电动|抽水|补水|浇水|灌溉|直流泵|压缩机|排气扇/;
const actualLock = /电磁(?:柜|门)?锁|电控锁|电子柜锁|电插锁|锁线圈/;
const physicalLock = /(?:实物|真实|实际|实接|实装|接入|接上|驱动实|带动).{0,9}(?:锁|线圈)|(?:锁|线圈).{0,8}(?:实物|实装|实际接入)|必须.{0,10}(?:电磁|电控|电插).{0,2}锁|(?:不能|不用|不要|禁止|不允许)模拟/;
const negative = /(?:禁止|不再|不支持|不允许|不增加|不设置|不含|不提供|不配备|不需要|不接|不要|不用|不使用|无需|取消|不加|不带|不装|不做|不选|不配|去掉|避免|不通过|不采用|代替|替代)[^，,。；;\n]{0,10}$/;
function wants(text,rx) {
  return [...text.matchAll(new RegExp(rx.source,rx.ignoreCase?'gi':'g'))].some(m=>
    !negative.test(text.slice(0,m.index)) && !/^(?:不接|不要|不用|去掉|取消|改成|改用|换成)/.test(text.slice(m.index+m[0].length)));
}

// Keep exclusions distinct from an unspecified preference. A later instruction
// can override the title, but a comparison is never an instruction.
export function partPreference(text,pattern) {
  let preference;
  for (const clause of text.split(/[\n,，。；;]|(?:但|而)(?=是|要|改|用|使|采)/)) {
    if (/对比|比较|备选|举例|候选|仅供参考|例如|比如/.test(clause)) continue;
    for (const m of clause.matchAll(new RegExp(pattern.source,'gi'))) {
      const before=clause.slice(0,m.index).split(/改用|改为|换成|换用/).at(-1).replace(/\s/g,'');
      const after=clause.slice(m.index+m[0].length);
      preference=!(negative.test(before) || /(?:禁用|不能用|不能使用|排除|而非|不是)[^，。]{0,10}$/.test(before)
        || /^\s*(?:管|模块|板|探头|传感器)*\s*(?:不接|不要|不用|去掉|取消|禁用|改用|改为|换用|换成)/.test(after));
    }
  }
  return preference;
}
const mosPart=/(?<![a-z])MOS(?:\s*FET)?(?![a-z])|场效应管/i;
const relayIds=['P159','P160','P161','P371','P372'];

export function buildDemoPolicy(title,requirements) {
  const text=title+'\n'+requirements;
  const has=rx=>wants(text,rx);
  const hasLock=has(lock);
  const relayChoice=partPreference(text,/继电器/);
  const mosChoice=partPreference(text,mosPart);
  const explicitRelay=relayChoice===true;
  const ledLock=/(?<!O)LED.{0,9}(?:模拟|表示|代替|指示).{0,8}(?:门|锁)|(?:锁|门禁).{0,15}(?:用|通过|仅需)\s*(?:红绿|双色)?LED/i.test(text);
  const noSimulation=/(?:不能|不要|禁止|不允许|不用|拒绝)模拟/.test(text);
  const simulate=!noSimulation && /模拟(?:开锁|上锁|锁|门禁|状态)|模拟.{0,5}锁|仅演示|只演示|(?:继电器|LED).{0,8}(?:代替|替代|模拟)|(?:不接|不用|不要|无需|不装).{0,6}(?:锁|线圈)/i.test(text);
  const real=has(physicalLock) || (!/演示|模拟|模型/.test(text) && has(/(?:接|使用|选用|采用|配|驱动)?\s*12\s*V.{0,5}(?:柜锁|电磁锁|电磁柜锁|电控锁)/i));
  const lockMode=!hasLock?'none':has(/SG90|舵机|机械锁舌/i)?'servo'
    :real && !simulate?'physical':ledLock?'led':explicitRelay?'relay':'state';
  const stateLock=['state','led','relay'].includes(lockMode);
  const powered=has(powerLight)||has(smartLight);
  const explicitMos=mosChoice===true || has(/开关管|三极管/);
  const lightDemo=has(light) && !powered && !has(/(?:MOS(?:FET|管)?|灯光驱动板|继电器)[^，,。；;\n]{0,6}(?:灯|(?<!O)LED)|(?:灯|(?<!O)LED)[^，,。；;\n]{0,6}(?:MOS|继电器)/i);
  const otherLoad=has(pumpAction)||has(motorLoad) || has(/(?:排风|换气|通风|喂食|喂养|投食|投喂|窗帘|晾衣|小车|调风|浇花|给水|排水|制冷|控温|温控|控制水位|补液|调速)/);
  const other12=has(/12\s*V.{0,8}(?:风扇|电机|水泵|阀|灯|马达|输入|电源供电)/i);
  const callsForPump=has(pumpAction);
  const watering=callsForPump || has(/浇[水花]|灌溉|喷灌|补水|抽水|水泵|排水|加水|水阀|供水|滴灌|浇灌|自动养护|喷淋/);
  const monitorOnly=has(/监测|检测|显示|报警|提醒|采集|监控|测量/) && has(/花盆|花卉|盆栽|植物|土壤|水质|水位|绿植|温室|大棚|种植|湿度计/)
    && !watering && !has(/自动控制|联动控制|自动调节|环境控制|水位控制|湿度控制|控制系统/);
  const networkView=has(/(?:手机|远程|局域网|网页|Wi-?Fi|蓝牙|APP|小程序|联网|上位机).{0,14}(?:查[看询]|监测|显示|浏览|读取|获取|上传)|(?:上传|发送|显示).{0,12}(?:手机|APP|小程序|上位机)/i);
  const remoteRequest=text.replace(/(?:不要|不用|不支持|不能|不允许|不|禁止|无需)(?:远程|手机|网页|通过网络)?(?:控制|下发|操作|投食|调节|开灯|开关|设置)[^，,。；;\n]*/gi,'');
  const networkControl=wants(remoteRequest,/(?:手机|远程|局域网|网页|Wi-?Fi|蓝牙|APP|小程序|上位机|云端)[^，,。；;\n]{0,20}(?:控制|操控|下发|开关|开门|解锁|开锁|投食|投喂|调节|设置|调速|调光|启停|修改)|遥控|远控|下发指令/i);
  const ledOnly=stateLock && !explicitRelay && !otherLoad;
  const pulseLock=stateLock && has(/按键|按钮/) && has(/短时|脉冲/) && !has(/提前结束|提前上锁|再次按.*复位/);
  const relayOnly=lockMode==='relay' && !has(/(?<!O)LED|指示灯|红灯|绿灯|状态灯|声光/i);
  const rearLight=/自行车.{0,6}(?:车灯|尾灯)|转向灯/.test(text) && !has(/前灯|头灯|照明|白色|白光/);
  return {lightDemo,powered,lockMode,stateLock,ledOnly,relayOnly,pulseLock,rearLight,otherLoad,other12,monitorOnly,callsForPump,viewOnly:networkView&&!networkControl,
    explicitMos,explicitRelay,noMos:mosChoice===false,noRelay:relayChoice===false,serialLight:has(smartLight),
    externalSwitch:explicitMos||explicitRelay||has(/驱动板/),
    colorEffects:has(/RGB|三色|混色|彩色|红绿灯|交通灯|交通信号|双色/i)};
}

export function allowDemoPart(id,demo) {
  if(!demo)return true;
  if (demo.noMos && ['P162','P200','P213'].includes(id)) return false;
  if (demo.noRelay && relayIds.includes(id)) return false;
  if (!demo.serialLight && ['P133','P134','P135'].includes(id)) return false;
  if (demo.lockMode==='servo' && id==='P175') return false;
  if (demo.stateLock && !demo.otherLoad && !demo.explicitMos && !demo.powered && id==='P162') return false;
  if (demo.ledOnly && relayIds.includes(id)) return false;
  if (demo.relayOnly && ['P128','P129','P136'].includes(id)) return false;
  if (demo.rearLight && id==='P136') return false;
  if (demo.monitorOnly && ['P164','P165','P166','P167'].includes(id)) return false;
  if (demo.stateLock && (id==='P175' || id==='P189' && !demo.other12 || id==='P153' && !demo.otherLoad)) return false;
  if (!demo.powered && ['P137','P138','P384'].includes(id)) return false;
  if (demo.lightDemo && !demo.colorEffects && ['P130','P131','P132'].includes(id)) return false;
  if ((demo.lightDemo||demo.stateLock||demo.monitorOnly) && !demo.otherLoad && !demo.externalSwitch && !demo.powered) {
    if (id==='P162') return false;
    if ((!demo.stateLock||demo.lockMode==='led') && relayIds.includes(id)) return false;
  }
  return true;
}

export const partSuffix = /\s*(?:(?:[×*]|(?<![a-z])x|(?<=LED)x)\s*\d+|\d+\s*(?:套|块|片|个|只|颗|枚)|[（(](?:左|右|前|后|上|下|入口|出口|进|出|内|外)(?:侧|端|边|路)?[）)])$/i;
const bareLED = model=>/^(?:红色|绿色|白色)\s*LED$/i.test(String(model||'').replace(partSuffix,''));
const mos = /MOS(?:\s*(?:管|FET))?|灯光驱动板|LED驱动模块/i;
const lightBoard = /(?:5\s*V\s*)?(?:白光|白色)?\s*(?<!O)LED\s*灯(?:板|条(?!件))|5\s*V\s*(?:白色|白光)?\s*LED|灯板|灯带|灯条(?!件)|灯环(?!境)|WS2812/i;
const otherSwitchLoad = /水泵|雾化|风扇|风机|马达|电机|电磁阀|加热|加湿|泵|制冷|排气扇|继电器线圈/;
const drivesLamp = /MOS(?:\s*FET)?[^，。；,;\n]{0,8}(?:驱动|控制|调节|带动|接通|点亮|调光|给|为)\s*(?:普通|红色|绿色|白色|照明|台|指示)?\s*(?:灯|LED)|(?:灯|(?<!O)LED)[^，。；,;\n]{0,8}(?:通过|由|经|用|接入|接)\s*MOS/i;

export function prepareDemoParts(result,policy,partModel) {
  const {devices,functions=[]}=result;
  const demo=policy.demo;
  if(!demo)return;
  // Old "LED灯板" wording is safe to simplify only if no actual power
  // hardware was requested and no switching circuit is described.
  const text=[...devices.map(d=>d.model+' '+d.role),...functions].join('\n');
  if(demo.lightDemo && !mos.test(text) && !/继电器.{0,12}(?:灯|(?<!O)LED)|(?:灯板|台灯).{0,12}继电器/i.test(text)) {
    const lamps=devices.filter(d=>d.model.replace(partSuffix,'')===partModel('P137'));
    if (lamps.length && !/灯条(?!件)|灯带|灯环(?!境)|大功率|WS2812|外接灯板|恒流驱动/.test(text)) {
      for (const lamp of lamps) lamp.model=lamp.model.replace(partModel('P137'),partModel('P136'));
      const simplify=value=>String(value||'').replace(/(?:5\s*V\s*)?(?:白光|白色)?\s*(?<!O)LED\s*灯板|5\s*V\s*(?:白色|白光)?\s*LED|灯板/gi,'白色 LED');
      for(const device of devices)device.role=simplify(device.role);
      functions.forEach((v,i)=>functions[i]=simplify(v));
    }
  }
  for(const device of devices) {
    if (demo.stateLock && (bareLED(device.model)||/继电器/.test(device.model)) && /开锁|上锁|锁闭|锁定|解锁/.test(device.role)
        && !/模拟|表示|代表|演示|指示|示意/.test(device.role))
      device.role='模拟'+device.role;
    if (!bareLED(device.model) || /限流|板载|内置驱动|驱动板|MOS|继电器/i.test(device.role||''))continue;
    if (demo.lightDemo || demo.stateLock || !demo.powered && !demo.externalSwitch) {
      const role=(device.role||'状态指示').replace(/[，。；\s]+$/,'');
      device.role=role+(/GPIO|IO\s*口/i.test(role)?'，串联限流电阻':'，GPIO 控制并串联限流电阻');
    }
  }
}

export function demoIssues({devices,functions},policy) {
  const demo=policy.demo;
  if (!demo)return [];
  const issues=[];
  const parts=devices.map(d=>d.model+' '+(d.role||'')).join('\n');
  const models=devices.map(d=>d.model).join('\n');
  const features=functions.join('\n');
  const all=parts+'\n'+features;
  const hasLamp=devices.some(d=>bareLED(d.model))||/双色\s*LED|三色\s*LED|指示灯|交通灯模块|板载\s*LED/i.test(models);
  if (demo.noMos && (mosPart.test(models)||wants(all,mosPart)))
    issues.push('已明确不使用 MOS 管，清单、用途和功能均须删除 MOS 管及其驱动描述，保留适配负载的其他驱动');
  if (demo.noRelay && (/继电器/.test(models)||wants(all,/继电器/)))
    issues.push('已明确不使用继电器，请移除继电器及其吸合释放描述，按实际需求选择其他输出方式');
  if (demo.lightDemo && lightBoard.test(all))
    issues.push('照明演示清单改用白色 LED，GPIO 串联限流电阻，调光用 PWM。同步去除灯板、灯带和多余驱动描述');
  if (!demo.powered && (!demo.externalSwitch||demo.lightDemo) && (hasLamp||demo.lightDemo)) {
    const dedicated=devices.some(d=>/继电器|MOS|灯光驱动/i.test(d.model) && light.test(d.role||'') && !otherSwitchLoad.test(d.role||''));
    // A motor switch and its status LED can change together without one driving the other.
    if (dedicated || drivesLamp.test(all) || (mos.test(all) && !otherSwitchLoad.test(parts)))
      issues.push('普通 LED 只用主控 GPIO 和限流电阻，清单、用途和功能去掉灯的独立驱动，保留其他实际负载所需的驱动');
  }
  if (/(?:GPIO|IO口|单片机引脚|主控引脚).{0,8}直接(?:带动|驱动|供电给|接入|接).{0,6}(?:灯板|灯带|大功率|电磁锁|继电器线圈|12\s*V负载)/i.test(all))
    issues.push('主控只能给功率负载的驱动电路发控制信号，不能直接供电。普通演示改用限流小灯');
  if (demo.stateLock) {
    const lockActions=all.split(/[，。；,;\n]/).filter(line=>!/模拟|演示|示意|表示|代表|无需|不接|不用/.test(line)).join('\n');
    if(actualLock.test(models)||/12\s*V.{0,10}(?:电磁|锁|线圈)|(?:线圈|电磁锁).{0,6}(?:通电|断电|得电|失电|动作)|(?:驱动|带动|接通|吸合)(?:实际|真实)?电磁锁/i.test(lockActions)
      || !demo.other12 && /12\s*V.*(?:电源|适配器)/i.test(models) || !demo.otherLoad && /SG90|舵机/i.test(models)) {
      issues.push('门锁用指示灯或继电器通断模拟，删除实物电磁锁、额外 12 V 电源和锁舌电机，不写成真实开门');
    }
    const hasRelay=/继电器/.test(models);
    if (demo.ledOnly && hasRelay && hasLamp)
      issues.push('门禁锁状态只需一组输出。保留红绿 LED，去掉重复的继电器和吸合释放描述');
    if (demo.pulseLock && /再次.{0,5}(?:按下|按键|短按).{0,20}(?:提前|立即|中止|手动上锁)|提前.{0,6}(?:结束开锁|上锁|释放继电器)/.test(features)
        && /(?:计时|开锁|脉冲).{0,12}(?:短按|按键|再次按).{0,18}(?:忽略|不响应|保持吸合|保持当前)/.test(features))
      issues.push('开锁期间的同一个短按不能同时提前结束和保持吸合。只响应首次触发，到时自动复位');
    if (demo.relayOnly && hasRelay && devices.some(d=>bareLED(d.model)&&/开锁|上锁|解锁|锁定|锁闭/.test(d.role)))
      issues.push('直接以继电器吸合和释放表示锁状态，不再重复配置红绿 LED，状态反馈并入动作说明');
    if (demo.lockMode==='relay' && !hasRelay || demo.lockMode==='led' && !hasLamp || (!hasLamp && !hasRelay))
      issues.push(demo.lockMode==='relay'?'请用继电器吸合和释放模拟开锁及复位':'请用红绿 LED 指示开锁和上锁状态');
    if (!/模拟|代表|表示|示意|演示|指示.{0,4}锁|锁.{0,5}指示|锁.{0,8}(?:点亮|亮起|熄灭)|(?:点亮|亮起).{0,8}锁/.test(all)) issues.push('说明哪个输出模拟开锁，以及如何恢复上锁状态');
  }
  if (demo.lockMode==='physical' && !actualLock.test(models))
    issues.push('用户明确要求接实物锁，保留电磁柜锁及匹配的驱动和电源');
  if (demo.monitorOnly && (wants(features,pumpAction) || /水泵|水阀|蠕动泵/.test(models) || wants(features,/水泵|浇水|浇花|灌溉|水阀|滴灌|喷灌/)))
    issues.push('只需监测和提示，去掉未要求的浇水、灌溉或补水控制及其专用器件');
  if (demo.viewOnly && functions.some(remoteActuation))
    issues.push('联网用途是查看，只展示状态和记录。不要增加远程执行命令，保留原有本地控制');
  return issues;
}

function remoteActuation(line) {
  const affirmative=line.replace(/(?:不要|不允许|禁止|无需|不)(?:支持|提供|允许|可|能|会|可用)?(?:远程|手机|网页|发送|用户)?(?:下发|控制|操控|投食|执行|发出|发起|设置|调节|开关)[^，,。；;]*/gi,'');
  return /(?:网页|手机|远程|局域网|APP|小程序|页面|浏览器|Wi-?Fi).{0,24}(?:下发|发出指令|远程启停|控制页面|点击.{0,6}(?:投食|投喂|控制|开泵)|一键投食|远程投食|触发投食|控制水泵)|(?:接收|解析|执行).{0,9}(?:网页|手机|远程|局域网|APP|小程序).{0,7}(?:控制|投食|启动|开关)指令/i.test(affirmative);
}
