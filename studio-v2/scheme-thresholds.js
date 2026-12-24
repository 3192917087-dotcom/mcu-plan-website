// New drafts only. Keep temperature, soil moisture, water level, etc.
// independent even when the model puts all of them in a single sentence.
const quantity = /土壤(?:相对)?湿度|土湿|含水率|空气湿度|环境湿度|相对湿度|湿度|空气温度|环境温度|温度|水温|水位|液位|光照(?:度|强度)?|照度|亮度|浓度|浊度|电压|电流|压力|重量|距离|转速|采样值/g;
const start = /启动|开启|打开|吸合|开泵|开灯|点亮|接通|运转|开风扇/;
const stop = /停止|关闭|关断|停机|停泵|关灯|熄灭|断开|停风扇|关泵|停转/;
const band = /(?:数值|读数|参数|其|各自|分别)?(?:当|若)?(?:在|处于|处在|位于|介于)?(?:两(?:个)?(?:限值|阈值|限)|上下限(?:值)?|上(?:限|阈值)(?:与|和|、)下(?:限|阈值))之?间(?:内|时|则|均|仍|继续|，|,|\s)*保持(?:原有|原来|当前|上次|上一|之前|先前|原)(?:的)?(?:运行|启停|开关|工作|输出)?状态(?:不变)?/;
const switchValue = /(高于|超过|大于等于|大于|不低于|低于|小于等于|小于|不高于|达到|降到|降至|回落至|升至|升到|回升至|>=|<=|≥|≤|>|<)\s*(?:设定的?|预设的?|其|对应的?)?\s*(上限|下限|阈值|-?\d+(?:\.\d+)?)\s*(℃|°C|%RH|%|％|lx|lux|cm|mm|m|kPa|Pa|V|A|kg|g|ppm)?/gi;
const actuator = /风扇|风机|水泵|水阀|阀门|排风扇|加湿器|除湿器|加热器|加热片|照明灯|电机|蜂鸣器|指示灯|LED/gi;

function channelNames(text) {
  return [...new Set((text.match(quantity)||[]).map(name=>name.replace(/^(?:环境|空气|相对)/,'').replace(/^土湿$/,'土壤湿度')))];
}

// Group consecutive clauses by measurement. An unqualified "降到下限"
// can refer back to the preceding quantity, never to another quantity.
function channels(line) {
  const parts=[];
  for(const clause of line.split(/[，,；;。]/)) {
    const names=channelNames(clause);
    const last=parts.at(-1);
    // "土壤湿度低于45%开泵，湿度达到60%停泵" is a single channel.
    // Keep explicitly named air humidity and unrelated loads separate.
    if (last?.name === '土壤湿度' && names.length === 1 && names[0] === '湿度' &&
        /^\s*(?:当|若)?湿度/.test(clause) && start.test(last.text) && stop.test(clause) &&
        /水泵|开泵|灌溉/.test(last.text) && /水泵|停泵|关泵|灌溉/.test(clause))
      names[0] = last.name;
    if(!last || (names.length && names.join('/')!==last.name)) {
      parts.push({name:names.join('/'), text:clause});
    } else last.text+='，'+clause;
  }
  return parts;
}

function setpoints(text) {
  const points=new Set(Array.from(text.matchAll(switchValue), m=>m[2]));
  for (const label of text.match(/上限|下限/g)||[]) points.add(label);
  if (/上下限|双阈值|回差|滞回|两个阈值|启停阈值分别/.test(text)) points.add('dual');
  return points;
}

function independentSingleSwitches(line) {
  const groups=channels(line);
  let switches=0;
  for (const {text,name} of groups) {
    const points=setpoints(text);
    if(points.has('dual') || points.size>1 || name.includes('/'))return false;
    if(!points.size)continue;
    if(!start.test(text) || !stop.test(text))return false;
    switches++;
  }
  return switches>0;
}

