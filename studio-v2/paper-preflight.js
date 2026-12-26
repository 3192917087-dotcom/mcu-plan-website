import { expandDeviceRecords, controllerModel } from './hardware-models.js?v=20261226-1';
import { keyActionIssues } from './control-consistency.js?v=20261222-3';
import { resolvePartNames, partName } from './device-alias.js?v=20261226-1';
import { validateMappings } from './pin-data.js?v=20261223-30';
import { filterSignalMappings, isSignalPeripheral } from './hardware-signals.js?v=20261222-3';

// Share identities between planning and validation. Parentheses can contain a
// part number OR an instance label (left/right, heater/fan); never discard both.
const unique = values => [...new Set(values.filter(Boolean))];
export const deviceIdentityKey = value => String(value || '').normalize('NFKC')
  .replace(/[\s（）()_－—\-]/g, '').toLowerCase();
const deviceLabel = device => String(typeof device === 'string' ? device : device?.model || device?.name || '').trim();
const targets = [
  ['风扇', /风扇|风机|\bFAN\d*\b/i], ['水泵', /水泵|抽水|浇水|\bPUMP\d*\b/i],
  ['补光', /补光|照明|灯光|\bLIGHT\d*\b/i], ['加热', /加热|加温|\bHEAT(?:ER)?\d*\b/i],
  ['加湿', /加湿|雾化|\bMIST\d*\b/i], ['左', /左|LEFT/i], ['右', /右|RIGHT/i],
  ['入口', /入口|进水/], ['出口', /出口|出水/],
];
function targetOf(text = '') {
  const normalized = String(text).replace(/_/g,' ');
  const matches = targets.filter(([,re])=>re.test(normalized));
  return matches.length===1 ? matches[0][0] : '';
}
const keypad = value => /^(?:轻触|独立)?(?:按键|按钮)(?:模块)?(?:[×x*]\d+个?)?(?:[（(][^()（）]*[）)])?$/i.test(value.replace(/\s/g,''));
// “2通道” describes a group, “通道2” and “第2路” identify instances.
const quantity = s => Number(s)||({一:1,单:1,二:2,两:2,双:2,三:3,四:4,五:5,六:6,七:7,八:8})[s]||0;
function quantityLabel(value) {
  const s = String(value||'').normalize('NFKC').replace(/\s/g,'');
  const m = s.match(/^(.*)\((\d+|[单双一二两三四五六七八])(?:个独立通道|个通道|个按键|个|路|通道)(?:[,:、][^()]*)?\)$/);
  if(m && (keypad(s) || /继电器|驱动板|驱动模块|开关模块|输入模块|输出模块/.test(m[1])))return {base:m[1],count:quantity(m[2])};
  return {base:s.replace(/(?:[×*]|(?<![a-z])x)\d+个?$/i,''),count:Number(partName(value).count||s.match(/(?:[×*]|(?<![a-z])x)(\d+)个?$/i)?.[1]||0)};
}
const countOf = value => quantityLabel(value).count;
const sameBoard = (a,b) => (a.boardId||'')===(b.boardId||'');
const canonical = value => deviceIdentityKey(value).replace(/[,，]带防护网$/, '').replace(/(led)(?:串[联接]?)?限流电阻$/, '$1');
const setName = value => {
  const {base,count}=quantityLabel(value);
  const name=canonical(base);
  return count && keypad(base)?'按键':name;
};
const setFamily = value => setName(value).replace(/继电器模块$/,'继电器');
function setSize(item){
  return countOf(item.model)||quantity(String(item.role||'').match(/(?<!第)(\d+|[单双一二两三四五六七八])(?:个)?(?:独立)?(?:通道|路)/)?.[1]);
}
const detail = value => {
  const match = String(value).match(/^(.*?)[（(]([^）)]+)[）)]\s*$/);
  // Only a recognizable part number qualifies as an alias expansion. A side,
  // channel or control target remains a separate instance.
  return match && /[A-Za-z]+[\w.-]*\d[\w.-]*/.test(match[2])
    && !/左|右|通道|第[一二三四五六七八九\d]|控制|加热|风扇|灯|泵|阀/i.test(match[2])
    ? { base: deviceIdentityKey(match[1]), qualifier: deviceIdentityKey(match[2]) } : null;
};

