const key = value => String(value || '').normalize('NFKC').replace(/\s+/g, '').toLowerCase();
const label = device => String(typeof device === 'string' ? device : device?.model || device?.name || '').trim();
const SUPPORT = /电阻|电容|晶振|复位电路|下载接口|调试接口|SWD|JTAG|PCB(?:电路)?板|面包板|接线端子|杜邦线|散热片|编程软件|云平台|手机APP|嘉立创/i;
const FIXED_REGULATOR = /AMS1117|LM1117|78(?:05|12)|79(?:05|12)|HT7333|XC6206/i;
const SENSING = /INA2\d\d|ACS7\d\d|ZMPT|YL[\s-]?69|光敏|热敏|NTC|PT100|电阻(?:式|型)?(?:传感|土壤|湿度|液位|压力)|电容式(?:触摸|土壤|液位)|电压(?:电流)?(?:检测|采集|传感)|电流(?:电压)?(?:检测|采集|传感)|电能(?:检测|计量)|电量检测|电源监测|功率(?:检测|计量)/i;
const ACTUATOR = /继电器|MOSFET|MOS管|负载开关|电机驱动|L298|TB6612|ULN2003/i;
const POWER = /电源|供电|稳压|降压|升压|充电|电池|整流|LM2596|MP1584|XL4015|MT3608|TP4056|DC[\s-]*DC/i;
const POWER_CONTROL = /^(?:EN|ENABLE|CE|SHDN|SHUTDOWN|PG|PGOOD|POWERGOOD|CHRG|CHARGE|STDBY|STAT\d*|STATUS|FAULT|ALERT|INT|IRQ|SCL|SDA|SCK|MOSI|MISO|CS|TX|RX)$/i;
const SUPPLY_PIN = /^(?:VCC|VDD\w*|VSS\w*|GND|AGND|DGND|PGND|VIN|VOUT|VBAT|VREF[+-]?|DCIN|DCOUT|3[.,]3V|3V3|5V|12V|24V|0V|NRST|BOOT[01]|OSC_IN|OSC_OUT|V[+-]|电源|供电|接地|共地)(?:\s*[/（(].*)?$/i;

// A role such as “向主控发送数据” describes a peripheral, not a controller.
export function isControllerDevice(device, controller = '') {
  const model = label(device);
  if (!model) return false;
  if (controller && key(controller) === key(model)) return true;
  const role = String(device?.role || '').trim();
  const explicit = /^(?:作为|担任|用作|充当)?(?:系统|核心|整机|中央|辅助)?(?:主控|从控|微控制器|单片机|控制核心|主控制器|从控制器)(?:单片机|最小系统|开发板|芯片|板|模块|MCU)?(?:$|[\s，,;；。:：、]|负责|完成|用于|承担)/i;
  if (explicit.test(role) || explicit.test(model)) return true;
  return /^(?:(?:主|从)控(?:芯片|板)?\s*)?(?:STM32|GD32|CH32|STC\d|AT89|ESP32|Arduino|ATmega|ATtiny|RP2040|Raspberry\s*Pi\s*Pico|MSP430|PIC\d|51\s*单片机)/i.test(model)
    && !/兼容|适用|转接|扩展|下载器|通信外设/.test(model);
}

// Judge the component by its name. The role may describe current-limiting
// resistors, power, a relay, a load or the MCU; none of those change its type.
function permitsSignal(name, signal = '') {
  // Many catalog items describe both the sensor and its accessory in one
  // name. Excluding the accessory must not exclude the sensing element.
  const main = name.replace(/(?:配|带|串联|串接|外接|[（(])\s*(?:上拉|下拉|分压|限流|滤波|去耦)?(?:电阻|电容).*/,'').trim();
  if (main && main!==name) return permitsSignal(main,signal);
  if (SENSING.test(name) || ACTUATOR.test(name)) return true;
  if (/电[阻容](?:式|型).{0,10}(?:水位|传感器|检测)|电阻编码|FSR\s*\d+/i.test(name)) return true;
  if (FIXED_REGULATOR.test(name)) return false;
  if (/^(?:电源|供电|电池)?(?:指示|状态)?灯?限流电阻/.test(name)) return false;
  if (/LED(?!.*(?:电阻$|电源模块|稳压模块))|发光二极管|蜂鸣器/i.test(name)) return true;
  if (SUPPORT.test(name)) return false;
  return !POWER.test(name) || POWER_CONTROL.test(signal);
}

export function isSignalPeripheral(device) {
  return Boolean(label(device)) && !isControllerDevice(device) && permitsSignal(label(device));
}

// Keep complete hardware facts for thesis writing. Only signal connections
// belong in the GPIO editor; never turn supply terminals into fallback GPIOs.
export function filterSignalMappings(mappings = [], devices = []) {
  return mappings.filter(mapping => {
    if (!String(mapping?.device || mapping?.deviceModel || '').trim() || !String(mapping?.signal || mapping?.connection || '').trim()) return false;
    const signal = String(mapping.signal || mapping.connection).trim();
    if (SUPPLY_PIN.test(signal) || SUPPLY_PIN.test(String(mapping.pin || '').trim())) return false;
    if (/^(?:POWER|SUPPLY|电源|供电)$/i.test(String(mapping.interfaceType || mapping.interface || '').trim())) return false;
    const name = key(mapping.device || mapping.deviceModel);
    const device = devices.find(item => key(item.model || item.name) === name
      && (!item.boardId || !mapping.boardId || item.boardId === mapping.boardId));
    return permitsSignal(label(device) || String(mapping.device || mapping.deviceModel), signal);
  });
}

export function signalMappedDevices(devices = [], mappings = []) {
  const valid = filterSignalMappings(mappings, devices);
  return devices.filter(device => valid.some(mapping => key(device.model || device.name) === key(mapping.device || mapping.deviceModel)
    && (!device.channel || !mapping.channel || device.channel === mapping.channel)
    && (!device.boardId || !mapping.boardId || device.boardId === mapping.boardId)));
}
