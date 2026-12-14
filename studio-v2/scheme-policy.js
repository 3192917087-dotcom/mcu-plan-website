// 仅用于新方案生成；不改变历史方案、论文资料或论文写作规则。
const CLOUD_NAMES = [
  ['OneNET', /onenet|中移物联网/i],
  ['阿里云IoT', /阿里云(?:iot)?|aliyun|alibaba\s*cloud/i],
  ['巴法云', /巴法云|bemfa/i],
  ['点灯科技 Blinker', /点灯(?:科技|平台|云)|blinker/i],
  ['私有物联网服务器', /私有物联网服务器/],
  ['腾讯云', /腾讯云|tencent\s*cloud/i],
  ['华为云', /华为云|huawei\s*cloud/i],
  ['机智云', /机智云|gizwits/i],
  ['涂鸦云', /涂鸦(?:云|智能)|tuya/i],
  ['Blynk', /blynk/i],
  ['ThingsBoard', /thingsboard/i],
  ['AWS IoT', /aws\s*iot/i],
  ['Azure IoT', /azure\s*iot/i],
];
const CLOUD_USAGE = /云平台|云端|云服务|公有云|云服务器|物联网平台|(?:上传|接入|连接|对接)(?:到|至)?云/;
const CONTROLLER_MODEL = /STM32[A-Z0-9]+|STC[A-Z0-9]+|AT89[A-Z0-9]+|ESP32(?:[-_][A-Z0-9]+)*|Arduino(?:\s+(?:UNO(?:\s*R3)?|Nano|Mega(?:\s*2560)?))?|ATmega\d+[A-Z0-9]*|RP2040|MSP430[A-Z0-9]+|PIC\d+[A-Z0-9]+/gi;
const DISPLAY_MODEL = /(?:0\.96\s*寸\s*)?OLED|LCD\s*1602|1\.8\s*寸\s*TFT|数码管/gi;
const DISPLAY_USAGE = /OLED|LCD|TFT|数码管|(?:显示|触摸|液晶|电子墨水|彩)屏|屏幕|点阵屏/i;
const DEVELOPMENT_ONLY = /(?:编译|烧录|下载程序|下载固件|生成代码|配置工程|搭建开发环境|程序调试|程序编写)/;
const APP_NAMES = [
  ['MIT App Inventor', /(?:MIT\s*)?App\s*Inventor/i],
  ['Android Studio', /Android\s*Studio/i],
  ['微信小程序', /微信小程序/],
];
const APP_USAGE = /\bAPP\b|App\s*Inventor|Android\s*Studio|微信小程序|手机(?:端|应用|远程|查看|控制|直连|连接|交互)|移动端/i;
const NETWORK_USAGE = /ESP[ -]?0?1S|ESP8266|HC[ -]?(?:05|06|08|12)\b|NRF24|SIM800|SIM900|SIM7600|EC20|EC200|W5500|ENC28J60|CC2530|SX127\d|SX126\d|Wi[ -]?Fi|无线(?:通信|传输|联网|控制|模块)|蓝牙|LoRa|ZigBee|NB[ -]?IoT|4G|5G|GSM|以太网|通信模块|联网|网络通信|远程(?:查看|控制|监测)|手机(?:端|应用|远程|查看|控制|直连|连接|交互)|移动端/i;
const COMMUNICATION_MODEL = /ESP[ -]?0?1S|ESP8266|ESP32|HC[ -]?(?:05|06|08|12)\b|NRF24|SIM800|SIM900|SIM7600|EC20|EC200|W5500|ENC28J60|CC2530|SX127\d|SX126\d|蓝牙|Wi[ -]?Fi|LoRa|ZigBee|NB[ -]?IoT|4G|5G|GSM|以太网|通信模块|无线模块/i;
const TRANSPORTS = [
  ['bluetooth', /蓝牙|Bluetooth|HC[ -]?0?[568]\b|HM[ -]?10\b|JDY[ -]?\d+|AT[ -]?09\b/i],
  ['wifi', /Wi[ -]?Fi|ESP[ -]?0?1S|ESP8266|无线局域网|设备热点/i],
];
const MODULE_RULES = [
  { key: 'bluetooth', label: '蓝牙模块', category: '蓝牙(?:通信)?模块?', defaultModel: 'HC-05', models: /HC[ -]?0?[568]\b|HM[ -]?10\b|JDY[ -]?\d+\b|AT[ -]?09\b/i, usage: /蓝牙|Bluetooth|HC[ -]?0?[568]\b|HM[ -]?10\b|JDY[ -]?\d+\b|AT[ -]?09\b/i },
  { key: 'voice', label: '语音控制模块', category: '(?:离线)?语音(?:识别|控制)?模块?', defaultModel: 'Asrpro', models: /ASR[ -]?PRO\b|LD3320\b|SU[ -]?0?[123]\b|CI[ -]?0?3T\b|LDV7\b|WTK6900\b/i, usage: /ASR[ -]?PRO|LD3320|SU[ -]?0?[123]\b|CI[ -]?0?3T\b|LDV7|语音(?:识别|控制|交互|模块)|离线语音/i },
  { key: 'motorDriver', label: '电机驱动模块', category: '(?:电机|马达|步进电机)驱动(?:芯片|模块)?', defaultModel: 'TB6612', models: /TB6612(?:FNG)?\b|L298N?\b|L293D?\b|ULN2003A?\b|DRV8833\b|L9110S?\b|A4988\b|DRV8825\b/i, usage: /TB6612|L298|L293|ULN2003|DRV8833|L9110|A4988|DRV8825|(?:电机|马达|步进).*驱动|驱动.*(?:电机|马达|步进)/i },
];