export function devicePlanGroups(devices = [], controller = '') {
  controller=controllerModel(controller);
  const records = expandDeviceRecords(devices).map((item, index) => {
    const record = typeof item === 'string' ? { model: item } : { ...item };
    const model = controllerModel(deviceLabel(record));
    return { ...record, model, id: record.id || `device-${index + 1}`,
      aliases: unique([model, ...(record.aliases || [])]),
      sourceFactIds: unique([record.id || `device-${index + 1}`, ...(record.sourceFactIds || [])]) };
  }).filter(record => record.model);
  const controllerKey = value => deviceIdentityKey(value).replace(/主控(?:芯片|板)?|最小系统(?:板)?|核心板|开发板|单片机|控制器|模块/g,'');
  const isController = record => record.aliases.some(alias=>controllerKey(alias) && controllerKey(alias)===controllerKey(controller));
  if (controller && !records.some(isController)) {
    const id = `device-controller-${controller}`;
    records.unshift({ id, model: controller, role: '主控', aliases: [controller], sourceFactIds: [id] });
  }
  const boardIds = unique(records.map(record => record.boardId));
  if (boardIds.length === 1) records.forEach(record => { record.boardId ||= boardIds[0]; });
  // Some models echo an entire input line inside their model field. Compare
  // the suffix with the source role instead of stripping all parentheses:
  // a different part number, location or channel is a meaningful qualifier.
  const roleKey=value=>deviceIdentityKey(value).replace(/[,，:：、;；。]/g,'');
  const originals=records.filter(record=>!String(record.id).startsWith('device-ai-')&&record.role);
  for(const item of records){
    const full=item.model.normalize('NFKC');
    const label=full.match(/^(.+?)\s*\((.+)\)$/);
    if(!label || !String(item.id).startsWith('device-ai-'))continue;
    const matches=originals.filter(source=>sameBoard(source,item)
      && (!item.channel || item.channel===source.channel)
      && canonical(source.model)===canonical(label[1])
      && roleKey(source.role)===roleKey(label[2]));
    if(matches.length!==1)continue;
    const source=matches[0];
    item.aliases=unique([...item.aliases,source.model]);
    item.model=source.model;
    item.channel=source.channel||'';
  }
  // Duplicate part numbers may be separate installed units. Keep explicit
  // channel names; infer targets only when this board has several such units.
  const aggregates = new Set();
  for (const record of records) {
    if (record.channel) continue;
    const peers = records.filter(d=>sameBoard(d,record) && setFamily(d.model)===setFamily(record.model));
    if (peers.length<2) continue;
    const targets = unique(peers.map(d => targetOf(d.channel||d.role)));
    if (targets.length<2) continue;
    const role = targetOf(record.role);
    if (role) record.channel = role;
    else if (peers.some(d=>targetOf(d.role)) && (!setSize(record) || setSize(record)===targets.length)) aggregates.add(record);
  }
  const groups = [];
  const sameScope = (a,b) => (a.boardId||'')===(b.boardId||'') && (a.channel||'')===(b.channel||'');
  const merge = (group, record) => {
    group.aliases = unique([...group.aliases, ...record.aliases]);
    group.sourceFactIds = unique([...group.sourceFactIds, ...record.sourceFactIds]);
    if (!group.role || !String(group.id).startsWith('device-user-') || String(record.id).startsWith('device-user-')) {
      group.role = unique([group.role, record.role]).join('；');
    }
    group.interfaceType ||= record.interfaceType || '';
    if (detail(record.model) && !detail(group.model) && !/OLED/i.test(group.model)) group.model = record.model;
  };
  // Exact names first. Resolve generic-to-specific aliases only when unambiguous;
  // two different real part numbers sharing a generic label must stay separate.
  records.forEach(record => {
    if (aggregates.has(record)) return;
    const existing = groups.find(group => sameScope(group,record) && (canonical(group.model) === canonical(record.model) || (isController(group) && isController(record))
      || (setName(group.model)===setName(record.model) && setSize(record)>0 && setSize(record)===setSize(group))));
    if (existing) merge(existing, record); else groups.push(record);
  });
  for (const combined of aggregates) {
    const base = setFamily(combined.model);
    for (const item of groups.filter(d=>sameBoard(d,combined) && setFamily(d.model)===base)) {
      item.aliases = unique([...item.aliases, ...combined.aliases]);
      item.interfaceType ||= combined.interfaceType || '';
    }
  }
  for (const generic of [...groups]) {
    if (detail(generic.model)) continue;
    const matches = groups.filter(group => sameScope(group,generic) && detail(group.model)?.base === deviceIdentityKey(generic.model));
    if (matches.length === 1 && groups.includes(generic)) {
      merge(generic, matches[0]);
      groups.splice(groups.indexOf(matches[0]), 1);
    }
  }
  const scopes = new Map();
  for (const group of groups) {
    const scope = JSON.stringify([group.boardId || '', group.channel || '']);
    if (!scopes.has(scope)) scopes.set(scope, []);
    scopes.get(scope).push(group);
  }
  const merged = new Set();
  for (const scope of scopes.values()) {
    const labels = resolvePartNames(scope.map(item => item.model));
    const seen = new Map();
    scope.forEach((item, index) => {
      const label = labels[index];
      if (label.family === null) return;
      const first = seen.get(label.key);
      if (first === undefined) { seen.set(label.key, index); return; }
      const keep = scope[first];
      merge(keep, item);
      if ((label.specific && !labels[first].specific && !countOf(keep.model)) || (countOf(item.model) && !countOf(keep.model))) keep.model = item.model;
      merged.add(item);
    });
    // “按键 ×3” and three named keys describe one keypad but three signals.
    const active = scope.filter(d=>!merged.has(d));
    const keys = active.filter(d=>keypad(d.model));
    const sets = keys.filter(d=>countOf(d.model)>1);
    const namedKeys = keys.filter(d=>/[（(]/.test(d.model) && !countOf(d.model));
    if (sets.length===1 && namedKeys.length===countOf(sets[0].model)) {
      for (const item of namedKeys) { merge(sets[0], item); merged.add(item); }
    }
    const kits = active.filter(d=>/HX711/i.test(d.model));
    const beams = active.filter(d=>/称重梁|称重传感器/.test(d.model) && !/HX711/i.test(d.model));
    if (kits.length===1 && beams.length===1) {
      const kit=kits[0], beam=beams[0];
      merge(kit, beam);
      kit.role = unique([kit.role, '配套'+beam.model]).join('；');
      merged.add(beam);
    }
  }
  return groups.filter(item => !merged.has(item));
}

// Only assign a mapping to one device on its own board. A shared model
// number alone cannot tell a fan relay from a pump relay.
export function mappedDevice(mapping, devices = []) {
  const name = String(mapping.device || mapping.deviceModel || '');
  const scope = devices.filter(d=>(!d.boardId || !mapping.boardId || d.boardId===mapping.boardId)
    && (!mapping.channel || !d.channel || d.channel===mapping.channel));
  const exact = scope.filter(d=>[d.model,...(d.aliases||[])].some(a=>canonical(a)===canonical(name)));
  const candidates = exact.length ? exact : scope.filter(d=>matchesDevice(name,d));
  if (candidates.length===1) return candidates[0];
  const channel = value=>String(value || '').match(/^(?:CH|IN|OUT|通道|第)?\s*([1-9]\d*|[A-D])(?:路|通道)?$/i)?.[1]?.toUpperCase();
  const number = channel(mapping.channel || mapping.signal);
  if (number) {
    const numbered = candidates.filter(d=>number===channel(d.channel));
    if (numbered.length===1) return numbered[0];
  }
  const target=targetOf((mapping.signal || '')+' '+name);
  const matches=candidates.filter(d=>target && target===targetOf(d.channel || d.role));
  if (matches.length===1) return matches[0];
}

export function matchesDevice(mappingName, device) {
  const key = deviceIdentityKey(mappingName);
  const aliases = unique([device.model, ...(device.aliases || [])]).map(deviceIdentityKey);
  if (!key) return false;
  if (aliases.includes(key)) return true;
  return aliases.some(alias => {
    // Do not match a generic name to an explicitly labelled left/right instance.
    const side = value => value.includes('左') ? '左' : value.includes('右') ? '右' : '';
    if (side(alias) !== side(key) && (side(alias) || side(key))) return false;
    if (!alias) return false;
    const [a,b]=resolvePartNames([alias,key]);
    if (a.family!==null && a.key===b.key) return true;
    if (partName(alias).specific && partName(key).specific) return false;
    // Match a label around a complete part number, never LED inside OLED or
    // HC-05 inside HC-050. Generic names must have a single match in scope.
    const contains = (s,t) => {
      const pos=s.indexOf(t);
      if (pos<0) return false;
      if (/^[a-z0-9]/.test(t) && /[a-z0-9]/.test(s[pos-1]||'')) return false;
      if (/[a-z0-9]$/.test(t) && /[a-z0-9]/.test(s[pos+t.length]||'')) return false;
      return true;
    };
    return contains(key,alias) || contains(alias,key);
  });
}

// Keep implementation limits as project facts, not as positive functions.
// A mixed sentence still describes a real capability ("断网后仍可按键控制").
export function separateFunctionNotes(items=[]) {
  const functions=[],notes=[];
  const constraint=/^(?:(?:本|该)?(?:设计|课题|项目|装置|系统|样机|方案|原型|模型|实物))?(?:(?:不|未)(?:搭载|包含|包括|实现|提供|采用|涉及|使用|支持|接入|配备|具备|添加|设置|需要|加装|集成|启用|做|考虑|带有?|用|设)|无需|没有)(?:任何|额外|独立|外部)?(?:蓝牙|无线|通信|通讯|物联网|联网|网络|远程|手机|APP|Wi-?Fi|云端|云平台|数据上传|显示屏|摄像头|定位模块|语音模块|报警模块)(?:[、和与及或/]*(?:蓝牙|无线|通信|通讯|物联网|联网|网络|远程|手机|APP|Wi-?Fi|云平台|模块|功能|系统|接口|控制|服务|连接|上传|报警|显示))*$/i;
  const demonstration=/^(?:本|该)?(?:桌面|教学|实验|实物|演示|设计|课题|项目|系统|装置|样机|原型|模型|平台)*(?:仅|只)(?:做|用于|供)?(?:功能|答辩|教学|课堂)?(?:演示|展示)(?:功能)?$/;
  for(const item of items) {
    const text=String(typeof item==='string'?item:item?.name || item?.source || item?.description || '').trim();
    const clauses=text.replace(/\s+/g,'').split(/[。；;，,！!]/).filter(Boolean);
    if(clauses.length && clauses.every(t=>t.length<=80 && (constraint.test(t) || demonstration.test(t)))) notes.push(text);
    else functions.push(item);
  }
  return {functions,notes};
}

export function functionPlanRecords(functions = []) {
  const records = [];
  functions.forEach((item, index) => {
    const record = typeof item === 'object' && item ? { ...item } : { name: String(item || '') };
    const source = String(record.source || record.name || record.description || '')
      .replace(/^\s*(?:\d+[.、]|[-•])\s*/, '').replace(/[。；;，,\s]+$/g, '').trim();
    if (!source || separateFunctionNotes([source]).notes.length) return;
    const id = record.id || `function-${index + 1}`;
    const ids = unique([id, ...(record.sourceFactIds || [])]);
    const key = source.replace(/[\s，,。；;、：:（）()“”'"·.]/g, '').toLowerCase();
    const existing = records.find(value => value.key === key);
    if (existing) existing.sourceFactIds = unique([...existing.sourceFactIds, ...ids]);
    else records.push({ ...record, id, source, key, sourceFactIds: ids });
  });
  return records;
}

const unresolvedPin = mapping => !String(mapping.pin || '').trim() || /待确认|待分配|未知|TBD|^[-?]+$/i.test(mapping.pin);

export function pinIssues(facts) {
  const mappings = filterSignalMappings(facts.mappings || [], facts.devices || []);
  const checks = facts.boards?.length
    ? facts.boards.flatMap(board => validateMappings(board.controller || facts.controller, mappings.filter(m => m.boardId === board.id || (!m.boardId && facts.boards.length===1))))
    : validateMappings(facts.controller, mappings);
  const devices = devicePlanGroups(facts.devices || [], facts.controller);
  for (const mapping of mappings) {
    if (mapping.evidenceIssue && mapping.source!=='user') checks.push({id:mapping.id,type:'evidence',message:mapping.evidenceIssue});
    const scope = devices.filter(d=>(!d.boardId || !mapping.boardId || d.boardId===mapping.boardId) && matchesDevice(mapping.device,d));
    if (scope.length>1 && !mappedDevice(mapping,scope)) {
      checks.push({id:mapping.id,type:'ambiguous',message:mapping.device+' 的 '+mapping.signal+' 可对应多个器件，请按板卡、通道或控制对象核对'});
    }
  }
  return checks;
}

// Keep every user-editable row. Only pass usable connections to the writer and table planner.
export function factsForWriting(facts = {}) {
  const excluded = new Set(pinIssues(facts).map(issue => issue.id));
  const boards = facts.boards || [];
  const mappings = filterSignalMappings(facts.mappings || [], facts.devices || []).filter(m =>
    !excluded.has(m.id) && !unresolvedPin(m) && (boards.length < 2 || boards.some(b => b.id === m.boardId)));
  const {functions,notes}=separateFunctionNotes(facts.functions);
  return { ...facts, functions,...(notes.length?{fixedFacts:unique([...(facts.fixedFacts || []),...notes])}:{}), controller:controllerModel(facts.controller), devices:devicePlanGroups(facts.devices || [],facts.controller), mappings };
}

export function paperMaterialPreflight(project) {
  const facts = project?.paper?.factSheet || {};
  const materials = project?.paper?.materials || {};
  const signalMappings = filterSignalMappings(facts.mappings || [], facts.devices || []);
  const issues = [];
  if (!String(project?.title || '').trim()) issues.push({ step: 'materials', message: '请先填写论文题目' });
  if (!String(facts.controller || '').trim()) issues.push({ step: 'pins', message: '尚未确定主控，请先分析并确认器件与引脚' });
  if (!devicePlanGroups(facts.devices || [], facts.controller).length) issues.push({ step: 'pins', message: '尚未整理器件，请先分析器件' });
  if (!functionPlanRecords(facts.functions || []).length) issues.push({ step: 'pins', message: '尚未整理项目功能，请先分析并确认功能建议' });
  if (!facts.analyzedAt) issues.push({ step: 'materials', message: '请先分析器件和功能；只提供题目时也可由系统整理建议' });
  const warnings = [];
  const boards = Array.isArray(facts.boards) ? facts.boards : [];
  const parts = devicePlanGroups(facts.devices || [], facts.controller);
  const specs = parts.map(d=>d.model).join('、');
  const intent = [...parts.map(d=>d.role),...(facts.functions || []).map(f=>f?.name || f)].join(' ');
  const attach = message => warnings.push({step:'pins',message});
  keyActionIssues(facts.functions).forEach(attach);
  if (boards.length<=1) {
    const analog = /模拟(?:信号|输出|量|采样)|\bAO\b|电压采集|片内ADC/i.test(intent) || signalMappings.some(m=>/^AO\b/i.test(m.signal) || /^ADC/i.test(m.interfaceType));
    const converter = /ADC08\d\d|PCF8591|ADS1[01]1[035]|外置ADC|模数转换/i.test(specs);
    if (/STC89|AT89|^51单片机/i.test(facts.controller) && analog && !converter) {
      attach('本项目涉及模拟采样，请核对是否有 ADC0832 等外部转换器。若只读取比较器开关量，应按实际数字接口说明。');
    }
    if (/STM32F(?:103|407)/i.test(facts.controller) && /ADC0832/i.test(specs) && !/ADC0832/i.test(materials.schematicText || '')) {
      attach('这款 STM32 已有片内 ADC。请核对外置 ADC0832 是否在实际电路中使用，选型备选件不应写成实装器件。');
    }
  }
  if (/TCRT5000/i.test(specs) && /人体|人员|热释电|人体红外|PIR/i.test(intent)) {
    attach('TCRT5000 适合演示近距离反射触发。请按实物说明检测条件，避免描述为热释电人体探测。');
  }
  if (/(?:白色|红色|绿色|普通|指示)\s*LED|LED指示灯/i.test(specs) && /LED.{0,6}(?:专用|恒流)?驱动(?:模块|板|芯片)/i.test(specs) && !/大功率|灯带|阵列|点阵|数码管/i.test(specs)) {
    attach('普通指示 LED 可按实际电流和限流电阻说明 GPIO 控制方式。请核对是否确实使用独立驱动模块。');
  }
  // Several PDFs or Core/Drivers folders can belong to one board. Only explicit
  // topology or clear board/firmware labels justify warning about a single-board result.
  const programRoots = new Set((materials.codeFiles || []).map(file => String(file?.group || String(file?.path || '').replace(/\\/g, '/').split('/').slice(0, -1)[0] || '').trim().toLowerCase()).filter(root => /^(?:主板|从板|主控板|从控板|采集板|控制板|节点\d+|main|master|slave|gateway|node\d+)$/.test(root)));
  const requestedMultiBoard = materials.projectTopology === 'multi' || (materials.projectTopology !== 'single' && programRoots.size > 1);
  if (requestedMultiBoard && boards.length < 2) warnings.push({ step: 'pins', message: '已选择多板项目，但尚未识别出至少两块板，仅按已识别的板卡写作' });
  if (boards.length > 1) {
    boards.forEach(board => {
      if (!String(board.controller || '').trim()) warnings.push({ step: 'pins', message: `${board.name || '板卡'}尚未确定主控` });
    });
    const knownBoardIds = new Set(boards.map(board => board.id));
    const unassignedMappings = signalMappings.filter(mapping => !mapping.boardId || !knownBoardIds.has(mapping.boardId));
    if (unassignedMappings.length) warnings.push({ step: 'pins', message: `${unassignedMappings.length}项引脚连接尚未归属到具体板卡` });
  }
  for (const message of facts.conflicts || []) warnings.push({ step: 'pins', message });
  const seenFunctionIds = new Set();
  (facts.functions || []).forEach((func, index) => {
    const id = func?.id || `function-${index + 1}`;
    if (seenFunctionIds.has(id)) issues.push({ step: 'pins', message: '项目功能标识重复，请重新分析器件以整理功能对应关系' });
    seenFunctionIds.add(id);
  });
  const missingPins = signalMappings.filter(unresolvedPin);
  if (missingPins.length) warnings.push({ step: 'pins', message: `${missingPins.length}项硬件连接尚未确定引脚，写作时略过这些脚号` });
  if (!signalMappings.length && devicePlanGroups(facts.devices || [], facts.controller).some(isSignalPeripheral)) {
    warnings.push({ step: 'pins', message: '尚未建立外设引脚连接，仅说明接口功能' });
  }
  const invalidFiles = (materials.codeFiles || []).filter(file => !String(file.content || '').trim());
  if (invalidFiles.length) warnings.push({ step: 'materials', message: `已选择的程序文件未读取到内容：${invalidFiles.slice(0, 3).map(file => file.name || file.path).join('、')}，写作时略过空文件` });
  const assumptions = [];
  if (!materials.codeFiles?.length && !String(materials.codeText || '').trim()) assumptions.push('未提供源程序，依据确认方案说明软件设计，不声称已核对源代码');
  if (!String(materials.testInfo || '').trim()) assumptions.push('未提供实测记录，不把缺失记录视为功能未完成，也不声称推测值已经实测');
  if (!String(materials.schematicText || '').trim()) assumptions.push('未提供原理图，硬件描述以用户确认的引脚和供电约定为准');
  warnings.push(...pinIssues(facts).filter(issue => issue.type !== 'missing').map(({ message }) => ({ step: 'pins', message })));
  if (facts.powerInputDefaulted) assumptions.push('整机按外部 5V 输入设计，各模块供电分别说明');
  return { issues, assumptions, warnings: warnings.filter((item,index) => warnings.findIndex(w => w.message === item.message) === index) };
}
