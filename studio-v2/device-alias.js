// Only merge a functional label when it has one possible part in this scope.
// A family is not a substitute for a part number, board or channel.
const families = [
  [/ESP01S?|ESP8266|ESP12[EF]/, /WIFI|无线局域网|无线网络|无线联网/],
  [/HC0[568]|JDY(?:30|31)|BT0[56]/, /蓝牙|BLUETOOTH/],
  [/NEO(?:6M|7M|8M|M8N)|ATGM\d{3}[A-Z]?/, /GPS|GNSS|北斗|卫星定位|GPS定位|定位/],
  [/DHT(?:11|12|21|22)|SHT\d{2}|AHT\d{2}|AM230[12]/, /温湿度|温湿度检测|温湿度采集|温湿度测量/],
  [/DS18B20|TMP36|LM35/, /温度|测温|温度检测|温度采集/],
  [/BH1750(?:FVI)?|GY30|VEML7700/, /光照强度|光照度|光照|光强/],
  [/HCSR04|JSNSR04T/, /超声波|超声波测距/],
  [/HCSR501|AM312/, /人体红外感应|人体红外|热释电红外|人体感应|PIR/],
  [/MFRC522|RC522|PN532/, /RFID|RFID读卡|射频读卡|刷卡|读卡/],
  [/DS130[27]|DS3231M?/, /RTC|实时时钟|时钟/],
  [/MPU(?:6050|6500|9250)/, /陀螺仪|姿态检测|六轴|六轴姿态/],
  [/PAJ7620(?:U2)?|APDS9960/, /手势|手势识别|手势检测/],
  [/MQ2|MQ135/, /烟雾|烟雾检测/],
  [/SG90|MG90S|MG995|MG996R/, /舵机|SERVO/],
  [/L298N?|TB6612(?:FNG)?|ULN2003A?|L293D|DRV8833/, /电机驱动|步进电机驱动/],
  [/ADC083[1248]|PCF8591|ADS1115/, /ADC|AD转换|模数转换/],
  [/SSD1306|SH1106|(?:0\.96|1\.3)(?:英?寸)?OLED|OLED(?:0\.96|1\.3)(?:英?寸)?/, /OLED|有机发光二极管屏/],
  [/LCD1602|LCD2004/, /LCD|液晶/],
].map(([model, alias]) => {
  const label = '(?:' + alias.source + ')(?:串口|无线)?(?:通讯|通信|联网|显示|数据传输)?';
  return [new RegExp('^(?:'+label+')?('+model.source+')(?:'+label+')?$'), new RegExp('^'+label+'$')];
});

export function partName(name) {
  const key = String(name || '').normalize('NFKC').toUpperCase().replace(/[\s_()‐‑–—/·-]/g,'');
  const token = key.replace(/模块|传感器|显示屏|显示器|模组|MODULE|SENSOR/g,'')
    .replace(/ESP8266(?:WIFI)?ESP01S|ESP01SESP8266/,'ESP01S')
    .replace(/英寸/g,'寸');
  for (let i=0; i<families.length; i++) {
    const [model, generic] = families[i];
    const match = token.match(model);
    if (match) return { key:match[1], family:i, specific:true };
    if (generic.test(token)) return { key:'generic-'+i, family:i, specific:false };
  }
  return { key, family:null, specific:false };
}

export function resolvePartNames(names) {
  const parts = names.map(partName);
  const candidates = new Map();
  for (const part of parts) {
    if (!part.specific) continue;
    if (!candidates.has(part.family)) candidates.set(part.family,new Set());
    candidates.get(part.family).add(part.key);
  }
  return parts.map(part => {
    const choices = candidates.get(part.family);
    const key = !part.specific && choices?.size === 1 ? [...choices][0] : part.key;
    return { ...part, key };
  });
}