function compact(value) { return String(value || '').replace(/[\s_（）()·-]/g, '').toLowerCase(); }
function distinct(values) { return [...new Set((values || []).map(value => String(value).trim()).filter(Boolean))]; }
function clauses(text) { return String(text || '').split(/[\n，,。；;]|(?:但是|但|而)(?=(?:使用|采用|用|改用|改为|是))/).map(value => value.trim()).filter(Boolean); }
function isNegated(clause, index) {
  return /(?:不要|不用|不使用|不采用|不选(?:择)?|不需要|不依赖|不接入|不连接|不经过|不借助|不能|禁止|避免|无需|而不是|不是)[^，,。；;\n]{0,12}$/.test(clause.slice(0, index));
}

function positiveMention(text, pattern) {
  const scanner = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g');
  return clauses(text).some(clause => [...clause.matchAll(scanner)].some(match => !isNegated(clause, match.index)));
}

function modulePolicy(title, requirements) {
  return Object.fromEntries(MODULE_RULES.map(rule => {
    let specified = [];
    for (const [text, isTitle] of [[title, true], [requirements, false]]) {
      for (const clause of clauses(text)) {
        if (/用于对比|作为候选|仅供参考|比较|对比/.test(clause)) continue;
        const named = clause.match(new RegExp(`${rule.category}\\s*(?:型号)?\\s*(?:必须|固定)?\\s*(?:使用|采用|选用|用|为|是|改为|换成|指定|[:：])\\s*([A-Za-z][A-Za-z0-9]*(?:[-_][A-Za-z0-9]+)*)`, 'i'));
        const matches = [...clause.matchAll(new RegExp(rule.models.source, 'gi'))].filter(match => !isNegated(clause, match.index)
          && (isTitle || /(?:使用|采用|指定|选用|改用|改为|换成|用)[^，。；]{0,20}$/.test(clause.slice(0, match.index))
            || compact(clause) === compact(match[0]) || /^\s*(?:模块)?(?:作为|用作)/.test(clause.slice(match.index + match[0].length))));
        if (named && !isNegated(clause, named.index)) specified = [named[1]];
        else if (matches.length) specified = distinct(matches.map(match => match[0]));
      }
    }
    const stepper = rule.key==='motorDriver' && [title,requirements].some(text=>positiveMention(text,/28BYJ[- ]?48|单极性步进/i));
    const mixed = stepper && /直流(?:减速)?电机/.test(title+requirements);
    const defaults = stepper ? (mixed ? ['ULN2003','TB6612'] : ['ULN2003']) : [rule.defaultModel];
    return [rule.key, { models: specified.length ? specified : defaults, explicit: specified.length > 0 }];
  }));
}

function transportPolicy(title, requirements, selectedMode = 'auto') {
  let disabled = selectedMode === 'none';
  let required = selectedMode === 'auto'
    ? TRANSPORTS.filter(([, pattern]) => positiveMention(title, pattern)).map(([name]) => name)
    : disabled ? [] : [selectedMode];
  let forbidden = disabled ? TRANSPORTS.map(([name]) => name) : [];
  let specified = false;
  for (const clause of clauses(requirements)) {
    if (/用于对比|作为候选|仅供参考|比较|对比/.test(clause)) continue;
    if (/(?:不要|不用|不使用|不需要|禁止|无需)\s*(?:任何|所有)?\s*(?:外部|无线|网络)?通信(?:功能|模块)?/.test(clause)) {
      disabled = true;
      required = [];
      forbidden = TRANSPORTS.map(([name]) => name);
      specified = false;
      continue;
    }
    // 明确附加要求优先于“不使用通信”，但否定、对比提及不触发覆盖。
    if (disabled && [NETWORK_USAGE, APP_USAGE, CLOUD_USAGE, ...CLOUD_NAMES.map(([, pattern]) => pattern)].some(pattern => positiveMention(clause, pattern))) {
      disabled = false;
      forbidden = [];
    }
    const positive = TRANSPORTS.filter(([, pattern]) => positiveMention(clause, pattern)).map(([name]) => name);
    const negative = TRANSPORTS.filter(([, pattern]) => {
      const matches = [...clause.matchAll(new RegExp(pattern.source, 'gi'))];
      return matches.some(match => isNegated(clause, match.index));
    }).map(([name]) => name);
    if (positive.length) {
      required = specified && !/改用|改为|换成|替换为/.test(clause) ? distinct([...required, ...positive]) : positive;
      specified = true;
      forbidden = forbidden.filter(name => !positive.includes(name));
    }
    if (negative.length) {
      forbidden = distinct([...forbidden, ...negative]);
      required = required.filter(name => !negative.includes(name));
    }
  }
  return { required, forbidden, disabled };
}

