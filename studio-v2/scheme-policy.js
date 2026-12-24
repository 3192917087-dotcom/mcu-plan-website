import { normalizeThresholds, thresholdIssues } from './scheme-thresholds.js?v=20261224-2';
import { keyActionIssues } from './control-consistency.js?v=20261222-3';
import { buildDemoPolicy, demoIssues, pumpAction } from './scheme-demo.js?v=20261224-2';
import { buildPartsSelection, catalogIssues, missingExplicitModels, specifiedCodes, prepareSchemeParts as resolveParts } from './scheme-catalog.js?v=20261224-2';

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
const CONTROLLER_MODEL = /STM32[A-Z0-9]*|STC[A-Z0-9]+|AT89[A-Z0-9]+|ESP32(?:[-_][A-Z0-9]+)*|Arduino(?:\s+(?:UNO(?:\s*R3)?|Nano|Mega(?:\s*2560)?))?|ATmega\d+[A-Z0-9]*|RP2040|MSP430[A-Z0-9]+|PIC\d+[A-Z0-9]+/gi;
const DISPLAY_MODEL = /(?:0\.96\s*(?:英)?寸\s*)?OLED|LCD\s*1602|1\.8\s*(?:英)?寸\s*TFT|数码管/gi;
const DISPLAY_USAGE = /OLED|LCD|TFT|数码管|(?:显示|触摸|液晶|电子墨水|彩)屏|屏幕|点阵屏/i;
const DEVELOPMENT_ONLY = /(?:编译|烧录|下载程序|下载固件|生成代码|配置工程|搭建开发环境|程序调试|程序编写)/;
const APP_NAMES = [
  ['MIT App Inventor', /(?:MIT\s*)?App\s*Inventor/i],
  ['Android Studio', /Android\s*Studio/i],
  ['微信小程序', /微信小程序/],
];
const APP_USAGE = /\bAPP\b|App\s*Inventor|Android\s*Studio|微信小程序|手机(?:端|应用|远程|查看|控制|直连|连接|交互)|移动端/i;
const NETWORK_USAGE = /ESP[ -]?0?1S|ESP8266|HC[ -]?(?:05|06|08|12)\b|NRF24|SIM800|SIM900|SIM7600|EC20|EC200|W5500|ENC28J60|CC2530|SX127\d|SX126\d|Wi[ -]?Fi|无线(?:通信|传输|联网|控制|模块)|蓝牙|\bBLE\b|LoRa|ZigBee|NB[ -]?IoT|4G|5G|GSM|以太网|通信模块|联网|网络通信|远程(?:查看|控制|监测)|手机(?:端|应用|远程|查看|控制|直连|连接|交互)|移动端/i;
const COMMUNICATION_MODEL = /ESP[ -]?0?1S|ESP8266|ESP32|HC[ -]?(?:05|06|08|12)\b|NRF24|SIM800|SIM900|SIM7600|EC20|EC200|W5500|ENC28J60|CC2530|SX127\d|SX126\d|蓝牙|Wi[ -]?Fi|LoRa|ZigBee|NB[ -]?IoT|4G|5G|GSM|以太网|通信模块|无线模块/i;
const TRANSPORTS = [
  ['bluetooth', /蓝牙|Bluetooth|\bBLE\b|HC[ -]?0?[568]\b|HM[ -]?10\b|JDY[ -]?\d+|AT[ -]?09\b/i],
  ['wifi', /Wi[ -]?Fi|ESP[ -]?0?1S|ESP8266|无线局域网|设备热点/i],
];
const MODULE_RULES = [
  { key: 'bluetooth', label: '蓝牙模块', category: '蓝牙(?:通信)?模块?', defaultModel: 'HC-05', models: /HC[ -]?0?[568]\b|HM[ -]?10\b|JDY[ -]?\d+\b|AT[ -]?09\b/i, usage: /蓝牙|Bluetooth|HC[ -]?0?[568]\b|HM[ -]?10\b|JDY[ -]?\d+\b|AT[ -]?09\b/i },
  { key: 'voice', label: '语音控制模块', category: '(?:离线)?语音(?:识别|控制)?模块?', defaultModel: 'Asrpro', models: /ASR[ -]?PRO\b|LD3320\b|SU[ -]?0?[123]\b|CI[ -]?0?3T\b|LDV7\b|WTK6900\b/i, usage: /ASR[ -]?PRO|LD3320|SU[ -]?0?[123]\b|CI[ -]?0?3T\b|LDV7|语音(?:识别|控制|交互|模块)|离线语音/i },
  { key: 'motorDriver', label: '电机驱动模块', category: '(?:电机|马达|步进电机)驱动(?:芯片|模块)?', defaultModel: 'TB6612', models: /TB6612(?:FNG)?\b|L298N?\b|L293D?\b|ULN2003A?\b|DRV8833\b|L9110S?\b|A4988\b|DRV8825\b/i, usage: /TB6612|L298|L293|ULN2003|DRV8833|L9110|A4988|DRV8825|(?:电机|马达|步进).*驱动|驱动.*(?:电机|马达|步进)/i },
];

function compact(value) { return String(value || '').replace(/英寸/g,'寸').replace(/[\s_（）()·-]/g, '').toLowerCase(); }
function distinct(values) { return [...new Set((values || []).map(value => String(value).trim()).filter(Boolean))]; }
function clauses(text) { return String(text || '').split(/[\n，,。；;]|(?:但是|但|而)(?=(?:使用|采用|用|改用|改为|是))/).map(value => value.trim()).filter(Boolean); }
function isNegated(clause, index) {
  const before=clause.slice(0,index);
  return /(?:不要|不用|不做|不使用|不采用|不选(?:择)?|不需要|不依赖|不接入|不连接|不经过|不借助|不能|禁止|避免|无需|而不是|不是|不外接|不外置|不另加|不另接|不加装|不允许)[^，,。；;\n]{0,12}$/.test(before) ||
    (/不\s*$/.test(before) && /^(?:外接|外置|另加|另接|加装|扩展)/.test(clause.slice(index)));
}

function positiveMention(text, pattern) {
  const scanner = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g');
  return clauses(text).some(clause => [...clause.matchAll(scanner)].some(match => !isNegated(clause, match.index)));
}

