import { SCHEME_PARTS } from './scheme-parts-data.js?v=20261221-4';

// A catalog name may already end in parentheses. Use exact names only here,
// never the scheme generator's substitutions for existing project materials.
const nameKey = value => value.normalize('NFKC').replace(/\s/g, '').toUpperCase();
const qualifiedNames = new Set(SCHEME_PARTS.flatMap(p => [p.model, p.alternative])
  .filter(name => /[）)]$/.test(name)).map(nameKey));
const punctuation = /[，,、。.;；]+\s*$/;
const countToken = /(?:(?:[×*]|(?<![a-z])x|(?<=LED)x)\s*\d+\s*[片块个只套组台颗枚]?|(?:\d+|[一二两三四五六七八九十]+)\s*[片块个只套组台颗枚])/.source;
const quantity = new RegExp(String.raw`\s*(?:[（(]\s*${countToken}\s*[）)]|${countToken})$`, 'i');
const instance = /\s*[（(](?:左|右|前|后|上|下|入口|出口|进|出|内|外)(?:侧|端|边|路)?[）)]$/;
const baseModel = name => name.replace(quantity, '').replace(instance, '');

export function parseDeviceLine(value) {
  const text = String(value || '').trim().replace(punctuation, '').trim();
  const count = text.match(quantity)?.[0] || '';
  const name = text.slice(0, text.length - count.length).trimEnd();
  const bare = {model:text, role:''};
  if (!/[）)]$/.test(name) || qualifiedNames.has(nameKey(name)) || instance.test(name)) return bare;
  // Only the final balanced group is a role. It can itself contain e.g. "采集水位（AO）".
  let depth = 0;
  for (let i = name.length - 1; i >= 0; i--) {
    if (/[）)]/.test(name[i])) depth++;
    else if (/[（(]/.test(name[i]) && --depth === 0) {
      const model = name.slice(0, i).trimEnd();
      const role = name.slice(i + 1, -1).trim();
      return model && role ? {model:model + count, role} : bare;
    }
  }
  return bare;
}

// Explicit model markings are stronger evidence than the name of a proposed part.
// These groups describe functions, not pin compatibility. Never infer a new pinout here.
const groups = [
  ['定位', /(?:NEO[-_ ]?(?:[678]\d?[A-Z]{1,2}|M[89][A-Z]{1,2})|ATGM[-_ ]?\d{3}[A-Z]?(?:-[A-Z0-9]+)*|L[78]6K?|MAX[-_ ]?M\d[A-Z])/gi],
  ['温湿度', /(?:DHT[-_ ]?(?:11|12|21|22)|AM230[12]|AHT[12]0|SHT(?:1[015]|2[015]|3[015]|4[015]))/gi],
  ['蓝牙串口', /(?:HC[-_ ]?0[56]|JDY[-_ ]?(?:30|31)|BT[-_ ]?0[56])/gi],
  ['电机驱动', /(?:TB6612(?:FNG)?|L298N?|L293D|DRV8833|MX1508)/gi],
  ['人体红外感应', /(?:HC[-_ ]?SR50[15]|AM312)/gi],
  ['射频读卡', /(?:MFRC522|RC522|PN532)/gi],
  ['光照度', /(?:BH1750(?:FVI)?|GY[-_ ]?30|VEML7700|TSL2561)/gi],
  ['手势', /(?:PAJ7620(?:U2)?|APDS[-_ ]?9960)/gi],
  ['时钟', /(?:DS130[27]|DS3231M?)/gi],
  ['惯性测量', /MPU[-_ ]?(?:6050|6500|9250)/gi],
  ['舵机', /(?:SG90|MG90S|MG995|MG996R)/gi],
  ['超声波', /(?:HC[-_ ]?SR04|JSN[-_ ]?SR04T|US[-_ ]?100)/gi],
  ['主控', /(?:STM32[A-Z]\d{3}[A-Z0-9]{2,6}|STC(?:89|12|15)[A-Z0-9]{3,10}|AT89[CS]\d{2})/gi],
];
const key = value => String(value||'').toUpperCase().replace(/[-_\s]/g,'');
function scan(value) {
  const text=String(value||'').replace(/[！-～]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0)).replace(/[‐‑–－]/g,'-');
  const found=[];
  for(const [kind,pattern] of groups) {
    for(const hit of text.matchAll(pattern)) {
      const start=hit.index, end=start+hit[0].length;
      if(/[a-z0-9]/i.test(text[start-1]||'') || /[a-z0-9]/i.test(text[end]||''))continue;
      found.push({kind,model:hit[0].toUpperCase(),start,end});
    }
  }
  return found;
}
function uniqueModels(list,kind) {
  return [...new Map(list.filter(item=>item.kind===kind).map(item=>[key(item.model),item.model])).values()];
}
export function resolveModels(materials={}, suggestions=[]) {
  const files=materials.schematicFiles || [];
  const input=materials.devicesText || '';
  // Filenames and source code may still contain obsolete part numbers.
  const printed=files.length ? files.map(file=>file.text||'').join('\n') : String(materials.schematicText||'').replace(/【原理图文件：[^】]*】/g,'');
  const plan=scan(input), actual=scan(printed);
  const changes=[], uncertain=[];
  for(const [kind] of groups) {
    const proposed=uniqueModels(plan,kind), marked=uniqueModels(actual,kind);
    if(!proposed.length || !marked.length || proposed.every(model=>marked.some(m=>key(m)===key(model)))) continue;
    const lines=String(input).split('\n').filter(line=>scan(line).some(item=>item.kind===kind));
    const sources=files.filter(f=>scan(f.text).some(item=>item.kind===kind));
    if(proposed.length!==1 || marked.length!==1 || lines.length!==1 || sources.length>1 ||
       (materials.projectTopology==='multi' && files.length>1)) {
      uncertain.push(kind+'有多个器件或板卡，请按图纸核对 '+[...new Set([...proposed,...marked])].join('、'));
      continue;
    }
    changes.push({kind,from:proposed[0],to:marked[0]});
  }
  // A model outside the local list needs both exact markings and a unique role match.
  // Do not accept arbitrary replacements, unmarked parts or matches across boards.
  const terms=value=>String(value||'').toUpperCase().match(/[A-Z0-9]+(?:[-_][A-Z0-9]+)*/g)||[];
  const candidates=Array.isArray(suggestions)?suggestions.slice(0,100):[];
  const extra=[];
  if(candidates.length && files.length<=1 && materials.projectTopology!=='multi'){
    const planTerms=terms(input), printedTerms=new Set(terms(printed));
    const valid=v=>typeof v==='string' && /^(?=.{4,28}$)(?=.*[A-Z])(?=.*\d)[A-Z0-9]+(?:[-_][A-Z0-9]+)*$/i.test(v);
    for(const [index,item] of candidates.entries()){
      if(!valid(item?.from)||!valid(item.to)||!item.kind||typeof item.kind!=='string')continue;
      const from=item.from.toUpperCase(),to=item.to.toUpperCase();
      if(scan(from).length || scan(to).length || key(from)===key(to))continue;
      if(planTerms.filter(v=>v===from).length!==1 || planTerms.includes(to) || printedTerms.has(from) || !printedTerms.has(to))continue;
      if(candidates.some((other,i)=>i!==index && (key(other?.from)===key(from)||key(other?.to)===key(to)||other?.kind===item.kind)))continue;
      extra.push({kind:item.kind.slice(0,30),from,to});
    }
    changes.push(...extra);
  }
  function replace(value) {
    if(!changes.length || typeof value!=='string')return value;
    const matches=scan(value).sort((a,b)=>b.start-a.start);
    for(const {model,start,end} of matches) {
      const change=changes.find(c=>key(c.from)===key(model));
      if(change)value=value.slice(0,start)+change.to+value.slice(end);
    }
    if(extra.length)value=value.replace(/[a-z0-9]+(?:[-_][a-z0-9]+)*/gi,token=>extra.find(c=>c.from===token.toUpperCase())?.to||token);
    return value;
  }
  function modelName(name) {
    const updated=replace(name);
    if(!changes.length || typeof updated!=='string' || !updated)return updated;
    const base=baseModel(updated);
    const suffix=updated.slice(base.length);
    const gps=changes.find(c=>c.kind==='定位');
    if(gps && /^(?:GPS|GNSS|北斗|卫星)\s*(?:定位)?(?:接收)?(?:模块|模组)?$/i.test(base.trim()))return gps.to+suffix;
    const ids=scan(updated);
    for(const change of extra)if(terms(updated).includes(change.to))ids.push({model:change.to});
    if(ids.length!==1)return updated;
    const choice=changes.find(c=>key(c.to)===key(ids[0].model));
    return choice ? choice.to+suffix : updated;
  }
  const deviceLines=String(input).split('\n').map(line=>{
    const updated=replace(line);
    if(updated===line)return line;
    const {model,role}=parseDeviceLine(line);
    if(/[、，,;；+]/.test(model))return updated;
    const base=baseModel(model);
    const resolved=modelName(base);
    const change=changes.find(c=>c.to===resolved);
    if(!change)return updated;
    return resolved+model.slice(base.length)+'（'+(replace(role)||change.kind)+'）'+(line.match(punctuation)?.[0]||'');
  });
  return {changes,uncertain,replace,modelName,devicesText:deviceLines.join('\n'),functionsText:replace(materials.functionsText||'')};
}