function requestedModel(requirements, pattern, kind) {
  let selected = '';
  for (const clause of clauses(requirements)) {
    for (const match of clause.matchAll(pattern)) {
      if (isNegated(clause, match.index)) continue;
      const before = clause.slice(0, match.index);
      const after = clause.slice(match.index + match[0].length);
      // 对比候选、通信配套器件不能被误解为主控替换。
      const assigned = kind === 'controller'
        ? /(?:主控|单片机|控制器)(?:芯片)?[^。；;]{0,12}$/.test(before)
          || /^(?:使用|采用|用|基于|改为|换成)\s*$/.test(before)
          || /(?:必须|指定|要求)(?:要)?(?:使用|采用|用)?\s*$/.test(before)
          || /^\s*(?:作为|用作|做)(?:主控|单片机|控制器)/.test(after)
        : /(?:屏幕|显示屏|显示器)[^。；;]{0,10}$/.test(before)
          || /(?:使用|采用|改为|换成|指定)\s*$/.test(before)
          || /^\s*(?:屏幕|显示屏)/.test(after);
      if (kind === 'controller' && /(?:作为|用作|做|进行|实现)(?:WiFi|无线|蓝牙|通信|协处理)/i.test(after)) continue;
      if (assigned || compact(clause) === compact(match[0])) selected = match[0].trim();
    }
  }
  return selected;
}

