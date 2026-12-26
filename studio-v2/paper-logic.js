// A user function can mention many devices. The operation, not the last
// device in its status list, determines its software task and test scenario.
const remoteChannel = /手机|小程序|浏览器|网页|远程|云端|上位机|物联网|蓝牙|无线|Wi-?Fi|联网|热点|ESP-?01|APP|MQTT|LoRa|4G|GPRS/i;
const onlyRead = /只读|只(?:能)?(?:查看|监[视测])|仅(?:供|限|用于|能|支持|提供)?(?:数据|状态|在线)?(?:查看|监[视测]|显示|查询|上传)|(?:不(?:能|设|提供|允许|支持)?|禁止|无)(?:[网页端]|远程|反向|手机|下发|设备|无线|操作)*(?:控制|下发|操控|操作|调节|修改)/;
export function remoteOperation(source){
  const s=source.replace(/\s/g,'').split(/(?:断网|离线|断开(?:连接|热点)|失联|链路中断)(?:时|后)?/)[0];
  if(onlyRead.test(s))return 'view';
  if(/(?:远程|下发|发送|通过|手机|网页|蓝牙|APP|上位机|小程序|云端).{0,14}(?:控制|调节|操作|设置|修改|下发|开关|启停|指令|命令)|接收.{0,10}(?:指令|命令|控制|设置)|下发/i.test(s) && !/查看.{0,18}(?:启停|开关|控制)状态/.test(s))return 'command';
  return /查看|显示|查询|监[视测]|浏览/.test(s)?'view':'send';
}
export function taskHint(source=''){
  const s=source.replace(/\s/g,'').replace(/^(?:\d+[.、]?|【[^】]*】)/,'');
  const head=s.split(/[。；;]/,1)[0];
  const remote=remoteChannel.test(head);
  if(remote && (/^(?:使用|通过|利用|采用|在|由|向|将数据发送到)?(?:手机|小程序|浏览器|网页|远程|云端|上位机|物联网|蓝牙|无线|Wi-?Fi|联网|热点|ESP-?01|APP|MQTT|LoRa|4G|GPRS)/i.test(s)
      || onlyRead.test(head) || /(?:远程|手机|浏览器|网页|APP|上位机|小程序).{0,8}(?:只读|查看|查询|下发|监控|控制)/i.test(head)))
    return {key:'remote', title:'远程监测与交互控制', scene:'远程交互'};
  const display=/^(?:使用|利用|通过|采用|在|由|本地|界面显示|显示功能[：:])?(?:[\d.]+(?:英寸|寸)?)?(?:OLED|LCD|显示屏|屏幕|数码管|液晶|显示器|屏上|显示|展示)/i.test(s);
  if(display && !/触摸.{0,8}(?:设置|控制)|按键.{0,8}(?:保存|选择|设置)|(?:高于|低于|大于|小于).{0,8}(?:启动|开启)/.test(head)){
    if(/风速|档位|挡位/.test(head))return {key:'display',title:'运行状态显示',scene:'运行状态显示'};
    return {key:'monitoring',title:'数据采集、处理与显示',scene:'状态监测'};
  }
  // A key mentioned as a recovery condition is not the function being tested.
  // Keep command arbitration and independent end-stop protection distinct.
  if(/(?:双限位|两端限位|上下限位|两路限位).{0,8}同时.{0,6}(?:有效|触发|闭合)|(?:双限位|限位冲突).{0,8}(?:异常|锁存|停机)/.test(head))
    return {key:'limit-fault',title:'限位异常与恢复处理',scene:'双限位异常与恢复'};
  if(/(?:限位|到位).{0,12}(?:同向|反向退出|禁止继续)|(?:同向|反向退出).{0,12}(?:限位|到位)/.test(head))
    return {key:'end-stop',title:'行程限位与方向约束',scene:'行程限位'};
  if(/(?:换向|切换方向).{0,12}(?:先停|停转|间隔|互锁)|正反转互锁|(?:先停机|先停转).{0,8}(?:换向|反转)/.test(head))
    return {key:'direction',title:'换向互锁与驱动控制',scene:'换向互锁'};
  if(/(?:加键|减键|确认键|取消键|设置键|调高键|调低键|本地按键|按键设置|设置模式下|参数设置[：:])/.test(head)
     && !/^(?:蜂鸣|声光报警|报警|告警|超限|消音)/.test(head))
    return {key:'local-interaction',title:'本地输入与参数设置',scene:'本地参数设置'};
  if(/(?:声光|报警|告警|蜂鸣|警示灯|消[音声]|静音|报警指示)/.test(s)
     && !/^(?:门禁|指纹|刷卡|识别|密码|智能照明|照明|人脸|RFID|自动照明|手势)/i.test(head)
     && !/(启动|打开|控制|开启|驱动)(?:[一二两路\d]*)(?:水泵|风扇|阀|电机|照明灯)/.test(head))
    return {key:'safety',title:'异常检测与安全报警',scene:'异常报警'};
  if(/数据(?:采集|检测)|采集|采样|检测/.test(head) && /传感|ADC|测量|读取|模[拟数]|采集|采样|检测/i.test(head)
    && !/GPS|身份|手势|识别|烟雾|火焰|入侵|动作|按键|启动|开启|关闭|控制|开合|启停|联动|定时|调速|上传|开关/i.test(head))
    return {key:'monitoring',title:'数据采集、处理与显示',scene:'状态监测'};
}
export function remoteTitle(records,scenario=false){
  const modes=records.map(record=>remoteOperation(record.source));
  if(modes.includes('command'))return scenario?'远程监测与交互':'远程监测与交互控制';
  return modes.includes('view')?'数据传输与远程查看':'远程数据传输';
}