// A generated single-point rule can already assign equality to the stop
// side, then append a contradictory stock "hold" sentence. Remove only
// that suffix, only for the same measured quantity and an explicit stop.
function redundantHold(text) {
  const tail = text.match(/[，,；;。]\s*([^，,；;。]{0,14}?)(?:等于(?:上限|下限|阈值|该值)|(?:处在|处于|位于)?(?:两(?:个)?(?:限|限值|阈值)之间|上限以下|下限以上))时?保持(?:原|当前|上次)状态(?:不变)?[。.]?$/);
  if (!tail) return null;
  const before = text.slice(0, tail.index);
  // "土壤湿度低于湿度下限" names one sensor twice. Never collapse an
  // explicitly separate air humidity channel into the soil reading.
  const soilOnly = /土壤湿度/.test(before) && !/(?:空气|环境|相对)湿度/.test(before);
  const subject = soilOnly ? before.replaceAll('土壤湿度','湿度') : before;
  const label = soilOnly && tail[1] === '土壤湿度' ? '湿度' : tail[1];
  const names = channelNames(subject);
  if (names.length !== 1 || /手动|强制|故障|延时/.test(before)) return null;
  if (soilOnly && /(?:空气|环境|相对)湿度/.test(label)) return null;
  if (label && (label.match(quantity)?.[0] !== label || channelNames(label)[0] !== names[0])) return null;
  if (/等于上限/.test(tail[0]) && !before.includes('上限') || /等于下限/.test(tail[0]) && !before.includes('下限')) return null;
  // Only drop the matching side when the stop action already covers it.
  // A different switch point, load or sensor may describe real hysteresis.
  if (/上限以下|下限以上/.test(tail[0])) {
    const upper=tail[0].includes('上限以下');
    if(!before.includes(upper?'上限':'下限') || !before.includes(upper?'以下':'以上')) return null;
    if(new Set(before.match(actuator)||[]).size>1)return null;
  }
  if (!independentSingleSwitches(subject) || !/(?:或以[上下]|及以[上下]|不高于|不低于|小于等于|大于等于|≤|≥)[^，。；]{0,14}(?:停|关|断开|熄灭)/.test(before)) return null;
  return before;
}

export function normalizeThresholds(functions, options={}) {
  // Only repair a stock interval suffix when the actual start AND stop
  // points are present. Never swap setpoints or invent numeric readings.
  for (let i=0;i<functions.length;i++) {
    let text=functions[i];
    if(typeof text!=='string')continue;
    if (!options.explicitBand && !options.explicitBoundary)
      functions[i]=text=redundantHold(text) ?? text;
    // Shared alarms should not clear just because one channel recovered.
    if(/任一|或/.test(text) && /蜂鸣器/.test(text) && /报警|鸣响/.test(text)
       && channelNames(text).length>1 && !/各自|分路|独立报警|对应通道/.test(text)) {
      functions[i]=text=text.replace(/([，,；;。])(?:各项)?参数(?:回到|恢复到)限值内(?:后)?自动解除/,'$1所有异常参数均恢复正常后自动解除')
        .replace(/([，,；;。])异常解除后自动停止报警/,'$1全部异常解除后自动停止报警');
    }
    if(!band.test(text) || options.explicitBand)continue;
    const cut=text.match(band);
    const before=text.slice(0,cut.index);
    const after=text.slice(cut.index+cut[0].length);
    if(!/[，；,;。]\s*$/.test(before) || !/^\s*($|[，,；;。])/.test(after) || !independentSingleSwitches(before))continue;
    let clean=before.replace(/[，；,;。]\s*$/,'');
    // No equality rule supplied: an alarm/control described as strictly
    // above (below) one limit stops on returning to that limit.
    if(!options.explicitBoundary) {
      clean=clean.replace(/((?:高于|超过|大于)(?:设定)?上限[^；;。]{0,24}?[，,、])(?:回落|降|下降)(?:到|至)上限以下(?=(?:时)?(?:停|关|断开|熄灭))/g,'$1回落至上限或以下')
        .replace(/((?:低于|小于)(?:设定)?下限[^；;。]{0,24}?[，,、])(?:达到|回升至|升到|升至)下限以上(?=(?:时)?(?:停|关|断开|熄灭))/g,'$1回升至下限或以上');
    }
    functions[i]=clean+after;
  }
}