function modulePolicy(title, requirements, customModels) {
  return Object.fromEntries(MODULE_RULES.map(rule => {
    let specified = [];
    for (const [text, isTitle] of [[title, true], [requirements, false]]) {
      for (const clause of clauses(text)) {
        if (/用于对比|候选|仅供参考|比较|对比|备选|可选|举例|例如|比如|二选一|均可/.test(clause)) continue;
        // Keep a custom model next to its category, in either word order.
        const associated = customModels.filter(model => {
          const escaped = model.replace(/[^A-Za-z0-9_-]/g, '\\$&');
          const match = clause.match(new RegExp('(?:^|[^a-z0-9_-])'+escaped+'\\s*(?:(?:模块)?(?:作为|用作|做))?\\s*'+rule.category,'i'));
          return match && !isNegated(clause,match.index);
        });
        const named = clause.match(new RegExp(`${rule.category}\\s*(?:型号)?\\s*(?:必须|固定)?\\s*(?:使用|采用|选用|用|为|是|改为|换成|指定|[:：])\\s*([A-Za-z][A-Za-z0-9]*(?:[-_][A-Za-z0-9]+)*)`, 'i'));
        const matches = [...clause.matchAll(new RegExp(rule.models.source, 'gi'))].filter(match => !isNegated(clause, match.index)
          && (isTitle || /(?:使用|采用|指定|选用|改用|改为|换成|用)[^，。；]{0,20}$/.test(clause.slice(0, match.index))
            || compact(clause) === compact(match[0]) || /^(?:蓝牙|语音|电机驱动)/.test(clause.slice(match.index + match[0].length)) || /^\s*(?:模块)?(?:作为|用作)/.test(clause.slice(match.index + match[0].length))));
        if (associated.length) specified = associated;
        else if (named && !isNegated(clause, named.index)) specified = [named[1]];
        else if (matches.length) specified = distinct(matches.map(match => match[0]));
      }
    }
    const stepper = rule.key==='motorDriver' && [title,requirements].some(text=>positiveMention(text,/28BYJ[- ]?48|单极性步进/i));
    const mixed = stepper && /直流(?:减速|小)?电机/.test(title+requirements);
    const ble = rule.key==='bluetooth' && positiveMention(title+' '+requirements,/低功耗蓝牙|\bBLE\b/i);
    const defaults = ble ? ['JDY-23'] : stepper ? (mixed ? ['ULN2003','TB6612'] : ['ULN2003']) : [rule.defaultModel];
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
    if (/备选|对比|候选|举例|仅供参考/.test(clause)) continue;
    for (const match of clause.matchAll(pattern)) {
      if (isNegated(clause, match.index)) continue;
      const before = clause.slice(0, match.index);
      const after = clause.slice(match.index + match[0].length);
      // 对比候选、通信配套器件不能被误解为主控替换。
      const assigned = kind === 'controller'
        ? /(?:主控|单片机|控制器)(?:芯片)?[^。；;]{0,12}$/.test(before)
          || /^(?:使用|采用|用|基于|改用|改为|换成|优先使用|需要使用|选用|需要)\s*$/.test(before)
          || /(?:必须|指定|要求)(?:要)?(?:使用|采用|用)?\s*$/.test(before)
          || /^\s*(?:作为|用作|做)(?:主控|单片机|控制器)/.test(after)
        : /(?:屏幕|显示屏|显示器)[^。；;]{0,10}$/.test(before)
          || /(?:使用|采用|改用|改为|换成|指定|选用)\s*$/.test(before)
          || /^\s*(?:屏幕|显示屏)/.test(after);
      if (kind === 'controller' && /(?:作为|用作|做|进行|实现)(?:WiFi|无线|蓝牙|通信|协处理)/i.test(after)) continue;
      if (assigned || compact(clause) === compact(match[0])) selected = match[0].trim();
    }
  }
  return selected;
}

export function buildSchemePolicy({ title = '', functionCount, countMode, preferences = {}, requirements = '', requirementBrief = null } = {}) {
  const fallback51 = positiveMention(title,CLASSIC_51) && !/STC(?:12|15|8[A-Z])|STM32|ESP32/i.test(title)
    ? title.match(/(?:STC(?:89|90)(?:C|LE)5[12](?:RC|RD\+?)?|AT89[CS]5[12])/i)?.[0] || 'STC89C52RC' : 'auto';
  const explicitController = requestedModel(requirements, CONTROLLER_MODEL, 'controller');
  const selectedController = preferences.controller && preferences.controller!=='auto' ? preferences.controller : '';
  const titleController = requestedModel(title,CONTROLLER_MODEL,'controller')
    || [...title.matchAll(CONTROLLER_MODEL)].find(m=>!isNegated(title,m.index) && !/作为通信|用作通信/.test(title.slice(m.index+m[0].length)))?.[0];
  const chosen = explicitController || selectedController || titleController || fallback51;
  const controller = /^STM32$/i.test(chosen)
    ? [selectedController,titleController].find(c=>/^STM32[A-Z]\d/i.test(c)) || 'STM32F103C8T6' : chosen;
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
    if (/(?:不使用|不要|不用|无需|不需要|禁止|不开发|不做|不设计)[^，,。；;\n]{0,8}(?:APP|手机应用|手机端|移动端|小程序)/i.test(clause)) {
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
  const selection = specifiedCodes(title, requirements, requirementBrief);
  const modules = modulePolicy(title, requirements, selection.explicitModels);
  const communicationAllowed = !communication.disabled && (communication.required.length > 0 || appMode !== 'none' || cloudMode !== 'none' || positiveMention(requirements, NETWORK_USAGE) || positiveMention(title, NETWORK_USAGE));
  const configurationIssues = communication.disabled && (appMode !== 'none' || cloudMode !== 'none')
    ? ['“不使用通信”与APP或云平台配置冲突，请选择通信方式，或取消APP和云平台要求'] : [];
  const targetCount = Math.max(3, Math.min(20, Math.trunc(Number(functionCount) || 8)));
  const demo = buildDemoPolicy(title,requirements);
  const policy = {
    functionCount: targetCount,
    // In automatic mode the keyword count is only a planning hint. Don't
    // rewrite a good project because its title did not list every action.
    functionCountMin: countMode === 'random' || demo.pulseLock ? 3 : Math.max(3, targetCount - 2),
    functionCountMax: countMode === 'random' ? (String(requirements || '').trim() ? 20 : 12) : Math.min(20, targetCount + 2),
    scene: scenePolicy(title),
    thresholdOptions: {
      explicitBand: /双阈值|两个阈值|回差|滞回|上下限.{0,8}(?:启停|启动|停机|控制)|两限之间/.test(requirements),
      explicitBoundary: /等于|相等|严格|恰好|刚好|边界|保持原|[<>=≤≥]|高于|低于|达到|超过|以下|以上/.test(requirements),
    },
    demo,
    adc: adcRequirements(title,requirements),
    proximityDemo: positiveMention(title+'\n'+requirements,PIR_DEMAND),
    requirements: { // only flags, never promote optional or excluded features
      fan: /风扇|调风|风速调节/.test(title) && !positiveMention(title+' '+requirements,/换向|反转|反向送风|双向通风/),
      bin: /垃圾桶/.test(title),
      feeding: /喂食|投喂|投食|喂养/.test(title) || positiveMention(requirements,/定时投食|自动投喂|定量投粮|定时投喂|自动喂食/),
      feedingIndicator: /(?:指示灯|LED|继电器).{0,10}(?:模拟|代替|表示).{0,8}(?:投食|出粮|喂食|投喂)|(?:投食|出粮|投喂).{0,9}(?:只用|仅用|用).{0,6}(?:指示灯|LED|继电器).{0,6}模拟/i.test(requirements),
      offlineLocal: positiveMention(requirements,/(?:断网|掉线|联网失败|网络(?:中断|断开)|离线时|无网络).{0,16}(?:正常|继续|仍|也能|自动|运行|可用|工作|本地|可操作)/),
      watering: /浇水|灌溉|浇花/.test(title+requirements) && !/光照.{0,8}(?:联动|浇水条件)|光照充足|强光|弱光/.test(requirements),
      fillTank: /水箱|水位/.test(title) && positiveMention(requirements+' '+title,/补水|进水/),
      dryRunProtection: /泵|浇水|灌溉|浇花/.test(title+' '+requirements) &&
        positiveMention(title+' '+requirements,/缺水(?:时|后|自动|立即|强制|保护|则|就|要|需|必须|报警|并|，|、|\s){0,6}(?:停泵|停机|禁止(?:启泵|开泵)|停止(?:水泵|浇水|灌溉)|关闭水泵)|(?:水泵|泵的?)防干转/),
      constrainedButtons: /(?:[一二两三四五六七八九十\d]+|单|双|多)\s*(?:个|只|枚|路|组)?(?:独立|机械|轻触|实体)?(?:按键|按钮|键)|(?:按键|按钮|键数)\s*(?:数量|限制|不超过|为|共|×|x|\*)?\s*[一二两三四五六七八九十\d]|复用|共用|一键多用|矩阵键|键盘/.test(title+' '+requirements),
      manualPump: /水箱|水位|水泵|补水|浇水|灌溉/.test(title+' '+requirements) &&
        positiveMention(title+'\n'+requirements,/(?:手动|按键|按钮).{0,8}(?:启停|开关|开启和关闭|启动和停止|控制)(?:小?水泵|泵|补水)|(?:水泵|补水).{0,4}手动(?:启停|开关|控制)/),
      parking: /停车|车位|道闸/.test(title),
      curtain: /窗帘|晾衣/.test(title),
      medication: /药盒|服药/.test(title),
      spoken: positiveMention(title+'\n'+requirements,/播报|语音(?:报时|提醒|提示)/),
      alarm: /烟雾|火灾|燃气|气体报警/.test(title),
      demoLight: /台灯|夜灯|照明/.test(title),
    },
    externalWifi: positiveMention(title+'\n'+requirements, /ESP[- ]?(?:01S|8266)|外接(?:独立)?Wi-?Fi/i),

    controller, display, cloudMode, cloudPlatforms,
    programmingSoftware: distinct(preferences.programmingSoftware),
    appSoftware, appMode, communicationMode, communicationAllowed, communication, modules, configurationIssues,
    proximityPolarity: /高电平|低电平/.test(requirements),
    phoneBluetooth: communication.required.includes('bluetooth') && positiveMention(title+'\n'+requirements,/手机|移动端/),
    excludePhone: /(?:不要|不用|不使用|无需|禁止|不允许|不需要)(?:任何|使用|接入|连接|通过)?(?:手机|移动端)(?!\s*(?:APP|应用|软件))/i.test(requirements),
  };
  policy.catalog = buildPartsSelection(title,requirements,policy,selection);
  return policy;
}

function modelMatches(actual, expected) {
  const candidate = compact(actual);
  const wanted = compact(expected);
  if (wanted === 'stm32') return candidate.startsWith('stm32');
  if (wanted === 'esp32s3') return /^esp32s3(?:$|n\d|开发板)/.test(candidate);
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
const controllerRole = device => /(?:^|作为|担任|用作|充当|负责|承担|第二)(?:系统|整机|中央|核心|辅助)?(?:主控(?:制器|芯片|单片机|模块|板|核心)?|控制核心|核心控制器)(?=$|[，,。；、\s]|负责|完成|承担|用于|执行)/.test(device.role || '');
const PIR_PART=/(?:HC[-_ ]?SR[-_ ]?50[15]|AM[-_ ]?312|SR[-_ ]?602|D203S|(?<![a-z])PIR(?![a-z])|热释电|人体(?:感应)?红外(?!测温|温度)|红外人体(?!测温|温度)|人体感应模块)/i;
const PIR_DEMAND=new RegExp(PIR_PART.source+'|人体(?:感应|检测|靠近|运动检测)|人来灯亮|感应人体|人员靠近|有人靠近|红外感应灯','i');
const TCRT=/TCRT[-_ ]?5000/i;
const INTEGRATED_ADC=/(?:STM32|^ESP32|STC12C5A60S2|Arduino\s*(?:UNO|Nano|Mega)|ATmega328|RP2040)/i;
const ADC_MODEL=/(?:ADC(?:08(?:0[489]|3[1248])|1[02]\d{2})|PCF8591|ADS(?:1[01]1[035]|12\d{2}|7\d{3})|MCP3[02]0[1248]|TLC(?:549|1543)|XPT2046|MAX1(?:86|87|97)|AD7\d{3})(?!\d)/i;
const EXTERNAL_ADC=/(?:外置|外接|独立|扩展)(?:的)?(?:ADC|A\/D|模数转换)|(?:ADC|A\/D|模数转换)(?:转换)?(?:模块|芯片|板)/i;
function isConverter(device){
  const model=compact(device.model);
  if(/XPT2046/i.test(model) && /触摸|触控/.test(model+device.role))return false;
  if(/PCF8591/i.test(model) && /数模转换|DAC/i.test(model+device.role) && !/模数转换|ADC/i.test(model+device.role))return false;
  return ADC_MODEL.test(model) || /^(?:外接|外置|独立|通用)?(?:adc|a\/d|模数转换|模拟数字转换)(?:转换)?(?:器|模块|芯片|板)?(?:[×x*]\d+)?$/i.test(model);
}
function excludedModel(text,index){
  // Only an explicit, adjacent exclusion counts. “不用外接ADC0832，使用
  // ADS1115” must still report a missing ADS1115.
  return /(?:不使用|不采用|不需要|无需|禁止|不用|不要|不能|不允许|不|省去|取消|去掉)(?:另行|额外|另加|再加|独立|使用|添加|增加|采用|加装|外接|外置|的|\s)*$/.test(text.slice(Math.max(0,index-24),index));
}
function converterClaims(text, devices){
  // XPT2046 touch controllers and a PCF8591 used as a DAC are not extra ADC boards.
  for (const d of devices) {
    const code=compact(d.model).match(/xpt2046|pcf8591/i)?.[0];
    if (code && !isConverter(d)) text=text.replace(new RegExp(code,'gi'),'');
  }
  const normalized=text.replace(/\b(ADC|ADS|MCP|PCF|TLC|XPT|MAX|AD)[ -]+(?=\d)/gi,'$1');
  return [...normalized.matchAll(new RegExp(ADC_MODEL.source,'gi'))].some(m=>!excludedModel(normalized,m.index)) || externalAdcMention(text);
}
function selectedMcu(devices,policy) {
  const chosen=policy.controller;
  const actual=devices.find(d=>chosen && chosen!=='auto' && modelMatches(d.model,chosen)) ||
    devices.find(d=>/^(?:STM32|ESP32|STC\d|AT89|Arduino|RP2040|ATmega|MSP430|PIC\d)/i.test(d.model) || CLASSIC_51.test(d.model)) || devices.find(controllerRole);
  return actual?.model || (chosen==='auto'?'':chosen);
}
const ADC_TERM=/(?:\bADC(?:\d{3,5})?\b|ADC采|ADC转|A\s*\/\s*D(?:转换|采样)?|模数转换|模拟量|模拟(?:转换|电压|信号|输出|输入|采集|采样)|模拟端口|(?:^|[^a-z])AO(?:口|端|输出|信号|采样|采集|引脚|\b)|电阻分压|分压采样)/i;
const DIGITAL_OUT=/(?:仅|只)?(?:数字量|数字信号|数字输出|开关量|高低电平|比较器|比较板|(?:^|[^a-z])DO(?:口|端|信号|输出|引脚|\b)|I2C|I²C|UART|串口输出|自带(?:ADC|模数转换)|内置(?:ADC|模数转换))/i;
const KNOWN_DIGITAL=/(?:HX711|DHT\d+|DS18B20|BH1750|INA2\d\d|MPU6050|MAX3010\d|SHT\d+|AHT\d+|SGP30|HC-?SR0?4)/i;
const ANALOG_SOURCE=/(?:光敏电阻|热敏电阻|滑动变阻器|电位器|NTC|LM35|TMP36|ACS712|GY-?471|XGZP6847|GP2Y1010|分压式电压|电压(?:检测|采集|采样|传感器)模块|电压传感器)/i;
const DUAL_SOURCE=/(?:MQ[- ]?\d+|烟雾|气敏|土壤湿度|水位|雨滴|声音|噪[声音]|光照|火焰|气体|浊度|TDS|pH传感器|电导率)/i;
const LEVEL=/(?:浓度|百分比|模拟值|采样值|变化曲线|强度|电压值|测量值|数值|连续采集|实时采集|采集.*(?:湿度|水位|光照|浊度|电导率|酸碱度)|显示.*(?:湿度|水位|光照|浊度|电导率|酸碱度))/i;
function requestedAdc(text){
  let selected='';
  for(const line of clauses(text)){
    if(/备选|对比|候选|举例|仅供参考|例如|比如/.test(line))continue;
    for(const m of line.matchAll(new RegExp(ADC_MODEL.source,'gi'))){
      if(isNegated(line,m.index) || /(?:去掉|替代|代替|取消|移除|不加|替换掉)\s*$/.test(line.slice(0,m.index)) ||
        /^\s*(?:改用|改为|换成|被替代|替换为|不用|不要|取消)/.test(line.slice(m.index+m[0].length)))continue;
      selected=m[0].toUpperCase();
    }
  }
  return selected;
}
function analogChannels(text) {
  const count=text.match(/([一二两三四五六七八\d]+)\s*(?:路|通道)\s*(?:独立)?(?:ADC|模拟|电压|A\/D)/i)?.[1];
  return count ? Number(count)||'零一二三四五六七八'.indexOf(count.replace('两','二')) : 0;
}
function adcRequirements(title,requirements){
  const text=title+'\n'+requirements;
  const forbidden=/(?:不要|不加|不使用|禁止|不用|无需|不需要|不允许|不外接|不外置|不另接|不另加|不接|不增加|不加装|省去|去掉|取消)(?:额外|外置|外接|独立|增加|加装|使用|另加|另接|单独|的|\s)*(?:ADC(?![-\s]*\d)|模数转换|A\s*\/\s*D)/i.test(requirements);
  return {
    requested:requestedAdc(requirements)||requestedAdc(title),
    external: !forbidden && clauses(text).some(line=>!/备选|对比|候选|举例|仅供参考|替代|代替/.test(line) && positiveMention(line,/(?:外接|外置|独立|扩展)(?:的)?\s*(?:ADC|模数转换|A\s*\/\s*D)/i)),

    separate: /独立(?:的)?(?:ADC0832|转换器)|每路.{0,6}(?:一片|单独|独立)|(?:\d+|[两二三四五六七八])片\s*ADC0832/i.test(text),
    switchOnly: /(?:仅|只)(?:使用|用|需|要|读|采集)?(?:DO|数字量|数字开关量|开关量)|数字开关量检测/i.test(text),
    needed:clauses(text).some(line=>!KNOWN_DIGITAL.test(line) && positiveMention(line,ADC_TERM)),
    forbidden,
    channels:analogChannels(text),
    bits:Number(text.match(/(\d+)\s*位\s*(?:精度的?)?(?:ADC|模数转换|A\/D)/i)?.[1]||0)
  };
}
const OUTPUT_PART=/OLED|LCD|显示|数码管|蜂鸣|喇叭|扬声器|继电器|指示灯|LED|按键|按钮|灯板|风扇|水泵|电机|舵机|驱动|电源|无线|蓝牙|ESP[- ]?01S|时钟|存储|稳压/i;
function partQuantity(model){
  const amount=model.match(/(?:[×*]|(?<![a-z])x)\s*(\d+)|([一二两三四五六七八\d]+)\s*(?:片|块|个|只|套)/i);
  const n=amount?.[1]||amount?.[2]||'1';
  return Math.max(1,Number(n)||'零一二三四五六七八'.indexOf(n.replace('两','二')));
}
function externalAdcMention(text){
  return positiveMention(text.replace(/(?:片内|内置|内部|自带|集成)(?:的)?\s*(?:ADC|A\/D|模数转换)(?:转换)?(?:模块|芯片|板)?/gi,''),EXTERNAL_ADC);
}
function adcPlan(result,policy){
  const devices=result.devices||[], options=policy.adc||{};
  const selected=selectedMcu(devices,policy);
  const existing=devices.filter(isConverter);
  if(INTEGRATED_ADC.test(selected)){
    const channels=options.channels || 0;
    const beyondStandard=(options.bits>12 || (/STM32F103C8/i.test(selected) && channels>10));
    return {integrated:true,selected,existing,named:options.requested,bits:options.bits,channels,
      allowExternal:!options.forbidden && Boolean(options.requested || options.external || beyondStandard)};
  }
  if(!CLASSIC_51.test(selected||''))return;
  const functions=(result.functions||[]).map(v=>typeof v==='string'?v:v.name||'');
  const signalLines=functions.filter(line=>!KNOWN_DIGITAL.test(line) || ANALOG_SOURCE.test(line) || DUAL_SOURCE.test(line));
  const named=options.requested||requestedAdc(signalLines.join('\n'));
  let inputs=0;
  for(const device of devices){
    const model=device.model||'', description=model+' '+(device.role||'');
    if(!model || compact(model)===compact(selected) || existing.includes(device) || CLASSIC_51.test(model) || KNOWN_DIGITAL.test(model) || OUTPUT_PART.test(model))continue;
    const label=model.replace(/\s*[×x*]\s*\d+$/i,'').replace(/传感器|模块/g,'');
    const related=signalLines.filter(line=>label.length>1 && compact(line).includes(compact(label)) ||
      /GL5528|光敏电阻/i.test(model) && /GL5528|光敏电阻|光敏模块|光敏比较板/i.test(line));
    const context=[description,...related].join('\n');
    const analog=positiveMention(context,ADC_TERM);
    if(!analog && (DIGITAL_OUT.test(context)||/仅报警|仅判断|只判断|只做报警|阈值开关/.test(context)))continue;
    const sensed=ANALOG_SOURCE.test(description) || DUAL_SOURCE.test(description);
    if(positiveMention(description,ADC_TERM) || ANALOG_SOURCE.test(description) || (sensed && (analog || LEVEL.test(context)))){
      inputs+=partQuantity(model);
    }
  }
  const declared=signalLines.map(analogChannels);
  const explicitlyAnalog=signalLines.some(v=>positiveMention(v,ADC_TERM) && (!DIGITAL_OUT.test(v)||/AO|模拟量|模拟电压/i.test(v)));
  if(!named && !options.needed && !inputs && !explicitlyAnalog && !options.channels && !declared.some(Boolean)){
    if(existing.length && !options.external && (options.switchOnly || signalLines.some(line=>DIGITAL_OUT.test(line)) ||
      devices.some(d=>DIGITAL_OUT.test(d.role || '') || KNOWN_DIGITAL.test(d.model))))return {digitalOnly:true,existing};
    if(!existing.length)return;
  }
  const channels=Math.max(inputs,options.channels||0,1,...declared);
  return {existing,channels,named,forbidden:options.forbidden,bits:options.bits||0,
    builtin:signalLines.some(v=>/(?:片内|内置|内部|自带)(?:的)?(?:ADC|模数转换)|(?:主控|单片机|89[CS]5[12](?:RC)?)的?ADC(?:口|通道|引脚)/i.test(v) && !/没有|不含|未使用|不具备|无内置/.test(v))};
}

// Fill a missing conversion stage only for a newly generated scheme. Never
// mutate an imported schematic, an older saved project, or a user-selected ADC.
export function completeSchemeAdc(result,policy){
  const plan=adcPlan(result,policy);
  if(plan?.digitalOnly){
    result.devices=result.devices.filter(d=>!plan.existing.includes(d) || /触摸|数模转换|DAC/i.test(d.model+' '+d.role));
    return;
  }
  if(!plan || plan.forbidden || (!plan.integrated && !plan.named && plan.bits>8))return;
  const {existing,channels,named}=plan;
  if(plan.integrated){
    // Remove only a standalone, unused extra board. Never rewrite wiring or bus protocols blindly.
    const retained=[...result.functions,...result.devices.filter(d=>!existing.includes(d)).map(d=>d.model+' '+d.role)].join('\n');
    if(!plan.allowExternal && existing.length && !converterClaims(retained,result.devices) &&
       existing.every(d=>!/(触摸|DAC|数模转换|称重|差分|专用)/i.test(d.model+' '+d.role))){
      result.devices=result.devices.filter(d=>!existing.includes(d));
    }
    return;
  }
  // Size only an unambiguous bank of identical single-ended boards. Explicit
  // wiring or separately assigned converters must go back to the model.
  if(existing.length && existing.every(d=>/^adc0832(?:模块|模数转换模块)?$/i.test(compact(d.model))) &&
    (channels>2 || (channels===2 && existing.length===2)) && !policy.adc.separate && !/差分|片选|独立转换|第[一二三四\d]+片|CH[01]|通道[01]/i.test(
      [...result.functions,...existing.map(d=>d.role)].join('\n'))){
    existing[0].model=channels===2 ? 'ADC0832' : 'ADC0832×'+Math.ceil(channels/2);
    existing[0].role=channels===2 ? '两路单端模拟量分接两个输入通道，主控轮流读取' : '分组采集'+channels+'路单端模拟信号，每片最多两路，主控分别片选读取';
    result.devices=result.devices.filter(d=>!existing.includes(d) || d===existing[0]);
    return;
  }
  if(existing.some(d=>ADC_MODEL.test(compact(d.model))))return;
  const converter=named||'ADC0832';
  const count=converter==='ADC0832'?Math.ceil(channels/2):1;
  const record={model:converter+(count>1?'×'+count:''),role:'模数转换模块，将模拟信号转换为数字量'};
  if(existing.length)Object.assign(existing[0],record);
  else result.devices.push(record);
}

// Check the actual bill of materials, not parts that appear only in the model's prose.
const PART_CODE=/(?<![a-z0-9])(?:PAJ[- ]?7620U2|SEN[- ]?0193|GL5528|APDS[- ]?9960|MAX6675|YL[- ]?69|DHT(?:11|22)|DS18B20|BH1750|SHT3[015]|AHT20|BMP280|BME280|MQ[- ]?\d{1,3}|HC[- ]?SR04|TCRT[- ]?5000|HX711|SG90|MG996R|28BYJ[- ]?48|HC[- ]?0[568]|ESP[- ]?0?1S|ESP8266|ASR[- ]?PRO|JQ8900|(?:MF)?RC522|DS(?:1302|3231)|AT24C\d+|MPU6050|MAX3010[02]|ATGM336H?|NEO[- ]?6M|TB6612(?:FNG)?|ULN2003A?|L298N?|DRV8833|L9110S|ADC[- ]?0832|ADS1115|PCF8591)(?![a-z0-9])/gi;
const partKey=name=>compact(name).replace(/^mfrc/,'rc').replace(/^uln2003a$/,'uln2003')
  .replace(/^tb6612fng$/,'tb6612').replace(/^atgm336h$/,'atgm336').replace(/^esp1s$/,'esp01s');
const codes=text=>new Set([...text.matchAll(PART_CODE)].map(m=>partKey(m[0])));
const vagueParts=/^(?:智能|通用|高精度|数字|模拟)?(?:传感器|检测模块|采集模块|温湿度传感器|温度传感器|超声波模块|红外模块|显示模块|显示屏|无线模块|通信模块|定位模块|驱动模块|电机驱动模块|控制模块|主控|单片机|STM32|微控制器|开发板|语音模块)$/i;
// Look for an operator action. A high-water cutoff alone is not a manual off switch.
function manualPumpStop(features){
  const toggle=/(?:短按|长按|点按|按下|点击|单击|每按一次|一键)(?:控制|切换|实现|手动|水泵|补水|启停键|按键|按钮|手动键|模式键){0,4}(?:启停|开关)|(?:按键|按钮|手动键|启停键)(?:控制|切换)(?:水泵|补水)(?:启停|开关)/;
  const off=/(?:手动|按键|按下|按动|再按|复按|短按|长按|点按|按钮|停止键|关泵键|关闭键|停泵键|开关键|手动键|启停键|点击|切换键)(?:(?!上限|高水位|锁定|禁止|超时|自动停|保护).){0,14}(?:关泵|停泵|关闭水泵|停止水泵|水泵(?:停止|关闭)|停止补水|停止浇水|断开继电器|启停切换|切换.{0,3}启停|启动与停止|开启和关闭)/;
  return positiveMention(features,toggle) || positiveMention(features,off);
}

function buttonCount(models,features){
  const buttons=models.split('\n').filter(m=>/按键|按钮|键盘|触摸键|轻触开关/.test(m));
  const single=buttons.length===1 && buttons[0].match(/^(?:独立)?(?:按键|按钮)(?:\s*[×x*]\s*(\d+))?$/i);
  if(!single || /复用|共用|兼作|兼做|兼任|同一(?:个)?键|一键多用|虚拟按键|触摸屏|板载按键|手机按键|遥控器/.test(features))return null;
  const names=new Set(features.match(/(?:设置|模式|启停|加|减|复位|消音|确认|取消)键/g));
  if(single[1]){
    for(const label of features.match(/(?:开帘|关帘|启动|停止|去皮|投喂|投食|计时|开灯|关灯|开关|停机|恢复|风扇|水泵|补光)键/g)||[])names.add(label);
    // “开关键”也可能是开、关两键的合称，不和分写的简称叠加计数。
    if(!features.includes('开关键')){
      for(const m of features.matchAll(/(?:短按|长按|按下)([开关]键)/g))names.add(m[1]);
    }
  }
  return {model:buttons[0],listed:Number(single[1] || 1),names};
}

// Only reconcile an unambiguous shortage of ordinary independent buttons
// in a new draft. Never change fixed quantities or assume a shared button.
export function prepareSchemeParts(result,policy,unlisted=null){
  const issues=resolveParts(result,policy,unlisted);
  if(Array.isArray(result.functions)) normalizeThresholds(result.functions,policy.thresholdOptions);
  if(policy.requirements?.constrainedButtons || !Array.isArray(result.functions))return issues;
  const count=buttonCount(result.devices.map(d=>d.model).join('\n'),result.functions.join('\n'));
  if(count && count.names.size>count.listed && count.names.size<=8 && /[×x*]/.test(count.model)){
    result.devices.find(d=>d.model===count.model).model='按键 ×'+count.names.size;
  }
  return issues;
}

function buttonIssues(models, features){
  const problems=[];
  // A mode change and a value change cannot share the same short press
  // inside the settings menu. Allow different screens and long presses.
  for (const key of ['加键','减键']) {
    const switchInside = new RegExp('(?:设置模式|设置状态|设置页面)(?:下|中|时)?[，, ]*短按'+key+'(?:可|来)?切换(?:自动|手动)');
    const adjustInside = new RegExp('(?:进入设置|进入参数设置|设置模式下|设置状态下)[^；。\\n]{0,28}(?:短按|用|按|、|和|与)'+key+'(?:和减键|、减键)?(?:调|增|减|改|上调|下调)');
    if (switchInside.test(features) && adjustInside.test(features)) {
      problems.push('设置中短按'+key+'已用于调节参数，不能同时切换自动与手动。请将切换操作放到正常监测界面并说明如何返回');
    }
  }
  const adjust=/(减|加)(?:号)?键(?:可|将|使|把|后|来|每次|用于|温度|报警|上限|下限|阈值|设定值|短按|长按|\s){0,7}(调高|提高|上调|调大|增加|调低|降低|下调|调小|减少)/g;
  const reversed=step=>[...step.matchAll(adjust)].some(match=>{
    const [,key,action]=match;
    const increase=/调高|提高|上调|调大|增加/.test(action);
    return !isNegated(step,match.index) && (key==='减' ? increase : !increase);
  });
  if(clauses(features).some(reversed))
    problems.push('调节方向写反了。加键调高数值，减键调低数值，设置与报警消音使用不同模式或长短按区分');
  const count=buttonCount(models,features);
  if(count && count.names.size>count.listed)problems.push('按键数量和功能不一致。功能中出现'+[...count.names].join('、')+'。按实际操作分配按键，未限定数量时清单可写“按键 ×'+count.names.size+'”，若有复用则统一键名并说明复用关系');
  return problems;
}

function gateSequenceIssues(functions,models){
  const problems=[];
  if(functions.some(line=>/(?:检测到?|确认)车辆(?:完全|完整|已经)通过[，,后时].{0,18}(?:抬杆|升杆|开闸)/.test(line)
    && !/(?:保持|维持|已|禁止|不再|不|再次|重新|允许下一辆|不允许)(?:抬杆|升杆|开闸)/.test(line)))
    problems.push('道闸应在检测车辆到达时抬杆，不能等车辆完全通过后才抬杆。车辆完全通过且无遮挡后计数落杆');
  const pairOnly=models.split('\n').filter(model=>/对射|车辆检测/.test(model));
  if(pairOnly.length===1 && /[×*x]\s*2$/i.test(pairOnly[0]) &&
    functions.some(line=>/入口/.test(line)) && functions.some(line=>/出口/.test(line)) &&
    functions.some(line=>/两组(?:探头|红外|传感器)?均无遮挡.{0,12}(?:落杆|计数|余位|车位)/.test(line) && !/复位|清零/.test(line)))
    problems.push('进出各一组探头时独立判断，只等本通道车辆通过且本探头无遮挡就计数落杆，不等待另一通道');
  for(const side of ['入口','出口']){
    // Two independent lanes with one detector each are not a two-stage detector.
    const lane=functions.filter(line=>line.includes(side) && !line.includes(side==='入口'?'出口':'入口'));
    const cycles=functions.filter(line=>line.match(/入口|出口/)?.[0]===side &&
      /到达|驶入|靠近/.test(line) && /抬杆|升杆|开闸/.test(line) &&
      /完全通过|完整通过/.test(line) && /落杆|落回|降杆|关闸/.test(line));
    if(cycles.length>1 && !/手动|自动模式|异常|故障|超时|特许/.test(cycles.join('\n')))
      problems.push(side+'从检测到落杆的完整流程写了多次，请合并为一条，保留独有条件和计数规则，不要凑条数');
    if(!lane.some(line=>/第二组|第2组|后置探头/.test(line)))continue;
    if(lane.some(line=>/(?:第一组|第1组|前置探头)(?:(?!第二组|第2组|后置探头|完全通过|完整通过|全部通过|两组|均已).){0,110}(?:离开|移开|解除遮挡|恢复通光|无遮挡).{0,8}(?<!不)(?:落杆|落下|落回|降杆|关闸)/.test(line)))
      problems.push(side+'第一组仅检测到达，必须等车辆通过第二组且两组均无遮挡后再计数一次并落杆');
  }
  if(functions.some(line=>/(?:按键|复位键|短按|长按).{0,24}(?:落回|落杆|降杆|关闸).{0,16}(?:复位|清零|重置)/.test(line)
    && !/无遮挡|无车|没有车辆|无障碍|通道空|禁止落杆|取消落杆|保持抬杆|拒绝复位/.test(line)))
    problems.push('只允许在通道无车、探头无遮挡时复位道闸，车辆通行中禁止强制落杆');
  return problems;
}

function implementationIssues(devices,functions,policy){
  const problems=[];
  const models=devices.map(d=>d.model || '').join('\n');
  const parts=devices.map(d=>[d.model,d.role].join(' ')).join('\n');
  const features=functions.join('\n');
  const all=parts+'\n'+features;
  const mcu=selectedMcu(devices,policy);
  const needs=policy.requirements || {};
  if(/(?:低于|小于|低湿|低限).{0,20}(?:触发|报警|提示)/.test(features) &&
     /(?:调低|下调|降低).{0,6}(?:下限|阈值).{0,8}触发/.test(features) &&
     !/(?:高于|超过|大于|上限)/.test(features))
    problems.push('低于下限才报警时，将下限临时调到当前读数之上才能触发。请核对比较方向和解除条件');
  if(needs.offlineLocal && !/(?:断网|离线|掉线|断开|无网|网络中断|网络异常|网络故障|未联网|失联|不依赖网络|联网失败)/.test(features))
    problems.push('用户要求断网运行，请在对应功能明确说明断网时保留哪些本地操作和自动控制，避免只写联网查看');
  if(needs.feeding && /(?:粮仓|料仓|粮桶|储粮桶)/.test(features) && /称重|HX711/i.test(all)
     && !/食盆|接料盘|餐盘|接料碗/.test(features)
     && /(?:称重|测得|粮仓|当前|检测到|读取到).{0,8}(?:重量|质量)(?:值)?(?:达到|达到设定|大于等于|超过)目标.{0,12}(?:关|停)/.test(features))
    problems.push('粮仓在出粮时变轻，应按投喂前重量减当前重量达到目标时关闸，不能按粮仓当前重量达到目标停机');
  // A switch cannot move a gate. A motor driver alone also cannot dispense food.
  if(needs.feeding && !needs.feedingIndicator && /出粮|出料|开闸|投放饲料|(?:启动|执行|开始|控制|触发|进行|开启).{0,8}(?:投喂|投粮|喂食|投食)/.test(features)) {
    const actuator=devices.some(d=>!/(?:电机|马达|舵机)驱动(?:板|芯片|模块|器)?|继电器/.test(d.model) &&
      /舵机|SG90|MG90|MG996|电机|马达|28BYJ|N20|电磁铁|电动推杆|电磁阀|蠕动泵|投食器|投喂器|出粮(?:机构|组件|模块)/i.test(d.model));
    if(!actuator)problems.push('出粮需要能带动闸门的执行器。继电器或驱动板本身不能出粮。未指定机构时在清单列 SG90，按主控信号转动舵机开闸、达到目标或超时后关闸，移除仅用于出粮的继电器和吸合描述');
  }
  if(/打火机|(?:移开|靠近|放置|引入|点燃|使用|移除)烟雾源|释放(?:燃气|煤气|天然气|可燃气)|点燃|明火|燃烧纸|香烟|点烟|引燃|向.{0,8}喷(?:洒|射)?(?:酒精|燃气|煤气)|接入市电|直接接入\s*220\s*V/i.test(all))
    problems.push('演示只允许桌面低压模型，烟雾或燃气报警用按键改变阈值跨过当前读数，恢复阈值后解除；删除明火、烟雾源、可燃气和市电操作');
  if(/(?:按键|手动|按下|长按).{0,30}(?:清除|消除|解除|取消|复位).{0,6}(?:满溢|故障|超限|气体|烟雾|火灾|缺水)(?:提示|报警|警报)/.test(features) && !/异常解除后|恢复正常后|故障排除后|仍保留/.test(features))
    problems.push('异常持续期间手动按键只能消音，保留异常提示。输入恢复正常后才允许解除报警');
  if(needs.alarm && functions.some(t=>/MQ[- ]?\d|烟雾|气敏/i.test(t) && /(?:手指|白卡|手掌).{0,5}(?:靠近|贴近|遮挡)|(?:移开|拿开)(?:手指|白卡)/.test(t) && !TCRT.test(t)))
    problems.push('气敏模块不是接近开关，不能靠手指、白卡演示。使用按键调节阈值跨过当前读数再恢复');
  if(needs.alarm && /MQ[- ]?\d/i.test(models) && !/调低|降低|调高|提高|低于当前|高于当前|跨过|越过当前|小于当前|模拟报警|自检键|测试键|报警测试/.test(features))
    problems.push('演示时按实际报警方向让阈值跨过当前读数，触发后恢复原设置。仅 DO 输出时用测试键验证报警逻辑');
  if(needs.fan && /风扇|风机/.test(parts) && /风扇.{0,15}(?:反转|换向|切换转向)|(?:切换转向|换向|正反转).{0,12}风扇/.test(features))
    problems.push('普通调风课题只用单向启停和分档调速，不擅自增加风扇反转或改变送风方向');
  if(needs.bin && /满溢|垃圾.{0,4}满/.test(features) && /消音|解除蜂鸣器报警|按下.{0,10}停止报警/.test(features)
    && !/保持.{0,10}(?:满|指示|显示)|保留.{0,10}(?:满|指示|显示)|(?:仍|继续|依旧|持续).{0,8}(?:显示|亮|提示)|(?:显示|指示|提示).{0,6}(?:不变|保留|保持|持续|不清除)|仅消音|只消音/.test(features))
    problems.push('满溢时按键只能消音，屏幕或指示灯要保留满溢提示，清空后复位。接近物移开才关盖，避免和定时强制关盖冲突');
  if(needs.feeding && /(?:食盆|食碗|托盘|接料盘|食盘).{0,5}(?:重量|称重|质量)/.test(features)
    && /(?:粮仓|料仓|粮桶|储粮桶|储粮仓).{0,5}(?:重量|称重|质量)/.test(features)
    && !/两套|两组|两只|两个称重|双路称重|[×x*]\s*2|第二套称重/.test(parts)
    && devices.filter(d=>/称重传感器|称重梁|称重套件/.test(d.model)).length<2)
    problems.push('单套称重器件不能同时测粮仓与食盆。建议只称粮仓，用投喂前后的减重判断出粮量、剩余重量提示缺粮，超时无变化即停机提醒');
  if(needs.watering && /光照.{0,15}(?:才启动|不启动|不浇水|禁止浇水)/.test(features) && /湿度.{0,12}(?:下限|阈值).{0,8}启动/.test(features))
    problems.push('统一自动浇水条件，按土壤湿度启停，不能在另一项里新增光照限制');
  if (needs.dryRunProtection) {
    const stopDry = /(?:水位过低|水位不足|低水位|缺水|无水|干转|液位过低|浮球).{0,36}(?:停泵|停机|停止|关闭|断开|禁止|切断)|(?:停泵|停止水泵|关闭水泵|断开.{0,8}继电器).{0,18}(?:水位过低|低水位|缺水|干转)/;
    if (!stopDry.test(features) || /土壤湿度(?:低于|小于|不足|过低|低至)(?:设定的?|预设的?|水泵)?(?:缺水|防干转)(?:阈值|保护|下限|条件)/.test(features) ||
        !/水位|液位|浮球|水浸|流量|防干转|缺水保护泵|电流检测|空转保护|储水箱称重|缺水检测|缺水开关|缺水信号/.test(parts))
      problems.push('缺水停泵要独立判断供水是否充足，列出对应检测器件并说明停泵和恢复条件。默认可用水箱浮球开关，不能用土壤湿度判断水箱缺水');
  }
  if(needs.fillTank && /水泵/.test(models)) {
    const stopAtLimit=/(?:上限|高水位|(?:达到|升至|到达?|不低于|≥|>=)(?:或超过|或高于)?\s*\d+(?:\.\d+)?\s*(?:[%％]|cm|mm|厘米|毫米))(?:(?!不(?:会|再)?停|不关闭|不停泵|禁止停).){0,18}(?:停泵|停止(?:水泵|补水|进水)|断开(?:水泵|继电器)|关闭(?:水泵|进水)|关泵)|(?:停泵|停止补水).{0,12}(?:上限|高水位)/i;
    if((/上下?限|高水位|水位.{0,12}\d+\s*[%％]/.test(features) && !stopAtLimit.test(features)) ||
       /手动(?:(?!不能|不得|禁止|不允许|不可|无法|不应).){0,14}(?:忽略|绕过|取消|不受)(?:水位|补水)?上限|手动.{0,18}(?:上限|高水位).{0,6}(?:仍可(?:启泵|开泵|启动|补水)|(?<!不)允许继续(?:补水|抽水|启动)|不停泵|不停止)/.test(features))
      problems.push('补水要闭环，低于下限启动，达到上限停止，手动模式也保留上限保护');
  }
  if(needs.manualPump && !manualPumpStop(features))
    problems.push('用户要求手动开关泵，写清按键开泵与再次按键停泵，停泵后保持手动状态，切回自动才恢复自动控制');
  if(needs.parking)problems.push(...gateSequenceIssues(functions,models));
  if (/停泵(?:风扇|风机)|停风扇水泵|关泵风扇|启泵风扇/.test(features))
    problems.push('风扇与水泵的动作混在一起了。温度控制风扇时明确风扇的启停条件，湿度控制水泵时单独写清水泵的启停条件。');
  problems.push(...buttonIssues(models,features));
  problems.push(...keyActionIssues(functions));
  if(needs.parking && /满位|车位已满|剩余车位|余位|车位数/.test(features) && /抬杆|升杆|开闸|开启道闸/.test(features)
    && !/有(?:空|剩余)?车位|有余位|未满|(?:车位|余位|空位).{0,5}(?:大于|高于|>|＞|非零|充足)|(?:满位|已满|余位为零).{0,9}(?:落杆|关闭|不放行|拦截)|禁止入场|不(?:予)?(?:抬杆|放行|开闸|开杆)|拒绝入场|禁止抬杆/.test(features))
    problems.push('道闸需说明有空位才允许进场，满位禁止抬杆但仍可出场，移开后才允许下一次计数');
  if(needs.curtain && /全开|全关|开合/.test(features) && /限位开关/.test(features) && !/限位|微动开关|行程开关/.test(models))
    problems.push('功能使用限位开关，器件清单须列出行程开关及所需数量');
  if(needs.spoken && (!/扬声器|喇叭|音箱/.test(parts) || !/播报|语音(?:报时|提示|提醒)|朗读|语音播放/.test(features) ||
    /蜂鸣器.{0,14}(?:完成播报|播报温度|播报语音)/.test(features)))
    problems.push('语音播报需列出扬声器或带喇叭的语音模块，说明如何按实际读数播放语音，不能用蜂鸣器或屏幕代替');
  if(needs.medication && /已服|已经服药|确认服药成功|检测到服药/.test(features))
    problems.push('按键只能记录提醒已确认，不能判断实际服药。超时显示未确认，不将按键记录写成已服药');
  if(needs.demoLight && /越暗.{0,8}亮度等级越高|越亮.{0,8}亮度等级越低/.test(features))
    problems.push('区分环境亮度值和灯光输出档位，环境越暗，环境亮度等级应越低，灯光输出可提高');
  if(!mcu || !devices.some(d=>modelMatches(d.model,mcu)))problems.push('列出实际承担控制的主控型号，如 STM32F103C8T6');
  const generic=devices.filter(d=>vagueParts.test(d.model?.trim()) &&
    !/[a-z]+\s*[-]?\d/i.test(d.role || '')).map(d=>d.model);
  if(generic.length)problems.push('请为以下笼统名称选用常见成品模块，model 写可搜索的型号或具体规格：'+generic.join('、'));
  const listed=codes(models);
  const missing=distinct([...features.matchAll(PART_CODE)].filter(m=>!listed.has(partKey(m[0])) && !excludedModel(features,m.index)).map(m=>m[0]));
  if(missing.length)problems.push('功能点名的型号未在器件清单列出：'+missing.join('、')+'。请补齐实际使用的器件或改正错误型号');
  if(policy.proximityDemo || PIR_PART.test(all)){
    if(PIR_PART.test(all) || !TCRT.test(models) || !TCRT.test(features))
      problems.push('将人体感应演示统一为 TCRT5000 近距离红外反射模块。器件和功能都写明 TCRT5000，移除热释电、PIR、HC-SR501 等型号和描述');
  }
  if(TCRT.test(all)){
    const lines=all.split('\n').filter(line=>TCRT.test(line) || /人体|人员|有人|无人|红外反射/.test(line));
    if(lines.some(line=>/体温|人体热|热辐射|热释电|远距离|数米|全屋|全室|房间内有无人|静止人体|[一二两三四五六七八九十\d]+\s*(?:米|m\b)/i.test(line)))
      problems.push('TCRT5000 仅作近距离反射触发，不感知人体热量、远处运动或房间占用');
    if(policy.proximityDemo && (!/手指|手掌|手靠近|挡板|白卡|白纸|卡片|反光片|反射片/.test(features) || !/移开|移走|撤离|撤去|离开|拿开|移除|松开/.test(features)))
      problems.push('写清答辩时白卡或手指靠近探头的可见响应，以及移开后如何恢复或重新允许触发');
  }
  if(/(?:光敏|土壤|烟雾|水位|电位器|雨滴).{0,16}(?:5\s*V(?:的)?(?:模拟|AO)|(?:AO|模拟).{0,5}5\s*V).{0,8}直(?:连|接)/i.test(features) && /STM32|ESP32/i.test(mcu || ''))
    problems.push('不能把 5V 模拟输出直接送入 3.3V 主控的 ADC，需选兼容电平的模块或先分压适配');
  const pumpModel=/水泵|微型泵|蠕动泵|抽水机|潜水泵|隔膜泵|循环泵|直流泵|抽水泵/;
  if((policy.demo?.callsForPump || positiveMention(features,pumpAction)) && !pumpModel.test(models)
    && !/模拟(?:水泵|开泵|泵)|(?:水泵|泵).{0,4}模拟/.test(features))
    problems.push('开泵和停泵指令要有水泵与匹配驱动，不能漏列或换成加湿雾化器');
  const simpleParts=[
    [/蜂鸣器|蜂鸣提示/,/蜂鸣|声光报警|报警器|板载提示音/,'蜂鸣器'],
    [/风扇|风机/,/风扇|风机|直流(?:减速|小)?电机|马达/,'风扇'],
    [/加湿器|加湿片/,/加湿|雾化/,'加湿器'],
    [/光照(?:条件|强度|阈值|变化|检测|判断)|环境光(?:强|亮度)|光敏电阻/,/光敏|光照|光强|环境光|BH1750|GY[- ]?30|GY[- ]?302|TSL2561|GL55|光电二极管|光电三极管|光感/i,'光照采集模块'],
    [/水泵|抽水泵/,pumpModel,'水泵'],
    [/舵机/,/舵机|SG90|MG90|MG996/i,'舵机'],
    [/继电器/,/继电器/,'继电器'],
    [/按键|按钮/,/按键|按钮|键盘|键帽|触摸键|板载键|矩阵键|轻触开关/,'按键'],
    [/直流(?:减速|小)?电机/,/直流(?:减速|小)?电机|马达|风扇|TT\s*电机/,'直流电机'],
    [/OLED/i,/OLED|SSD1306|SH1106/i,'OLED'],
  ];
  for(const [used,listedPart,label] of simpleParts){
    const explicitlyNamed = devices.some(d=>policy.catalog?.explicitModels?.some(m=>compact(m)===compact(d.model)) && listedPart.test(d.role || ''));
    if(positiveMention(features,used) && !listedPart.test(models) && !explicitlyNamed && !(label==='按键' && /板载按键|触摸屏|虚拟按键|手机按键|APP按键|按键控件|屏幕按键/i.test(all)))
      problems.push('功能使用'+label+'，请在器件清单写明实际模块或纠正功能描述');
  }
  const espWifi=/^ESP32(?![-_ ]?(?:H2|P4))/i.test(mcu || '');
  if(espWifi && /ESP[- ]?0?1S|ESP8266/i.test(models) && !policy.externalWifi)
    problems.push('ESP32 主控可直接使用片内 WiFi，删除重复的 ESP-01S 或 ESP8266 及其串口控制描述');
  if(!espWifi && positiveMention(features,TRANSPORTS[1][1]) && !/ESP[- ]?(?:0?1S|8266|32)|Wi-?Fi|无线局域网/i.test(models))
    problems.push('WiFi 功能缺少通信器件，按实际需求选 ESP-01S 或删除不需要的联网功能');
  if(!/^ESP32(?![-_ ]?(?:S2|P4))/i.test(mcu || '') && positiveMention(features,TRANSPORTS[0][1]) && !TRANSPORTS[0][1].test(models) && !policy.modules?.bluetooth?.explicit)
    problems.push('蓝牙功能缺少蓝牙器件，核对 HC-05 或明确指定的蓝牙模块');
  const motor=/直流(?:减速|小)?电机|直流马达|TT马达|直流有刷/i;
  const driver=/TB6612|L298|DRV88|L9110|L293|MOS\s*(?:管|FET)|驱动板|驱动模块|驱动芯片|自带驱动|内置驱动|继电器|三极管/i;
  if(pumpModel.test(models) && !driver.test(parts) && !/驱动|开关管|开关模块|控制板|泵控/i.test(parts))
    problems.push('水泵必须有匹配的驱动，低压小泵启停可用继电器或 MOS 驱动模块');
  if(/继电器/.test(models) && !/MOS|TB6612|驱动板|调速模块|PWM风扇|四线风扇|变频/i.test(parts)
    && /继电器.{0,15}(?:PWM|调速|调光|占空比)|PWM.{0,12}继电器/i.test(features))
    problems.push('普通继电器只做通断，PWM 调速或调光须使用匹配的电子驱动模块');
  if(motor.test(all) && !driver.test(parts) && !policy.modules?.motorDriver?.explicit)
    problems.push('直流电机需要匹配的驱动模块，低压小电机调速或正反转优先 TB6612，不能用主控引脚直接带负载');
  if(/(?:GPIO|IO口|主控引脚|单片机引脚|主控|单片机)(?:直接|输出电流直接)(?:驱动|供电给|带动)(?:直流|大功率|小型|减速|步进)*(?:电机|水泵|风扇|加热片)/i.test(features))
    problems.push('主控引脚仅输出控制信号，明确适配的负载驱动和供电');
  if(/实测转速|测量转速|转速反馈|实际转速|转速闭环|显示当前转速/.test(features) && !/测速|编码器|霍尔|光电开关|光电对管|脉冲反馈|带反馈|FG\b/i.test(parts))
    problems.push('缺少测速反馈，请改为显示档位或 PWM 占空比。确需测转速时列出反馈器件');
  return problems;
}

export function schemeResultIssues(result, policy) {
  const issues = [];
  const devices = Array.isArray(result?.devices) ? result.devices : [];
  const functions = Array.isArray(result?.functions) ? result.functions : [];
  const deviceText = devices.map(device => `${device.model || ''}（${device.role || ''}）`).join('\n');
  const functionText = functions.join('\n');
  const allText = `${deviceText}\n${functionText}`;
  issues.push(...thresholdIssues(functions));
  issues.push(...implementationIssues(devices,functions,policy));
  issues.push(...catalogIssues({devices,functions},policy));
  const omitted = missingExplicitModels(devices, policy);
  if (omitted.length) issues.push('器件清单缺少指定型号 '+omitted.join('、')+'。请按要求保留指定型号，并同步修正相关功能，不能换成同类器件');
  issues.push(...demoIssues({devices,functions},policy));
  const conversion=adcPlan(result,policy);
  if(conversion?.digitalOnly){
    issues.push('只有数字量或 DO 开关量输入时不需要外接 ADC');
  } else if(conversion?.integrated){
    const {existing,selected,named,allowExternal,bits,channels}=conversion;
    const converters=existing.filter(d=>!/触摸|DAC|数模转换/i.test(d.model+' '+d.role));
    const claims=[...functions,...devices.filter(d=>!existing.includes(d)).map(d=>d.role || '')].join('\n');
    if(!allowExternal && (converters.length || converterClaims(claims,devices))) {
      issues.push(selected+'已有片内 ADC。删除多余的外接 ADC 及其型号、串行读数、通道和接线描述，改为传感器 AO 经适配后接主控 ADC，DO 直接读开关量。');
    }
    if(named && !existing.some(d=>compact(d.model).includes(compact(named))))issues.push('明确指定的外接转换器须在器件中列出 '+named);
    if(allowExternal && !existing.length && !named)issues.push('需要与指定通道和分辨率相符的外置 ADC，请核对需求并列出具体型号');
    if(existing.some(d=>/ADC0832/i.test(compact(d.model))) && (bits>8 || channels>2*existing.filter(d=>/ADC0832/i.test(compact(d.model))).reduce((n,d)=>n+partQuantity(d.model),0)))issues.push('ADC0832 的分辨率或输入路数不足');
    if(/(?:片内|内置|自带)(?:的)?\s*ADC\s*0832/i.test(allText))issues.push('主控片内 ADC 不能称为 ADC0832');
  } else if(conversion){
    const {existing,named,forbidden,builtin,bits,channels}=conversion;
    const chips=existing.filter(d=>ADC_MODEL.test(compact(d.model)));
    if(policy.adc.switchOnly && !policy.adc.needed && !policy.adc.requested && !policy.adc.external)
      issues.push('本题只需数字开关量判断，用带比较器的模块读取 DO 状态，明暗检测也可用光敏模块 DO，移除模拟分压采样和外接 ADC 及其相关功能');
    if(forbidden)issues.push('该 51 主控没有片内 ADC。请采用数字输出或比较器开关量，不能直接读取模拟量。');
    else if(!chips.length)issues.push('51 主控采集模拟量时须列出外接模数转换模块，按精度和通道数选择 ADC0832 等合适器件');
    if(builtin)issues.push('该 51 主控没有片内 ADC，功能中应通过器件清单内的外接 ADC 采集模拟量');
    if(named && !chips.some(d=>compact(d.model).includes(compact(named))))issues.push('器件清单与功能描述的模数转换模块须统一为'+named);
    if(chips.length && chips.every(d=>/ADC0832/i.test(compact(d.model)))){
      const capacity=chips.reduce((n,d)=>n+2*partQuantity(d.model),0);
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
    if (rule.key==='bluetooth' && !expected.explicit && /低功耗蓝牙|\bBLE\b/i.test(parts+' '+functionText)) expected={...expected,models:['JDY-23']};
    if (rule.key==='motorDriver' && !expected.explicit && /28BYJ[- ]?48/i.test(parts + ' ' + functionText)) {
      const mixed = /直流(?:减速|小)?电机/.test(parts + ' ' + functionText);
      expected = {...expected, models:mixed ? ['ULN2003','TB6612'] : ['ULN2003']};
      if (!/ULN2003/i.test(parts)) issues.push('28BYJ-48 步进电机需要配套 ULN2003 驱动板');
    }
    // A lamp controlled by a voice command is a load, not a voice module.
    const matchingDevices = devices.filter(({model='',role=''}) => {
      if (expected.models.some(m=>moduleMatches(model,m)) || rule.models.test(model)) return true;
      if (rule.key==='motorDriver') return /驱动(?:板|模块|芯片|器)/.test(model) && /电机|马达|步进/.test(model+' '+role);
      if (rule.key==='voice') return /语音(?:识别|控制|交互)模块|离线语音识别/.test(model);
      return /蓝牙(?:通信|串口)?模块/.test(model);
    });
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
    if (mentioned.some(model => !modelMatches(model, policy.controller) && !(/^ESP32$/i.test(model) && /^ESP32/i.test(policy.controller)) && !(/^STM32$/i.test(model) && /^STM32/i.test(policy.controller))
      && !devices.some(device => modelMatches(device.model, model) && !/主控|主控制器/.test(device.role || '')))) issues.push('功能中仍使用了与指定主控不一致且未列入器件清单的型号');
  }
  if (policy.display === 'none') {
    if (DISPLAY_USAGE.test(allText)) issues.push('已选择不使用屏幕，不得加入屏幕器件或屏幕显示功能');
  } else if (policy.display !== 'auto') {
    if (!devices.some(device => modelMatches(device.model, policy.display))) issues.push(`屏幕必须使用${policy.display}`);
    if (devices.some(device => DISPLAY_USAGE.test(device.model) && !modelMatches(device.model, policy.display))) issues.push('不得加入未选择的其他屏幕');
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
    // A browser or existing BLE terminal does not imply custom app development.
    const appFeatures=functions.filter(line=>{
      if (/APP|小程序|Android|客户端|移动应用|手机应用/i.test(line)) return true;
      if (policy.excludePhone || !policy.communicationAllowed) return true;
      const web=(policy.communication.required.includes('wifi') || /Wi-?Fi|局域网|热点/i.test(line))
        && /浏览器|网页|Web\s*页面|(?:局域网|热点|本地|设备端|Wi-?Fi).{0,10}页面|手机(?:端)?(?:连[接上]|接入|加入|通过).{0,16}(?:Wi-?Fi|热点|局域网|无线网络)/i.test(line);
      const terminal=/(?:蓝牙|\bBLE\b).{0,8}(?:调试终端|调试助手|调试工具|串口终端|扫描工具)/i.test(line);
      // A readout on a phone over a requested Bluetooth connection
      // does not by itself require developing a dedicated mobile app.
      const phoneLink=policy.phoneBluetooth && TRANSPORTS[0][1].test(line) && /手机|移动端/.test(line);
      return !web && !terminal && !phoneLink;
    }).join('\n');
    if (policy.cloudMode === 'none' && positiveMention(appFeatures, APP_USAGE)) issues.push('未选择APP且附加要求未要求APP，不得自动加入手机APP或小程序功能');
  }
  policy.appSoftware.forEach(name => {
    const known = APP_NAMES.find(([canonical]) => canonical === name);
    if (!(known ? positiveMention(functionText, known[1]) : compact(functionText).includes(compact(name)))) issues.push(`需要体现所选${name}实现的手机或小程序交互功能`);
  });
  return distinct(issues);
}