// Guidance is limited to the actual bill of materials. It never implies a
// particular pin assignment, threshold setting or measurement.
// https://www.aosong.com/ (DHT11 V1.3, serial data format and timing)
// https://www.analog.com/media/en/technical-documentation/data-sheets/ds18b20.pdf
function partsOf(facts){
  return (facts?.devices||[]).map(p=>String(typeof p==='string'?p:p.model||p.name||'')).join(' ');
}
const dht = /(?:^|[^a-z0-9])DHT[\s-]*11(?![a-z0-9])/i;
const soilProbe = /(?:^|[^a-z0-9])(?:YL[\s-]*69|FC[\s-]*28)(?![a-z0-9])/i;
export function engineeringChecks(facts={}){
  const devices=partsOf(facts);
  const rules=['每个器件按自身的供电、量程、信号方向及协议说明。输入端与输出端分清主控和外设视角，切勿把候选型号的特性移植给实际型号。没有确认的标定常数、额定参数或程序细节不写成实测。比较时优先写对本课题有用的差异。同一电平或同一接口不能说成不兼容。电源与输入触发电平、开发板引出的总引脚与实际接线数量、芯片功能与开发板自带接口要区分。未限定型号的候选模块不推定输入电平或交直流负载范围。器件图用于辨认模块。不能从传感器本体的针脚数推断模块排针数、颜色、丝印或跳线位置。多项候选逐个说明是否能独立满足需求，不能把只适用于其中一个的缺点写成共有缺点。主控接口占用按实际连接的信号线比较，开发板引出的排针数不等于主控占用。'];
  if(/蜂鸣器|NPN|三极管|继电器|电磁|电机/.test(devices))rules.push('使用三极管作驱动时，区分基极限流与复位偏置。选下拉电阻需兼顾高阻态可靠截止、导通时有足够的基极电流，不能无依据指定与串联电阻的大小关系。');
  if(dht.test(devices))rules.push('DHT11使用专用单线协议。主机起始低电平至少18 ms。40位共5字节，按湿度整数、湿度小数、温度整数、温度小数、校验字节的次序接收。前4字节之和的低8位与第5字节比较。不要按其他传感器的通信时序写。');
  if(/DS18B20/i.test(devices))rules.push('DS18B20用1-Wire命令启动温度转换，读取暂存器，温度低字节在前、高字节在后，采用CRC校验。勿写成温湿度五字节协议。');
  if(soilProbe.test(devices))rules.push('电阻式土壤探针感知电极间的导电变化，不涉及加热器。模拟输出先核对ADC允许范围。两点标定时先判采样有效且分母非零，满足后才计算和限幅；无效采样、标定点重合与有效结果超出标定区间是不同情形，分别交代处理。两端原始码的高低次序由模块输出决定，不能单凭次序判为故障。区分相对干湿指数和体积含水率。');
  if(/ESP[\s-]*0?1S?|HC[\s-]*0[56]|GPS|ATGM|NEO-/i.test(devices))rules.push('串口接线表首列写模块端信号，模块TX接主控RX，模块RX接主控TX。核对具体使用的串口与引脚，不凭空增加收发方向。');
  if(/继电器|电机|风扇|水泵/.test(devices))rules.push('明确逻辑信号与负载供电的区别，说明电流路径。控制端口只驱动相应的控制输入，避免把负载电流写成从GPIO取得。');
  if(/继电器/.test(devices))rules.push('继电器用吸合、释放，触点用闭合、断开，电机、风扇和泵用启动、停止。不要把执行器和继电器的动作混用。继电器的触点与线圈分开。若负载与主控共地，不能将整机两侧写成电气隔离。分清模块供电、输入触发电平及触点所切换的负载电压。已确认允许同时动作时，按并发负载选取供电能力，不能提出取消同时动作。按标称供电的模拟量模块，分别交代模块供电与输出匹配，不假定供电等于接口电压。比较单路和多路模块时逐项数控制线，通道独立且直连时每路各占一个控制端口。');
  if (/^(?:STC|STM|AT|ESP)|89C|51单片/i.test(facts.controller||devices))rules.push('选型表和正文逐项核对具体芯片的片内资源，特别是ADC、UART、定时器。不能把某种外设需要扩展写成其他外设都需扩展，不能以一类主控概括该系列所有型号。区分芯片与成品板接口。');
  return rules;
}