export function buildSchemePolicy({ title = '', functionCount, preferences = {}, requirements = '' } = {}) {
  const fallback51 = positiveMention(title,CLASSIC_51) && !/STC(?:12|15|8[A-Z])|STM32|ESP32/i.test(title)
    ? title.match(/(?:STC(?:89|90)(?:C|LE)5[12](?:RC|RD\+?)?|AT89[CS]5[12])/i)?.[0] || 'STC89C52RC' : 'auto';
  const controller = requestedModel(requirements, CONTROLLER_MODEL, 'controller') ||
    (preferences.controller && preferences.controller!=='auto' ? preferences.controller : fallback51);
  let display = requestedModel(requirements, DISPLAY_MODEL, 'display') || preferences.display || 'auto';
  let cloudPlatforms = distinct(preferences.cloudPlatforms);
  let cloudMode = cloudPlatforms.length ? 'selected' : 'none';
  // 按附加要求的先后顺序处理明确指令；普通“手机远程查看”不等于需要云。
  for (const clause of clauses(requirements)) {
    if (/(?:不使用|不要|不用|无需|不需要|禁止)[^，,。；;\n]{0,8}(?:屏幕|显示屏|OLED|LCD|TFT|数码管)/i.test(clause)) display = 'none';
    const requestedDisplay = requestedModel(clause, DISPLAY_MODEL, 'display');
    if (requestedDisplay) display = requestedDisplay;
  }
  let hasExplicitCloudSelection = false;
  for (const clause of clauses(requirements)) {
    if (/(?:不使用|不要|不用|无需|不需要|禁止)[^，,。；;\n]{0,8}(?:云平台|云服务|云端|公有云|物联网平台)/.test(clause)) {
      cloudPlatforms = []; cloudMode = 'none'; hasExplicitCloudSelection = true;
      continue;
    }
    const rejectedNames = CLOUD_NAMES.filter(([, pattern]) => {
      const match = clause.match(pattern);
      return match && isNegated(clause, match.index);
    }).map(([name]) => name);
    if (rejectedNames.length) {
      cloudPlatforms = cloudPlatforms.filter(name => !rejectedNames.some(rejected => platformMatches(name, rejected)));
      cloudMode = cloudPlatforms.length ? 'selected' : 'none';
      hasExplicitCloudSelection = true;
    }
    const names = CLOUD_NAMES.filter(([, pattern]) => {
      const match = clause.match(pattern);
      return match && !isNegated(clause, match.index)
        && !/仅供参考|用于对比|作为候选|对比方案/.test(clause);
    }).map(([name]) => name);
    if (names.length) {
      cloudPlatforms = hasExplicitCloudSelection && cloudMode === 'selected' ? distinct([...cloudPlatforms, ...names]) : names;
      cloudMode = 'selected'; hasExplicitCloudSelection = true;
    } else if (/(?:需要|使用|采用|接入|连接|对接|上传到|上传至)[^，,。；;\n]{0,8}(?:云平台|云端|云服务|物联网平台)/.test(clause)
      && !/(?:不要|不用|不使用|无需|不需要|禁止)/.test(clause) && cloudMode === 'none') {
      cloudMode = 'generic';
    }
  }
  let appSoftware = distinct(preferences.appSoftware);
  let appMode = appSoftware.length ? 'selected' : positiveMention(title, APP_USAGE) ? 'generic' : 'none';
  let explicitAppTools = false;
  for (const clause of clauses(requirements)) {
    if (/(?:不使用|不要|不用|无需|不需要|禁止)[^，,。；;\n]{0,8}(?:APP|手机应用|手机端|移动端|小程序)/i.test(clause)) {
      appSoftware = []; appMode = 'none'; explicitAppTools = false;
      continue;
    }
    const names = APP_NAMES.filter(([, pattern]) => positiveMention(clause, pattern)).map(([name]) => name);
    if (names.length) {
      appSoftware = explicitAppTools ? distinct([...appSoftware, ...names]) : names;
      explicitAppTools = true; appMode = 'selected';
    } else if (positiveMention(clause, APP_USAGE) && appMode === 'none') appMode = 'generic';
  }
  const communicationMode = ['auto', 'bluetooth', 'wifi', 'none'].includes(preferences.communicationMode) ? preferences.communicationMode : 'auto';
  const communication = transportPolicy(title, requirements, communicationMode);
  const modules = modulePolicy(title, requirements);
  const communicationAllowed = !communication.disabled && (communication.required.length > 0 || appMode !== 'none' || cloudMode !== 'none' || positiveMention(requirements, NETWORK_USAGE) || positiveMention(title, NETWORK_USAGE));
  const configurationIssues = communication.disabled && (appMode !== 'none' || cloudMode !== 'none')
    ? ['“不使用通信”与APP或云平台配置冲突，请选择通信方式，或取消APP和云平台要求'] : [];
  const targetCount = Math.max(3, Math.min(20, Math.trunc(Number(functionCount) || 8)));
  return {
    functionCount: targetCount,
    functionCountMin: Math.max(3, targetCount - 2),
    functionCountMax: Math.min(20, targetCount + 2),
    scene: scenePolicy(title),
    adc: adcRequirements(title,requirements),
    controller, display, cloudMode, cloudPlatforms,
    programmingSoftware: distinct(preferences.programmingSoftware),
    appSoftware, appMode, communicationMode, communicationAllowed, communication, modules, configurationIssues,
  };
}

function modelMatches(actual, expected) {
  const candidate = compact(actual);
  const wanted = compact(expected);
  if (wanted === 'esp32') return /^esp32(?:$|s\d|c\d|h\d|p\d|wroom|wrover|dev|开发|最小)/.test(candidate);
  if (wanted === 'oled') return candidate.includes('oled');
  if (/^\d+(?:\.\d+)?寸oled$/.test(wanted)) return candidate.includes('oled') && candidate.includes(wanted.replace('oled', ''));
  if (wanted === 'lcd1602') return candidate.includes('lcd1602');
  if (/^\d+(?:\.\d+)?寸tft$/.test(wanted)) return candidate.includes('tft') && candidate.includes(wanted.replace('tft', ''));
  if (wanted === '数码管') return candidate.includes('数码管');
  if (wanted === 'arduino') return candidate.includes('arduino');
  if (candidate === wanted) return true;
  return candidate.startsWith(wanted) && /^(?:主控|单片机|芯片|最小系统|开发板|模块|屏幕|显示屏|板|屏)/.test(candidate.slice(wanted.length));
}

function platformMatches(text, name) {
  const known = CLOUD_NAMES.find(([canonical, pattern]) => canonical === name || pattern.test(name));
  return known ? positiveMention(text, known[1]) : compact(text).includes(compact(name));
}

function scenePolicy(title) {
  const value = String(title || '');
  if (/寝室|宿舍/.test(value)) {
    return {
      label: '寝室或宿舍管理',
      forbidden: /温室|大棚|灌溉|农田|鱼缸|水泵|车辆|汽车|停车|宠物喂养|快递分拣|充电桩/,
    };
  }
  if (/温室|大棚|农业|农田|灌溉/.test(value)) {
    return {
      label: '农业或温室管理',
      forbidden: /车辆定位|停车缴费|宠物喂养|快递分拣|寝室门禁/,
    };
  }
  if (/鱼缸|水族/.test(value)) {
    return {
      label: '水族或鱼缸管理',
      forbidden: /车辆定位|停车缴费|温室灌溉|快递分拣|寝室门禁/,
    };
  }
  return null;
}