export function normalizeHardwareResult(result, resolution) {
  if(!resolution.changes.length || !result)return result;
  const {replace,modelName}=resolution;
  const map=(list,fn)=>Array.isArray(list)?list.map(fn):list;
  const names=list=>Array.isArray(list)?[...new Set(list.map(modelName))]:list;
  const texts=list=>map(list,replace);
  return {...result,
    controller:modelName(result.controller),
    devices:map(result.devices,item=>{
      const d=typeof item==='string'?parseDeviceLine(item):item;
      return {...d,model:modelName(d.model||d.name),role:replace(d.role||d.purpose)};
    }),
    functions:map(result.functions,f=>typeof f==='string'?replace(f):{...f,name:replace(f.name||f.description),deviceModels:names(f.deviceModels)}),
    boards:map(result.boards,b=>({...b,controller:modelName(b.controller),deviceModels:names(b.deviceModels),
      functionNames:texts(b.functionNames),communication:texts(b.communication),notes:replace(b.notes)})),
    mappings:map(result.mappings,m=>({...m,device:modelName(m.device||m.deviceModel)})),
    fixedFacts:texts(result.fixedFacts),powerNotes:texts(result.powerNotes),conflicts:texts(result.conflicts),
    backgroundNotes:replace(result.backgroundNotes),
  };
}

// Distinguish the design target from a coordinate actually observed during a demonstration.
export const locationGuidance = '只在课题涉及定位时适用。方案、选型和硬件设计按原理图标注的定位模块说明获取经纬度的设计，不将演示时的临时输入写成设计方案。软件可从定位数据接收模块的输入写起，按实际代码说明坐标处理。区分产生坐标的来源、传输通道、显示终端。APP 仅转发或显示数据时不能推断它完成定位。演示时若由 APP 下发坐标，程序和测试聚焦有依据的接收、解析、显示与异常处理，不必反复交代终端名称。外部输入的坐标不能将其作为卫星模块独立搜星、获得定位或满足精度的证据。来源无法核实时用“系统接收经纬度数据”，不补造来源、精度或定位耗时。';