// A module's supply rail is not a specification of the trigger threshold.
// Examples with different requirements:
// https://www.dfrobot.com/product-2094.html
// https://www.ia.omron.com/products/family/992/specification.html
function comparisonIssues(value) {
  const issues=new Set();
  const groups=String(value||'').matchAll(/(?:^[ \t]*\|[^\n]+\|[ \t]*(?:\n|$))+/gm);
  for(const m of groups){
    const rows=m[0].trim().split('\n').map(line=>line.trim().split('|').slice(1,-1).map(x=>x.replace(/\s/g,'')));
    const header=rows[0];
    if(!/^(?:比较项目?|对比项目?|项目|项目名称|指标|比较指标|比较维度|选型指标|参数|特性|性能)$/.test(header[0]))continue;
    const input=rows.find(row=>/^(?:控制|输入|逻辑|触发|驱动)(?:端|侧)?(?:电平|电压|信号|要求)$/.test(row[0]));
    const before=String(value).slice(Math.max(0,m.index-560),m.index).split(/^\s*(?:\||【|\d+[.．]\d+\s)/m).at(-1);
    const after=String(value).slice(m.index+m[0].length,m.index+m[0].length+560).split(/\n(?:【|\d+[.．]|表\d+[-.])/)[0];
    const nearby=(before+'。'+after).replace(/\s/g,'');
    // Compare the summary with the capabilities *in its own table*.
    const measures=rows.find(row=>/^(?:测量量|监测对象|测量项目?|采集量|测量参数|测量功能|检测对象|检测量|测量对象)$/.test(row[0]));
    const both=measures?.slice(2).filter(v=>/温(?:度)?(?:、|和|与|及|[\/＋+])?(?:相对)?湿度/.test(v));
    if(both?.length && measures.slice(2).some(v=>/^(?:仅|只|单独)?(?:测)?温度$/.test(v)) &&
      /(?:仅|只)(?:可|能)?(?:测|采集)(?:量)?温.{0,35}(?:均|都)(?:需要|需|须|要)(?:另|再|额外|增加|扩展|追加|外接)/.test(nearby))
      issues.add('选型表中有候选能同时测温湿度，正文却概括为均需额外器件。按测量量一项逐个比较，将需增加湿度传感器的限制只用于单测温器件。');
    if(header.some(t=>/^ATmega328P$/i.test(t)) && /ATmega328P[^。；]{0,25}(?:需|要|必须)(?:要)?外接USB转串口/i.test(nearby) &&
      !/(?:接入电脑|串口调试|电脑串口|上位机|串口下载|若需|若用|若采用|没有板载|未集成|无板载)/.test(nearby))
      issues.add('控制器选型需区分芯片与开发板。不要把外接USB转串口写成ATmega328P的必需条件，逻辑电平取决于具体供电。表格与正文优先比较本项目所需的ADC、串口、外设组合和扩展余量。');
    if(rows.some(row=>/^(?:与主控接口|主控接口|接入接口|通信接口|接口方式)$/.test(row[0]) && row.length>2 && row.slice(1).every(v=>/^(?:UART|串口|USART)$/i.test(v))) &&
       /(?:引脚占用|占用.{0,3}引脚)(?:更|较|偏)?(?:大|多)/.test(nearby) && !/(?:额外|另需|复位线|控制线|握手线|流控)/.test(nearby))
      issues.add('对比表中的几个方案均通过串口接入，未列额外信号。区分板上引出的针脚和实际使用的主控引脚，不以排针总数断定占用更多。');
    for(let n=1;n<header.length;n++){
      const label=header[n], attr=input?.[n]||'';
      if(/^(\d+(?:\.\d+)?V)(?:(?:单|双|两|多|\d+)路)?继电器模块$/i.test(label) &&
         /^(?:不兼容|不匹配|(?:必须|需要|需|要)(?:外加|增加|额外|外接)?(?:电平转换|转换电平|电平匹配|转换电路))$/.test(attr))
        issues.add('选型表把继电器模块供电电压当成触发电平。另列输入端与主控逻辑的匹配条件。未限定输入级的候选模块用“取决于输入电路”等条件表述，正文与表内结论要一致。');
      if(/^(?:固态继电器|SSR)(?:模块)?$/i.test(label) &&
        (/^(?:兼容|支持|匹配|与)?3[.．]3V(?:逻辑|电平)?(?:匹配|直接驱动|直驱|兼容|可用)?$/i.test(attr) ||
        /固态继电器[^。，；]{0,20}(?:以(?:直流|交流)负载为主|仅支持(?:直流|交流)负载)/.test(nearby)))
        issues.add('候选固态继电器未指定型号。输入范围及交流或直流负载类型取决于器件规格，表格与取舍说明均不能把某一款的参数当作该类器件的共性。');
      if(n<2 || !input || !/^\d+(?:\.\d+)?V$/i.test(attr) || attr!==input[1] || label.length<3)continue;
      const mentions=nearby.split(/[。；]/).filter(t=>t.includes(label)).map(t=>t.slice(t.indexOf(label)));
      if(mentions.some(t=>/^(?:.{1,32})?(?:引脚|逻辑|输入|控制)电平(?:与|和|及)?[^，。；]{0,10}(?:不同|不符|不一致)/.test(t)&&!/(?:接口电平转换|另一路|外部设备|外设|负载|即使|若|如果|考虑到|可能)/.test(t)))
        issues.add('表中'+label+'与第一种方案的标称电平相同，正文却说电平不同。核对实际比较对象，改用有依据的资源、接口或使用条件解释取舍。');
    }
  }
  return [...issues];
}