function operation(clause) {
  if(/禁止|不得|不能|不启动|不停止|不允许|未启动|不再|时长|持续时间/.test(clause))return '';
  const on=start.test(clause),off=stop.test(clause);
  return on===off ? '' : on?'on':'off';
}
function oppositeOverlap(a,b) {
  const hi=/^(?:高于|大于|不低于|超过|>|≥)/;
  const lo=/^(?:低于|小于|不高于|<|≤)/;
  let upper=a,lower=b;
  if(lo.test(a.compare) && hi.test(b.compare)) [upper,lower]=[b,a];
  if (!hi.test(upper.compare)||!lo.test(lower.compare))return false;
  const inclusive=/不低于|不高于|等于|=|≥|≤/;
  if(upper.value===lower.value) return inclusive.test(upper.compare) && inclusive.test(lower.compare);
  if(upper.value==='下限' && lower.value==='上限')return true;
  return upper.unit===lower.unit && Number(upper.value)<Number(lower.value);
}
function checkSwitches(group, issues) {
  const matches=[...group.text.matchAll(switchValue)];
  if(matches.length!==2 || group.name.includes('/') || /手动|强制|故障|或者|延时|定时/.test(group.text))return;
  const pair=matches.map((m,i)=>{
    const clause=group.text.slice(m.index+m[0].length,matches[i+1]?.index).split(/[，,、]/)[0];
    return {compare:m[1],value:m[2],unit:m[3]||'',action:operation(clause),load:clause.match(actuator)?.[0]};
  });
  const [a,b]=pair;
  if(!a.action || !b.action || a.action===b.action || a.load && b.load && a.load!==b.load)return;
  if(oppositeOverlap(a,b))issues.add((group.name||'同一读数')+'控制'+(a.load||b.load||'设备')+'的启停条件存在重叠，同一读数不能同时启动和停止。逐项核对比较方向、上下限和等号，不得擅改用户数值');
}

export function thresholdIssues(functions) {
  const issues=new Set();
  const all=functions.join(' ');
  for(const line of functions) {
    if(typeof line!=='string')continue;
    if (redundantHold(line)) issues.add('单一阈值已规定等于时停止，不能再写等于时或两限之间保持原状态。按用户给定的边界保留一个明确动作');
    if(band.test(line)){
      const before=line.slice(0,line.search(band));
      const parts=channels(before).filter(p=>setpoints(p.text).size);
      if(parts.length && parts.every(p=>setpoints(p.text).size===1 && !setpoints(p.text).has('dual')) &&
          parts.some(p=>start.test(p.text)||stop.test(p.text)))
        issues.add('每一路按自己的读数分别写启动和停止条件。只有同一参数有两个不同切换点时才写区间保持，不得混用不同参数的上限和下限');
    }
    for(const group of channels(line))checkSwitches(group,issues);
    if(/(?:任一|任意一|其中一|只要有一|任意一个)(?:项|路|个|一)?(?:参数|指标|读数|数值|测量值|传感器)?(?:回到|恢复|回落).{0,12}(?:解除(?:全部)?报警|停止(?:全部)?报警|关闭蜂鸣器|熄灭报警灯)/.test(line)
      && !/对应(?:通道|的报警)|各自解除|分路报警|独立报警/.test(line) &&
      (channelNames(line).length>1 || /多路|多个|任一.{0,7}(?:超限|越限|异常)|温湿度/.test(all)))
      issues.add('多路共用报警时任一越限均应提示，全部异常恢复后才自动解除。单路恢复只能清除对应提示');
    for(const clause of line.split(/[；;。]/)){
      if(/避免|禁止|防止|不会|不再|不能|不应|不得|解除/.test(clause.split('触发')[0]))continue;
      const low=/(?:低于|小于).{0,8}(?:下限|阈值).{0,12}(?:触发|报警|蜂鸣|提示)/.test(clause);
      const high=/(?:高于|超过|大于).{0,8}(?:上限|阈值).{0,12}(?:触发|报警|蜂鸣|提示)/.test(clause);
      if((low && !high && /(?:调低|下调|降低)(?:报警|设定)?阈值.{0,14}触发/.test(clause)) ||
        (high && !low && /(?:调高|上调|提高)(?:报警|设定)?阈值.{0,14}触发/.test(clause)) ||
        /(?:调低|下调|降低)(?:报警|设定)?下限.{0,15}触发(?:.{0,6}报警)?/.test(clause) ||
        /(?:调高|上调|提高)(?:报警|设定)?上限.{0,15}触发(?:.{0,6}报警)?/.test(clause))
        issues.add('核对报警演示方向。低于下限报警时将下限调高至当前值以上，高于上限报警时将上限调低至当前值以下，演示后恢复原设置');
    }
  }
  return [...issues];
}
