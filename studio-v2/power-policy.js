export const DEFAULT_INPUT = '整机按外部 5V 直流输入设计。各器件的工作电压和接口电平分别按器件要求确定。';

const powerGap = value => {
  const text = String(value);
  return /电源|供电/.test(text) && /缺少|缺失|未(?:提供|绘制|画出|给出|注明|明确|知|见|标注|说明|体现|包含)|没有|不[明确详]|待确认|无法确定/.test(text)
    && !/冲突|不一致|矛盾|不匹配|不兼容|超[限压]|短路|反接|错误|风险|引脚|接口|接线|信号|电流|过压|[0-9]\s*(?:V|伏)/i.test(text);
};

// A peripheral's VCC or an isolated rail label does not describe the system input.
function inputStatement(value) {
  for (const line of String(value || '').split(/[\n。；;，,]/)) {
    const s = line.normalize('NFKC').replace(/\s/g, '');
    if (/建议|可选|假设|待确认|暂无|未提供|没有|未说明|未指定|未标注|未明确|未给出|未注明|不采用|不使用|无法确定/.test(s)) continue;
    if (/^(?:若|如采用|假如|当|可采用|可能|一般|通常|必要时|示例)|通常按|典型值|逻辑电平|兼容性|(?:上拉|引脚|接地|接口)电压/.test(s))continue;
    if (!/整机|整板|系统(?:供电|输入|电源)|给系统|给整机/.test(s) &&
      /STM32|STC\d|AT89|ESP\d|DHT\d|OLED|LCD|ADC\d|(?:VCC|VDD)|逻辑|上拉|输入范围|压差|驱动端|执行器|水泵|电机|照明灯|主控|芯片|(?:传感|继电)器/i.test(s)
      && !/^(?:主板|开发板|外部输入|电源输入|输入电压|供电方式|电源适配器)/.test(s))continue;
    if (/^(?:主控芯片|电机|舵机|传感器|屏幕|模块|外设)|(?:检测|监测|测量|采集).*电压/.test(s)) continue;
    if (/(?:整机|系统|整板|主板|开发板|外接|外部|外置|输入电源|电源输入|输入电压|电源适配器|供电方式|^电源|^供电|^输入|^VIN|^DCIN).{0,18}(?:\d+(?:\.\d+)?(?:V|伏)|电池|USB|Type-C|适配器|市电|太阳能|PoE)/i.test(s) && !/系统(?:的)?(?:主控|模块|芯片|电机|屏幕|传感器|外设)/.test(s)
      || /(?:\d+(?:\.\d+)?(?:V|伏)|电池|USB|Type-C|适配器|市电|太阳能|PoE)(?:直流)?(?:外部|电源|接口|给系统|给整机)?(?:输入|供电|适配器)/i.test(s) && !/模块|芯片|主控|外设|传感器|屏幕|电机|舵机|继电器|输出/.test(s)) return line.trim();
  }
  return '';
}

export function applyPowerPolicy(facts, materials = {}) {
  // Preserve peripheral ratings and genuine conflicts even in a sentence
  // which also mentions an unspecified system input.
  const dropGap = note => String(note).replace(/(?:^|[，,；;。])\s*(?:整机|系统|整板)?(?:输入电源|供电方式|电源输入|供电电压|输入电压|电源)(?:资料|部分|信息)?(?:未明确|不明确|未给出|未提供|未知|没有标注|未说明)(?=[，,；;。]|$)/g,'').replace(/^[，,；;。]+/,'').trim();
  const notes = (facts.powerNotes || []).filter(note => note !== DEFAULT_INPUT && !powerGap(note)).map(dropGap).filter(Boolean);
  const files = materials.schematicFiles || [];
  const sources = [materials.sourceNotes, materials.connectionsText, materials.devicesText, materials.functionsText,
    materials.schematicText, ...files.map(file => file.text), materials.schemeRawText, materials.sourceDocumentText];
  const supplied = sources.map(inputStatement).find(Boolean);
  const known = supplied || [...notes, ...(facts.fixedFacts || []), ...(facts.conflicts || [])].some(inputStatement);
  const conflicts = (facts.conflicts || []).filter(item => !powerGap(item));
  if (!known) notes.unshift(DEFAULT_INPUT);
  else if (supplied && supplied.length <= 120 && !notes.some(note => note.includes(supplied))) notes.unshift(supplied);
  return { ...facts, powerNotes: [...new Set(notes)], powerInputDefaulted: !known, conflicts, ...(facts.fixedFacts ? {fixedFacts:facts.fixedFacts.map(dropGap).filter(Boolean)} : {}) };
}

export function needsSupplyFigure(materials, devices) {
  const part = /^(?:电源|供电|电源开关|稳压|降压|升压)(?:电路|模块|部分|设计)?$|AMS1117|LM7805|LM2596/i;
  if (devices.some(d => part.test(d.model || d.name || ''))) return false;
  const files = materials.schematicFiles || [];
  if (files.some(file => file.crops?.some(c => part.test(c.label) || /电源电路|供电电路|稳压电路/.test(c.label)))) return true;
  return [materials.schematicText, ...files.map(file => file.text)].some(text =>
    /(?:^|[\s：:])(?:系统|整机|外部|输入|直流|[\d.]+V)?(?:电源电路|供电电路|稳压电路|电源开关|电源模块)(?:图|设计)?(?=\s|$)/im.test(text || ''));
}