export function engineeringIssues(facts={},content=''){
  const devices=partsOf(facts);
  const text=String(content).replace(/\s+/g,'');
  const issues=new Set(comparisonIssues(content));
  const specified=[devices,facts.fixedFacts,...(facts?.functions||[]).map(f=>f?.source||f?.name||f)].flat().filter(Boolean).join('。');
  const powerLimits=[facts?.powerNotes||[],facts?.fixedFacts||[]].flat().join('。').replace(/\s/g,'');
  // R1 feeds the base and R2 shunts it. Neither a fixed ordering nor a
  // replacement resistor value follows from the presence of an NPN driver.
  // https://toshiba.semicon-storage.com/us/semiconductor/knowledge/faq/mosfet_bias-resistor-built-in-transistors-brt/how-does-a-bias-resistor-built-in-transistor-brt-operate.html
  const bias=text.split(/[。！？]/).find(s=>
    /(?:基极|基射极|基极与发射极)(?:间|之间|的)?(?:设置|加装|接入|接有|接)?(?:一个)?下拉电阻[^。]{0,40}?(?:应当|应|须|必须|要求|宜|要)(?:明显|远|显著|远远|尽量)?(?:小于|低于)(?:其|对应的)?(?:基极|输入)(?:串联|限流|串接)?电阻/.test(s)
    && !/(?:不|无须|无需|未必|不一定|不一定要|不得|不能|不可|不必|不宜|不建议)[^，；。]{0,15}(?:小于|低于)|实测|试验|原机|实际接线|错误|导致|无法|若选|假设|“/.test(s));
  if(bias)issues.add('基极下拉电阻不能一律要求显著小于基极串联电阻。下拉过强会分流，使有效基极电流不足。用一句话说明复位时可靠截止、正常时保留足够基极电流两项选择条件，删去固定阻值比例，不假设实测值或新增型号。原句“'+bias.slice(-140)+'”。');
  if(/(?:AO|模拟|ADC)/i.test(powerLimits) && /分压|电平匹配|电平转换|输入范围/.test(powerLimits)){
    const absolute=text.split(/[。！？；，]/).find(s=>
      /(?:逻辑(?:电平)?与(?:全部|各个?|所有)(?:外接)?(?:模块|外设)(?:的)?(?:输入)?电平(?:均|都|完全)?(?:一致|相同|兼容)|(?:外设|模块)(?:的)?(?:信号|电平)(?:均|都|全部)(?:工作在|为|采用|是)\d+(?:\.\d+)?V逻辑)/i.test(s)&&
      !/数字|开关量|经过|转换后|匹配后|不能|并非|不可|不代表|假定|不应|若|实测|“/.test(s));
    if(absolute)issues.add('不要把各模块的模拟输出也概括为数字逻辑。按已有接线分别说明数字接口电平和模拟信号的匹配条件，避免将器件供电等同于信号幅值。只需精简替换“'+absolute.slice(-100)+'”，不新增设计。');
  }
  const simultaneous=/(?:可|允许|支持|能|要求|需要)[^。；]{0,15}同时(?:启动|运转|工作|运行|动作|接通|开启|吸合)/.test(specified) &&
    !/(?:禁止|不能|不可|不允许|互锁|避免|不支持|不要求|不得)[^。；]{0,10}同时/.test(specified);
  if(simultaneous){
    const reduction=text.split(/[。；]/).find(line=>/(?:电源|供电|电流|负载|温升|稳压|功率|限流)/.test(line)&&
      /(?:限制|取消|禁止|错开|不允许|避开|避免)(?:各路|两路|负载|电机|多路|执行器|各通道|两个通道)?(?:的)?同时(?:启动|动作|运行|吸合|工作|接通)/.test(line)&&
      !/(?:不应|不可|不得|不能|无须|无需|不允许|不必|不通过|不以|不宜|切勿)[^，；]{0,10}(?:限制|取消|禁止|避免|错开)/.test(line));
    if(reduction)issues.add('电源校核必须满足已确认的同时动作要求，不能通过禁止并发消除电流问题。只写按峰值电流和温升选取足够的供电能力及必要的替代稳压条件，不改变运行方式，不新增既成电路。原句为“'+reduction.slice(-160)+'”。');
  }
  if(/按(?:模块|器件)?(?:的)?(?:实际|标称|额定)(?:电压|供电)/.test(powerLimits)){
    const sensors=(facts?.devices||[]).filter(dev=>typeof dev==='object'&&dev?.model&&dev.model.length>=3&&
      /模拟量|模拟信号|模拟采集|模拟输出|ADC采样|模拟电压/i.test([dev?.role,dev?.purpose,dev?.name].join(' ')));
    for(const {model} of sensors){
      const id=model.replace(/\s/g,'');
      if(!powerLimits.includes(id)||!powerLimits.split(/[。；]/).some(t=>t.includes(id)&&/按(?:模块|器件)?(?:的)?(?:实际|标称|额定)(?:电压|供电)/.test(t)))continue;
      const rail=text.split(/[。；]/).find(line=>{
        const supply=line.match(/\d+(?:\.\d+)?V(?:电压|电源|支路|输出|稳压|后|直接|统一|分别|并|一路){0,4}(?:供给|供电给|给|为|接到|送到|接至)/i);
        if(!supply)return false;
        const namedLoads=line.slice(supply.index+supply[0].length).split(/[,，]/)[0];
        return namedLoads.includes(id)&&!/(?:如果|若|型号|标称|匹配要求|当选用|取决于|须满足|适配|兼容|确认后)/.test(namedLoads);
      });
      if(rail)issues.add('供电清单中将'+model+'的标称电源与主控逻辑电平混写。该模块按标称电压供电，输出幅度与主控模拟输入范围单独核对。保留既定引脚和电平匹配要求。核对“'+rail.slice(-142)+'”。');
    }
  }
  const visualCount=text.match(/图\d+-\d+中(?:的)?[^。；，|【】]{1,24}(?:为|有|是|使用|采用|带有)([二三四五六七八九十两\d]{1,2})(?:个|根)?(?:针|引脚|排针|脚)(?:模块|形式|接口|插头|端子)/);
  if(visualCount && !/(?:[二三四五六七八九十两\d]{1,2})(?:个|根)?(?:针|引脚|排针|脚)(?:模块|形式|接口|插头|端子)/.test(specified))
    issues.add('“'+visualCount[0]+'”从照片推断排针数量。器件本体与外接模块的引脚数可能不同，保留编号，改述信号端、供电与地的实际用途，不在图旁指定未经确认的针数。');
  if(/继电器/.test(devices)){
    const power=[facts?.powerNotes||'',specified].flat().join('。').replace(/\s/g,'');
    const switched=/(?:经|通过|串接|串入|由)[^。；，]{0,16}继电器(?:的|常开|模块|COM|NO|触点|公共端)/i.test(power+text);
    const direct=text.match(/(?<!(?:禁止|切勿|不得|不允许|不能|避免|不应))(?:\d+(?:\.\d+)?V|电源|电压)[^。；，]{0,12}直接(?:送至|送到|接至|接入|连接|供给|接到)[^。；，]{0,10}继电器(?:的|常开|模块|COM|NO)*(?:触点|公共端)(?:和|及|与|以及|、)[^。；，]{0,20}(?:风扇|电机|水泵|气泵|阀门|负载)(?:端子|接线端子|正极)?/i);
    if(switched && direct && !/(?:禁止|切勿|不得|不允许|不能|避免|不应)[^。；，]{0,15}直接/.test(direct[0]))
      issues.add('“'+direct[0]+'”将受控负载与开关触点并列直连。按真实接线区分电源端、公共端、受控触点、负载和回流路径。若正极经常开触点切换，正文应说清闭合后才接通。核对同一供电段的板载稳压输出是否有足够的峰值电流及热余量，不宣称未经校核的带载能力。');
    if(/(?:板载|开发板)[^。；，]{0,10}稳压[^。；]{0,105}(?:ESP|WiFi|无线模块)[^。；]{0,55}继电器/i.test(text)&&
       !/(?:稳压|稳压器|电源|板载|供电支路|负载)[^。；]{0,48}(?:温升|散热|热耗|功耗余量|热余量|合计电流|总电流|额定输出|输出电流|电流余量|带载能力)/.test(text))
      issues.add('板载稳压支路同时带无线模块和继电器时，须交代如何按同时动作的电流、稳压器输出能力和散热条件校核。说明设计约束，不虚构额定参数，不增加未确认模块。');
  }
  const units=text.split(/[。！？]|\n\n|(?=【非正文)/);
  const onlyDht=dht.test(devices)&&!/DHT[\s-]*22|AM2302|DS18B20|SHT\d+/i.test(devices);
  for(const unit of units){
    if(/继电器/.test(devices)&&/(?:吸合|释放)(?:风扇|水泵|气泵|电机|排风机|抽风机)(?![的]?(?:继电器|通道|触点|线圈|开关|回路|控制|驱动|端口|支路|接口|模块|负载|信号))|(?:风扇|水泵|气泵|电机|排风机|抽风机)(?:立即|随之|继续|开始|停止|保持|未|不|仍|自动)?(?:吸合|释放)(?!电|能|气|压力|负载)/.test(unit))
      issues.add('区分继电器和负载的动作。继电器吸合或释放，触点闭合或断开，电机、泵或风扇启动或停止。成对检查前后两个动作，保留触发条件和阈值。');

    // STC89C52RC, official feature table, P3.0/RxD and P3.1/TxD.
    // https://stcmicro.com/datasheet/STC89C52RC_Features.pdf
    if(/STC89C5[12]RC[^。；|\n]{0,40}(?:(?:片内|芯片)?(?:未配备|没有|不含|不带|不具备|缺少|无)(?:片内|硬件|通用|硬|异步)?(?:UART|串口)|(?:UART|串口)(?:均|也|都)?(?:需|要|必须|需要)(?:外扩|额外扩展|外接|外置))/i.test(unit)
        && !/(?:第二|另[一1]|多路|额外一|两路|多[个路])(?:个|路)?(?:硬件)?(?:串口|UART)/i.test(unit))
      issues.add('STC89C51RC/52RC有硬件UART（P3.0接收、P3.1发送），核对选型表和比较段落，区分串口和模拟采集所需的资源。');

    if(dht.test(devices) && (dht.test(unit)||onlyDht && /40位|40bit|校验字节|湿度整数|湿度小数|温度整数|五字节|5字节/i.test(unit))){
      if(/温度(?:整数|高字节|整数部分|整数位).{0,24}湿度(?:整数|小数)|先(?:收|读|发|传).{0,8}温度.{0,10}(?:再|后|接着).{0,6}湿度|(?:首|第一|第1)字节(?:为|表示|对应|是)?温度|温度(?:小数|低字节).{0,8}温度(?:整数|高字节)/.test(unit))
        issues.add('核对DHT11帧顺序。前两字节是湿度整数和小数，接着是温度整数和小数，最后为累加校验字节。正文、表格和时序图须一致。');
      const start=unit.match(/(?:主机|主控|起始|启动).{0,20}?(?:拉低|低电平)(?:总线|信号线|数据线|持续|至少|约|保持|时间|为|超过|不小于|不少于|大于|达|≥|>|:|：)*(\d+(?:\.\d+)?)(ms|毫秒|us|µs|μs|微秒)/i);
      if(start && Number(start[1])*(/ms|毫秒/i.test(start[2])?1:.001)<18 && !/超时|不合格|实测|故障|失败|过短|错误/.test(unit))
        issues.add('DHT11主机起始低电平至少18 ms，与器件响应、数据位脉宽及其他型号的起始时长分开表述。');
      if(/(?:校验(?:和|字节|码)|前[四4](?:个)?字节).{0,20}(?:异或|CRC|高8位)/i.test(unit)&&!/不采用|并非/.test(unit))
        issues.add('DHT11的第5字节取前4字节和的低8位，检查校验方式。');
    }
    if(soilProbe.test(devices)&&/(?:土壤|YL-?69|FC-?28|电阻式探针).{0,32}(?<![无非])加热(?:器|丝|元件|电阻|电路)/i.test(unit)&& !/没有|无需|不含|不带|不需要|不涉及|不用|并非|另设|外接|独立|单独/.test(unit))
      issues.add('电阻式土壤探针以电极间的电导变化反映干湿程度，核对是否混用了其他传感器的加热元件描述。');
    if(/(?:模块|外设|传感器)(?:端|的)?(?:TXD?|RXD?)(?:引脚|端|信号)?(?:接|连至|接至|连接到|→)(?:主控|MCU|单片机)(?:端|的)?(?:USART|UART)?\d*[_-]?(?:TXD?|RXD?)/i.test(unit) &&
       /(?:模块|外设|传感器)(?:端|的)?([TR]X)D?(?:引脚|端|信号)?(?:接|连至|接至|连接到|→)(?:主控|MCU|单片机)(?:端|的)?(?:USART|UART)?\d*[_-]?\1/i.test(unit) && !/错误|不可|不能|误接|故障/.test(unit))
      issues.add('检查串口的两端是否同向连接。模块发送端接收发对端的接收脚，模块接收端接对端发送脚。');
  }
  return [...issues];
}