// Only classic 51 parts without an integrated converter. Do not infer this
// from the instruction set alone (e.g. STC12C5A60S2 has its own ADC).
const CLASSIC_51=/(?:STC(?:89|90)(?:C|LE)5[12](?:RC|RD\+?)?|AT89[CS]5[12]|(?:^|[^A-Z0-9])(?:89C5[12]|805[12]|MCS-?51|51单片机|51主控|51系列|51$))(?![A-Z0-9])/i;
const controllerRole = device => /主控/.test(device.role || '') &&
  !/(?:向|至|给|与|由|到|接入|接|供|配合)主控/.test(device.role || '');
const ADC_MODEL=/(?:ADC(?:08(?:0[489]|3[1248])|1[02]\d{2})|PCF8591|ADS(?:1[01]1[035]|12\d{2}|7\d{3})|MCP3[02]0[1248]|TLC(?:549|1543)|XPT2046|MAX1(?:86|87|97)|AD7\d{3})(?!\d)/i;
const ADC_TERM=/(?:\bADC(?:\d{3,5})?\b|ADC采|ADC转|A\s*\/\s*D(?:转换|采样)?|模数转换|模拟量|模拟(?:电压|信号|输出|输入|采集|采样)|模拟端口|(?:^|[^a-z])AO(?:口|端|输出|信号|采样|采集|引脚|\b)|电阻分压|分压采样)/i;
const DIGITAL_OUT=/(?:仅|只)?(?:数字量|数字信号|数字输出|开关量|高低电平|比较器|(?:^|[^a-z])DO(?:口|端|信号|输出|引脚|\b)|I2C|I²C|UART|串口输出|自带(?:ADC|模数转换)|内置(?:ADC|模数转换))/i;
const KNOWN_DIGITAL=/(?:HX711|DHT\d+|DS18B20|BH1750|INA2\d\d|MPU6050|MAX3010\d|SHT\d+|AHT\d+|SGP30|HC-?SR0?4)/i;
const ANALOG_SOURCE=/(?:光敏电阻|热敏电阻|滑动变阻器|电位器|NTC|LM35|TMP36|ACS712|GY-?471|XGZP6847|GP2Y1010|分压式电压|电压(?:检测|采集|采样|传感器)模块|电压传感器)/i;
const DUAL_SOURCE=/(?:MQ[- ]?\d+|烟雾|气敏|土壤湿度|水位|雨滴|声音|噪[声音]|光照|火焰|气体|浊度|TDS|pH传感器|电导率)/i;
const LEVEL=/(?:浓度|百分比|模拟值|采样值|变化曲线|强度|电压值|测量值|数值|连续采集|实时采集|采集.*(?:湿度|水位|光照|浊度|电导率|酸碱度)|显示.*(?:湿度|水位|光照|浊度|电导率|酸碱度))/i;
function requestedAdc(text){
  const candidates=clauses(text).filter(line=>!/备选|对比|候选|举例/.test(line) && positiveMention(line,ADC_MODEL));
  return candidates.at(-1)?.match(ADC_MODEL)?.[0].toUpperCase() || '';
}
function analogChannels(text) {
  const count=text.match(/([一二两三四五六七八\d]+)\s*(?:路|通道)\s*(?:独立)?(?:ADC|模拟|电压|A\/D)/i)?.[1];
  return count ? Number(count)||'零一二三四五六七八'.indexOf(count.replace('两','二')) : 0;
}
function adcRequirements(title,requirements){
  const text=title+'\n'+requirements;
  return {
    requested:requestedAdc(requirements)||requestedAdc(title),
    needed:clauses(text).some(line=>!KNOWN_DIGITAL.test(line) && positiveMention(line,ADC_TERM)),
    forbidden:/(?:不要|不加|不使用|禁止|不用|无需|不需要)(?:额外|外置|外接|独立|增加|加装|使用|\s)*(?:ADC(?!\d)|模数转换|A\/D)/i.test(requirements),
    channels:analogChannels(text),
    bits:Number(text.match(/(\d+)\s*位\s*(?:精度的?)?(?:ADC|模数转换|A\/D)/i)?.[1]||0)
  };
}
function adcPlan(result,policy){
  const devices=result.devices||[], options=policy.adc||{};
  const selected=policy.controller && policy.controller!=='auto' ? policy.controller :
    (devices.find(d=>controllerRole(d) || /单片机/.test(d.role||'')) || devices.find(d=>CLASSIC_51.test(d.model||'')))?.model;
  if(!CLASSIC_51.test(selected||'') || /STC(?:12|15|8[A-Z])|STM32|ESP32/i.test(selected))return;
  const functions=(result.functions||[]).map(v=>typeof v==='string'?v:v.name||'');
  const signalLines=functions.filter(line=>!KNOWN_DIGITAL.test(line) || ANALOG_SOURCE.test(line) || DUAL_SOURCE.test(line));
  const named=options.requested||requestedAdc(signalLines.join('\n'));
  const existing=devices.filter(d=>ADC_MODEL.test(d.model||'') || /^(?:外接|外置|独立)?(?:ADC|A\/D|模数转换)(?:转换)?(?:器|模块|芯片)?$/i.test(compact(d.model)));
  let inputs=0;
  for(const device of devices){
    const model=device.model||'', description=model+' '+(device.role||'');
    if(!model || existing.includes(device) || CLASSIC_51.test(model) || KNOWN_DIGITAL.test(model))continue;
    const label=model.replace(/\s*[×x*]\s*\d+$/i,'').replace(/传感器|模块/g,'');
    const related=signalLines.filter(line=>label.length>1 && compact(line).includes(compact(label)));
    const context=[description,...related].join('\n');
    const analog=positiveMention(context,ADC_TERM);
    if(!analog && (DIGITAL_OUT.test(context)||/仅报警|仅判断|只判断|只做报警|阈值开关/.test(context)))continue;
    const sensed=ANALOG_SOURCE.test(description) || DUAL_SOURCE.test(description);
    if(positiveMention(description,ADC_TERM) || ANALOG_SOURCE.test(description) || (sensed && (analog || LEVEL.test(context)))){
      inputs+=Math.max(1,Number(model.match(/[×x*]\s*(\d+)/i)?.[1]||1));
    }
  }
  const declared=signalLines.map(analogChannels);
  const explicitlyAnalog=signalLines.some(v=>positiveMention(v,ADC_TERM) && (!DIGITAL_OUT.test(v)||/AO|模拟量|模拟电压/i.test(v)));
  if(!named && !options.needed && !inputs && !explicitlyAnalog && !existing.length && !options.channels && !declared.some(Boolean))return;
  const channels=Math.max(inputs,options.channels||0,1,...declared);
  return {existing,channels,named,forbidden:options.forbidden,bits:options.bits||0,
    builtin:signalLines.some(v=>/(?:片内|内置|内部|自带)(?:的)?(?:ADC|模数转换)|(?:主控|单片机|89[CS]5[12](?:RC)?)的?ADC(?:口|通道|引脚)/i.test(v) && !/没有|不含|未使用|不具备|无内置/.test(v))};
}