// One source for the flow, its explanation and the matching functional test.
// The user program takes priority. Never guess which side owns equality from
// a bare number, or turn an explicitly hysteretic rule into a single switch.
function usesSavedThresholds(source){
  // A setting page can run alongside regulation. A true manual override
  // still needs its own path, regardless of how the editor is implemented.
  const s=source.replace(/\s+/g,'');
  if(/手动(?:模式|控制|启停|开关)|(?:设置|编辑).{0,18}(?:暂停|停止|禁止|退出|挂起)(?:自动)?(?:联动|控制|判定|比较)/.test(s))return false;
  return /(?:设置|编辑|调整)(?:态|模式|状态|页|参数|期间|过程[中内]?|时|下|中).{0,36}(?:仍|继续|沿用|保持|维持|始终|照常).{0,22}(?:已保存|已确认|最近一次确认|上一次确认|原有|原|旧|生效|当前有效)(?:的)?(?:温度|湿度|控制|联动)?(?:阈值|参数|设定值)/.test(s);
}

export function branchGuide(group,functions=[],writingBrief={}){
  const text=group.records.map(v=>v.source).join('。').replace(/\s/g,'');
  const all=functions.map(v=>v.source||v.name||v).join('。').replace(/\s/g,'');
  const guide=[];
  if(/限位|行程开关|互锁|换向|正反转|反向退出/.test(all) && /限位|行程|方向|停机|停止|换向|反转|反向|驱动/.test(text)){
    guide.push('按本任务的入口条件核对每条路径。停止或保护与正常运行分开，停止分支不得继续进入启动、换向或驱动输出。图中停止动作与正文的所有输出状态一致。多条件可在一个判断节点按优先级给出多个互斥出口。');
    if(/双限位|同时.{0,6}(?:有效|触发)|两端.{0,6}同时/.test(all))guide.push('同时触发的异常判定优先于单端限位，不可落入只禁止一个方向的分支；若上游已拦截，图的入口和正文都要明确这一前提。');
    if(/换向|切换方向|反转/.test(text) && /先停|停机|停转|间隔|互锁/.test(all))guide.push('停转等待不是启动许可。如换向需要停转间隔，本轮先关断并返回，下轮重读输入并复核停止和保护条件，仍允许时才反向驱动。不得从等待节点无条件恢复输出。');
    if(/停止(?:键|按钮)?.{0,4}优先/.test(all))guide.push('若流程负责方向仲裁，正常路径也要判断停止优先。可用一个多出口判断区分停止、冲突、有效请求和无新请求。只负责保护的子程序返回许可状态，不直接启动电机。');
    if(/重新按|再次按|重新发|重新操作|重新启动/.test(all))guide.push('若异常解除后必须重新操作，保持停止直到收到新的有效指令，不能沿用原先按住的按键或直接转入普通判断；区分解除、释放与重新触发。测试表中每一行独立写清触发异常、保持停机或解除恢复所需的起始状态和操作，不能用统一正常前置覆盖异常恢复。');
  }
  if(group.key==='monitoring' || group.key==='状态监测'){
    guide.push('围绕采集、有效性和数据更新；屏幕显示其他任务的开关状态不等于在此处控制负载。错误值不能冒充有效采样，异常处理按实际设计。对独立输入逐路判定有效性，一路异常时保留该路原有效值或按程序处理，另一路继续更新；同一传感器的整帧校验仍按帧处理。');
  }
  if(group.key==='remote'||group.key==='远程交互'){
    if(group.records.every(v=>remoteOperation(v.source)!=='command')){
      guide.push('只体现数据向查看端传输。若有成功判断，必须先确认传输有效再刷新查看端。失败支路不经过刷新新值的节点，不增加下发或遥控。');
      if(/(断网|断开|离线|网络中断).{0,26}(?:独立|继续|不受|维持|不影响)/.test(text))guide.push('网络中断不阻塞本地任务，区分查看端与本地显示。');
    }
  }
  if(/消音|静音|消声/.test(text)&&/蜂鸣|声光|报警|告警/.test(text)){
    guide.push('正常和异常分开，按键消音必须有事件或消音状态判断，不能在每次报警时自动消音。说明消音对声、光各有什么影响及何时复位。');
    if(/逻辑或|任一|或者|或.{1,12}(?:低于|高于|超|异常)/.test(text))
      guide.push('或逻辑下，单项越限和同时越限均触发。分别验证先恢复一项和最后一项。单项临界试验先将其他输入置于正常区间，区分单路执行动作和总报警。');
  }
  if(/确认|保存/.test(text)&&/取消|放弃/.test(text))
    guide.push('区分进入设置、编辑缓存、确认写入、取消保留。确认与取消为不同事件，没有操作时仍保留编辑状态，下一轮按编辑状态处理，不必再次长按才能继续编辑。非阻塞扫描用一个判断“已在设置状态或本轮收到进入事件？”，进入事件的按键与时长按事实填写。仅首次进入时载入编辑值，已在设置时保留该值。用第二个判断分出确认、取消和继续编辑。');
  if(/启停|启动|停止|高于|低于|大于|小于/.test(text)&&/阈值|上限|下限|\d+(?:%|℃|°C)/.test(text)){
    const software=(Array.isArray(writingBrief?.functionCoverage)?writingBrief.functionCoverage:[]).map(v=>v?.softwareFocus||'').join('。');
    if(usesSavedThresholds(all+'。'+software))
      guide.push('设置期间自动判定仍按已保存阈值运行，确认写入后才改用新值。此任务从有效输入和生效阈值入手，不画两个出口去向相同的模式判断。编辑逻辑在设置任务中说明。');
    else if(/自动模式|自动状态/.test(text)&&/手动(?:操作|控制|状态|模式|启停)|(?:设置|编辑).{0,18}(?:暂停|禁止|挂起|停止)(?:自动)?(?:控制|联动|判定|比较)/.test(all+'。'+software))
      guide.push('先判断是否在自动模式。非自动分支退出本次自动判定，按该模式既定逻辑运行。自动分支才比较阈值，不把“非自动”和“自动且未达到条件”合并成停机。');
    else if(/自动模式|自动状态/.test(text)&&/设置(?:键|模式|状态)/.test(all))
      guide.push('区分参数编辑与手动控制。按程序和softwareFocus说明设置期间自动模式的行为。若只编辑暂存值而联动仍运行，直接用原有效值比较，不画模式分支；只有明确暂停联动时才画暂停出口。');
    guide.push('按原比较符号写阈值以下、恰好相等、阈值以上三种输入，初始值与修改后的有效值分开。单阈值不增设回差；双阈值交代区间内保持条件。');
    if(/等于.{0,18}(?:停止|关闭|关断)/.test(text))guide.push('等于阈值时停止，不能把严格大于或小于写成包含等号。');
  }
  return guide.join('');
}

// Interpret elementary flowchart TD edges. Do not rewrite arbitrary Mermaid.
// Skip unsupported grammar instead of guessing the meaning of a path.
function readFlow(block){
  const code=String(block).match(/\x60{3}mermaid\s*\n([\s\S]*?)\x60{3}/i)?.[1];
  if(!code||!/^flowchart\s+TD\s*$/im.test(code))return null;
  const nodes=new Map(),edges=[];
  const clean=code.replace(/^\s*%%.*$/gm,'').replace(/\b([a-z]\w*)\s*(\(\[[^\]\n]+\]\)|\[[^\]\n]+\]|\{[^}\n]+\})/ig,(_,id,body)=>{
    nodes.set(id,{text:body.slice(body.startsWith('([')?2:1,body.startsWith('([')?-2:-1).replace(/["\s]/g,''),decision:body.startsWith('{')});
    return id;
  });
  if(!nodes.size||/[&[\]{}]|---|==>|-\.->|\)\s*--/.test(clean))return null;
  for(const line of clean.trim().split(/[\n;]/g)){
    if(!line.includes('--')){
      if(!line.trim() || /^flowchart\s+TD\s*$/i.test(line) || nodes.has(line.trim()))continue;
      return null;
    }
    let rest=line.trim();
    while(rest.includes('--')){
      const hit=rest.match(/^(\w+)\s*(?:-->(?:\s*\|([^|]+)\|)?|--\s*([^-]+?)\s*-->)\s*(?=(\w+))/);
      if(!hit || !nodes.has(hit[1])||!nodes.has(hit[4]))return null;
      edges.push({from:hit[1],to:hit[4],label:(hit[2]||hit[3]||'').trim()});
      rest=rest.slice(hit[0].length);
    }
    if(!nodes.has(rest.trim()))return null;
  }
  return edges.length?{nodes,edges}:null;
}

// Give a direct bypass an explicit label when the yes path performs exactly
// one data update and the two paths then join. Do not invent a failure action
// or additional node, and leave nonstandard Mermaid syntax untouched.
export function labelSkippedUpdates(value){
  return String(value??'').replace(/\x60{3}mermaid[^\n]*\n[\s\S]*?\x60{3}/gi,block=>{
    const flow=readFlow(block);
    if(!flow)return block;
    const {nodes,edges}=flow;
    for(const [id,n]of nodes){
      if(!n.decision || !/有效|成功|通过|正确|正常/.test(n.text) || /无效|失败|错误|异常|不/.test(n.text))continue;
      const outgoing=edges.filter(e=>e.from===id);
      const yes=outgoing.find(e=>e.label==='是'), no=outgoing.find(e=>e.label==='否');
      if(outgoing.length!==2 || !yes || !no || no.to===yes.to)continue;
      const update=nodes.get(yes.to);
      const next=edges.filter(e=>e.from===yes.to);
      if(update.decision || !/^更新[\u3400-\u9fffA-Za-z0-9]{1,12}$/.test(update.text) ||
        next.length!==1 || next[0].label || next[0].to!==no.to)continue;
      const edge=new RegExp('^([ \\t]*'+id+'[ \\t]*--[ \\t]*)否(?=[ \\t]*-->[ \\t]*'+no.to+'\\b)','gm');
      block=block.replace(edge,(_,left)=>left+'否，不'+update.text);
    }
    return block;
  });
}

function checkFlow(block,artifact={},context=''){
  const flow=readFlow(block);
  if(!flow)return null;
  const {nodes,edges}=flow;
  const from=id=>edges.filter(e=>e.from===id);
  const first=[...nodes].find(([,node])=>node.text==='开始')?.[0];
  const last=[...nodes].find(([,node])=>node.text==='结束')?.[0];
  if(!first||!last)return null;
  const issues=[];
  const reach=(start,reversed=false,oneCycle=false)=>{
    const seen=new Set([start]);
    for(const id of seen)for(const e of edges){
      if(oneCycle && e.from===last)continue;
      if((reversed?e.to:e.from)===id)seen.add(reversed?e.from:e.to);
    }
    return seen;
  };
  const reachable=reach(first), canExit=reach(last,true);
  // An invalid request can be followed by a valid one in the next cycle.
  // Do not walk the loop back-edge when checking branch-specific actions.
  const section=context.includes(block) ? context.slice(Math.max(0,context.indexOf(block)-1200),context.indexOf(block)).split(/\n\d+(?:\.\d+)+\s/).at(-1) : context;
  const requiresRequest=/(?:只在|仅在|只有|必须先)[^。；\n]{0,25}(?:请求有效|有效请求|请求合法|有效的请求|请求通过)[^。；\n]{0,16}(?:组织|组装|准备|生成|构建)[^。；\n]{0,14}(?:快照|响应|数据)/.test(section);
  const labels=pattern=>[...nodes.values()].filter(n=>pattern.test(n.text));
  const guide=artifact.branchGuide||'';
  const title=artifact.title||'流程图';
  if(/设置期间自动判定仍按/.test(guide) && labels(/自动|设置|编辑/).some(n=>n.decision) &&
    labels(/退出|暂停|不再判断|不判定|跳过|停止联动|保持(?:当前|原|上轮)(?:输出|状态)/).length)
    issues.push(title+'设置期间仍按原阈值联动，流程不应跳过判定或保持旧输出。按生效阈值处理，明确确认键写入时机。');
  if(/停转等待不是启动许可/.test(guide) && edges.some(e=>{
    const a=nodes.get(e.from),b=nodes.get(e.to);
    return a && b && !a.decision && !b.decision && /停转|停机|待机|等待|延时|间隔|死区/.test(a.text)
      && /恢复输出|反向驱动|启动反向|重新启动|换向输出/.test(b.text)
      && !/禁止|不允许|不得|不恢复|取消|复核|重新判断|重新检查/.test(b.text);
  }))issues.push(title+'从停转等待直接进入驱动。等待后须再检查停止和保护条件，或本轮保持关断返回，由下轮重新判断。');
  const hidden=[...nodes.keys()].filter(id=>!reachable.has(id)||!canExit.has(id));
  if(hidden.length)issues.push(title+'有无法从开始到达或无法走到本轮结束的节点：'+hidden.map(id=>nodes.get(id).text).join('、'));
  for(const [id,n] of nodes){
    if(!n.decision)continue;
    const branches=from(id);
    if(branches.length<2||branches.some(e=>!e.label)||new Set(branches.map(e=>e.label)).size!==branches.length)
      issues.push(title+'中“'+n.text+'”的分支应写出不同条件并各有明确去向。');
    else if(new Set(branches.map(e=>e.to)).size===1)
      issues.push(title+'中“'+n.text+'”的各出口都直接到达相同节点。若动作相同就去掉此判断，否则分别画出各自的操作后再汇合。');
    if(/编辑缓存/.test(guide) && branches.some(e=>/无操作|无按键|未按|无事件|无输入/.test(e.label)&&e.to===last)
       && labels(/长按.*设置|长按.*进入/).some(t=>t.decision) && !labels(/编辑状态|保持编辑|设置状?态|已进入|正在编辑|设置模式/).length)
      issues.push(title+'中无操作时编辑状态需要跨轮保留。直接把原来的长按入口判断改为“已在设置状态或长按设置键?”，不增加判断节点。未确认或取消时保留当前编辑状态，下一轮无需再次长按。');
    if(/先判断是否在自动模式|区分参数编辑与手动控制|设置期间自动判定仍按/.test(guide) && /自动/.test(n.text)&&/高于|低于|达到|大于|小于|且|阈值|[<>≤≥]/.test(n.text))
      issues.push(title+'把模式和阈值合并为一次判断。若编辑期间仍联动，直接按已生效阈值比较；若暂停或手动接管，分别画出自动与非自动路径。');
    if(requiresRequest && /请求(?:是否)?(?:有效|合法|通过)|有效请求/.test(n.text)){
      const rejected=branches.find(e=>/否|失败|无效|非法/.test(e.label));
      const prepares=ids=>[...ids].some(k=>/^(?:组织|组装|准备|生成|构建).{0,18}(?:快照|响应|数据)/.test(nodes.get(k).text));
      if(prepares(reach(id,true,true)) || (rejected && prepares(reach(rejected.to,false,true))))
        issues.push(title+'的正文限定请求有效才组织响应。先判断请求有效性，只在成功支路准备和返回数据，失败时不应经过准备响应或快照的节点。');
    }
    if(/先确认传输有效/.test(guide)&&/发送|传输|成功|应答|超时|连接|网络/.test(n.text)){
      const failure=branches.find(b=>/失败|断网|异常|超时/.test(b.label)||b.label===(/失败|异常|超时|断开/.test(n.text)?'是':'否'));
      const bad=target=>[...target].some(k=>/(?:刷新|更新).{0,5}(?:浏览器|网页|手机|页面|客户端)|(?:浏览器|网页|手机|页面|客户端).{0,6}(?:刷新|更新)/.test(nodes.get(k).text)&&!/(?:不|停止|暂停|禁止)(?:再)?(?:刷新|更新)/.test(nodes.get(k).text));
      if(bad(reach(id,true,true)) || (failure&&bad(reach(failure.to,false,true))))
        issues.push(title+'中浏览器页面只能在收到有效数据后刷新，失败路径不能更新新值。');
    }
  }
  if(/按键消音必须/.test(guide) && !labels(/消音|消声|静音|按键|短按/).some(n=>n.decision))
    issues.push(title+'缺少消音事件或状态判断。异常状态下分出未消音与已消音两支，按设计处理声音和灯光。');
  if(/先判断是否在自动模式/.test(guide) && !labels(/模式|自动|设置|手动/).some(n=>n.decision))
    issues.push(title+'未表达自动模式的生效条件。用先判断模式、再判断触发条件的两个分支，说明退出自动控制时由谁处理。');
  return [...new Set(issues)];
}

export const branchProblems=(block,artifact,context)=>checkFlow(block,artifact,context)||[];

// A length stop can occur after the final edge but before the closing fence.
// Rebuild only the formatting, never invent a missing edge or an outcome.
export function completeFlowTail(previous,next){
  const tail=previous.slice(previous.lastIndexOf('【非正文·'));
  const open=tail.match(/^【非正文·Mermaid(?:图|流程图)?[：:]\s*(图\s*\d+\s*[-－—–.．]\s*\d+\s+[^】\n]+)】\s*(\x60{3}mermaid\s*\n[^\x60]+)$/i);
  if(!open || !/^(?:【非正文结束】|[图表]\s*\d+[-.－]\d+|\d+\.\d+\s|[一-龥]{2})/u.test(next.trimStart()))return;
  const code=open[2].trimEnd()+'\n\x60\x60\x60';
  const valid=checkFlow(code);
  if(!valid || valid.length || !code.includes('([结束])')||!code.includes('([开始])'))return;
  const caption=open[1].trim();
  const rest=next.trimStart().replace(/^【非正文结束】\s*/,'');
  return previous.trimEnd()+'\n\x60\x60\x60\n【非正文结束】\n\n'+(rest.split('\n')[0].trim()===caption?'':caption+'\n\n')+rest;
}