// Fill a missing conversion stage only for a newly generated scheme. Never
// mutate an imported schematic, an older saved project, or a user-selected ADC.
export function completeSchemeAdc(result,policy){
  const plan=adcPlan(result,policy);
  if(!plan || plan.forbidden || (!plan.named && plan.bits>8))return;
  const {existing,channels,named}=plan;
  if(existing.some(d=>ADC_MODEL.test(d.model)))return;
  const converter=named||'ADC0832';
  const count=converter==='ADC0832'?Math.ceil(channels/2):1;
  const record={model:converter+(count>1?'×'+count:''),role:'模数转换模块，将模拟信号转换为数字量'};
  if(existing.length)Object.assign(existing[0],record);
  else result.devices.push(record);
}

export function schemeResultIssues(result, policy) {
  const issues = [];
  const devices = Array.isArray(result?.devices) ? result.devices : [];
  const functions = Array.isArray(result?.functions) ? result.functions : [];
  const deviceText = devices.map(device => `${device.model || ''}（${device.role || ''}）`).join('\n');
  const functionText = functions.join('\n');
  const allText = `${deviceText}\n${functionText}`;
  const conversion=adcPlan(result,policy);
  if(conversion){
    const {existing,named,forbidden,builtin,bits,channels}=conversion;
    const chips=existing.filter(d=>ADC_MODEL.test(d.model));
    if(forbidden)issues.push('该 51 主控没有片内 ADC。请采用数字输出或比较器开关量，不能直接读取模拟量。');
    else if(!chips.length)issues.push('51 主控采集模拟量时须列出外接模数转换模块，按精度和通道数选择 ADC0832 等合适器件');
    if(builtin)issues.push('该 51 主控没有片内 ADC，功能中应通过器件清单内的外接 ADC 采集模拟量');
    if(named && !chips.some(d=>d.model.toUpperCase().includes(named)))issues.push('器件清单与功能描述的模数转换模块须统一为'+named);
    if(chips.length && chips.every(d=>/ADC0832/i.test(d.model))){
      const capacity=chips.reduce((n,d)=>n+2*Number(d.model.match(/[×x*]\s*(\d+)/i)?.[1]||1),0);
      if(channels>capacity)issues.push('每片 ADC0832 最多接两路单端输入，请按模拟通道数配置足够的转换模块');
      if(bits>8)issues.push('ADC0832 只有 8 位，须选择符合要求的更高分辨率转换器');
    }
  }
  const communication = policy.communication || { required: [], forbidden: [] };
  for (const [name, pattern] of TRANSPORTS) {
    if (communication.required.includes(name) && !positiveMention(functionText, pattern)) issues.push(`用户要求${name === 'bluetooth' ? '蓝牙' : 'WiFi'}通信，功能必须使用对应通信方式，不能用其他链路替代`);
    if (communication.forbidden.includes(name) && positiveMention(allText, pattern)) issues.push(`用户明确不使用${name === 'bluetooth' ? '蓝牙' : 'WiFi'}，不得加入对应模块或通信功能`);
  }
  if (communication.required.includes('bluetooth') && !communication.required.includes('wifi') && policy.cloudMode === 'none'
    && positiveMention(allText, TRANSPORTS[1][1])) issues.push('蓝牙APP应通过蓝牙链路交互，不得擅自换成WiFi或添加WiFi模块');
  if (communication.required.includes('wifi') && !communication.required.includes('bluetooth') && positiveMention(allText, TRANSPORTS[0][1])) issues.push('用户要求WiFi通信，不得擅自加入蓝牙链路');
  if (!communication.required.length) {
    const bluetoothDevice = devices.some(device => TRANSPORTS[0][1].test(`${device.model} ${device.role}`) && !/主控|单片机|开发板/.test(device.role || ''));
    const wifiDevice = devices.some(device => TRANSPORTS[1][1].test(`${device.model} ${device.role}`) && !/主控|单片机|开发板/.test(device.role || ''));
    if (bluetoothDevice && policy.cloudMode === 'none' && positiveMention(functionText, TRANSPORTS[1][1])) issues.push('器件采用蓝牙模块，APP交互功能不能改写为WiFi；请统一实际通信链路');
    if (wifiDevice && positiveMention(functionText, TRANSPORTS[0][1])) issues.push('器件采用WiFi模块，APP交互功能不能改写为蓝牙；请统一实际通信链路');
  }
  const moduleMatches = (text, model) => new RegExp(`${model.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[- ]/g, '[- ]?')}(?![A-Za-z0-9])`, 'i').test(text)
    || (compact(model) === 'uln2003' && /ULN2003A\b/i.test(text))
    || (compact(model) === 'tb6612' && /TB6612FNG/i.test(text));
  for (const rule of MODULE_RULES) {
    let expected = policy.modules?.[rule.key];
    if (!expected) continue;
    const parts = devices.map(d=>d.model).join(' ');
    if (rule.key==='motorDriver' && !expected.explicit && /28BYJ[- ]?48/i.test(parts + ' ' + functionText)) {
      const mixed = /直流(?:减速)?电机/.test(parts + ' ' + functionText);
      expected = {...expected, models:mixed ? ['ULN2003','TB6612'] : ['ULN2003']};
      if (!/ULN2003/i.test(parts)) issues.push('28BYJ-48 步进电机需要配套 ULN2003 驱动板');
    }
    const matchingDevices = devices.filter(device => rule.usage.test(`${device.model || ''} ${device.role || ''}`)
      && !/主控|主控制器|单片机|开发板/.test(device.role || ''));
    matchingDevices.forEach(device => {
      if (!expected.models.some(model => moduleMatches(device.model || '', model))) issues.push(`${rule.label}${expected.explicit ? '已明确指定' : '默认固定使用'}${expected.models.join('、')}，不得自行使用${device.model}`);
    });
    const mentioned = [...functionText.matchAll(new RegExp(rule.models.source, 'gi'))].map(match => match[0]);
    if (mentioned.some(model => !expected.models.some(expectedModel => moduleMatches(model, expectedModel)))) issues.push(`功能中的${rule.label}型号必须与${expected.models.join('、')}一致`);
    if (expected.explicit && !matchingDevices.some(device => expected.models.some(model => moduleMatches(device.model || '', model)))) issues.push(`器件清单需要采用明确指定的${rule.label}${expected.models.join('、')}`);
  }
  if (!devices.length) issues.push('方案缺少器件清单');
  const functionMin = policy.functionCountMin || Math.max(3, policy.functionCount - 2);
  const functionMax = policy.functionCountMax || Math.min(20, policy.functionCount + 2);
  if (functions.length < functionMin || functions.length > functionMax) {
    issues.push(`功能数量明显偏离参考值${policy.functionCount}，当前为${functions.length}条；应优先保留真实且符合场景的功能`);
  }
  if (policy.scene?.forbidden) {
    const unrelated = functions.filter(item => policy.scene.forbidden.test(String(item || '')));
    if (unrelated.length) issues.push(`存在与${policy.scene.label}场景不匹配的功能：${unrelated.join('；')}`);
  }
  if (functions.some(text => DEVELOPMENT_ONLY.test(text))) issues.push('编译、烧录、程序编写等开发过程不能作为独立功能');
  if (policy.controller !== 'auto') {
    if (!devices.some(device => modelMatches(device.model, policy.controller))) issues.push(`主控必须使用${policy.controller}`);
    const otherControllers = devices.filter(device => controllerRole(device) && !modelMatches(device.model, policy.controller));
    if (otherControllers.length) issues.push(`不得另加${otherControllers.map(device => device.model).join('、')}作为主控`);
    const mentioned = [...functionText.matchAll(CONTROLLER_MODEL)].map(match => match[0]);
    if (mentioned.some(model => !modelMatches(model, policy.controller)
      && !devices.some(device => modelMatches(device.model, model) && !/主控|主控制器/.test(device.role || '')))) issues.push('功能中仍使用了与指定主控不一致且未列入器件清单的型号');
  }
  if (policy.display === 'none') {
    if (DISPLAY_USAGE.test(allText)) issues.push('已选择不使用屏幕，不得加入屏幕器件或屏幕显示功能');
  } else if (policy.display !== 'auto') {
    if (!devices.some(device => modelMatches(device.model, policy.display))) issues.push(`屏幕必须使用${policy.display}`);
    if (devices.some(device => DISPLAY_USAGE.test(`${device.model} ${device.role}`) && !modelMatches(device.model, policy.display))) issues.push('不得加入未选择的其他屏幕');
    const family = /OLED/i.test(policy.display) ? 'oled' : /LCD/i.test(policy.display) ? 'lcd' : /TFT/i.test(policy.display) ? 'tft' : '数码管';
    if ([...functionText.matchAll(/OLED|LCD(?:1602|12864)?|TFT|数码管/gi)].some(match => !match[0].toLowerCase().startsWith(family))) issues.push('功能中的显示器件与所选屏幕不一致');
  }
  const usedPlatforms = CLOUD_NAMES.filter(([, pattern]) => positiveMention(allText, pattern)).map(([name]) => name);
  if (!policy.communicationAllowed) {
    const extraModules = devices.filter(device => {
      const isMainController = policy.controller === 'auto'
        ? /主控|单片机|主控制器|控制核心|开发板/.test(device.role || '')
        : modelMatches(device.model, policy.controller);
      return !isMainController && COMMUNICATION_MODEL.test(`${device.model || ''} ${device.role || ''}`);
    });
    if (extraModules.length) issues.push(`当前配置不使用外部通信，不得加入额外通信模块：${extraModules.map(device => device.model).join('、')}`);
    if (positiveMention(functionText, NETWORK_USAGE)) issues.push('当前配置不使用外部通信，不得自动增加无线联网、手机交互或远程控制功能；应补充项目本地功能');
  }
  if (policy.cloudMode === 'none') {
    if (positiveMention(allText, CLOUD_USAGE) || usedPlatforms.length) issues.push('未选择云平台且附加要求未明确需要云，不得加入云平台、云端上传或云端控制');
  } else {
    if (policy.cloudMode === 'selected') {
      policy.cloudPlatforms.forEach(name => {
        if (!platformMatches(functionText, name)) issues.push(`功能中需要说明${name}用于哪些数据上传、查看或控制`);
      });
    }
    const unexpected = usedPlatforms.filter(name => !policy.cloudPlatforms.some(selected => platformMatches(selected, name)));
    if (unexpected.length) issues.push(`不得擅自增加云平台：${unexpected.join('、')}`);
    if (policy.cloudMode === 'generic' && !positiveMention(functionText, CLOUD_USAGE)) issues.push('附加要求需要云平台，功能中应体现云端上传、查看或控制，但不要擅自指定品牌');
  }
  if (devices.some(device => CLOUD_USAGE.test(device.model) || CLOUD_NAMES.some(([, pattern]) => pattern.test(device.model)))) issues.push('云平台不能作为实体器件，应在对应功能中说明');
  if (policy.appMode === 'none') {
    if (APP_NAMES.some(([, pattern]) => positiveMention(functionText, pattern))) issues.push('未选择APP设计软件，不得自行增加自制APP或小程序的开发工具');
    if (policy.cloudMode === 'none' && positiveMention(functionText, APP_USAGE)) issues.push('未选择APP且附加要求未要求APP，不得自动加入手机APP或小程序功能');
  }
  policy.appSoftware.forEach(name => {
    const known = APP_NAMES.find(([canonical]) => canonical === name);
    if (!(known ? positiveMention(functionText, known[1]) : compact(functionText).includes(compact(name)))) issues.push(`需要体现所选${name}实现的手机或小程序交互功能`);
  });
  return distinct(issues);
}
