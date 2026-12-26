import { cleanDeliveryText, showDeliveryReport, orderExportReferences } from './paper-delivery.js?v=20261223-10';
import { mountPaperLayout, resolvePaperLayout } from './paper-layout.js?v=20261223-30';
import { structureSettings, structureFor, assignStructure } from './paper-structures.js?v=20261217-3';
import { exportFigurePlan, remapFigureNumbers, placedPhotos } from './image-markers.js?v=20261226-1';
import { applyPowerPolicy } from './power-policy.js?v=20261222-3';
import { parseDeviceLine, splitDeviceList, expandDeviceRecords, controllerModel, resolveModels, normalizeHardwareResult } from './hardware-models.js?v=20261226-1';
import { guideWriting, styleWarnings } from './writing-policy.js?v=20261226-1';
import { mountIntake, showCircuitPreviews } from './intake.js?v=20261226-1';
import {shouldReadProgram, maskSecrets} from './program-reader.js?v=20261222-3';
import {paperImages,readCircuitPage} from './paper-media.js?v=20261222-3';
import {citationKey,readCnkiPaste,citationOutsideReview} from './reference-reader.js?v=20261222-3';
import { mountWorkbench, filterProjects } from './workbench.js?v=20261213-2';
import * as Store from './storage.js?v=20261222-3';
import { appendMaterialFiles, programFilePath } from './material-files.js?v=20261118-1';
import { isSignalPeripheral, filterSignalMappings, signalMappedDevices, isControllerDevice } from './hardware-signals.js?v=20261222-3';
import { schematicPinLookup } from './schematic-evidence.js?v=20261222-3';
import * as Prompts from './prompts.js?v=20261226-1';
import { presentScheme, compactSchemeText, deviceText } from './scheme-presentation.js?v=20261224-2';
import { OUTLINE_POLICY_VERSION, referenceTemplateMode as templateMode, parseReferenceOutline, validateOutlineStructure, hasChapterRole, findRoleChapter, selectionChapter, activeChapterRecords, applyPlannedOutline, chapterProgressLabel, insertChapterSupplement, effectiveReferenceText, pcbDesignPolicy, synchronizePaperOrganization, organizationCoverageIssues } from './outline-policy.js?v=20261226-1';
import { REFERENCE_IMPORT_VERSION, readReferenceFiles, buildReferenceInterpretationMessages, validateReferenceInterpretation, referenceReviewState, confirmReferenceInterpretation, referenceEditorText, updateReferenceEditorText } from './reference-import.js?v=20261226-1';
import { devicePlanGroups, separateFunctionNotes, matchesDevice, mappedDevice, pinIssues, paperMaterialPreflight } from './paper-preflight.js?v=20261226-1';
import { buildSchemePolicy, schemeResultIssues, completeSchemeAdc, prepareSchemeParts } from './scheme-policy.js?v=20261224-2';
import * as SchemeQuality from './scheme-quality.js?v=20261224-2';
import { requestAi, resolveAiProfile, taskFromLabel, createSchemeRun, isContextLimit } from './ai-runtime.js?v=20261226-1';
import { schemaForTask, AI_SCHEMAS } from './ai-schemas.js?v=20261226-1';
import { inputStamp, briefInput, buildKimiBriefMessages, buildConfirmedWritingBrief, validateKimiBrief, withKimiContext, buildKimiPatchMessages, buildKimiAuditMessages, applyKimiPatch } from './kimi-workflow.js?v=20261226-1';
import { allPins, compatiblePins } from './pin-data.js?v=20261223-30';
import { REFERENCE_LIBRARY, REFERENCE_LIBRARY_META, referencePublicationReady, fullAuthorNames } from './reference-catalog.js?v=20261223-30';
import * as Rules from './rules.js?v=20261223-30';
import {
  FIGURE_ARTIFACT_TYPES,
  TABLE_ARTIFACT_TYPES,
  missingPlannedItems,
  lostPlannedItems, restorePhotoSlots,
  mergeFinalQualityIssues,
  synchronizeArtifactPresentation, normalizeOtherChapterReferences,
  validateArtifactLedger,
} from './paper-quality.js?v=20261226-1';

import { repeatedSentences, expansionParagraphs, proseReviewMessages, resolveParagraphEdits, applyProseReview } from './prose-review.js?v=20261226-1';

const PAGE_CONFIG = globalThis.MCU_PAGE_CONFIG || {};
const APP_TITLE = '雄鸡工作室｜单片机方案与论文';
const APP_VERSION = '20261226-1';
const materialImportTasks = new Set();
const savedProjectSnapshots = new WeakMap();
let projectTransition = false;
let saveState = 'saved';
let saveRevision = 0;
let lastBuildCheck = 0;
let materialUiProjectId = '';
const API_SETTINGS_KEY = 'mcu-paper-studio-v2.api-settings';
const REFERENCE_TOOL_KEY = 'mcu-paper-studio-v2.reference-tool';
const MOTIVATION_KEY = 'mcu-paper-studio-v2.daily-motivation-v2';
const MOTIVATION_REFRESH_MIN_MS = 90 * 1000;
const MOTIVATION_REFRESH_MAX_MS = 4 * 60 * 1000;
const MOTIVATION_SCHEDULE_VERSION = 2;
const MOTIVATION_AI_INTERVAL = 4;
const DEFAULT_BODY_CHARS = 15000;
const QUALITY_ENGINE_VERSION = 11;
const MAX_PROGRAM_FILE_BYTES = 2 * 1024 * 1024;
const MAX_PROGRAM_TOTAL_CHARS = 240000;
const PROGRAM_FILE_EXTENSIONS = new Set([
  'c','h','cc','cpp','cxx','hh','hpp','hxx','ino','pde','s','asm','a51','src','inc','py','ld','lds','ioc',
  'cfg','conf','ini','json','yaml','yml','toml','dts','overlay','kconfig','mk','cmake','txt','uvprojx','uvoptx','ewp',
]);
const DEFAULT_API = Object.freeze({
  mode: 'user',
  provider: 'deepseek',
  apiUrl: String(PAGE_CONFIG.apiUrl || 'https://api.deepseek.com/chat/completions'),
  apiKey: '',
  chatModel: String(PAGE_CONFIG.chatModel || 'deepseek-flash'),
  reasoningModel: String(PAGE_CONFIG.reasoningModel || PAGE_CONFIG.chatModel || 'deepseek-flash'),
});
const API_PRESETS = Object.freeze({
  deepseek: { apiUrl: 'https://api.deepseek.com/chat/completions', chatModel: 'deepseek-flash', reasoningModel: 'deepseek-flash' },
  zhipu: { apiUrl: 'https://open.bigmodel.cn/api/paas/v4/chat/completions', chatModel: 'glm-5.2', reasoningModel: 'glm-5.2' },
  moonshot: { apiUrl: 'https://api.moonshot.cn/v1/chat/completions', chatModel: 'kimi-k3', reasoningModel: 'kimi-k3' },
  openai: { apiUrl: 'https://api.openai.com/v1/chat/completions', chatModel: 'gpt-5.6-terra', reasoningModel: 'gpt-5.6-sol' },
  newapi9898: { apiUrl: 'https://www.9898.ai/v1', chatModel: 'gpt-5.5', reasoningModel: 'gpt-5.5' },
  compatible: { apiUrl: '', chatModel: '', reasoningModel: '' },
});
let activeApiConfig = { ...DEFAULT_API };

const $ = id => document.getElementById(id);
const qs = (selector, root = document) => root.querySelector(selector);
const qsa = (selector, root = document) => [...root.querySelectorAll(selector)];

let projects = [];
let project = null;
let currentRoute = 'projects';
let schemeStep = 'input';
let paperStep = 'materials';
let requestController = null;
let requestTask = '';
let generationApiConfig = null;
let saveTimer = null;
let saveQueue = Promise.resolve();
let generationClock = null;
let operationStatusTimer = null;
let standaloneReferenceState = {
  title: '', notes: '', count: 15, selectedIds: [], recommendationIds: [], reasons: {}, source: '', summary: '', updatedAt: '',
};
let dailyMotivationState = { date: '', text: '', source: '', updatedAt: 0, nextRefreshAt: 0, rotationCount: 0, scheduleVersion: 0 };
let motivationRefreshTimer = null;
let motivationRequestInFlight = false;
const FALLBACK_MOTIVATIONS = Object.freeze([
  '长风破浪会有时，直挂云帆济沧海。',
  '不积跬步，无以至千里；不积小流，无以成江海。',
  '千磨万击还坚劲，任尔东西南北风。',
  '纸上得来终觉浅，绝知此事要躬行。',
  '天行健，君子以自强不息。',
  '山重水复疑无路，柳暗花明又一村。',
  '博观而约取，厚积而薄发。',
]);

function nowIso() { return new Date().toISOString(); }
function makeId(prefix = 'item') {
  if (crypto?.randomUUID) return `${prefix}-${crypto.randomUUID()}`;
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
function clone(value) { return structuredClone(value); }
function lines(value) { return String(value || '').replace(/\r\n?/g, '\n').split('\n').map(item => item.trim()).filter(Boolean); }
function unique(values) { return [...new Set((values || []).map(value => String(value || '').trim()).filter(Boolean))]; }
function sanitizeTechnicalText(value) {
  return String(value || '').replace(/(^|[^\d.])96\s*英?寸\s*OLED/gi, '$10.96寸OLED');
}

// 方案中的“功能”必须是可观察、可验证的系统行为。工程配套件和连接条件
// 可以保留在器件/硬件事实中，但不能占用功能条目，否则会直接污染客户方案。
const SCHEME_FUNCTION_ACTION_PATTERN = /采集|检测|监测|显示|上传|下发|远程|查看|控制|报警|提醒|记录|存储|查询|设置|调节|识别|计时|切换|保护|测量|执行|联动|采样|告警|交互|管理|开关|启停|调速|调光|定位|追踪|统计|反馈|支持|实现|完成|提供|运行|启动|停止|打开|关闭|开启|点亮|熄灭|播报|提示|清零|计数|复位|开合|开盖|关盖|触发|鸣响|转动|读取|回位|投喂|投食|出粮|喂食|加料|恢复|解锁|上锁|提高|降低|调高|调低|调亮|调暗|增大|减小|升档|降档|加速|减速|开帘|关帘|抬杆|落杆|放行|开门|关门|开灯|关灯|亮起|切断|接通|通风|断开|吸合|浇水|补水|停泵|消音|静音|停转|反转|正转|制动|转向|熄灯|保存|发送|接收|刷卡|验证|锁定|计量|称重|计步|避障|循迹|测距|测温/;
const SCHEME_SUPPORT_PATTERN = /上拉|下拉|电阻|电容|电感|晶振|稳压|供电|电源|共地|复位|下载|烧录|调试|排针|杜邦线|面包板|PCB|焊接/i;
const SCHEME_SUPPORT_ONLY_START_PATTERN = /^(?:使用|采用|配置|增加|设置|连接|接入|通过|由)?\s*(?:\d+(?:\.\d+)?\s*[kKＫ]?\s*(?:Ω|欧姆)?\s*)?(?:上拉|下拉)?(?:电阻(?!式)|电容(?!式)|电感(?!式)|晶振|稳压(?:模块)?|电源(?:模块)?|复位(?:按键|电路)?|下载(?:接口|器)|烧录(?:器|接口)|调试(?:接口|器)|排针|杜邦线|面包板|PCB|焊接)/i;

function normalizeSchemeFunctionText(value) {
  return sanitizeTechnicalText(typeof value === 'string' ? value : value?.name || value?.description || '')

    .replace(/(?:不接入|不使用|未接入|不连接)(?:任何)?(?:云平台|云端|云服务)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^\s*(?:功能|要求)\s*[:：]\s*/i, '')
    .replace(/^\s*\d+\s*(?:[.．](?!\d)|[、)）])\s*/, '')
    .replace(/[。；;，,]+$/, '')
    .trim();
}

function normalizeSchemeModelText(value) {
  return sanitizeTechnicalText(value).trim();
}

function normalizeSchemeDevice(item, generated=false) {
  const source = typeof item === 'string' ? {model:item} : item || {};
  let model = normalizeSchemeModelText(source.model || source.name || '');
  let role = sanitizeTechnicalText(source.role || source.purpose || '').trim().replace(/^[（(](.*)[）)]$/, '$1');
  if (/^(外设|外围设备|外围器件)$/.test(role)) role = '';
  model = model.replace(/\s*[（(](?:外设|外围设备|外围器件)[）)]\s*$/, '').trim();
  const parsed = parseDeviceLine(model);
  const tag = parsed.role;
  // Specifications in parentheses belong to the part, not its description.
  if (generated===true && tag && /^(?:(?:DC\s*)?\d+(?:\.\d+)?\s*(?:[vV]伏?|伏|[aA]|mA|Ω|寸|英寸|W)|[红绿蓝白黄]色?|(?:[一二两三四五六七八九十\d]+)(?:个|只|路|片|颗|组|套)|[×x*]\s*\d+|ESP8266|I[²2I]C|5\s*V\s*\/?\s*2\s*A|8\s*Ω\s*\/?\s*1\s*W|AO|DO|常开|常闭|共阳极?|共阴极?|左侧?|右侧?)$/i.test(tag.trim())) {
    return {...source,model,role};
  }
  if (generated!==true && (!tag || (role && role!==tag))) return {...source,model,role};
  model=parsed.model;
  if (tag) {
    if (!role) role=tag;
    else if (!role.includes(tag) && !tag.includes(role)) {
      if (/\d|模拟输出|数字输出|AO|DO|常开|常闭/i.test(tag)) model+=' '+tag;
      else role=tag+'，'+role;
    } else if(tag.includes(role)) role=tag;
  }
  // The catalog matches quantities outside parentheses. Keep saved names verbatim.
  if (generated===true) model=model.replace(/\s*[（(]\s*([×x*]\s*\d+|\d+\s*[片块个只套颗枚])\s*[）)]$/i, ' $1');
  return {...source,model,role};
}

function isValidSchemeFunction(value) {
  const text = normalizeSchemeFunctionText(value);
  if (/^(?:使用|通过|利用)?(?:主控|单片机)?(?:内部)?定时器(?:产生|提供|输出)(?:闪烁|计时|定时)?节拍/.test(text)) return false;
  if (/实现(?:按键消抖|按键去抖|软件消抖|滑动平均滤波|均值滤波|定时器初始化)/.test(text)) return false;
  if (text.length < 6 || !SCHEME_FUNCTION_ACTION_PATTERN.test(text)) return false;
  if (/^(?:实现|提供|支持|完成)?(?:各种|多种|各类)?(?:智能|自动化|智能化|便捷|高级|相关|其他|更多)(?:功能|管理|操作|控制|服务)(?:功能)?$/.test(text)) return false;
  // 这些内容本身是设计约束，不论是否带“通信/连接”等词，都不能成为独立功能。
  if (/(?:上拉|下拉|共地|复位(?:按键|电路|引脚)|下载(?:接口|器)|烧录|调试接口)/i.test(text)) return false;
  if (SCHEME_SUPPORT_ONLY_START_PATTERN.test(text)) return false;
  if (SCHEME_SUPPORT_PATTERN.test(text) && !SCHEME_FUNCTION_ACTION_PATTERN.test(text)) return false;
  return true;
}

// Strip display titles before validating the action or importing it into a
// paper. Keep titles paired with their lines when a duplicate is removed.
function hasSchemeRequirements(value) {
  const text=String(value || '').trim().replace(/[，。！!.\s]+$/,'');
  return Boolean(text) && !/^(?:暂无|无|没有|不填|随意|无要求|暂无要求|没有要求|无附加要求|没有附加要求|按题目(?:生成)?|none|n\/a)$/i.test(text);
}

// This brief is temporary. The original wording accompanies it on each
// generation attempt. Never let an invented part become a pinned model.
function normalizeSchemeBrief(value,title,requirements) {
  const fields=['required','excluded','optional','controls','explicitModels'];
  if(!value || !fields.every(k=>Array.isArray(value[k])))return null;
  const brief=Object.fromEntries(fields.map(k=>[k,[...new Set(value[k]
    .filter(x=>typeof x==='string' && x.trim() && x.length<=300)
    .map(x=>x.trim()))].slice(0,36)]));
  const source=(title+'\n'+requirements).normalize('NFKC').toUpperCase();
  brief.explicitModels=brief.explicitModels.filter(model=>{
    const part=model.normalize('NFKC').toUpperCase();
    if(!/^[A-Z0-9][A-Z0-9._ -]{1,48}$/.test(part))return false;
    return new RegExp('(?:^|[^A-Z0-9_-])'+part.replace(/\./g,'\\.')+'(?![A-Z0-9_-])').test(source);
  });
  return fields.some(k=>brief[k].length) ? brief : null;
}

function schemeFunctionDiagnostics(items, savedTitles=[]) {
  const raw = Array.isArray(items) ? items : [];
  const valid = [], titles = [], seen = new Set();
  raw.forEach((item,index)=>{
    const source = normalizeSchemeFunctionText(item);
    const saved = Array.isArray(savedTitles) && savedTitles[index];
    let label = saved ? null : source.match(/^(?:【([\p{L}\d+·\- ]{2,12})】|\[([\p{L}\d+·\- ]{2,12})\]|“([\p{L}\d+·\- ]{1,6}(?:检测|控制|调节|调光|操作|显示|报警|通信|通讯|设置|提醒|切换|采集|记录))”)\s*[：:]?\s*/u)
      || source.match(/^([\p{L}\d+·\-]{0,6}\p{Script=Han}{2})\s*[：:]\s*(?=\S)/u);
    let text = label ? source.slice(label[0].length).trim() : source;
    // Preserve a descriptive colon inside the body, especially when
    // reloading a stored project (e.g. “OLED显示：温度 30℃”).
    if(label && !/^[【\[“]/.test(label[0]) &&
      (!isValidSchemeFunction(text) || /(?:上限|下限|阈值|时间|读数|数值|范围)$/.test(label[1]))) {
      label=null;
      text=source;
    }
    if(!isValidSchemeFunction(text))return;
    const key = text.replace(/[^\p{L}\p{N}]+/gu,'').toLowerCase();
    if(!key || seen.has(key))return;
    seen.add(key);
    valid.push(text);
    titles.push(label?.[1] || label?.[2] || label?.[3] || saved || '');
  });
  return {valid,titles,rawCount:raw.length,removedCount:raw.length-valid.length};
}

// Ask the model once for missing operating steps. These are wording
// checks, so a usable draft remains available if that revision fails.
function schemeClarityIssues(candidate,requirements='') {
  const text=candidate.functions.join('\n');
  const issues=[];
  if (/自动模式/.test(text) && /手动模式/.test(text)
    && !/(?:切换|切至|切到|转为|转入|进入|选择|设为|切入)[^，。；\n]{0,8}手动|(?:自动.{0,5}手动|手动.{0,5}自动|工作模式|模式)(?:间|之间|下|来回|相互|循环|键|短按){0,3}切换(?!上下限|上限|下限|阈值|参数|页面|显示|设置|档位)|切换(?:当前|工作|运行|控制)?模式(?!键)/.test(text.replace(/(?:切换|进入|切回|切换回)自动模式/g,'')))
    issues.push('补出从自动进入手动的具体操作，说明哪个按键可在两种模式间切换，不能只写返回自动');
  if (/设置(?:模式|状态)(?:下|时|中)/.test(text)
    && !/(?:进入|打开|切换到|切到|调出).{0,10}(?:设置|调整|菜单)|(?:设置键|确认键).{0,5}切换.{0,10}(?:项|上限|下限|阈值)/.test(text))
    issues.push('写清从正常监测进入参数设置的操作，再写如何调整、保存并退出，沿用现有按键');
  if (/(?:强制|手动)(?:开关(?:灯|照明|LED)?|开灯.{0,4}关灯)/i.test(requirements) && /常亮|强制开灯/.test(text)
      && !/强制(?:关|熄灭)|手动(?:关|熄灭)|常灭|保持熄灭|强制(?:开关|常灭)/.test(text)
      && (/强制/.test(requirements) || !/(?:再|再次)?(?:短按|长按|按下).{0,8}(?:关灯|熄灭|关闭照明|切换.{0,4}亮灭)/.test(text)))
    issues.push('用户要求能强制开和关灯，分别说明常亮、强制熄灭和恢复自动的具体操作');
  if (/当前(?:负载|设备|执行器)|选中(?:的)?负载/.test(text) && /风扇/.test(text) && /水泵/.test(text)
      && !/(?:选择|选中|切换).{0,8}(?:风扇|水泵|负载|控制对象|执行器)|(?:风扇|水泵|负载).{0,8}(?:切换|选中)/.test(text))
    issues.push('手动操作不能只说控制当前负载。请说明分别怎样开关风扇和水泵，例如手动时加键切换风扇启停，减键切换水泵启停');
  // Multiple rows may each have inherited the overall relay count.
  // Have the model check the actual loads. Do not rewrite quantities locally.
  const devices=candidate.devices || [];
  const relays=devices.filter(d=>/继电器/.test(d.model));
  if(relays.length>1 && relays.some(d=>/[×x*]\s*(?:[2-9]|\d{2,})\s*$/i.test(d.model))
     && !/(?:多路|多台|多组|分别两个|双路|正反转|双向|换向)|[×x*]\s*[2-9]/.test(requirements)
     && !devices.some(d=>!/继电器/.test(d.model) && /[×x*]\s*[2-9]/.test(d.model) && /风扇|水泵|电机|阀|加热/.test(d.model)))
    issues.push('按实际独立负载核对继电器数量，分别列出时不要在每项上又写总数。若仅一台风扇和一台水泵分别启停，各列一个继电器即可。不要改变用户指定数量或其他功能');
  return issues;
}

function normalizeSchemeFunctions(items) {
  return schemeFunctionDiagnostics(items).valid;
}

// Only apply these edits to new AI candidates. Never infer links or rewrite imported projects.
function prepareSchemeDemo({devices,functions}, policy) {
  const needs=policy.requirements;
  // In a single fan cycle the paired verb must refer to the same load.
  // Leave mixed pump/fan conditions for the cross-device consistency check.
  functions.forEach((line,i)=>{
    const fan=line.match(/(?:启动|开启|打开)(风扇|风机)/)?.[1];
    if (fan && line.includes('停泵'+fan) && !/泵|湿度|水位|灌溉/.test(line.replace('停泵'+fan,''))) {
      functions[i]=line.replace('停泵'+fan,'关闭'+fan);
    }
  });
  // Use active/inactive wording unless the selected module's output polarity
  // is actually specified. Different comparator boards invert the DO output.
  if (policy.proximityDemo && !policy.proximityPolarity) {
    functions.forEach((line,i)=>{
      if (!/TCRT-?5000|白卡|反射式红外/i.test(line))return;
      functions[i]=line.replace(/((?:靠近|贴近|接近|遮挡)(?:TCRT-?5000|探头|模块|时|后|传感器|\s){0,5}(?:输出|为|变为|输出为|输出变为|检测到)?)[高低]电平/gi,'$1有效信号')
        .replace(/((?:移开|离开|移走)(?:白卡|手指|时|后|探头|\s){0,4}(?:恢复|输出|变为|恢复为|回到|为)?)[高低]电平/g,'$1非触发状态');
    });
  }
  if (needs.curtain) {
    const limits=devices.filter(d=>/限位开关|行程开关|微动开关/.test(d.model));
    if (limits.length===1 && /全开.*全关|全关.*全开|展开.*收回|收回.*展开|两端|双端/.test(limits[0].role)
      && !/[×x*]\s*\d|[一二两\d]\s*(?:个|只|组|路)|一体|套件/i.test(limits[0].model+' '+limits[0].role)) {
      limits[0].model+='×2';
    }
  }
  if (needs.alarm && devices.some(d=>/MQ[- ]?\d/i.test(d.model)) && devices.some(d=>/按键|按钮/.test(d.model))
    && functions.some(t=>/采样值|模拟量|模拟输出|AO口|ADC/i.test(t))) {
    const adjust=functions.findIndex(t=>/按键|按钮/.test(t) && /阈值/.test(t) && /增减|调节|设置|调[整高低]/.test(t));
    if (adjust>=0) {
      // Discard a model's unsafe demo aside. Remaining unsafe instructions
      // are rejected by schemeResultIssues even when they span several lines.
      functions.forEach((line,i)=>{
        if (/MQ[- ]?\d|气敏|烟雾/i.test(line) && !/TCRT|红外/i.test(line)) {
          line=line.replace(/[，,；;。](?:桌面|现场|答辩|演示时|可用)[^。；;，,]*(?:手指|白卡|手掌).{0,5}(?:靠近|贴近|遮挡)[^。；;]*/g,'');
        }
        functions[i]=line.replace(/[，,；;。](?:现场|答辩|桌面)?演示时[^，,；;。]*(?:打火机|烟雾源|明火|可燃气|香烟)[^。；;]*/g,'');
      });
      if (!functions.some(t=>/跨过|越过当前|(?:低于|高于|小于|大于)当前|调[低高].{0,20}触发|演示.{0,8}调[低高]/.test(t))) {
        const alarmLines=functions.filter(t=>/报警|超限|蜂鸣器/.test(t) && !/温度|湿度|光照|水位/.test(t));
        const low=alarmLines.some(t=>/(?:低于|小于).{0,8}(?:下限|阈值)/.test(t));
        const high=alarmLines.some(t=>/(?:高于|大于|超过).{0,8}(?:上限|阈值)/.test(t));
        const demo=low===high?'调节气体报警阈值使其跨过当前读数':low?'将报警下限调高至当前采样值以上':'将报警上限调低至当前采样值以下';
        functions[adjust]=functions[adjust].replace(/[，。；.]+$/,'')+'。演示时'+demo+'触发报警，再恢复原设置观察报警是否解除。';
      }
    }
  }
  if (!policy.proximityDemo || functions.some(t=>/手指|手掌|手靠近|挡板|白卡|白纸|卡片|反光片|反射片/.test(t))) return;
  const index=functions.findIndex(t=>/TCRT[-_ ]?5000/i.test(t) && /靠近|有人|接近|经过/.test(t));
  if (index>=0 && functions.some(t=>/移开|移走|离开|拿开|移除/.test(t))) {
    functions[index]=functions[index].replace(/[，。；.]+$/,'')+'。演示时用白卡贴近探头模拟有人经过，移开白卡模拟离开。';
  }
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}
function escapeRegExp(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function safeFilename(value) { return String(value || '未命名项目').replace(/[\\/:*?"<>|]/g, '_').slice(0, 70); }
function clampReferenceCount(value) { return Math.max(5, Math.min(30, Number(value) || 15)); }
function loadStandaloneReferenceState() {
  try {
    const saved = JSON.parse(localStorage.getItem(REFERENCE_TOOL_KEY) || '{}');
    standaloneReferenceState = { ...standaloneReferenceState, ...saved, count: clampReferenceCount(saved.count) };
  } catch (error) {}
}
function saveStandaloneReferenceState() {
  try { localStorage.setItem(REFERENCE_TOOL_KEY, JSON.stringify(standaloneReferenceState)); } catch (error) {}
}
function clearStandaloneReferenceResults() {
  standaloneReferenceState = {
    ...standaloneReferenceState,
    selectedIds: [],
    recommendationIds: [],
    reasons: {},
    source: '',
    summary: '',
    updatedAt: '',
  };
  saveStandaloneReferenceState();
  renderStandaloneReferenceTool();
  toast('文献推荐结果已清除', 'success');
}
function todayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
function randomMotivationDelay() {
  return Math.round(MOTIVATION_REFRESH_MIN_MS + Math.random() * (MOTIVATION_REFRESH_MAX_MS - MOTIVATION_REFRESH_MIN_MS));
}
function loadDailyMotivation() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(MOTIVATION_KEY) || '{}');
  } catch (error) {}
  const date = todayKey();
  const now = Date.now();
  const needsNewText = saved.date !== date || !String(saved.text || '').trim();
  const needsScheduleMigration = Number(saved.scheduleVersion) !== MOTIVATION_SCHEDULE_VERSION || !Number.isFinite(Number(saved.nextRefreshAt));
  dailyMotivationState = {
    date,
    text: needsNewText ? FALLBACK_MOTIVATIONS[Math.floor(now / 86400000) % FALLBACK_MOTIVATIONS.length] : String(saved.text).trim(),
    source: needsNewText ? 'local' : String(saved.source || 'local'),
    updatedAt: needsNewText ? now : Number(saved.updatedAt) || now,
    nextRefreshAt: needsNewText || needsScheduleMigration ? now : Number(saved.nextRefreshAt),
    rotationCount: needsNewText ? 0 : Math.max(0, Number(saved.rotationCount) || 0),
    scheduleVersion: MOTIVATION_SCHEDULE_VERSION,
  };
  saveDailyMotivation();
}
function saveDailyMotivation() {
  try { localStorage.setItem(MOTIVATION_KEY, JSON.stringify(dailyMotivationState)); } catch (error) {}
}
function renderDailyMotivation() {
  const node = $('daily-motivation-text');
  if (!node) return;
  const text = dailyMotivationState.text || FALLBACK_MOTIVATIONS[0];
  qsa('.daily-motivation-text', $('daily-motivation-track')).forEach(item => { item.textContent = text; });
  restartMotivationTicker();
}
function restartMotivationTicker() {
  const track = $('daily-motivation-track');
  const first = $('daily-motivation-text');
  const viewport = qs('.daily-motivation-viewport');
  if (!track || !first || !viewport) return;
  track.classList.remove('is-running');
  // 保证滚动轨道始终覆盖视口，前一份文字离开左侧时后一份从右侧接上。
  const gap = parseFloat(getComputedStyle(track).columnGap || getComputedStyle(track).gap || '0') || 0;
  const shift = first.getBoundingClientRect().width + gap;
  track.style.setProperty('--motivation-shift', `${shift}px`);
  let copies = qsa('.daily-motivation-text', track).length;
  while (track.scrollWidth < viewport.clientWidth + shift && copies < 24) {
    const clone = first.cloneNode(true);
    clone.removeAttribute('id');
    clone.setAttribute('aria-hidden', 'true');
    track.append(clone);
    copies += 1;
  }
  void track.offsetWidth;
  track.classList.add('is-running');
}
function motivationRefreshDue(now = Date.now()) {
  return now >= (Number(dailyMotivationState.nextRefreshAt) || 0);
}
function rotateFallbackMotivation(updatedAt = Date.now()) {
  const previousText = dailyMotivationState.text;
  const currentIndex = FALLBACK_MOTIVATIONS.indexOf(previousText);
  const rotationCount = Math.max(0, Number(dailyMotivationState.rotationCount) || 0) + 1;
  const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % FALLBACK_MOTIVATIONS.length : rotationCount % FALLBACK_MOTIVATIONS.length;
  dailyMotivationState = {
    ...dailyMotivationState,
    date: todayKey(),
    text: FALLBACK_MOTIVATIONS[nextIndex],
    source: 'local',
    updatedAt,
    nextRefreshAt: updatedAt + randomMotivationDelay(),
    rotationCount,
    scheduleVersion: MOTIVATION_SCHEDULE_VERSION,
  };
  saveDailyMotivation();
  renderDailyMotivation();
  return previousText;
}
function scheduleDailyMotivationRefresh() {
  if (motivationRefreshTimer) clearTimeout(motivationRefreshTimer);
  const delay = Math.max(500, (Number(dailyMotivationState.nextRefreshAt) || Date.now()) - Date.now());
  motivationRefreshTimer = setTimeout(() => { void refreshDailyMotivation({ force: true }); }, delay);
}
async function refreshDailyMotivation({ force = false } = {}) {
  if (motivationRequestInFlight) {
    scheduleDailyMotivationRefresh();
    return;
  }
  const date = todayKey();
  if (dailyMotivationState.date !== date) loadDailyMotivation();
  renderDailyMotivation();
  const due = force || motivationRefreshDue();
  if (!due) {
    scheduleDailyMotivationRefresh();
    return;
  }
  const previousText = rotateFallbackMotivation();
  scheduleDailyMotivationRefresh();
  // 每次到期都先本地换句；每四轮才用AI补充一次，避免影响论文等主要任务。
  const shouldAskAi = activeApiConfig.motto === true && $('daily-motivation')?.offsetHeight > 0 && activeApiConfig.apiKey && !requestController && dailyMotivationState.rotationCount % MOTIVATION_AI_INTERVAL === 0;
  if (!shouldAskAi) return;
  motivationRequestInFlight = true;
  try {
    const slot = dailyMotivationState.rotationCount;
    const avoidTexts = unique([previousText, dailyMotivationState.text]);
    const raw = await callAi(Prompts.buildDailyMotivationMessages({ date, slot, avoidTexts }), { reasoning: false, maxTokens: 240, jsonMode: true, requestLabel: '励志语更新', timeoutMs: 25000 });
    const result = await parseAiJson(raw, { requestLabel: '每日鼓励语', maxTokens: 240 });
    const text = String(result.text || '').replace(/[\r\n]+/g, ' ').replace(/^['“”"\s]+|['“”"\s]+$/g, '').trim();
    if (text.length >= 8 && text.length <= 80 && text !== previousText && text !== dailyMotivationState.text && !/(API|模型|AI|接口|生成失败)/i.test(text)) {
      dailyMotivationState = { ...dailyMotivationState, date, text, source: 'ai', slot, updatedAt: Date.now() };
      saveDailyMotivation();
      renderDailyMotivation();
    }
  } catch (error) {
    // 到期时已经先行轮换本地语句，AI失败不影响励志语更新和主要功能。
  } finally {
    motivationRequestInFlight = false;
    scheduleDailyMotivationRefresh();
  }
}
function countBodyChars(value) { return Rules.countBodyChars(value); }
function totalBodyChars() { return activeChapterRecords(project?.paper).reduce((sum, chapter) => sum + countBodyChars(chapter.content), 0); }
function formatTime(totalSeconds) {
  const seconds = Math.max(0, Number(totalSeconds) || 0);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  const remainder = Math.floor(seconds % 60);
  return hours ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}` : `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}
function toast(message, type = 'info') {
  const node = document.createElement('div');
  node.className = `toast ${type === 'error' ? 'is-error' : type === 'success' ? 'is-success' : ''}`;
  node.textContent = message;
  $('toast-region')?.append(node);
  setTimeout(() => node.remove(), 4200);
}

function setOperationStatus(state = 'idle', label = '') {
  const status = $('operation-status');
  const textNode = $('operation-status-text');
  if (!status || !textNode) return;
  clearTimeout(operationStatusTimer);
  if (state === 'idle' || !label) {
    status.hidden = true;
    status.className = 'operation-status';
    textNode.textContent = '';
    return;
  }
  status.hidden = false;
  status.className = `operation-status is-${state}`;
  status.setAttribute('aria-busy', state === 'busy' ? 'true' : 'false');
  textNode.textContent = label;
  if (state !== 'busy') operationStatusTimer = setTimeout(() => setOperationStatus('idle'), state === 'error' ? 9000 : 4500);
}
function parseJsonResponse(value) {
  const text = String(value || '').replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
  try { return JSON.parse(text); } catch (error) {}
  const starts = [text.indexOf('{'), text.indexOf('[')].filter(index => index >= 0).sort((a, b) => a - b);
  if (!starts.length) throw new Error('AI没有返回可识别的数据');
  const start = starts[0];
  for (let end = text.length; end > start; end -= 1) {
    const character = text[end - 1];
    if (character !== '}' && character !== ']') continue;
    try { return JSON.parse(text.slice(start, end)); } catch (error) {}
  }
  throw new Error('AI返回的数据不完整，请重试');
}

function freshGeneration() {
  return {
    status: 'idle',
    phase: 'idle',
    percent: 0,
    message: '点击开始后先自动规划论文结构，再逐章生成并保存。',
    currentChapterId: '',
    completedChapterIds: [],
    startedAt: '',
    updatedAt: '',
    completedAt: '',
    lastError: '',
    inputRevision: '',
    auditCompleted: false,
    activeRequestLabel: '',
  };
}

function freshQuality() {
  return {
    engineVersion: QUALITY_ENGINE_VERSION,
    issues: [],
    aiIssues: [],
    checkedAt: '',
    aiCheckedAt: '',
    bodyChars: 0,
    auditStage: '',
    resultStage: '',
    autoRepaired: 0,
  };
}

function createBlankProject(name = '未命名项目', start = 'paper') {
  const now = nowIso();
  const title = name === '未命名项目' ? '' : name;
  const outline = [];
  return {
    schemaVersion: 29,
    id: makeId('project'),
    name,
    autoName: !title,
    title,
    start,
    createdAt: now,
    updatedAt: now,
    factRevision: `facts-${Date.now()}`,
    scheme: {
      status: 'empty',
      title,
      requirements: '',
      countMode: 'random',
      functionCount: 8,
      preferences: { controller: 'auto', display: 'auto', communicationMode: 'auto', programmingSoftware: [], appSoftware: [], cloudPlatforms: [] },
      structured: null,
      text: '',
      generatedAt: '',
    },
    paper: {
      step: 'materials',
      materials: {
        schemeSourceId: '', schemeRawText: '', schemeFilename: '', devicesText: '', functionsText: '', connectionsText: '', codeText: '', referencesText: '',
        testInfo: '', toolsText: '', autoDevelopmentTools: [], photoNotes: '', sourceNotes: '', filenames: [], codeFiles: [],
        sourceDocumentFilename: '', sourceDocumentText: '', sourceBackgroundText: '',
        schematicFilename: '', schematicText: '', schematicFiles: [], projectTopology: 'auto', outlineReferenceText: '', outlineReferenceFilename: '', targetBodyChars: DEFAULT_BODY_CHARS,
        useReferencesInPaper: true, referenceRecommendationCount: 15,
        referenceRecommendationIds: [], referenceRecommendationReasons: {}, referenceRecommendationSource: '', referenceRecommendationSummary: '', referenceRecommendationAt: '',
      },
      factSheet: {
        controller: '', boards: [], devices: [], functions: [], mappings: [], powerNotes: [], fixedFacts: [], conflicts: [], conflictsAcknowledged: false, analyzedAt: '', confirmedAt: '',
      },
      structure: structureSettings(),
      outlineTemplate: Prompts.DEFAULT_OUTLINE_ID,
      outline,
      outlineCustomized: false,
      outlinePlanning: { status: 'idle', generatedAt: '', summary: '', lastError: '', source: '', inputRevision: '' },
      outlineConfirmedAt: '',
      artifacts: [],
      chapters: {},
      referenceRecords: [],
      titleEn: '', abstractCn: '', abstractEn: '', keywords: '', keywordsEn: '', acknowledgment: '',
      generation: freshGeneration(),
      quality: freshQuality(),
    },
  };
}

function normalizeProject(source, options = {}) {
  const base = createBlankProject(source?.name || source?.title || '导入项目', source?.start || 'paper');
  const isV2 = Number(source?.schemaVersion) >= 20;
  const duplicate = Boolean(options.duplicate);
  const imported = Boolean(options.imported);
  if (isV2) {
    const normalized = { ...base, ...clone(source) };
    if (source.autoName == null) {
      const name = String(source.name || '');
      normalized.autoName = !name || ['未命名项目','旧版迁移项目'].includes(name) ||
        (name.length === 1 && String(source.title || '').startsWith(name) && source.title !== name);
      if (normalized.autoName) normalized.name = source.title || '未命名项目';
    }
    normalized.paper = { ...base.paper, ...(clone(source.paper) || {}) };
    normalized.paper.materials = { ...base.paper.materials, ...(clone(source.paper?.materials) || {}) };
    normalized.paper.factSheet = { ...base.paper.factSheet, ...(clone(source.paper?.factSheet) || {}) };
    normalized.paper.materials.schematicFiles = Array.isArray(source.paper?.materials?.schematicFiles)
      ? normalized.paper.materials.schematicFiles.map(item => ({ name: String(item?.name || '').trim(), originalPath: String(item?.originalPath || item?.name || ''), text: String(item?.text || ''), crops:Array.isArray(item.crops)?item.crops:[], pageCount: Math.max(1, Number(item?.pageCount) || 1) })).filter(item => item.name && item.text)
      : normalized.paper.materials.schematicFilename ? [{ name: normalized.paper.materials.schematicFilename, text: String(normalized.paper.materials.schematicText || ''), pageCount: 1 }] : [];
    normalized.paper.materials.projectTopology = ['auto', 'single', 'multi'].includes(normalized.paper.materials.projectTopology) ? normalized.paper.materials.projectTopology : 'auto';
    normalized.paper.factSheet.boards = Array.isArray(normalized.paper.factSheet.boards) ? normalized.paper.factSheet.boards.map((board, index) => ({
      id: String(board?.id || `board-${index + 1}`), name: String(board?.name || `板卡${index + 1}`), role: String(board?.role || '功能板'), controller: sanitizeTechnicalText(board?.controller || ''),
      schematicFilenames: Array.isArray(board?.schematicFilenames) ? board.schematicFilenames.map(String) : [], programPaths: Array.isArray(board?.programPaths) ? board.programPaths.map(String) : [],
      deviceModels: Array.isArray(board?.deviceModels) ? board.deviceModels.map(sanitizeTechnicalText) : [], functionNames: Array.isArray(board?.functionNames) ? board.functionNames.map(sanitizeTechnicalText) : [],
      communication: Array.isArray(board?.communication) ? board.communication.map(sanitizeTechnicalText) : [], deviceIds: Array.isArray(board?.deviceIds) ? board.deviceIds.map(String) : [], functionIds: Array.isArray(board?.functionIds) ? board.functionIds.map(String) : [], notes: String(board?.notes || ''),
    })) : [];
    normalized.paper.outlinePlanning = { ...base.paper.outlinePlanning, ...(clone(source.paper?.outlinePlanning) || {}) };
    normalized.paper.generation = { ...freshGeneration(), ...(clone(source.paper?.generation) || {}) };
    // Earlier builds cleared the outline on a successful pin re-analysis.
    // Reconstruct it only when it is entirely absent, from the saved chapters.
    if (!normalized.paper.outline?.length) {
      const recovered = Object.entries(normalized.paper.chapters || {})
        .filter(([, chapter]) => chapter?.content)
        .map(([id, chapter]) => ({ id, title:chapter.title || `第${id}章`, kind:chapter.kind || '', sections:[] }));
      if (recovered.length) {
        normalized.paper.outline = recovered;
        normalized.paper.generation.status = 'stale';
        normalized.paper.generation.message = '已从保留的正文恢复原稿，重新生成后将使用新目录';
        normalized.paper.outlinePlanning.status = 'stale';
        for (const {id} of recovered) normalized.paper.chapters[id].status = 'stale';
      }
    }
    const loadedQuality = clone(source.paper?.quality) || {};
    const qualityIsCurrent = Number(loadedQuality.engineVersion) === QUALITY_ENGINE_VERSION;
    normalized.paper.quality = qualityIsCurrent
      ? { ...freshQuality(), ...loadedQuality }
      : freshQuality();
    if (qualityIsCurrent) {
      normalized.paper.quality.aiIssues = mergeFinalQualityIssues([], normalized.paper.quality.aiIssues || []);
      normalized.paper.quality.issues = mergeFinalQualityIssues([], normalized.paper.quality.issues || []);
    }
    if (!qualityIsCurrent && normalized.paper.generation.status === 'completed') {
      normalized.paper.generation.message = '已有论文内容已保留；质量规则已更新，下次生成时会按终稿规则重新检查。';
      normalized.paper.generation.auditCompleted = false;
    }
    if (normalized.paper.generation.status === 'completed' && !normalized.paper.quality.checkedAt && /(?:仍有|检查出)\s*\d+\s*项/.test(normalized.paper.generation.message || '')) {
      normalized.paper.generation.message = '已有论文内容已保留；质量规则已更新，下次生成时会按终稿规则重新检查。';
      normalized.paper.generation.auditCompleted = false;
    }
    // 旧版本曾把三级标题数量作为质量问题；当前目录按项目事实动态生成，
    // 因此加载旧项目时移除已经失效的历史提醒，避免误导用户。
    const isLegacyHeadingCountIssue = issue => /三级标题过多|合并同类内容/.test(issue?.message || '');
    normalized.paper.quality.issues = (normalized.paper.quality.issues || []).filter(issue => !isLegacyHeadingCountIssue(issue));
    normalized.paper.quality.aiIssues = (normalized.paper.quality.aiIssues || []).filter(issue => !isLegacyHeadingCountIssue(issue));
    if (Number(source?.schemaVersion) < 23 && normalized.paper.outline?.length && normalized.paper.outlinePlanning?.status === 'legacy') {
      normalized.paper.outlinePlanning = {
        status: 'ready', generatedAt: normalized.paper.outlinePlanning.generatedAt || '', summary: '已有论文目录已保留，可直接核对或重新规划', lastError: '', source: 'migrated',
      };
    }
    if (Number(source?.schemaVersion) < 24) {
      normalized.paper.outlineConfirmedAt = '';
      normalized.paper.outlinePlanning = {
        ...normalized.paper.outlinePlanning,
        status: 'stale',
        summary: '下次生成论文时将按目标字数、器件和功能重新规划结构',
        lastError: '',
        inputRevision: '',
      };
      if (normalized.paper.step === 'outline') normalized.paper.step = normalized.paper.factSheet.confirmedAt ? 'generate' : 'pins';
    }
    normalized.scheme = { ...base.scheme, ...(clone(source.scheme) || {}) };
    normalized.scheme.preferences = { ...base.scheme.preferences, ...(clone(source.scheme?.preferences) || {}) };
    if (!['auto', 'bluetooth', 'wifi', 'none'].includes(normalized.scheme.preferences.communicationMode)) normalized.scheme.preferences.communicationMode = 'auto';
    normalized.paper.materials.devicesText = sanitizeTechnicalText(normalized.paper.materials.devicesText);
    normalized.paper.materials.functionsText = sanitizeTechnicalText(normalized.paper.materials.functionsText);
    normalized.paper.materials.schemeRawText = sanitizeTechnicalText(normalized.paper.materials.schemeRawText);
    normalized.paper.factSheet.controller = controllerModel(sanitizeTechnicalText(normalized.paper.factSheet.controller));
    normalized.paper.factSheet.devices = expandDeviceRecords(normalized.paper.factSheet.devices || []).map(item => ({ ...item, model: sanitizeTechnicalText(item.model), role: sanitizeTechnicalText(item.role) }));
    normalized.paper.factSheet.functions = (normalized.paper.factSheet.functions || []).map(item => ({ ...item, name: sanitizeTechnicalText(item.name), deviceModels: (item.deviceModels || []).map(sanitizeTechnicalText) }));
    normalized.paper.factSheet.mappings = (normalized.paper.factSheet.mappings || []).map(item => ({ ...item, device: sanitizeTechnicalText(item.device), boardId: String(item?.boardId || '') }));
    if (normalized.paper.factSheet.boards.length === 1) {
      const onlyBoardId = normalized.paper.factSheet.boards[0].id;
      normalized.paper.factSheet.mappings = normalized.paper.factSheet.mappings.map(item => ({ ...item, boardId: item.boardId || onlyBoardId }));
    }
    normalized.paper.factSheet.mappings = filterSignalMappings(normalized.paper.factSheet.mappings, normalized.paper.factSheet.devices);
    // Recheck legacy document-wide pin matches on the working copy. Preserve
    // hand-edited pins and the contents of previously generated chapters.
    if (normalized.paper.factSheet.mappings.some(item=>item.source==='schematic' || item.evidenceIssue)) {
      const lookup=schematicPinLookup(normalized.paper.materials, normalized.paper.factSheet.boards);
      for (const item of normalized.paper.factSheet.mappings) {
        if (item.source==='user' || (item.source!=='schematic' && !item.evidenceIssue)) continue;
        delete item.evidenceIssue;
        Object.assign(item,lookup(item));
      }
    }
    if (normalized.paper.factSheet.analyzedAt) normalized.paper.factSheet = applyPowerPolicy(normalized.paper.factSheet, normalized.paper.materials);
    // Requests only live in the current tab. An old autosave made while a
    // request was pending must never leave a restored project spinning.
    if (normalized.scheme.status === 'generating')
      normalized.scheme.status = normalized.scheme.structured ? 'stale' : 'empty';
    if (normalized.scheme.structured) {
      normalized.scheme.structured.title = sanitizeTechnicalText(normalized.scheme.structured.title);
      normalized.scheme.structured.devices = (normalized.scheme.structured.devices || []).map(normalizeSchemeDevice);
      const plan=normalized.scheme.structured;
      const checked=schemeFunctionDiagnostics(plan.functions,plan.functionTitles);
      plan.functions=checked.valid;
      if(checked.titles.some(Boolean))plan.functionTitles=checked.titles;
      else delete plan.functionTitles;
      normalized.scheme.text = schemeText(normalized.scheme.structured);
    }
    if (normalized.paper.outlineTemplate !== Prompts.DEFAULT_OUTLINE_ID) {
      const hasExistingChapters = Object.values(normalized.paper.chapters || {}).some(chapter => chapter?.content);
      normalized.paper.outlineTemplate = Prompts.DEFAULT_OUTLINE_ID;
      if (!hasExistingChapters || !normalized.paper.outline?.length) normalized.paper.outline = Prompts.buildProjectOutline({ title: normalized.title, materials:normalized.paper.materials, devices: normalized.paper.factSheet.devices, functions: normalized.paper.factSheet.functions, targetBodyChars: normalized.paper.materials.targetBodyChars });
      normalized.paper.outlineCustomized = false;
      normalized.paper.outlineConfirmedAt = '';
      if (hasExistingChapters) {
        Object.values(normalized.paper.chapters).forEach(chapter => { if (chapter?.content) chapter.status = 'stale'; });
        normalized.paper.generation.status = 'stale';
        normalized.paper.generation.message = '论文结构将在下次生成时按当前器件、功能和目标字数更新，原有正文已保留';
      }
    }
    normalized.paper.structure = structureSettings(source.paper?.structure);
    if (!source.paper?.structure && normalized.paper.outline?.length) normalized.paper.structure.assigned = 'classic';
    if (duplicate) normalized.paper.structure.assigned = '';
    if (duplicate || imported) normalized.id = makeId('project');
    if (duplicate) {
      normalized.name = `${normalized.name || normalized.title || '项目'} 副本`;
      normalized.autoName = false;
    }
    normalized.paper.materials.targetBodyChars = Math.round(Math.max(3000, Number(normalized.paper.materials.targetBodyChars) || DEFAULT_BODY_CHARS));
    normalized.paper.materials.codeFiles = Array.isArray(normalized.paper.materials.codeFiles)
      ? normalized.paper.materials.codeFiles.map(item => ({
        name: String(item?.name || '').trim(), path: String(item?.path || item?.name || '').trim(),
        originalPath: String(item?.originalPath || item?.path || item?.name || '').trim(),
        group: String(item?.group || '').trim(),
        extension: String(item?.extension || '').trim().toLowerCase(), size: Math.max(0, Number(item?.size) || 0), content: String(item?.content || ''),
      })).filter(item => item.name && item.content)
      : [];
    normalized.paper.materials.filenames = normalized.paper.materials.codeFiles.length
      ? normalized.paper.materials.codeFiles.map(item => item.path || item.name)
      : Array.isArray(normalized.paper.materials.filenames) ? normalized.paper.materials.filenames : [];
    normalized.schemaVersion = 29;
    normalized.updatedAt = nowIso();
    normalized.createdAt = duplicate || imported ? nowIso() : normalized.createdAt || nowIso();
    if (normalized.paper.generation.status === 'running') {
      normalized.paper.generation.status = 'paused';
      normalized.paper.generation.message = '上次生成已中断，可以从已保存章节继续';
    }
    return normalized;
  }

  base.id = duplicate || imported ? makeId('project') : source?.id || base.id;
  base.name = source?.title || source?.name || '旧版迁移项目';
  base.title = source?.title || '';
  base.scheme = {
    ...base.scheme,
    title: base.title,
    requirements: source?.requirements || source?.background || '',
    structured: source?.scheme?.structured || null,
    text: source?.scheme?.markdown || '',
    status: source?.scheme?.markdown ? 'ready' : 'empty',
  };
  const oldMaterials = source?.materials || {};
  base.paper.materials = {
    ...base.paper.materials,
    devicesText: oldMaterials.devicesText || '',
    functionsText: oldMaterials.functionsText || '',
    connectionsText: oldMaterials.connectionText || '',
    codeText: oldMaterials.codeText || '',
    referencesText: oldMaterials.referencesText || '',
    testInfo: oldMaterials.testInfo || '',
    toolsText: oldMaterials.tools || '',
    autoDevelopmentTools: [],
    photoNotes: oldMaterials.photoNotes || '',
    sourceNotes: oldMaterials.sourceNotes || '',
    filenames: Array.isArray(oldMaterials.filenames) ? oldMaterials.filenames : [],
    codeFiles: [],
    sourceDocumentFilename: oldMaterials.sourceDocumentFilename || '',
    sourceDocumentText: oldMaterials.sourceDocumentText || '',
    sourceBackgroundText: oldMaterials.sourceBackgroundText || '',
  };
  const oldDevices = source?.audit?.factSheet?.coreDevices || source?.scheme?.devices || lines(oldMaterials.devicesText);
  const oldFunctions = source?.audit?.factSheet?.coreFunctions || source?.scheme?.functions || lines(oldMaterials.functionsText);
  base.paper.factSheet = {
    ...base.paper.factSheet,
    controller: oldMaterials.pinController || oldDevices.find(item => /STM32|STC|ESP32|Arduino|AT89/i.test(String(item))) || '',
    devices: oldDevices.map((item, index) => typeof item === 'object' ? item : { id: `device-${index + 1}`, model: String(item).replace(/[（(].*$/, '').trim(), role: String(item).match(/[（(]([^）)]+)[）)]/)?.[1] || '' }),
    functions: oldFunctions.map((item, index) => typeof item === 'object' ? item : { id: `function-${index + 1}`, name: String(item), deviceModels: [] }),
    mappings: (oldMaterials.pinMappings || []).map(item => ({ id: item.id || makeId('mapping'), device: item.device || '', interfaceType: item.interfaceType || item.connection || 'GPIO', signal: item.signal || item.connection || 'CTRL', pin: item.pin || '待确认', alternatives: item.alternatives || [], busGroup: item.busGroup || '', shareAllowed: Boolean(item.shareAllowed) })),
  };
  base.paper.outline = Prompts.buildProjectOutline({ title: base.title, devices: base.paper.factSheet.devices, functions: base.paper.factSheet.functions, targetBodyChars: base.paper.materials.targetBodyChars });
  base.paper.outlineTemplate = Prompts.DEFAULT_OUTLINE_ID;
  base.paper.chapters = clone(source?.paper?.chapters || {});
  base.paper.abstractCn = source?.paper?.abstractCn || '';
  base.paper.abstractEn = source?.paper?.abstractEn || '';
  base.paper.keywords = source?.paper?.keywords || '';
  base.paper.titleEn = source?.paper?.titleEn || '';
  base.paper.keywordsEn = source?.paper?.keywordsEn || '';
  base.paper.acknowledgment = source?.paper?.acknowledgment || '';
  if (Object.values(base.paper.chapters).some(chapter => chapter?.content)) {
    base.paper.generation.status = 'paused';
    base.paper.generation.message = '已迁移旧版章节，可以继续生成或下载当前稿';
  }
  return base;
}

function loadApiSettings() {
  return { ...activeApiConfig };
}

function loadStoredCustomApiSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(API_SETTINGS_KEY) || 'null');
    return saved?.apiKey ? { ...DEFAULT_API, ...saved, mode: 'user' } : null;
  } catch (error) { return null; }
}

function saveApiSettings(settings) {
  const normalized = { ...DEFAULT_API, ...settings, mode: 'user' };
  localStorage.setItem(API_SETTINGS_KEY, JSON.stringify(normalized));
  activeApiConfig = normalized;
}

async function persistProject({ immediate = false } = {}) {
  if (!project) return;
  const targetProject = project;
  const revision = ++saveRevision;
  updateSaveStatus('pending');
  const operation = async () => {
    const snapshot = clone(targetProject);
    try {
      // Focus changes and project switches flush pending edits, but must not
      // create a new revision when this page has not changed the project.
      if (savedProjectSnapshots.get(targetProject) === JSON.stringify(snapshot)) {
        if (revision === saveRevision && project === targetProject) updateSaveStatus('saved');
        return;
      }
      const saved = await Store.saveProject(snapshot);
      targetProject.updatedAt = saved.updatedAt;
      targetProject.storageRevision = saved.storageRevision;
      savedProjectSnapshots.set(targetProject, JSON.stringify(saved));
      const index = projects.findIndex(item => item.id === targetProject.id);
      if (index >= 0) projects[index] = clone(targetProject);
      else projects.unshift(clone(targetProject));
      if (revision === saveRevision && project === targetProject) updateSaveStatus('saved');
    } catch (error) {
      if (project === targetProject) updateSaveStatus('error', error.message);
      throw error;
    }
  };
  if (immediate) {
    clearTimeout(saveTimer);
    saveQueue = saveQueue.then(operation, operation);
    await saveQueue;
    return;
  }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveQueue = saveQueue.then(operation, operation).catch(error => toast(error.message || '自动保存失败', 'error'));
  }, 420);
}

function updateSaveStatus(state = saveState, message = '') {
  saveState = state;
  const node = $('project-save-status');
  if (!node) return;
  node.textContent = state === 'pending' ? '正在保存…' : state === 'error' ? (message || '保存失败，资料仍在本页，请重试或导出备份') : '已保存到当前浏览器';
  node.dataset.state = state;
  node.title = `本地版本 ${APP_VERSION}；项目仅保存在当前浏览器，可在项目页导出备份`;
  $('btn-retry-save').hidden = state !== 'error';
  $('btn-backup-unsaved').hidden = state !== 'error';
}

function projectWorkBlocked() {
  if (projectTransition) return '正在切换或保存项目，请稍候';
  if (materialImportTasks.size) return '资料正在读取，请等待完成后再操作';
  if (requestController) return requestTask === 'paper-generation' ? '论文正在生成，请先暂停生成再切换或修改资料' : '当前任务正在处理，请等待完成后再切换或修改资料';
  return '';
}

async function checkAppVersion({ force = false } = {}) {
  if (location.protocol === 'file:' || (!force && Date.now() - lastBuildCheck < 60000)) return;
  lastBuildCheck = Date.now();
  try {
    const response = await fetch(`build-info.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) return;
    const info = await response.json();
    $('update-notice').hidden = !info.version || info.version === APP_VERSION;
  } catch { /* Version checks must never interrupt local editing. */ }
}

async function saveAndReload() {
  const blocked = projectWorkBlocked();
  if (blocked) return toast(blocked, 'info');
  try { await persistProject({ immediate: true }); location.reload(); }
  catch (error) { toast(error.message || '保存失败，请先导出项目备份', 'error'); }
}

function preservePaperDraft() {
  if (!project) return;
  const paper = project.paper;
  // Keep one coherent old edition until a new edition has finished.
  if (paper.previousDraft && paper.generation.status !== 'completed') return;
  const snapshot = Store.draftSnapshot(project);
  if (snapshot) paper.previousDraft = snapshot;
}

function bumpFactRevision(reason = '资料已修改') {
  if (!project) return;
  preservePaperDraft();
  project.factRevision = `facts-${Date.now()}`;
  project.paper.factSheet.confirmedAt = '';
  project.paper.outlineConfirmedAt = '';
  project.paper.outlinePlanning = { status: 'stale', generatedAt: '', summary: `${reason}，生成论文时将重新规划结构`, lastError: '', source: '', inputRevision: '' };
  project.paper.titleEn = '';
  project.paper.artifacts = [];
  activeChapterRecords(project.paper).forEach(chapter => {
    if (chapter?.content) chapter.status = 'stale';
  });
  if (activeChapterRecords(project.paper).some(chapter => chapter?.content)) {
    project.paper.generation.status = 'stale';
    project.paper.generation.message = `${reason}，原有正文已保留，继续生成时会更新受影响章节`;
  }
}

function invalidateOutlinePlan(reason = '参考目录已修改') {
  if (!project) return;
  preservePaperDraft();
  project.paper.outlineConfirmedAt = '';
  project.paper.outlinePlanning = { status: 'stale', generatedAt: '', summary: `${reason}，生成论文时将重新规划结构`, lastError: '', source: '', inputRevision: '' };
  project.paper.artifacts = [];
  activeChapterRecords(project.paper).forEach(chapter => { if (chapter?.content) chapter.status = 'stale'; });
  if (activeChapterRecords(project.paper).some(chapter => chapter?.content)) {
    project.paper.generation.status = 'stale';
    project.paper.generation.message = `${reason}，原有正文已保留，下次生成时会自动更新结构`;
  }
}

function updateProjectNameFromTitle() {
  if (!project?.autoName) return;
  project.name = project.title || '未命名项目';
  qsa('[data-current-project-name]').forEach(node => { node.textContent = project.name; });
  const activeOption = $('active-project-select')?.selectedOptions?.[0];
  if (activeOption) activeOption.textContent = project.name;
}

async function init() {
  activeApiConfig = loadStoredCustomApiSettings() || { ...DEFAULT_API };
  loadStandaloneReferenceState();
  bindEvents();
  try {
    projects = await Store.listProjects();
    if (!projects.length && !Store.hasMigratedLegacyProject()) {
      const legacy = Store.readLegacyProject();
      if (legacy) {
        const migrated = normalizeProject(legacy, { imported: true });
        migrated.name = legacy.title || '旧版迁移项目';
        const savedMigration = await Store.saveProject(migrated);
        migrated.storageRevision = savedMigration.storageRevision;
        Store.clearLegacyProject();
        projects = [migrated];
        Store.setActiveProjectId(migrated.id);
        toast('旧版项目已迁移到新版项目库', 'success');
      }
    }
    const activeId = Store.getActiveProjectId();
    project = projects.find(item => item.id === activeId) || projects[0] || null;
    if (project) {
      project = normalizeProject(project);
      savedProjectSnapshots.set(project, JSON.stringify(project));
      Store.setActiveProjectId(project.id);
      paperStep = project.paper.step || 'materials';
    }
    const requestedRoute = location.hash.replace('#', '');
    currentRoute = ['projects', 'scheme', 'paper', 'tools'].includes(requestedRoute) && (project || ['projects', 'tools'].includes(requestedRoute)) ? requestedRoute : 'projects';
    loadDailyMotivation();
    renderAll();
    scheduleDailyMotivationRefresh();
    updateApiConnectionStatus('ready');
    void refreshDailyMotivation();
    void checkAppVersion({ force: true });
  } catch (error) {
    toast(error.message || '项目数据库初始化失败', 'error');
    console.error(error);
  }
}

function renderAll() {
  qsa('[data-current-project-name]').forEach(node => { node.textContent = project?.name || project?.title || '尚未选择项目'; });
  renderProjectSwitcher();
  renderProjects();
  renderStandaloneReferenceTool();
  if (project) {
    renderScheme();
    renderPaper();
  }
  setRoute(currentRoute, { render: false });
}

function renderProjectSwitcher() {
  const select = $('active-project-select');
  if (!select) return;
  select.innerHTML = projects.length
    ? projects.map(item => `<option value="${escapeHtml(item.id)}" ${item.id === project?.id ? 'selected' : ''}>${escapeHtml(item.name || item.title || '未命名项目')}</option>`).join('')
    : '<option value="">尚无项目</option>';
  select.disabled = !projects.length;
}

function projectProgress(item) {
  const generation = item.paper?.generation || {};
  const completed = Object.values(item.paper?.chapters || {}).filter(chapter => chapter?.content && chapter.status !== 'stale').length;
  const total = item.paper?.outline?.length || 6;
  if (generation.status === 'completed') return { percent: 100, label: '论文已生成', detail: `${completed}/${total}章` };
  if (completed) return { percent: Math.max(8, Math.round(completed / total * 80)), label: generation.status === 'running' ? '正在生成' : '论文进行中', detail: `${completed}/${total}章` };
  if (item.paper?.step === 'layout') return { percent: 8, label:'排版设置中', detail:item.paper.layout?.name || '通用格式' };
  if (item.paper?.step === 'generate') return { percent: 8, label:'准备生成', detail:'已确认引脚' };
  if (item.scheme?.status === 'ready') return { percent: 18, label: '方案已完成', detail: '可开始论文' };
  return { percent: 4, label: '资料准备中', detail: '尚未生成' };
}

function renderProjects() {
  const grid = $('project-grid');
  const empty = $('projects-empty');
  if (!grid || !empty) return;
  empty.hidden = projects.length > 0;
  grid.hidden = projects.length === 0;
  const completed = projects.filter(item => item.paper?.generation?.status === 'completed').length;
  const ongoing = projects.filter(item => Object.values(item.paper?.chapters || {}).some(chapter => chapter?.content) && item.paper?.generation?.status !== 'completed').length;
  $('project-summary').innerHTML = `<div class="summary-cell"><span>全部项目</span><strong>${projects.length}</strong></div><div class="summary-cell"><span>论文进行中</span><strong>${ongoing}</strong></div><div class="summary-cell"><span>论文已生成</span><strong>${completed}</strong></div>`;
  grid.innerHTML = projects.map(item => {
    const progress = projectProgress(item);
    const updated = item.updatedAt ? new Date(item.updatedAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '刚刚';
    const startRoute = Object.values(item.paper?.chapters || {}).some(chapter => chapter?.content) || item.start === 'paper' || item.paper?.materials?.title || item.paper?.factSheet?.analyzedAt ? 'paper' : 'scheme';
    return `<article class="project-card" data-project-id="${escapeHtml(item.id)}">
      <div class="project-card-top"><span class="project-kind"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v5h5M9 12h7M9 16h7"/></svg>${startRoute === 'paper' ? '论文项目' : '方案项目'}</span>
      <div class="project-menu"><button type="button" data-project-action="export" title="导出备份" aria-label="导出${escapeHtml(item.name)}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 19h14"/></svg></button><button type="button" data-project-action="duplicate" title="复制项目" aria-label="复制${escapeHtml(item.name)}"><svg aria-hidden="true" viewBox="0 0 24 24"><rect x="8" y="8" width="11" height="11" rx="1"/><path d="M16 8V5H5v11h3"/></svg></button><button type="button" data-project-action="delete" title="删除项目" aria-label="删除${escapeHtml(item.name)}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/></svg></button></div></div>
      <h2>${escapeHtml(item.name || item.title || '未命名项目')}</h2><p>最后保存：${escapeHtml(updated)}</p>
      <div class="project-progress"><div class="project-progress-line"><span style="width:${progress.percent}%"></span></div><div class="project-progress-meta"><span>${escapeHtml(progress.label)}</span><span>${escapeHtml(progress.detail)}</span></div></div>
      <button class="button button-secondary project-open" type="button" data-project-action="open" data-open-route="${startRoute}">继续使用</button>
    </article>`;
  }).join('');
  filterProjects();
}

function setRoute(route, options = {}) {
  if (['scheme', 'paper'].includes(route) && !project) {
    openNewProjectDialog(route === 'scheme' ? 'scheme' : 'paper');
    return;
  }
  currentRoute = ['projects', 'scheme', 'paper', 'tools'].includes(route) ? route : 'projects';
  qsa('.route-view').forEach(view => view.classList.toggle('is-active', view.dataset.view === currentRoute));
  qsa('.nav-item').forEach(button => button.classList.toggle('is-active', button.dataset.route === currentRoute));
  if (options.render !== false) {
    if (currentRoute === 'projects') renderProjects();
    if (currentRoute === 'scheme') renderScheme();
    if (currentRoute === 'paper') renderPaper();
    if (currentRoute === 'tools') renderStandaloneReferenceTool();
  }
  if (options.render !== false) window.scrollTo({top:0,behavior:'instant'});
  history.replaceState(null, '', `#${currentRoute}`);
  requestAnimationFrame(() => $('workspace-main')?.focus({ preventScroll: true }));
}

async function activateProject(id, route = currentRoute === 'projects' ? 'paper' : currentRoute) {
  const blocked = projectWorkBlocked();
  if (blocked || projectTransition) {
    renderProjectSwitcher();
    if (blocked) toast(blocked, 'info');
    return;
  }
  projectTransition = true;
  let selected;
  try {
    await persistProject({ immediate: true });
    selected = await Store.getProject(id);
  } catch (error) {
    toast(error.message || '保存未完成，暂未切换项目', 'error');
    renderProjectSwitcher();
    return;
  } finally { projectTransition = false; }
  if (!selected) return;
  project = normalizeProject(selected);
  savedProjectSnapshots.set(project, JSON.stringify(project));
  Store.setActiveProjectId(project.id);
  paperStep = project.paper.step || 'materials';
  schemeStep = project.scheme?.status === 'ready' ? 'result' : 'input';
  renderAll();
  setRoute(route);
}

function openNewProjectDialog(start = 'paper') {
  const blocked = projectWorkBlocked();
  if (blocked) return toast(blocked, 'info');
  const dialog = $('new-project-dialog');
  $('new-project-name').value = '';
  const radio = qs(`input[name="new-project-start"][value="${start}"]`);
  if (radio) radio.checked = true;
  dialog.showModal();
  setTimeout(() => $('new-project-name').focus(), 50);
}

async function createProjectFromDialog(event) {
  event.preventDefault();
  const blocked = projectWorkBlocked();
  if (blocked || projectTransition) return blocked ? toast(blocked, 'info') : undefined;
  const name = $('new-project-name').value.trim() || '未命名项目';
  const start = qs('input[name="new-project-start"]:checked')?.value || 'paper';
  projectTransition = true;
  try {
    await persistProject({ immediate: true });
    const created = await Store.saveProject(createBlankProject(name, start));
    project = normalizeProject(created);
    savedProjectSnapshots.set(project, JSON.stringify(project));
    projects.unshift(clone(project));
    Store.setActiveProjectId(project.id);
    $('new-project-dialog').close();
    paperStep = 'materials';
    schemeStep = 'input';
    renderAll();
    setRoute(start);
    toast('新项目已建立，旧项目仍保留在项目库', 'success');
  } catch (error) {
    toast(error.message || '新建失败，原项目仍保留在本页', 'error');
  } finally { projectTransition = false; }
}

async function handleProjectAction(button) {
  const card = button.closest('[data-project-id]');
  const id = card?.dataset.projectId;
  const action = button.dataset.projectAction;
  if (!projects.some(item => item.id === id)) return;
  if (action === 'open') {
    await activateProject(id, button.dataset.openRoute || 'paper');
    return;
  }
  if (action === 'export') {
    try {
      // The card may be from an older tab. Never export its cached snapshot.
      if (project?.id === id) await persistProject({ immediate: true });
      const latest = await Store.getProject(id);
      if (!latest) throw new Error('此项目已被删除，请刷新项目列表');
      Store.downloadProjectBackup(latest);
      toast('已下载最新保存的项目备份', 'success');
    } catch (error) {
      toast(error.message || '项目备份失败，请稍后重试', 'error');
    }
    return;
  }
  const blocked = projectWorkBlocked();
  if (blocked) return toast(blocked, 'info');
  let copy;
  projectTransition = true;
  try {
    await persistProject({ immediate: true });
    const target = await Store.getProject(id);
    if (!target) throw new Error('项目已被删除，请刷新项目列表');
    if (action === 'duplicate') {
      copy = await Store.duplicateProject(target, normalizeProject);
      projects.unshift(copy);
    }
    if (action === 'delete') {
      if (!confirm(`确定删除“${target.name || target.title}”吗？建议先导出备份。`)) return;
      await Store.deleteProject(id, target.storageRevision);
      SchemeQuality.clearProgress(id);
      // Read back after deletion instead of reviving cached projects.
      projects = (await Store.listProjects()).filter(item => item.id !== id);
      if (!projects.length) Store.clearLegacyProject();
      if (project?.id === id) {
        project = projects[0] ? normalizeProject(projects[0]) : null;
        if (project) savedProjectSnapshots.set(project, JSON.stringify(project));
        paperStep = project?.paper?.step || 'materials';
        schemeStep = project?.scheme?.status === 'ready' ? 'result' : 'input';
        Store.setActiveProjectId(project?.id || '');
      }
      renderAll();
      toast('项目已删除', 'success');
    }
  } catch (error) { toast(error.message || '项目操作失败，请先导出备份', 'error'); }
  finally { projectTransition = false; }
  if (copy) {
    await activateProject(copy.id, copy.start || 'paper');
    toast('项目副本已建立', 'success');
  }
}

async function importProject(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  const blocked = projectWorkBlocked();
  if (blocked) return toast(blocked, 'info');
  let imported;
  projectTransition = true;
  try {
    await persistProject({ immediate: true });
    imported = await Store.importProjectFile(file, normalizeProject);
    projects.unshift(imported);
  } catch (error) { toast(error.message || '项目导入失败', 'error'); }
  finally { projectTransition = false; }
  if (imported) {
    await activateProject(imported.id, imported.start || 'paper');
    toast('项目已导入', 'success');
  }
}

function classifyApiFailure(message, status = 0) {
  const text = String(message || '');
  if ([401, 403].includes(status)) return 'API Key无效或没有模型权限';
  if (status === 429) return '请求过于频繁，请稍后继续';
  if (status === 402 || /no credits|balance|余额|额度/i.test(text)) return 'API账户余额不足';
  if (isContextLimit(status, text)) return '本次输入超过模型长度限制';
  if (status >= 500) return `AI服务暂时异常（${status}）：${text.slice(0, 180) || '请检查中转站模型名称和上游状态'}`;
  return text || `API请求失败（${status}）`;
}

async function wait(milliseconds, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason || new DOMException('已暂停', 'AbortError'));
    const timer = setTimeout(resolve, milliseconds);
    signal?.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason || new DOMException('已暂停', 'AbortError')); }, { once: true });
  });
}

function paperApiConfig() { return generationApiConfig || loadApiSettings(); }
function isKimiWorkflow() { return resolveAiProfile(paperApiConfig()).id === 'kimi-k3'; }

async function callAi(messages, { reasoning = false, maxTokens = 8192, jsonMode = false, signal, requestLabel = '生成内容', configOverride = null, timeoutMs = 0, task = '', schema = null, onPartial = null, schemeRun = null, optionalReview = false, compactMessages = null, resolveConflicts = false } = {}) {
  const config = configOverride || (requestTask === 'paper-generation' ? paperApiConfig() : loadApiSettings());
  const requestTaskType = task || taskFromLabel(requestLabel, jsonMode);
  const quiet = requestTaskType === 'motivation';
  if (resolveAiProfile(config).id === 'deepseek' && ['hardware', 'reference-outline'].includes(requestTaskType)) {
    reasoning = true;
    timeoutMs = Math.max(timeoutMs, requestTaskType==='hardware'?360000:240000);
  }
  let lastProgressAt = 0, lastPhase = '';
  try {
    const result = await requestAi(config, guideWriting(messages, requestTaskType), {
      reasoning, maxTokens, jsonMode, signal, requestLabel, timeoutMs, task: requestTaskType,
      schemeRun, optionalReview, compactMessages, resolveConflicts,
      schema: schema || (jsonMode ? schemaForTask(requestTaskType, requestLabel) : null),
      onProgress: async progress => {
        if (Date.now() - lastProgressAt < 1500 && (!schemeRun || lastPhase === progress.phase) && !['complete', 'retrying', 'continuing'].includes(progress.phase)) return;
        lastProgressAt = Date.now();
        lastPhase = progress.phase;
        if (schemeRun) {
          schemeRun.report(requestLabel, progress);
          return;
        }
        const phase = { connecting: '正在连接', thinking: '正在分析', writing: '正在输出', retrying: '正在恢复请求', continuing: '正在续写' }[progress.phase] || '已完成';
        if (!quiet) setOperationStatus(progress.phase === 'complete' ? 'success' : 'busy', `${requestLabel}：${phase}`);
        if (project?.paper?.generation && requestTask === 'paper-generation' && !configOverride) {
          project.paper.generation.activeRequestLabel = `${requestLabel}（${phase}）`;
          project.paper.generation.updatedAt = nowIso();
          renderGeneration();
        }
        if (onPartial && progress.text && progress.phase !== 'complete') await onPartial(progress.text);
      },
    });
    if (!configOverride && config.apiKey === activeApiConfig.apiKey && config.apiUrl === activeApiConfig.apiUrl) updateApiConnectionStatus('success');
    return sanitizeTechnicalText(result.text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim());
  } catch (error) {
    if (!quiet && !schemeRun) setOperationStatus(signal?.aborted ? 'idle' : 'error', `${requestLabel}未完成`);
    if (signal?.aborted) throw signal.reason || error;
    // EMPTY_AI_CONTENT and length failures are handled by the provider adapter, never accepted as finished text.
    if (error.status && error.code !== 'INPUT_TOO_LONG') error.message = classifyApiFailure(error.message, error.status);
    if (error instanceof TypeError) error.message = '浏览器无法连接该API。请检查接口地址、网络以及厂家是否允许网页跨域调用（CORS）';
    throw error;
  }
}

async function parseAiJson(raw, { signal, requestLabel = '整理数据', maxTokens = 7000, schemeRun = null, optionalReview = false } = {}) {
  try {
    return parseJsonResponse(raw);
  } catch (firstError) {
    if (schemeRun && optionalReview) throw firstError;
    const repairedRaw = await callAi([
      {
        role: 'system',
        content: '你是JSON格式修复器。将用户提供的不完整或夹杂说明的内容整理成一个完整、合法的JSON对象。保持原有字段和信息，不补写解释，不使用Markdown代码块，只返回JSON。',
      },
      {
        role: 'user',
        content: `原返回内容：\n${String(raw || '').slice(0, 48000)}\n\n原解析错误：${firstError.message}`,
      },
    ], { reasoning: false, maxTokens, jsonMode: true, signal, requestLabel: `${requestLabel}格式修复`, timeoutMs: 80000, schemeRun, optionalReview });
    try {
      return parseJsonResponse(repairedRaw);
    } catch (secondError) {
      throw new Error(`${requestLabel}返回格式不完整，系统已自动重试但仍无法识别`);
    }
  }
}

function updateApiConnectionStatus(state = 'checking', message = '') {
  const button = $('api-connection-status');
  const textNode = $('api-connection-text');
  if (!button || !textNode) return;
  const config = loadApiSettings();
  const providerLabels = { deepseek: 'DeepSeek', zhipu: '智谱GLM', moonshot: 'Kimi', openai: 'OpenAI', newapi9898: '9898.ai', compatible: '自定义API' };
  const mode = deepseekModeFor(config);
  const modelLabel = { pro: 'V4 Pro', mixed: 'Flash + Pro', flash: 'V4.1 Flash' }[mode];
  const label = modelLabel || providerLabels[config.provider] || 'API';
  const missing = !config.apiKey;
  const stateLabel = missing ? '未设置' : state === 'success' ? '已连接' : state === 'error' ? '连接失败' : state === 'ready' ? '已配置' : '检测中';
  textNode.textContent = missing ? 'API 未设置' : `${label} ${stateLabel}`;
  button.className = `api-connection-pill is-${missing ? 'error' : state}`;
  const detail = message ? `：${message}` : '';
  button.title = `${label}${detail || `：${stateLabel}`}，点击打开API设置`;
  button.setAttribute('aria-label', `${label}连接状态：${stateLabel}${detail}`);
}

const DEEPSEEK_MODES = {
  pro: ['deepseek-v4-pro', 'deepseek-v4-pro'],
  mixed: ['deepseek-flash', 'deepseek-v4-pro'],
  flash: ['deepseek-flash', 'deepseek-flash'],
};

function deepseekModeFor({ provider, apiUrl, chatModel, reasoningModel }) {
  if (provider !== 'deepseek' || !/^https:\/\/api\.deepseek\.com(?:\/v1)?(?:\/chat\/completions)?\/?$/i.test(apiUrl)) return 'custom';
  return Object.entries(DEEPSEEK_MODES).find(([, [chat, reasoning]]) =>
    chatModel === chat && (reasoningModel || chatModel) === reasoning)?.[0] || 'custom';
}

function syncModelChoice() {
  const mode = deepseekModeFor(apiConfigFromForm());
  $('deepseek-mode').value = mode;
  $('deepseek-hint').hidden = mode === 'custom';
}

function chooseModelMode() {
  const pair = DEEPSEEK_MODES[$('deepseek-mode').value];
  $('provider-options').open = !pair;
  $('deepseek-hint').hidden = !pair;
  if (!pair) return;
  if (!/^https:\/\/api\.deepseek\.com(?:\/|$)/i.test($('api-url').value)) $('api-key').value = '';
  $('api-provider').value = 'deepseek';
  $('api-url').value = API_PRESETS.deepseek.apiUrl;
  [$('api-chat-model').value, $('api-reasoning-model').value] = pair;
}

function openSettings() {
  const formConfig = loadStoredCustomApiSettings() || loadApiSettings();
  $('api-provider').value = formConfig.provider || 'deepseek';
  $('api-url').value = formConfig.apiUrl || '';
  $('api-key').value = formConfig.apiKey || '';
  $('api-chat-model').value = formConfig.chatModel || '';
  $('api-reasoning-model').value = formConfig.reasoningModel || formConfig.chatModel || '';
  $('api-test-status').textContent = '尚未测试';
  $('api-motto').checked = formConfig.motto === true;
  $('api-key').type = 'password';
  $('btn-toggle-api-key').textContent = '显示';
  $('btn-toggle-api-key').setAttribute('aria-label','显示API Key');
  syncModelChoice();
  $('provider-options').open = $('deepseek-mode').value === 'custom';
  $('settings-dialog').showModal();
}

function apiConfigFromForm() {
  const provider = $('api-provider').value;
  let apiUrl = $('api-url').value.trim().replace(/\/$/, '');
  let apiKey = $('api-key').value.trim();
  if (provider === 'deepseek' && /^[a-f0-9]{32}$/i.test(apiKey)) apiKey = 'sk-' + apiKey;
  if (apiUrl && !/\/chat\/completions(?:\?|$)/i.test(apiUrl) && (/\/v\d+$/i.test(apiUrl) || /^https:\/\/api\.deepseek\.com$/i.test(apiUrl))) apiUrl += '/chat/completions';
  return {
    mode: 'user', provider, apiUrl, apiKey, motto: $('api-motto').checked,
    chatModel: $('api-chat-model').value.trim(), reasoningModel: $('api-reasoning-model').value.trim() || $('api-chat-model').value.trim(),
  };
}

function applyProviderPreset() {
  const preset = API_PRESETS[$('api-provider').value] || API_PRESETS.compatible;
  if (preset.apiUrl !== $('api-url').value) $('api-key').value = '';
  $('api-url').value = preset.apiUrl;
  if (preset.chatModel) $('api-chat-model').value = preset.chatModel;
  if (preset.reasoningModel) $('api-reasoning-model').value = preset.reasoningModel;
  syncModelChoice();
}

async function testApiConnection() {
  const button = $('btn-test-api');
  const status = $('api-test-status');
  const config = apiConfigFromForm();
  if (!config.apiUrl || !config.apiKey || !config.chatModel) {
    status.textContent = '请先完整填写API地址、Key和写作模型';
    $('api-key').focus();
    return;
  }
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  status.textContent = '正在测试连接';
  try {
    const models = unique([config.chatModel, config.reasoningModel]);
    const results = await Promise.allSettled(models.map(model =>
      callAi([{ role: 'user', content: '只回复OK' }], {
        maxTokens: 32, requestLabel: 'API测试', configOverride: { ...config, chatModel:model, reasoningModel:model },
      })));
    if (JSON.stringify(config) !== JSON.stringify(apiConfigFromForm())) {
      status.textContent = '配置已变化，请重新测试';
      return;
    }
    const errors = results.flatMap((result, i) => result.status === 'rejected'
      ? [models[i] + ' ' + (result.reason?.message || '未连接')] : []);
    if (errors.length) throw new Error(errors.join('，'));
    status.textContent = models.length > 1 ? '两个模型均连接成功' : '连接成功';
    toast('API连接成功', 'success');
  } catch (error) {
    status.textContent = `连接失败：${error.message}`;
    toast(`API测试失败：${error.message}`, 'error');
  } finally { button.disabled = false; button.removeAttribute('aria-busy'); }
}

function submitApiSettings(event) {
  event.preventDefault();
  const config = apiConfigFromForm();
  if (!config.apiUrl || !config.apiKey || !config.chatModel) {
    toast('请填写API地址、Key和模型名称', 'error');
    $('api-test-status').textContent = '设置未完成：请检查必填项';
    $('api-key').focus();
    return;
  }
  saveApiSettings(config);
  $('settings-dialog').close();
  toast('API设置已保存到当前浏览器', 'success');
  updateApiConnectionStatus('ready');
}

function selectedMultiValues(key) {
  const details = qs(`[data-multi-select="${key}"]`);
  return details ? qsa('input[type="checkbox"]:checked', details).map(input => input.value) : [];
}

function renderMultiSelectSummary(details) {
  const selected = qsa('input[type="checkbox"]:checked', details).map(input => input.value);
  const summary = qs('[data-multi-summary]', details);
  if (!summary) return;
  const emptyLabel = details.dataset.multiSelect === 'programmingSoftware' ? '自动选择' : '不使用';
  summary.textContent = selected.length ? selected.join('、') : emptyLabel;
  summary.title = summary.textContent;
}

function schemePreferencesFromForm() {
  return {
    controller: $('scheme-controller')?.value || 'auto',
    display: $('scheme-display')?.value || 'auto',
    communicationMode: $('scheme-communication')?.value || 'auto',
    programmingSoftware: selectedMultiValues('programmingSoftware'),
    appSoftware: selectedMultiValues('appSoftware'),
    cloudPlatforms: selectedMultiValues('cloudPlatforms'),
  };
}

function captureScheme() {
  if (!project) return;
  const previous = JSON.stringify({ title: project.scheme.title, requirements: project.scheme.requirements, countMode: project.scheme.countMode, functionCount: project.scheme.functionCount, preferences: project.scheme.preferences });
  project.scheme.title = $('scheme-title-input')?.value.trim() || '';
  project.scheme.requirements = $('scheme-requirements')?.value.trim() || '';
  project.scheme.countMode = qs('input[name="scheme-count-mode"]:checked')?.value || 'random';
  project.scheme.functionCount = Math.max(3, Math.min(20, Number($('scheme-count')?.value) || 8));
  project.scheme.preferences = schemePreferencesFromForm();
  const { materials, factSheet, chapters } = project.paper;
  const independentPaper = project.paper.independentTitle || factSheet.analyzedAt || materials.schemeSourceId ||
    materials.devicesText || materials.functionsText || materials.codeText || materials.schematicFiles?.length ||
    Object.values(chapters || {}).some(chapter => chapter?.content);
  if (!independentPaper) {
    project.title = project.scheme.title;
    updateProjectNameFromTitle();
  }
  const next = JSON.stringify({ title: project.scheme.title, requirements: project.scheme.requirements, countMode: project.scheme.countMode, functionCount: project.scheme.functionCount, preferences: project.scheme.preferences });
  if (previous !== next) {
    SchemeQuality.clearProgress(project.id);
    syncSchemeProgress();
    $('scheme-input-error').hidden = true;
    if (project.scheme.status === 'ready') project.scheme.status = 'stale';
  }
  persistProject();
}

function setSchemeStep(step) {
  schemeStep = step === 'result' ? 'result' : 'input';
  qsa('[data-scheme-panel]').forEach(panel => panel.classList.toggle('is-active', panel.dataset.schemePanel === schemeStep));
  qsa('[data-scheme-step]').forEach(button => button.classList.toggle('is-active', button.dataset.schemeStep === schemeStep));
}

function schemeText(structured) {
  return structured ? compactSchemeText(structured) : '';
}

function renderSchemePreview() {
  const preview = $('scheme-preview');
  const status = $('scheme-status');
  const generating = requestTask === 'scheme-generation';
  const structured = project?.scheme?.structured;
  if (!structured) {
    preview.innerHTML = '<p class="placeholder-copy">方案生成后会显示在这里。</p>';
    status.textContent = generating ? '正在生成' : '等待生成';
    status.className = 'status-badge';
    $('btn-copy-scheme').disabled = true;
    $('btn-download-scheme').disabled = true;
    return;
  }
  status.textContent = generating ? '正在生成新方案' : project.scheme.status === 'stale' ? '旧方案 · 尚未更新' : '方案已生成';
  status.className = `status-badge ${project.scheme.status === 'stale' ? 'is-warning' : 'is-success'}`;
  const view = presentScheme(structured);
  const parts = view.devices.map(d=>'<span title="'+escapeHtml(d.fullModel)+'">'+escapeHtml(deviceText(d))+'</span>').join('、');
  const groups = view.groups.map(group=>'<div class="scheme-feature"><h3>'+escapeHtml(group.heading)+'</h3><ul>'+
    group.lines.map(line=>'<li>'+escapeHtml(line)+'</li>').join('')+'</ul></div>').join('');
  preview.innerHTML = '<h1>'+escapeHtml(view.title)+'</h1><h2>器件</h2><p class="scheme-parts">'+parts+'</p><h2>功能</h2>'+groups;
  const notes=[];
  if(Array.isArray(structured.specifiedOffCatalog)&&structured.specifiedOffCatalog.length)
    notes.push('已按你的要求保留库外型号 '+structured.specifiedOffCatalog.join('、')+'。');
  if(Array.isArray(structured.unlisted)&&structured.unlisted.length)
    notes.push('方案中有选型表外的器件 '+structured.unlisted.join('、')+'。');
  if (notes.length) {
    const note = document.createElement('aside');
    note.className = 'scheme-part-note';
    note.textContent = notes.join('')+'请在采购前核对供电、接口和规格。';
    preview.append(note);
  }
  $('btn-copy-scheme').disabled = false;
  $('btn-download-scheme').disabled = false;
}

function renderScheme() {
  if (!project) return;
  $('scheme-input-error').hidden = true;
  $('scheme-title-input').value = project.scheme.title ?? project.title ?? '';
  $('scheme-requirements').value = project.scheme.requirements || '';
  qsa('input[name="scheme-count-mode"]').forEach(input => { input.checked = input.value === (project.scheme.countMode || 'random'); });
  $('scheme-count').value = project.scheme.functionCount || 8;
  $('scheme-count-wrap').hidden = project.scheme.countMode !== 'custom';
  const preferences = { controller: 'auto', display: 'auto', programmingSoftware: [], appSoftware: [], cloudPlatforms: [], ...(project.scheme.preferences || {}) };
  $('scheme-controller').value = preferences.controller || 'auto';
  $('scheme-display').value = preferences.display || 'auto';
  $('scheme-communication').value = ['auto', 'bluetooth', 'wifi', 'none'].includes(preferences.communicationMode) ? preferences.communicationMode : 'auto';
  qsa('[data-multi-select]').forEach(details => {
    const values = new Set(preferences[details.dataset.multiSelect] || []);
    qsa('input[type="checkbox"]', details).forEach(input => { input.checked = values.has(input.value); });
    renderMultiSelectSummary(details);
  });
  renderSchemePreview();
  setSchemeStep(schemeStep);
  syncSchemeProgress();
}

function syncSchemeProgress() {
  if(!project || requestTask==='scheme-generation')return;
  const pending=SchemeQuality.readProgress(project.id,SchemeQuality.stampFor(project.scheme));
  const label=pending?.draft?'继续复核方案':pending?'继续生成方案':'';
  qs('#scheme-form button[type="submit"]').textContent=label || '生成方案';
  $('btn-regenerate-scheme').textContent=label || '重新生成';
  const resume=$('scheme-resume');
  resume.hidden=!pending;
  $('scheme-resume-text').textContent=pending?.draft?'已保留完整草稿，继续时从复核开始。':'已保留需求分析，继续时直接起草。';
}

function beginSchemeRun(controller) {
  const run = createSchemeRun();
  const status = $('operation-status');
  const clock = $('scheme-request-time');
  const stop = $('btn-stop-scheme');
  const regenerate = $('btn-regenerate-scheme');
  const failure = $('scheme-input-error');
  const tick = () => { clock.textContent = Math.floor(run.elapsed() / 1000) + ' 秒'; };
  const cancel = () => controller.abort(new DOMException('已停止生成方案', 'AbortError'));
  failure.hidden = true;
  failure.textContent = '';
  $('scheme-resume').hidden = true;
  regenerate.disabled = true;
  stop.disabled = false;
  stop.addEventListener('click', cancel);
  status.dataset.scheme = 'true';
  stop.hidden = clock.hidden = false;
  tick();
  const timer = setInterval(tick, 1000);
  let retryCause = '';
  run.report = (label, progress) => {
    let caption = label;
    if (progress.phase === 'retrying') {
      retryCause = {
        INPUT_TOO_LONG: '接口限制输入长度', OUTPUT_TRUNCATED: '模型输出中断',
        INVALID_JSON: '方案格式不完整', EMPTY_AI_CONTENT: '模型未返回内容',
        TIMEOUT: '等待超时', INCOMPLETE_STREAM: '连接提前断开', BROKEN_STREAM: '数据接收中断',
        RETRYABLE_HTTP: progress.status === 429 ? '接口限流' : '接口暂时不可用',
      }[progress.reason] || '网络中断';
      caption = retryCause + '，' + (progress.compact ? '精简说明后重试' : Math.ceil(progress.delayMs / 1000) + ' 秒后重试');
    } else if (progress.phase === 'offline') caption = '网络已断开，等待重新连接';
    else if (progress.phase === 'complete') caption = '正在核对方案条件';
    else if (progress.phase === 'thinking') caption += ' · 正在分析';
    else if (progress.phase === 'writing' && progress.text.trim()) caption += ' · 已收到 ' + progress.text.trim().length + ' 字符';
    else if (progress.attempt) caption = (retryCause || label) + (progress.compact ? ' · 精简重试中' : ' · 重试中');
    else caption += ' · 连接中';
    setOperationStatus('busy', caption);
  };
  run.saving = () => {
    stop.disabled = true;
    setOperationStatus('busy', '正在保存方案');
  };
  run.finish = message => {
    clearInterval(timer);
    stop.removeEventListener('click', cancel);
    delete status.dataset.scheme;
    stop.hidden = clock.hidden = true;
    regenerate.disabled = false;
    failure.hidden = !message;
    failure.textContent = message;
    setOperationStatus('idle');
  };
  return run;
}

async function generateScheme(event) {
  event?.preventDefault();
  if (materialImportTasks.size) return toast('资料正在读取，请等待完成后再生成', 'info');
  if (requestController) return toast('当前还有任务正在运行', 'info');
  captureScheme();
  if (!project.scheme.title) return toast('请先填写项目题目', 'error');
  requestController = new AbortController();
  requestTask = 'scheme-generation';
  const schemeRun = beginSchemeRun(requestController);
  const previousStatus = project.scheme.status;
  let failureMessage = '';
  renderSchemePreview();
  const sourceProject = project;
  const settingsStamp = () => SchemeQuality.stampFor(sourceProject.scheme);
  const startedWith = settingsStamp();
  const submit = qs('#scheme-form button[type="submit"]');
  submit.disabled = true;
  submit.setAttribute('aria-busy', 'true');
  submit.textContent = '正在生成方案';
  try {
    const functionCount = project.scheme.countMode === 'custom'
      ? project.scheme.functionCount
      : Math.min(10, 5 + new Set((project.scheme.title + ' ' + (project.scheme.requirements || '')).match(/报警|预警|温度|湿度|光照|语音|远程|自动|调速|计时|联动|定位|记录|门禁|识别/g) || []).size);
    const {title,requirements,preferences} = sourceProject.scheme;
    const input = {title,requirements,preferences,functionCount,countMode:sourceProject.scheme.countMode};
    let policy = buildSchemePolicy(input);
    if (policy.configurationIssues.length) throw new Error(policy.configurationIssues.join('；'));
    const checkSettings = () => {
      if (requestController.signal.aborted) throw new Error('方案生成已停止');
      if (project !== sourceProject || settingsStamp() !== startedWith)
        throw new Error('生成期间方案条件已更改，已保留原方案，请按当前条件重新生成');
    };
    const progress=SchemeQuality.readProgress(sourceProject.id,startedWith);
    let requirementBrief = normalizeSchemeBrief(progress?.brief,title,requirements);
    if (!requirementBrief && !progress?.draft && hasSchemeRequirements(requirements)) {
      submit.textContent = '正在梳理附加要求';
      try {
        const raw = await callAi(Prompts.buildSchemeIntentMessages(input), {
          task:'scheme-intent', reasoning:true, jsonMode:true, maxTokens:2200,
          signal:requestController.signal, requestLabel:'正在梳理附加要求', schemeRun,
        });
        requirementBrief = normalizeSchemeBrief(parseJsonResponse(raw),title,requirements);
      } catch (error) {
        // The interpretation is optional. Do not resubmit an aborted
        // request or repeat a failed authentication or exhausted balance.
        if(requestController.signal.aborted || error?.name==='AbortError' ||
          [401,402,403].includes(error?.status) || error.code==='OFFLINE') throw error;
        if(error.status===429){
          // Respect a short cooldown, then skip the optional interpretation.
          // Never submit another prompt immediately against a rate limit.
          if(!(error.retryDelay>0 && error.retryDelay<=45000 && schemeRun.timeLeft()>error.retryDelay+5000))throw error;
          schemeRun.report('正在梳理附加要求',{phase:'retrying',reason:error.code,status:429,delayMs:error.retryDelay});
          await wait(error.retryDelay,requestController.signal);
        }
      }
      checkSettings();
      if(requirementBrief)SchemeQuality.saveProgress(sourceProject.id,startedWith,requirementBrief);
      submit.textContent = '正在生成方案';
    }
    if(requirementBrief)policy=buildSchemePolicy({...input,requirementBrief});
    const remember=plan=>{
      checkSettings();
      return SchemeQuality.saveProgress(sourceProject.id,startedWith,requirementBrief,plan);
    };
    const inspect = result=>{
      const devices = (Array.isArray(result?.devices) ? result.devices : []).map(item=>normalizeSchemeDevice(item,true)).filter(item => item.model);
      const functionCheck = schemeFunctionDiagnostics(result?.functions);
      const candidate = { title: sanitizeTechnicalText(title), devices, functions: functionCheck.valid };
      if(functionCheck.titles.some(Boolean))candidate.functionTitles=functionCheck.titles;
      if(policy.catalog?.explicitModels?.length)candidate.specifiedOffCatalog=[...policy.catalog.explicitModels];
      prepareSchemeDemo(candidate, policy);
      completeSchemeAdc(candidate, policy);
      const unlisted = [];
      const partIssues = prepareSchemeParts(candidate, policy, unlisted);
      const conflicts = [...new Set([...partIssues, ...schemeResultIssues(candidate, policy)])];
      const missing = [...new Set(unlisted)].filter(name=>candidate.devices.some(d=>d.model===name));
      return {candidate,conflicts,missing};
    };
    const draft=async(previousResult,issues,label,optionalReview=false,resolveConflicts=false)=>{
      const parameters = {title,requirements,preferences,policy,requirementBrief,
        functionCount:policy.functionCount,previousResult,qualityGuard:issues.join('；')};
      const request = {signal:requestController.signal,requestLabel:label,maxTokens:policy.functionCount>12?7000:5000,schemeRun,optionalReview};
      const compactMessages=()=>Prompts.buildSchemeMessages({...parameters,compact:true});
      const raw=await callAi(optionalReview ? compactMessages() : Prompts.buildSchemeMessages(parameters),{
        ...request,task:'scheme',reasoning:resolveConflicts || Boolean(requirementBrief && previousResult),resolveConflicts,jsonMode:true,
        compactMessages:optionalReview ? null : compactMessages,
      });
      checkSettings();
      const parsed=await parseAiJson(raw,request);
      checkSettings();
      return parsed;
    };
    let structured = null;
    if(progress?.draft){
      const restored=inspect(progress.draft);
      if(!restored.conflicts.length){
        structured=restored.candidate;
        if(restored.missing.length)structured.unlisted=restored.missing;
      }
    }
    let previousResult = null;
    let validationIssues = [];
    let reviewCandidate = null;
    // 新方案在数量和配置全部合格后才保存。重试沿用同一规划数量，
    // 不截掉多出的功能，也不让配套项占用用户指定的名额。
    for (let attempt = 0; !structured && attempt < 3; attempt += 1) {
      if (!schemeRun.draftsLeft || schemeRun.timeLeft() < (reviewCandidate ? 4000 : 1000)) break;
      const requestLabel = reviewCandidate ? '正在完善方案细节' : attempt ? '方案功能校验' : '正在生成方案';
      submit.textContent = reviewCandidate ? '正在完善方案细节' : attempt ? '正在修正方案' : '正在生成方案';
      let result;
      try {
        result=await draft(attempt===2 ? null : previousResult,validationIssues,requestLabel,!!reviewCandidate,attempt===2 && !reviewCandidate);
      } catch(error) {
        // Failure of an optional wording or catalogue revision must not discard a valid plan.
        if (!reviewCandidate || requestController.signal.aborted || error?.name==='AbortError' || [401,402,403,429].includes(error?.status)) throw error;
      }
      checkSettings();
      if (!result && reviewCandidate) break;
      const {candidate,conflicts,missing} = inspect(result);
      const clarity = schemeClarityIssues(candidate, project.scheme.requirements);
      if (!conflicts.length && !missing.length && !clarity.length) { structured = candidate; break; }
      // Prefer a valid draft with fewer unlisted parts, then clearer steps.
      // One optional revision at most, within the same three-attempt budget.
      const reviewing = Boolean(reviewCandidate);
      if (!conflicts.length && (!reviewing || missing.length < reviewCandidate.missing ||
          (missing.length===reviewCandidate.missing && clarity.length < reviewCandidate.clarity))) {
        reviewCandidate = {result:missing.length ? {...candidate,unlisted:missing} : candidate,
          missing:missing.length, clarity:clarity.length};
        remember(reviewCandidate.result);
      }
      if (reviewing) break;
      validationIssues = [...conflicts,...clarity];
      if (missing.length) validationIssues.push('选型表中未找到“'+missing.join('、')+'”。优先从 catalog.options 选同规格、同用途的器件，保持原有题目和所有功能，不能改变用户指定型号或擅自改动电压和通道数。');
      previousResult = candidate;
    }
    checkSettings();
    structured ||= reviewCandidate?.result;
    if (!structured) {
      const message = validationIssues.filter(issue=>!issue.includes('catalog.options')).slice(0,3).join('；');
      throw new Error('方案需要调整。'+(message || '请核对题目与指定器件能否配合使用'));
    }
    remember(structured);
    structured=await SchemeQuality.verifyPlan({
      input,plan:structured,brief:requirementBrief,inspect,clarity:schemeClarityIssues,check:checkSettings,
      run:schemeRun,remember,
      ask:(messages,round)=>{
        submit.textContent=round?'正在复查修正内容':'正在逐项复核方案';
        return callAi(messages,{task:'scheme-review',requestLabel:submit.textContent,schemeRun,signal:requestController.signal,
          jsonMode:true,reasoning:round===0,maxTokens:5000});
      },
      redraft:async(plan,issues)=>{
        submit.textContent='正在修正器件与功能';
        return inspect(await draft(plan,issues,submit.textContent,false,true));
      },
    });
    checkSettings();
    remember(structured);
    schemeRun.saving();
    const { structured:oldPlan, text:oldText, generatedAt:oldDate } = sourceProject.scheme;
    try {
      Object.assign(sourceProject.scheme, { structured, text:schemeText(structured), status:'ready', generatedAt:nowIso() });
      await persistProject({ immediate: true });
    } catch (error) {
      Object.assign(sourceProject.scheme, {structured:oldPlan, text:oldText, generatedAt:oldDate});
      throw error;
    }
    SchemeQuality.clearProgress(sourceProject.id);
    schemeStep = 'result';
    renderScheme();
    toast('方案已生成', 'success');
  } catch (error) {
    const cancelled = requestController.signal.aborted;
    sourceProject.scheme.status = cancelled && settingsStamp() === startedWith
      ? previousStatus : sourceProject.scheme.structured ? 'stale' : 'empty';
    if (cancelled) {
      SchemeQuality.clearProgress(sourceProject.id);
      toast(sourceProject.scheme.structured ? '已停止，保留原方案' : '已停止生成，填写内容已保留', 'info');
    } else {
      failureMessage=error.message || '方案生成失败，请重试';
      toast(failureMessage, 'error');
    }
  } finally {
    schemeRun.finish(failureMessage);
    requestController = null;
    requestTask = '';
    submit.disabled = false;
    submit.removeAttribute('aria-busy');
    syncSchemeProgress();
    renderSchemePreview();
    if(failureMessage && project===sourceProject) {
      $('scheme-status').textContent=sourceProject.scheme.structured?'生成失败 · 已保留上版':'生成失败';
      $('scheme-status').className='status-badge is-danger';
      const message=document.createElement('p');
      message.className='scheme-retry-message';
      message.setAttribute('role','alert');
      message.textContent=failureMessage;
      if(!sourceProject.scheme.structured)$('scheme-preview').replaceChildren(message);
      else $('scheme-preview').prepend(message);
    }
  }
}

async function copyScheme() {
  if (!project?.scheme?.text) return;
  try {
    await navigator.clipboard.writeText(project.scheme.text);
    toast('方案文本已复制', 'success');
  } catch (error) { toast('复制失败，请在预览中手动选择', 'error'); }
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

async function downloadScheme() {
  const data = project?.scheme?.structured;
  if (!data) return;
  try {
    if (!globalThis.PaperDocx?.buildSchemeDocx) throw new Error('DOCX组件尚未加载，请刷新页面后重试');
    const blob = await globalThis.PaperDocx.buildSchemeDocx(presentScheme(data));
    downloadBlob(blob, `${safeFilename(data.title)}_设计方案.docx`);
    toast('方案DOCX已下载，可在WPS中继续编辑', 'success');
  } catch (error) {
    toast(error.message || '方案DOCX生成失败', 'error');
  }
}

function availableSchemeSources() {
  return projects.filter(item => item?.scheme?.structured?.devices?.length && item?.scheme?.structured?.functions?.length);
}

function renderSchemeImportOptions() {
  const select = $('paper-scheme-source');
  const button = $('btn-import-scheme');
  if (!select || !button || !project) return;
  const sources = availableSchemeSources();
  const remembered = project.paper.materials.schemeSourceId || '';
  const currentHasScheme = sources.some(item => item.id === project.id);
  const preferred = sources.some(item => item.id === remembered) ? remembered : currentHasScheme ? project.id : '';
  select.innerHTML = `<option value="">不导入，手动填写</option>${sources.map(item => {
    const title = item.scheme.structured.title || item.scheme.title || item.name || '未命名方案';
    const suffix = item.scheme.status === 'stale' ? '（条件已修改）' : item.id === project.id ? '（当前项目）' : '';
    return `<option value="${escapeHtml(item.id)}">${escapeHtml(title)}${suffix}</option>`;
  }).join('')}`;
  select.value = preferred;
  button.disabled = !select.value;
  $('paper-scheme-import-note').textContent = sources.length
    ? `找到 ${sources.length} 份已生成方案；导入后只复制资料，不与原方案绑定。`
    : '暂无已生成方案，也可以直接在下方填写。';
}

function resetHardwareAnalysis(reason = '器件资料已修改') {
  if (!project) return;
  const facts = project.paper.factSheet;
  if (facts.analyzedAt || facts.confirmedAt || activeChapterRecords(project.paper).some(chapter => chapter?.content && chapter.status !== 'stale')) bumpFactRevision(reason);
  else if (requestTask === 'pin-analysis') project.factRevision = makeId('facts');
  project.paper.modelChanges = [];
  project.paper.factSheet = {
    ...facts,
    controller: '', boards: [], devices: [], functions: [], mappings: [], powerNotes: [], fixedFacts: [], conflicts: [],
    conflictsAcknowledged: false, analyzedAt: '', confirmedAt: '',
  };
}

async function importSelectedScheme() {
  if (!project) return;
  const sourceId = $('paper-scheme-source')?.value || '';
  const source = availableSchemeSources().find(item => item.id === sourceId);
  if (!source) return toast('请先选择一份已生成方案', 'info');
  const data = source.scheme.structured;
  const materials = project.paper.materials;
  const devicesText = (data.devices || []).map(item => `${item.model}${item.role ? `（${item.role}）` : ''}`).join('\n');
  const functionsText = (data.functions || []).map(item => typeof item === 'string' ? item : item.name || '').filter(Boolean).join('\n');
  const hasExisting = Boolean(project.title || materials.devicesText || materials.functionsText);
  const differs = project.title !== (data.title || source.scheme.title || '') || materials.devicesText !== devicesText || materials.functionsText !== functionsText;
  if (hasExisting && differs && !confirm('导入会替换当前题目、器件清单和功能要求，其他补充资料会保留。是否继续？')) return;
  resetHardwareAnalysis('已导入新的方案资料');
  project.title = data.title || source.scheme.title || project.title;
  project.paper.independentTitle = true;
  materials.schemeSourceId = source.id;
  materials.schemeRawText = schemeText(data) || source.scheme.text;
  materials.schemeFilename = '';
  materials.devicesText = devicesText;
  materials.functionsText = functionsText;
  updateProjectNameFromTitle();
  await persistProject({ immediate: true });
  renderPaper();
  toast('方案已导入，可以继续修改或直接分析器件', 'success');
}

async function readSchemeSourceFile(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file || !project) return;
  const blocked = projectWorkBlocked();
  if (blocked) return toast(blocked, 'info');
  const targetProject = project;
  materialImportTasks.add('scheme');
  const extension = file.name.split('.').pop()?.toLowerCase();
  try {
    let text = '';
    if (extension === 'docx') {
      if (!globalThis.mammoth?.extractRawText) throw new Error('DOCX读取组件尚未加载，请刷新页面后重试');
      const result = await globalThis.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
      text = result.value || '';
    } else if (extension === 'txt' || extension === 'md') text = await file.text();
    else throw new Error('请使用DOCX、TXT或MD文件；旧版DOC请先在WPS中另存为DOCX');
    text = sanitizeTechnicalText(text).trim();
    if (!text) throw new Error('文件中没有读取到可分析的方案文字');
    if (project !== targetProject) return;
    project.paper.materials.schemeRawText = text.slice(0, 100000);
    project.paper.materials.schemeFilename = file.name;
    $('paper-scheme-text').value = project.paper.materials.schemeRawText;
    $('scheme-file-summary').textContent = `已读取：${file.name}`;
    await persistProject({ immediate: true });
    toast('方案文件已读取，点击“AI分析并填入资料”', 'success');
  } catch (error) {
    if (project === targetProject) toast(error.message || '方案文件读取失败', 'error');
  } finally { materialImportTasks.delete('scheme'); }
}

function captureSchemeSourceText() {
  if (!project) return;
  const nextText = sanitizeTechnicalText($('paper-scheme-text')?.value || '').slice(0, 100000);
  if (nextText !== project.paper.materials.schemeRawText) project.paper.materials.schemeFilename = '';
  project.paper.materials.schemeRawText = nextText;
  $('scheme-file-summary').textContent = project.paper.materials.schemeFilename ? `已读取：${project.paper.materials.schemeFilename}` : project.paper.materials.schemeRawText ? '已粘贴方案文本' : '支持 DOCX、TXT、MD';
  persistProject();
}

async function analyzeImportedScheme() {
  if (!project || requestController) return requestController ? toast('当前还有任务正在运行', 'info') : undefined;
  captureSchemeSourceText();
  const rawText = project.paper.materials.schemeRawText.trim();
  if (!rawText) {
    $('paper-scheme-text').focus();
    return toast('请先粘贴方案或选择方案文件', 'error');
  }
  const existingMaterials = project.paper.materials;
  if ((existingMaterials.devicesText || existingMaterials.functionsText) && !confirm('AI分析结果会替换当前器件清单和功能要求，其他补充资料会保留。是否继续？')) return;
  const button = $('btn-analyze-scheme-source');
  requestController = new AbortController();
  requestTask = 'scheme-import-analysis';
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.textContent = '正在分析方案';
  try {
    const raw = await callAi(Prompts.buildSchemeMaterialImportMessages({ rawText, currentTitle: project.title }), {
      reasoning: false, maxTokens: 6500, jsonMode: true, signal: requestController.signal, requestLabel: '方案资料分析',
    });
    const result = await parseAiJson(raw, { signal: requestController.signal, requestLabel: '方案资料分析', maxTokens: 6500 });
    const devices = expandDeviceRecords(Array.isArray(result.devices) ? result.devices : []).map((item, index) => typeof item === 'string'
      ? deviceFromLine(sanitizeTechnicalText(item), index)
      : { id: `device-import-${index + 1}`, ...normalizeSchemeDevice(item) }).filter(item => item.model);
    const {functions,notes:limits} = separateFunctionNotes((Array.isArray(result.functions) ? result.functions : []).map(item => sanitizeTechnicalText(typeof item === 'string' ? item : item.name || item.description || '')).filter(Boolean));
    if (!result.title && !project.title) throw new Error('方案中没有识别到论文题目');
    if (!devices.length && !functions.length) throw new Error('方案中没有识别到器件或功能，请检查导入内容');
    const materials = project.paper.materials;
    resetHardwareAnalysis('已导入新的方案资料');
    project.title = sanitizeTechnicalText(result.title || project.title).trim();
    project.paper.independentTitle = true;
    materials.schemeSourceId = '';
    materials.devicesText = devices.map(item => `${item.model}${item.role ? `（${item.role}）` : ''}`).join('\n');
    materials.functionsText = functions.join('\n');
    const notes = unique([sanitizeTechnicalText(result.sourceNotes || '').trim(),...limits]).join('\n');
    if (notes) materials.sourceNotes = unique([materials.sourceNotes, notes]).join('\n');
    updateProjectNameFromTitle();
    await persistProject({ immediate: true });
    renderPaper();
    toast('方案已分析并填入论文资料', 'success');
  } catch (error) {
    if (error?.name !== 'AbortError') toast(error.message || '方案分析失败', 'error');
  } finally {
    requestController = null;
    requestTask = '';
    button.disabled = false;
    button.removeAttribute('aria-busy');
    button.textContent = 'AI分析并填入资料';
  }
}

function capturePaperMaterials({ invalidate = true } = {}) {
  if (!project) return;
  const materials = project.paper.materials;
  const previousHardware = JSON.stringify({ title: project.title, devicesText: materials.devicesText, functionsText: materials.functionsText, codeText: materials.codeText, sourceNotes: materials.sourceNotes, sourceDocumentText: materials.sourceDocumentText, projectTopology: materials.projectTopology || 'auto' });
  const previousTargetBodyChars = Number(materials.targetBodyChars) || DEFAULT_BODY_CHARS;
  const previousTestInformation = JSON.stringify([materials.testInfo || '', materials.toolsText || '', materials.photoNotes || '']);
  const previousReferences = JSON.stringify({ text: materials.referencesText || '', use: materials.useReferencesInPaper !== false, count: clampReferenceCount(materials.referenceRecommendationCount) });
  const enteredTitle = $('paper-title-input').value.trim();
  const titleChanged = project.title !== enteredTitle;
  if (titleChanged) {
    if (invalidate) resetHardwareAnalysis('论文题目已修改');
    project.paper.independentTitle = true;
    project.title = enteredTitle;
  }
  materials.devicesText = sanitizeTechnicalText($('paper-devices')?.value.trim() || '');
  materials.functionsText = sanitizeTechnicalText($('paper-functions')?.value.trim() || '');
  materials.referencesText = $('paper-references')?.value.trim() || '';
  materials.useReferencesInPaper = $('paper-use-references')?.checked !== false;
  materials.referenceRecommendationCount = clampReferenceCount($('paper-reference-count')?.value);
  materials.testInfo = $('paper-test-info')?.value.trim() || '';
  materials.toolsText = $('paper-tools')?.value.trim() || '';
  materials.photoNotes = $('paper-photo-notes')?.value.trim() || '';
  materials.sourceNotes = $('paper-source-notes')?.value.trim() || '';
  materials.projectTopology = ['auto', 'single', 'multi'].includes($('paper-topology')?.value) ? $('paper-topology').value : (materials.projectTopology || 'auto');
  const outlineReferenceChanged=updateReferenceEditorText(materials,$('paper-outline-reference')?.value || '');
  materials.targetBodyChars = Math.round(Math.max(3000, Number($('paper-target-chars')?.value) || DEFAULT_BODY_CHARS));
  if (outlineReferenceChanged) renderOutlineImportStatus({updateEditor:false});
  updateProjectNameFromTitle();
  const nextHardware = JSON.stringify({ title: project.title, devicesText: materials.devicesText, functionsText: materials.functionsText, codeText: materials.codeText, sourceNotes: materials.sourceNotes, sourceDocumentText: materials.sourceDocumentText, projectTopology: materials.projectTopology || 'auto' });
  const nextReferences = JSON.stringify({ text: materials.referencesText || '', use: materials.useReferencesInPaper !== false, count: materials.referenceRecommendationCount });
  if (invalidate && previousHardware !== nextHardware) {
    if (!titleChanged) resetHardwareAnalysis('器件资料已修改');
  }
  else if (invalidate && outlineReferenceChanged) invalidateOutlinePlan('参考目录已修改');
  else if (invalidate && previousTargetBodyChars !== materials.targetBodyChars) invalidateOutlinePlan('正文目标字数已修改');
  else if (invalidate && previousReferences !== nextReferences && project.paper.chapters?.['1']?.content) {
    preservePaperDraft();
    project.paper.chapters['1'].status = 'stale';
    project.paper.generation.status = 'stale';
    project.paper.generation.message = '参考文献设置已修改，第一章需要更新';
  }
  if (invalidate && previousTestInformation !== JSON.stringify([materials.testInfo, materials.toolsText, materials.photoNotes])) {
    preservePaperDraft();
    for (const chapter of project.paper.outline || []) {
      if (hasChapterRole(chapter, 'test') && project.paper.chapters?.[chapter.id]?.content) project.paper.chapters[chapter.id].status = 'stale';
    }
    if (activeChapterRecords(project.paper).some(chapter => chapter.status === 'stale')) {
      project.paper.generation.status = 'stale';
      project.paper.generation.message = '测试资料已修改，继续生成时将更新对应章节';
    }
  }
  persistProject();
}

function setPaperStep(step, { scroll = false } = {}) {
  const allowed = ['materials', 'pins', 'layout', 'generate'];
  paperStep = allowed.includes(step) ? step : 'materials';
  if (project) {
    project.paper.step = paperStep;
    persistProject();
  }
  const headings = {
    materials: ['准备论文资料', '填写题目即可开始。已有方案可以直接带入。'],
    pins: ['器件分析与引脚选择', '根据器件逐项选择引脚，不需要提前填写硬件连接。'],
    layout: ['论文排版', '可沿用默认格式。手动调整只用于本篇，保存为模板后可复用。'],
    generate: ['生成与下载', '按当前排版导出 WPS 文档。已有正文可以直接下载，无需重新生成。'],
  };
  $('btn-layout-quick').hidden = paperStep !== 'layout';
  $('btn-download-draft-top').hidden = paperStep === 'layout';
  $('paper-title').textContent = headings[paperStep][0];
  $('paper-step-description').textContent = headings[paperStep][1];
  qsa('[data-paper-panel]').forEach(panel => panel.classList.toggle('is-active', panel.dataset.paperPanel === paperStep));
  qsa('#paper-step-nav [data-paper-step]').forEach(button => {
    const index = allowed.indexOf(button.dataset.paperStep);
    const current = allowed.indexOf(paperStep);
    if (index === current) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
    button.classList.toggle('is-active', index === current);
    button.classList.toggle('is-complete', index < current);
  });
  if (paperStep === 'pins') renderPins();
  if (paperStep === 'layout' && project) {
    syncPaperLayout();
    $('btn-layout-download').hidden = !hasDraftText();
  }
  if (paperStep === 'generate' && project) {
    showLayoutSummary();
    renderGeneration();
  }
  if (scroll) {
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  }
}

function suppliedOutlineState(paper) {
  const text=effectiveReferenceText(paper.materials);
  const reference=parseReferenceOutline(text);
  const chapters=Prompts.suppliedChapters(reference);
  const pending=Boolean(chapters.length && (paper.outlinePlanning?.status!=='ready'
    || paper.outlinePlanning?.policyVersion!==OUTLINE_POLICY_VERSION
    || Prompts.suppliedPlanIssues(paper.outline || [],reference).length));
  // Clearing a previously applied outline must preview the next default
  // structure without changing the saved edition or reusing its extra chapters.
  if(!chapters.length && ['stale','planning'].includes(paper.outlinePlanning?.status) && paper.outline?.some(c=>c.supplied)) {
    const defaults=Prompts.OUTLINE_TEMPLATES[Prompts.DEFAULT_OUTLINE_ID].chapters;
    return {chapters:defaults.map(({id,title})=>({id,title})),pending:true,defaultPending:true,text,reference};
  }
  return {chapters,pending,text,reference};
}

function showStructureChoice() {
  const paper=project.paper;
  const selected=structureFor(paper,project.title);
  const {chapters,text,reference,defaultPending}=suppliedOutlineState(paper);
  const custom=!defaultPending && chapters.length>0;
  const label=custom?'按指定目录写作 · '+chapters.length+'章':'默认六章 · '+selected.name;
  $('structure-choice').textContent=label;
  $('structure-focus').textContent=custom?'沿用已有标题和每章要求，结合课题补齐缺少的小节。':selected.focus;
  const summary=$('outline-summary');
  summary.hidden=!text;
  summary.classList.toggle('is-partial',!custom);
  const last=reference.minimumChapterCount;
  const missing=Array.from({length:Math.min(12,last)},(_,i)=>i+1).filter(n=>!reference.chapters.some(c=>Number(c.id)===n && c.title));
  const hint=last>12?'当前最多支持 12 章，请核对章号。':missing.length?'缺少第'+missing.join('、')+'章的一级标题。':'要沿用自拟章数，请从第一章连续列出章名，写到总结或注明总章数。';
  summary.innerHTML=!text?'':custom?'<strong>'+label+'</strong><ol>'+chapters.map(c=>'<li><span>第'+escapeHtml(c.id)+'章</span>'+escapeHtml(c.title)+'</li>').join('')+'</ol>'
    :'<strong>当前将使用默认六章</strong>'+hint+' 已有片段作为内容参考。';
}

function renderPaper() {
  if (!project) return;
  if (materialUiProjectId !== project.id) {
    materialUiProjectId = project.id;
    $('code-file-search').value = '';
  }
  const materials = project.paper.materials;
  renderSchemeImportOptions();
  showStructureChoice();
  $('paper-title-input').value = project.title || '';
  $('paper-devices').value = materials.devicesText || '';
  $('paper-functions').value = materials.functionsText || '';
  $('paper-references').value = materials.referencesText || '';
  $('paper-use-references').checked = materials.useReferencesInPaper !== false;
  $('paper-reference-count').value = String(clampReferenceCount(materials.referenceRecommendationCount));
  renderReferenceTool();
  $('paper-test-info').value = materials.testInfo || '';
  $('paper-tools').value = materials.toolsText || '';
  $('paper-photo-notes').value = materials.photoNotes || '';
  $('paper-source-notes').value = materials.sourceNotes || '';
  $('paper-outline-reference').value = referenceEditorText(materials);
  $('paper-topology').value = ['auto', 'single', 'multi'].includes(materials.projectTopology) ? materials.projectTopology : 'auto';
  $('paper-target-chars').value = String(Math.round(Math.max(3000, Number(materials.targetBodyChars) || DEFAULT_BODY_CHARS)));
  $('paper-scheme-text').value = materials.schemeRawText || '';
  $('scheme-file-summary').textContent = materials.schemeFilename ? `已读取：${materials.schemeFilename}` : materials.schemeRawText ? '已粘贴方案文本' : '支持 DOCX、TXT、MD';
  $('uploaded-outline').open=Boolean(materials.outlineReferenceAnalysis?.status==='needs-review');
  $('intake-import').hidden=true;
  $('toggle-import').setAttribute('aria-expanded','false');
  const displayedCodeFiles = materials.codeFiles?.length ? materials.codeFiles : (materials.filenames || []);
  $('code-file-summary').textContent = displayedCodeFiles.length ? `已选 ${displayedCodeFiles.length} 个文件，可继续追加` : '尚未选择，可分多次追加';
  renderCodeFileList(displayedCodeFiles);
  setMaterialImportStatus('program', '');
  setMaterialImportStatus('schematic', '');
  $('source-file-summary').textContent = materials.sourceDocumentFilename
    ? `已读取：${materials.sourceDocumentFilename}（${String(materials.sourceDocumentText || '').length}字，${materials.sourceBackgroundText ? '已提取背景方向' : '分析时仅提取背景方向'}）`
    : '支持 DOCX、TXT、MD；旧版DOC请先用WPS另存为DOCX';
  $('btn-clear-source-file').disabled = !materials.sourceDocumentFilename;
  renderSchematicFileList();
  renderMaterialSummary();
  updateSaveStatus();
  renderOutlineImportStatus();
  renderPins();
  renderGeneration();
  setPaperStep(paperStep);
}

async function readOutlineReferenceFile(event) {
  const files = [...(event.target.files || [])];
  event.target.value = '';
  if (!files.length || !project) return;
  if (requestController) return toast('当前还有任务正在运行', 'info');
  capturePaperMaterials({invalidate:true});
  const projectId=project.id;
  requestController=new AbortController();
  requestTask='outline-import';
  const signal=requestController.signal;
  $('btn-analyze-outline-reference').disabled=true;
  $('btn-cancel-outline-reference').hidden=false;
  const status=$('outline-import-status');
  try {
    const result=await readReferenceFiles(files,{signal,onProgress:message=>{status.textContent=message;status.className='inline-task-status is-busy';}});
    if(project.id!==projectId) throw new Error('当前项目已切换，请在目标项目重新导入');
    project.paper.materials.outlineReferenceText = result.text;
    project.paper.materials.outlineReferenceFilename = result.filenames.join('、');
    project.paper.materials.outlineReferenceAnalysis=null;
    project.paper.materials.outlineReferenceImport={inputText:result.text,ocrReports:result.ocrReports};
    $('paper-outline-reference').value = project.paper.materials.outlineReferenceText;
    invalidateOutlinePlan('参考目录已更新');
    await persistProject({ immediate: true });
    renderOutlineImportStatus();
    await ensureOutlineReferenceParsed(signal);
    toast('目录资料已解读，可直接使用，也可按需修改', 'success');
  } catch (error) {
    if(error.referenceReview) { $('uploaded-outline').hidden=false; $('uploaded-outline').open=true;renderOutlineImportStatus();toast('目录已填入参考目录框，可直接使用，也可先修改','info');return;}
    status.textContent=signal.aborted?'目录读取已取消，已有文字已保留':error.message || '参考目录读取失败';
    status.className='inline-task-status is-error';
    toast(status.textContent,signal.aborted?'info':'error');
  } finally {
    requestController=null;requestTask='';
    $('btn-analyze-outline-reference').disabled=false;
    $('btn-cancel-outline-reference').hidden=true;
    if(project.id===projectId && !$('outline-summary').hidden && !signal.aborted) $('outline-summary').scrollIntoView({block:'center'});
    $('outline-file-summary').textContent=project?.paper.materials.outlineReferenceFilename ? `已读取：${project.paper.materials.outlineReferenceFilename}` : '支持图片、DOCX、PDF、TXT、MD，可多选';
  }
}

function renderOutlineImportStatus({updateEditor=true} = {}) {
  const materials=project?.paper?.materials;
  if(!materials || !$('outline-file-summary')) return;
  $('outline-file-summary').textContent=materials.outlineReferenceFilename ? `已读取：${materials.outlineReferenceFilename}` : '支持图片、DOCX、PDF、TXT、MD，可多选';
  const analysis=materials.outlineReferenceAnalysis;
  const status=$('outline-import-status');
  if(!status) return;
  const current=analysis?.version===REFERENCE_IMPORT_VERSION && analysis.inputText===String(materials.outlineReferenceText || '').trim();
  const ready=current && analysis.status==='ready';
  const review=current && analysis.status==='needs-review';
  showStructureChoice();
  status.textContent=ready && analysis.mode ? analysis.summary : ready ? analysis.confirmedByUser?'已使用此目录':'已解读，生成时将按上方预览写作' : review?analysis.draftText!==undefined?'已按修改后的目录更新预览':'目录已解读，可直接使用，也可先修改' : analysis?.status==='failed' ? `解读未完成：${analysis.error}，已保留原资料` : materials.outlineReferenceText ? '生成时按上方预览写作，可先用 AI 核对目录' : '';
  if(current && analysis.lastError) status.textContent=`重新解读未完成，已保留当前目录：${analysis.lastError}`;
  status.className=`inline-task-status${review || analysis?.status==='failed'?' is-error':''}`;
  if(updateEditor) $('paper-outline-reference').value=referenceEditorText(materials);
  const issues=$('outline-import-issues');
  issues.replaceChildren();
  for(const issue of (current?(review?analysis.reviewIssues:analysis.warnings) || []:[]).slice(0,16)) {const item=document.createElement('li');item.textContent=issue;issues.append(item);}
  issues.hidden=!issues.children.length;
  const useButton=$('btn-confirm-outline-reference');
  useButton.hidden=!(ready || review);
  useButton.disabled=Boolean(ready && analysis.confirmedByUser);
  useButton.textContent=ready && analysis.confirmedByUser?'已使用此目录':analysis?.draftText!==undefined?'保存并使用此目录':'直接使用此目录';
}

async function ensureOutlineReferenceParsed(signal, {force=false} = {}) {
  const materials=project.paper.materials;
  const inputText=String(materials.outlineReferenceText || '').trim();
  if(!inputText) return;
  const mode=templateMode(inputText);
  if(mode) {
    const message=mode==='format'?'模板仅包含排版说明，已根据课题规划目录':'参考目录与嵌入式课题不匹配，已改用项目目录';
    materials.outlineReferenceAnalysis={status:'ready',inputText,version:REFERENCE_IMPORT_VERSION,outlineText:'',summary:message,mode};
    renderOutlineImportStatus();
    $('outline-import-status').textContent=message;
    toast(message,'info');
    return;
  }
  const interpretationText=referenceEditorText(materials).trim();
  const existing=materials.outlineReferenceAnalysis;
  if(!force && existing?.status==='ready' && existing.inputText===inputText && existing.version===REFERENCE_IMPORT_VERSION) return;
  if(!force && existing?.status==='needs-review' && existing.inputText===inputText && existing.version===REFERENCE_IMPORT_VERSION) {
    renderOutlineImportStatus();throw Object.assign(new Error('参考目录尚未采用：请点击“直接使用此目录”，也可先修改'),{referenceReview:true});
  }
  const projectId=project.id;
  $('outline-import-status').textContent='正在调用AI解读原参考目录，保留章节方向和位置';
  $('outline-import-status').className='inline-task-status is-busy';
  try {
    const ocrReports=interpretationText===inputText && materials.outlineReferenceImport?.inputText===inputText?materials.outlineReferenceImport.ocrReports || []:[];
    let result,validationError='';
    for(let attempt=0;attempt<2;attempt++) {
      const messages=buildReferenceInterpretationMessages(interpretationText,attempt?{previousResult:result,validationIssues:[validationError]}:{});
      const raw=await callAi(messages,{signal,jsonMode:true,task:'reference-outline',schema:AI_SCHEMAS['reference-outline'],maxTokens:9000,requestLabel:attempt?'复核参考目录':'解读参考目录'});
      result=parseJsonResponse(raw);
      if(!result?.outlineText?.trim()) throw new Error('AI未返回参考目录，已保留原资料，请重试');
      try {result=validateReferenceInterpretation(result,interpretationText);validationError='';break;}
      catch(error) {validationError=error.message;}
      // Damaged OCR needs original-image review, not repeated model guessing.
      if(referenceReviewState({outlineText:'',warnings:[]},interpretationText,{ocrReports}).status==='needs-review') break;
    }
    if(project.id!==projectId || materials.outlineReferenceText.trim()!==inputText || referenceEditorText(materials).trim()!==interpretationText) throw new Error('参考资料在解读期间已改变，请重新解读');
    materials.outlineReferenceAnalysis={...result,...referenceReviewState(result,interpretationText,{ocrReports,validationError}),inputText,...(interpretationText!==inputText?{readingSource:interpretationText}:{}),version:REFERENCE_IMPORT_VERSION,analyzedAt:nowIso()};
    await persistProject({immediate:true});
    renderOutlineImportStatus();
    if(materials.outlineReferenceAnalysis.status==='needs-review') throw Object.assign(new Error('参考目录已解读，可点击“直接使用此目录”，无需先修改'),{referenceReview:true});
  } catch(error) {
    if(error.referenceReview) throw error;
    if(project.id===projectId && materials.outlineReferenceText.trim()===inputText && referenceEditorText(materials).trim()===interpretationText) {
      materials.outlineReferenceAnalysis=existing?.version===REFERENCE_IMPORT_VERSION && existing.inputText===inputText && ['ready','needs-review'].includes(existing.status)
        ? {...existing,lastError:error.message || '解读失败'}
        : {status:'failed',inputText,error:error.message || '解读失败'};
      await persistProject({immediate:true});
      renderOutlineImportStatus();
    }
    throw error;
  }
}

async function analyzeOutlineReference() {
  if(requestController) return toast('当前还有任务正在运行','info');
  capturePaperMaterials({invalidate:true});
  if(!project.paper.materials.outlineReferenceText.trim()) return toast('请先粘贴或导入参考目录','info');
  requestController=new AbortController();requestTask='outline-import';
  $('btn-analyze-outline-reference').disabled=true;
  $('btn-cancel-outline-reference').hidden=false;
  try {await ensureOutlineReferenceParsed(requestController.signal,{force:true});invalidateOutlinePlan('参考目录已重新解读');await persistProject({immediate:true});}
  catch(error) {toast(requestController.signal.aborted?'解读已取消':error.message,error.referenceReview?'info':'error');}
  finally {requestController=null;requestTask='';$('btn-analyze-outline-reference').disabled=false;$('btn-cancel-outline-reference').hidden=true;}
}

async function confirmOutlineReference() {
  if(requestController) return toast('请等待当前任务结束后再确认','info');
  const text=$('paper-outline-reference').value;
  capturePaperMaterials({invalidate:true});
  try {
    const materials=project.paper.materials;
    const previous=materials.outlineReferenceAnalysis;
    const warnings=previous && text.trim()===String(previous.outlineText || '').trim() ? [...previous.reviewIssues || [],...previous.warnings || []] : [];
    const result=confirmReferenceInterpretation(text,{warnings});
    materials.outlineReferenceAnalysis={...result,inputText:materials.outlineReferenceText.trim(),version:REFERENCE_IMPORT_VERSION,analyzedAt:nowIso()};
    invalidateOutlinePlan('已确认参考目录');await persistProject({immediate:true});renderOutlineImportStatus();
    toast('目录已保存，生成时将按预览写作','success');
  } catch(error) {toast(error.message,'error');}
}

function programFileExtension(filename = '') {
  return String(filename).toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || '';
}

function supportedProgramFile(file) {
  const name = String(file?.name || '');
  const basename = name.toLowerCase();
  return PROGRAM_FILE_EXTENSIONS.has(programFileExtension(name)) || ['makefile', 'kconfig', 'cmakelists.txt', 'platformio.ini'].includes(basename);
}

function rebuildProgramCodeText(materials) {
  const records = Array.isArray(materials.codeFiles) ? materials.codeFiles : [];
  const perFileBudget = Math.max(800, Math.floor(MAX_PROGRAM_TOTAL_CHARS / Math.max(1, records.length)) - 80);
  const parts = [];
  for (const record of records) {
    parts.push(`/* 文件：${record.path || record.name} */\n${String(record.content || '').slice(0, perFileBudget)}`);
  }
  materials.codeText = parts.join('\n\n').slice(0, MAX_PROGRAM_TOTAL_CHARS).trim();
  materials.filenames = records.map(item => item.path || item.name);
}

async function readCodeFiles(event) {
  const input = event.target;
  const selected = [...(input.files || [])];
  input.value = '';
  if (!selected.length || !project) return;
  const blocked = projectWorkBlocked();
  if (blocked) return toast(blocked, 'info');
  const group = String(input.dataset?.programGroup || '').trim();
  const supported = selected.filter(file => shouldReadProgram(file) && supportedProgramFile(file));
  const oversized = supported.filter(file => file.size > MAX_PROGRAM_FILE_BYTES);
  const readable = supported.filter(file => file.size <= MAX_PROGRAM_FILE_BYTES);
  if (!readable.length) return toast(oversized.length ? '所选程序文件过大，单个文件请控制在2 MB以内' : '没有找到支持的文本程序文件', 'error');
  const targetProject = project;
  const records = [], failures = [], protectedFiles = [];
  materialImportTasks.add('program');
  input.disabled = true;
  try {
    for (const [index, file] of readable.entries()) {
      if (project === targetProject) $('code-file-summary').textContent = `正在读取 ${index + 1}/${readable.length}：${file.name}`;
      try {
        let content = await file.text();
        // Legacy Keil projects often store Chinese comments in the system code page.
        if (content.includes('\uFFFD') && file.arrayBuffer) {
          try { content=new TextDecoder('gb18030',{fatal:true}).decode(await file.arrayBuffer()); } catch {}
        }
        if (!content.trim()) throw new Error('文件内容为空');
        const safeContent = maskSecrets(content);
        if (safeContent !== content) {
          const at = safeContent.indexOf('[已隐藏]');
          protectedFiles.push(file.name + (at < 0 ? '' : ' 第' + safeContent.slice(0,at).split('\n').length + '行'));
          content = safeContent;
        }
        records.push({ name: file.name, path: programFilePath(file, group), group,
          extension: programFileExtension(file.name), size: file.size, content });
      } catch (error) { failures.push(`${file.name}：${error.message || '读取失败'}`); }
    }
    if (project !== targetProject) return;
    const materials = targetProject.paper.materials;
    const merged = appendMaterialFiles(materials.codeFiles || [], records);
    if (merged.added) {
      materials.codeFiles = merged.files;
      rebuildProgramCodeText(materials);
      resetHardwareAnalysis('程序资料已修改，请重新分析器件');
      await persistProject({ immediate: true });
    }
    if (project !== targetProject) return;
    const skipped = selected.length - readable.length;
    const message = `新增 ${merged.added} 个程序文件，共 ${merged.files.length} 个${merged.duplicates ? `；跳过 ${merged.duplicates} 个重复文件` : ''}${merged.renamed ? `；${merged.renamed} 个同名文件已分别保留` : ''}${skipped ? `；跳过 ${skipped} 个不支持或过大的文件` : ''}`;
    const privacy = protectedFiles.length ? '。已隐藏疑似口令，涉及 ' + protectedFiles.length + ' 个文件（首处在 ' + protectedFiles.slice(0,3).join('、') + '）。原文件不受影响，提交前请复核。' : '';
    setMaterialImportStatus('program', message + privacy + (failures.length ? '。读取失败 ' + failures.join('、') : ''), failures.length ? 'error' : 'success');
    toast(failures.length ? `${message}；读取失败：${failures.join('；')}` : message, failures.length ? 'error' : 'success');
  } catch (error) {
    if (project === targetProject) {
      setMaterialImportStatus('program', `${error.message || '程序文件读取失败'}；本页资料已保留`, 'error');
      toast(error.message || '程序文件读取失败', 'error');
    }
  } finally {
    materialImportTasks.delete('program');
    input.disabled = false;
    if (project === targetProject) {
      const files = targetProject.paper.materials.codeFiles || [];
      $('code-file-summary').textContent = files.length ? `已选 ${files.length} 个文件，可继续追加` : '尚未选择，可分多次追加';
      renderCodeFileList(files);
      renderMaterialSummary();
    }
  }
}

function removeCodeFile(path) {
  if (!project) return;
  const blocked = projectWorkBlocked();
  if (blocked) return toast(blocked, 'info');
  const materials = project.paper.materials;
  materials.codeFiles = (materials.codeFiles || []).filter(item => (item.path || item.name) !== path);
  rebuildProgramCodeText(materials);
  resetHardwareAnalysis('程序资料已修改，请重新分析器件');
  $('code-file-summary').textContent = materials.codeFiles.length ? `已选 ${materials.codeFiles.length} 个文件，可继续追加` : '尚未选择，可分多次追加';
  renderCodeFileList(materials.codeFiles);
  renderMaterialSummary();
  persistProject();
}

function renderCodeFileList(codeFiles = []) {
  if ($('uploaded-program')) $('uploaded-program').hidden = !codeFiles.length && !$('code-import-status')?.textContent?.trim();
  const target = $('code-file-list');
  if (!target) return;
  const query = String($('code-file-search')?.value || '').trim().toLowerCase();
  const allRecords = codeFiles.map(item => typeof item === 'string' ? { name: item, path: item, size: 0 } : item).filter(item => item?.name || item?.path);
  const records = allRecords.filter(item => String(item.path || item.name).toLowerCase().includes(query));
  if (allRecords.length && !records.length) { target.innerHTML = '<span>未找到匹配文件，已添加的其他文件仍然保留。</span>'; return; }
  if (!records.length) { target.innerHTML = ''; return; }
  target.innerHTML = `<strong>已选文件（仅这些文件会交给AI分析）</strong>${records.map(item => {
    const path = String(item.path || item.name);
    const size = Number(item.size) ? ` · ${Math.max(1, Math.round(Number(item.size) / 1024))} KB` : '';
    return `<span class="selected-file-item"><span>${escapeHtml(path)}${escapeHtml(size)}</span><button class="selected-file-remove" type="button" data-remove-code-file="${escapeHtml(path)}" aria-label="移除${escapeHtml(path)}">移除</button></span>`;
  }).join('')}`;
}

function setMaterialImportStatus(kind, message, state = 'success') {
  const node = $(kind === 'program' ? 'code-import-status' : 'schematic-import-status');
  node.textContent = message;
  node.dataset.state = state;
  node.hidden = !message;
}

function renderMaterialSummary() {
  if (!project) return;
  const materials = project.paper.materials;
  const parts = [];
  if (materials.codeFiles?.length) parts.push(`程序 ${materials.codeFiles.length} 份`);
  const schematics = schematicFileRecords(materials);
  if (schematics.length) parts.push(`原理图 ${schematics.length} 份`);
  if (materials.sourceDocumentFilename) parts.push('背景资料');
  if (effectiveReferenceText(materials)) parts.push('参考目录');
  if (materials.referencesText?.trim()) parts.push('参考文献');
  $('paper-materials-summary').textContent = parts.length ? `已提供：${parts.join(' · ')}` : '';
}

async function readSourceDocumentFile(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file || !project) return;
  const blocked = projectWorkBlocked();
  if (blocked) return toast(blocked, 'info');
  const targetProject = project;
  materialImportTasks.add('background');
  const extension = programFileExtension(file.name);
  try {
    let text = '';
    if (extension === 'docx') {
      if (!globalThis.mammoth?.extractRawText) throw new Error('DOCX读取组件尚未加载，请刷新页面后重试');
      const result = await globalThis.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
      text = result.value || '';
    } else if (extension === 'txt' || extension === 'md') text = await file.text();
    else throw new Error('请使用DOCX、TXT或MD文件；旧版DOC请先在WPS中另存为DOCX');
    text = String(text || '').replace(/\u0000/g, '').trim();
    if (!text) throw new Error('文件中没有读取到可分析的文字');
    if (project !== targetProject) return;
    const materials = project.paper.materials;
    materials.sourceDocumentFilename = file.name;
    materials.sourceDocumentText = text.slice(0, 100000);
    materials.sourceBackgroundText = '';
    $('source-file-summary').textContent = `已读取：${file.name}（${materials.sourceDocumentText.length}字，分析时仅提取背景方向）`;
    $('btn-clear-source-file').disabled = false;
    resetHardwareAnalysis('任务书或开题报告已更新');
    await persistProject({ immediate: true });
    toast('背景资料已读取，分析器件时只提取课题背景和研究方向', 'success');
  } catch (error) {
    if (project !== targetProject) return;
    $('source-file-summary').textContent = project.paper.materials.sourceDocumentFilename
      ? `本次读取失败；已保留：${project.paper.materials.sourceDocumentFilename}` : '读取失败，请检查文件格式';
    toast(error.message || '背景资料读取失败', 'error');
  } finally { materialImportTasks.delete('background'); }
}

function clearSourceDocument() {
  if (!project) return;
  const blocked = projectWorkBlocked();
  if (blocked) return toast(blocked, 'info');
  const materials = project.paper.materials;
  materials.sourceDocumentFilename = '';
  materials.sourceDocumentText = '';
  materials.sourceBackgroundText = '';
  $('source-file-summary').textContent = '支持 DOCX、TXT、MD；旧版DOC请先用WPS另存为DOCX';
  $('btn-clear-source-file').disabled = true;
  resetHardwareAnalysis('任务书或开题报告已清除');
  persistProject();
  toast('背景资料已清除', 'success');
}

function binaryString(bytes) {
  let output = '';
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) output += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  return output;
}

function decodePdfLiteral(value) {
  return String(value || '')
    .replace(/\\([\\()])/g, '$1')
    .replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\t/g, '\t')
    .replace(/\\(\d{1,3})/g, (_, octal) => String.fromCharCode(parseInt(octal, 8)));
}

function decodePdfHex(value) {
  const hex = String(value || '').replace(/\s+/g, '');
  if (!hex || !/^[0-9a-f]+$/i.test(hex)) return '';
  const normalized = hex.length % 2 ? `${hex}0` : hex;
  let output = '';
  for (let index = 0; index < normalized.length; index += 2) output += String.fromCharCode(parseInt(normalized.slice(index, index + 2), 16));
  return output;
}

async function extractPdfTextFallback(buffer) {
  const bytes = new Uint8Array(buffer);
  const source = binaryString(bytes);
  const pageTexts = [];
  const streamPattern = /<<(?:.|\n|\r)*?>>\s*stream\r?\n/g;
  let match;
  while ((match = streamPattern.exec(source))) {
    const start = streamPattern.lastIndex;
    const end = source.indexOf('endstream', start);
    if (end < 0) break;
    let streamBytes = bytes.subarray(start, end);
    if (/\/FlateDecode/.test(match[0]) && globalThis.DecompressionStream) {
      try {
        const compressed = new Blob([streamBytes]).stream().pipeThrough(new DecompressionStream('deflate'));
        streamBytes = new Uint8Array(await new Response(compressed).arrayBuffer());
      } catch {
        // 个别PDF使用原始deflate，保留未解压文本继续尝试。
      }
    }
    const text = binaryString(streamBytes);
    const fragments = [];
    text.replace(/\(((?:\\.|[^\\)])*)\)\s*Tj/g, (_, value) => { fragments.push(decodePdfLiteral(value)); return _; });
    text.replace(/<([0-9a-f\s]+)>\s*Tj/gi, (_, value) => { fragments.push(decodePdfHex(value)); return _; });
    text.replace(/\[((?:.|\n|\r)*?)\]\s*TJ/g, (_, values) => {
      const parts = [...values.matchAll(/\(((?:\\.|[^\\)])*)\)/g)].map(item => decodePdfLiteral(item[1]));
      parts.push(...[...values.matchAll(/<([0-9a-f\s]+)>/gi)].map(item => decodePdfHex(item[1])));
      if (parts.length) fragments.push(parts.join(''));
      return _;
    });
    const cleaned = fragments.join(' ').replace(/\s+/g, ' ').trim();
    if (cleaned) pageTexts.push(cleaned);
    streamPattern.lastIndex = end + 'endstream'.length;
  }
  return pageTexts.join('\n').trim();
}

async function extractSchematicRecord(file, devicesText) {
  const buffer = await file.arrayBuffer();
  let extracted = '';
  const crops=[];
  let pageCount = 1;
  if (globalThis.pdfjsLib?.getDocument) {
    const loadingTask = globalThis.pdfjsLib.getDocument({ data: new Uint8Array(buffer), disableWorker: true });
    const pdf = await loadingTask.promise;
    pageCount = pdf.numPages;
    const pages = [];
    for (let index = 1; index <= Math.min(pdf.numPages, 30); index += 1) {
      const page = await pdf.getPage(index);
      const content = await page.getTextContent();
      try {crops.push(...await readCircuitPage(page,content,file.name,index,devicesText));}
      catch(error){console.warn('保留原理图图位',error.message);}
      finally{page.cleanup?.();}
      const text = content.items.map(item => item.str || '').join(' ').replace(/\s+/g, ' ').trim();
      if (text) pages.push(`第${index}页：${text}`);
    }
    extracted = pages.join('\n').trim();
    await pdf.destroy?.();
  } else {
    extracted = await extractPdfTextFallback(buffer);
  }
  if (!extracted) throw new Error(`${file.name}没有提取到可读文字，可能是扫描图`);
  return { name: file.name, text: extracted.slice(0, 100000), crops, pageCount };
}

async function readSchematicFile(event) {
  const input = event.target;
  const files = [...(input.files || [])];
  input.value = '';
  if (!files.length || !project) return;
  const blocked = projectWorkBlocked();
  if (blocked) return toast(blocked, 'info');
  const pdfFiles = files.filter(file => /\.pdf$/i.test(file.name) || file.type === 'application/pdf');
  if (!pdfFiles.length) return toast('请选择PDF原理图文件', 'error');
  const targetProject = project;
  const records = [], failures = [];
  materialImportTasks.add('schematic');
  input.disabled = true;
  try {
    for (const [index, file] of pdfFiles.entries()) {
      if (project === targetProject) $('schematic-file-summary').textContent = `正在读取 ${index + 1}/${pdfFiles.length}：${file.name}`;
      try { records.push(await extractSchematicRecord(file, targetProject.paper.materials.devicesText)); }
      catch (error) { failures.push(`${file.name}：${error.message || '读取失败'}`); }
    }
    if (project !== targetProject) return;
    const materials = targetProject.paper.materials;
    const existing = schematicFileRecords(materials);
    const merged = appendMaterialFiles(existing, records, { keyField: 'name', contentField: 'text' });
    // A second upload can repair crops from older versions without clearing manual pin assignments.
    let refreshed = 0;
    for (const record of records) {
      if (!record.crops?.length) continue;
      const i = existing.findIndex(file =>
        (file.originalPath || file.name).toLowerCase() === record.name.toLowerCase() && file.text === record.text);
      if (i < 0) continue;
      merged.files[i] = {...merged.files[i], crops:record.crops, pageCount:record.pageCount};
      refreshed++;
    }
    if (merged.added || refreshed) {
      if (merged.added) resetHardwareAnalysis('原理图资料已更新');
      materials.schematicFiles = merged.files;
      rebuildSchematicText(materials);
      await persistProject({ immediate: true });
    }
    if (project !== targetProject) return;
    const message = [
      refreshed && '已重新裁切 ' + refreshed + ' 份原理图',
      merged.added && '新增 ' + merged.added + ' 份原理图',
      merged.duplicates > refreshed && '跳过 ' + (merged.duplicates - refreshed) + ' 份重复文件',
      merged.renamed && merged.renamed + ' 份同名文件已分别保留',
      '共 ' + merged.files.length + ' 份',
    ].filter(Boolean).join('，');
    setMaterialImportStatus('schematic', failures.length ? `${message}；读取失败：${failures.join('；')}` : message, failures.length ? 'error' : 'success');
    toast(failures.length ? `${message}；读取失败：${failures.join('；')}` : message, failures.length ? 'error' : 'success');
  } catch (error) {
    if (project === targetProject) {
      setMaterialImportStatus('schematic', `${error.message || 'PDF原理图读取失败'}；本页资料已保留`, 'error');
      toast(error.message || 'PDF原理图读取失败', 'error');
    }
  } finally {
    materialImportTasks.delete('schematic');
    input.disabled = false;
    if (project === targetProject) { renderSchematicFileList(); renderMaterialSummary(); }
  }
}

function schematicFileRecords(materials) {
  if (materials.schematicFiles?.length) return materials.schematicFiles;
  return materials.schematicFilename && materials.schematicText
    ? [{ name: materials.schematicFilename, text: materials.schematicText, pageCount: 1 }] : [];
}

function rebuildSchematicText(materials) {
  const records = materials.schematicFiles || [];
  materials.schematicFilename = records.map(item => item.name).join('、');
  materials.schematicText = records.map(item => `【原理图文件：${item.name}】\n${item.text}`).join('\n\n').slice(0, 180000);
}

function renderSchematicFileList() {
  const records = schematicFileRecords(project.paper.materials);
  const names = project.paper.materials.devicesText?.trim() || project.paper.factSheet?.devices || [];
  showCircuitPreviews(records, names, project.paper.materials.projectTopology);
  $('schematic-file-summary').textContent = records.length ? `已读取 ${records.length} 份原理图，识别到 ${records.reduce((n,item)=>n+(item.crops?.length || 0),0)} 个电路区域` : '可多选 · 每份读取前 30 页';
  $('schematic-file-list').innerHTML = records.map(item => `<span class="selected-file-item"><span>${escapeHtml(item.name)} · ${item.pageCount || 1} 页</span><button class="selected-file-remove" type="button" data-remove-schematic-file="${escapeHtml(item.name)}" aria-label="移除${escapeHtml(item.name)}">移除</button></span>`).join('');
}

function removeSchematicFile(name) {
  if (!project) return;
  const blocked = projectWorkBlocked();
  if (blocked) return toast(blocked, 'info');
  const materials = project.paper.materials;
  resetHardwareAnalysis('原理图资料已修改');
  materials.schematicFiles = schematicFileRecords(materials).filter(item => item.name !== name);
  rebuildSchematicText(materials);
  renderSchematicFileList();
  renderMaterialSummary();
  persistProject();
}

function deviceFromLine(value, index = 0) {
  return {
    id: `device-user-${index + 1}`,
    ...parseDeviceLine(sanitizeTechnicalText(value)),
    interfaceType: '',
  };
}

function mappingKey(item) {
  return [item.boardId,item.device,item.channel,item.signal].map(value=>String(value||'').normalize('NFKC').replace(/\s/g,'').toLowerCase()).join('|');
}

function is51Controller(controller = '') {
  return /(?:STC|AT89|89C5|51\s*单片机)/i.test(String(controller));
}

function defaultDevelopmentTools(controller = '', codeFiles = []) {
  const value = String(controller || '').toUpperCase();
  const extensions = new Set((codeFiles || []).map(item => String(item?.extension || programFileExtension(item?.name || item)).toLowerCase()));
  if (/STM32/.test(value)) return ['Keil 5', 'STM32CubeMX'];
  if (is51Controller(value)) return ['Keil 5'];
  if (/ARDUINO|ATMEGA328|ESP32/.test(value)) return ['Arduino IDE'];
  if (/RP2040|RASPBERRY\s*PI\s*PICO/.test(value)) return extensions.has('py') ? ['Thonny'] : ['Arduino IDE'];
  if (/GD32/.test(value)) return ['Keil 5'];
  if (/CH32/.test(value)) return ['MounRiver Studio'];
  if (/MSP430/.test(value)) return ['Code Composer Studio'];
  if (/PIC\d|DSPIC/.test(value)) return ['MPLAB X IDE'];
  if (/LPC|NXP|MK\d|MIMX/.test(value)) return ['MCUXpresso IDE'];
  if (/RENESAS|RA\d|RX\d/.test(value)) return ['e² studio'];
  if (/AVR|ATMEGA|ATTINY/.test(value)) return ['Microchip Studio'];
  return [];
}

function normalizeBoardProfiles(resultBoards, materials, devices = [], functions = [], fallbackController = '') {
  const sourceFiles = Array.isArray(materials.schematicFiles) ? materials.schematicFiles.map(item => item.name) : (materials.schematicFilename ? [materials.schematicFilename] : []);
  const programPaths = (materials.codeFiles || []).map(item => item.path || item.name).filter(Boolean);
  const raw = Array.isArray(resultBoards) ? resultBoards : [];
  const usedIds = new Set();
  const boards = raw.map((board, index) => {
    const requestedId = String(board?.id || `board-${index + 1}`).trim() || `board-${index + 1}`;
    let id = requestedId;
    let suffix = 2;
    while (usedIds.has(id)) id = `${requestedId}-${suffix++}`;
    usedIds.add(id);
    return {
    id, name: String(board?.name || `板卡${index + 1}`), role: String(board?.role || (index ? '从板' : '主板')),
    controller: sanitizeTechnicalText(String(board?.controller || (index ? '' : fallbackController)).trim()),
    schematicFilenames: unique(Array.isArray(board?.schematicFilenames) ? board.schematicFilenames.map(String) : []),
    programPaths: unique(Array.isArray(board?.programPaths) ? board.programPaths.map(String) : []),
    deviceModels: unique(Array.isArray(board?.deviceModels) ? board.deviceModels.map(sanitizeTechnicalText) : []),
    functionNames: unique(Array.isArray(board?.functionNames) ? board.functionNames.map(sanitizeTechnicalText) : []),
    communication: unique(Array.isArray(board?.communication) ? board.communication.map(sanitizeTechnicalText) : []),
    notes: sanitizeTechnicalText(String(board?.notes || '').trim()),
    };
  }).filter(board => board.controller || board.deviceModels.length || board.schematicFilenames.length || board.programPaths.length);
  if (!boards.length) boards.push({ id: 'board-main', name: '主板', role: '主控板', controller: fallbackController, schematicFilenames: sourceFiles, programPaths, deviceModels: [fallbackController].filter(Boolean), functionNames: functions.map(item => item.name).slice(0, 20), communication: [], notes: '' });
  const knownIds = new Set(boards.map(board => board.id));
  const fallback = boards[0];
  devices.forEach(device => {
    if (!device.boardId) {
      const key = name=>String(name||'').toLowerCase().replace(/\s/g,'');
      const matches = boards.filter(board => board.deviceModels.some(model => key(model)===key(device.model)));
      device.boardId = (matches.length===1 ? matches[0].id : '') || (boards.length === 1 ? fallback.id : '') || (key(device.model) === key(fallback.controller) ? fallback.id : '');
    }
    if (device.boardId && !knownIds.has(device.boardId)) device.boardId = boards.length===1 ? fallback.id : '';
  });
  functions.forEach(func => {
    func.boardIds = unique((Array.isArray(func.boardIds) ? func.boardIds : []).filter(id => knownIds.has(id)));
    if (!func.boardIds.length) {
      const names = new Set((func.deviceModels || []).map(value => String(value).toLowerCase()));
      func.boardIds = boards.filter(board => board.deviceModels.some(model => names.has(String(model).toLowerCase()))).map(board => board.id);
      if (!func.boardIds.length) func.boardIds = [fallback.id];
    }
  });
  return boards;
}

function mergeDevelopmentTools(existingText = '', tools = [], previousAutoTools = []) {
  const previousLine = previousAutoTools.length ? `编译与配置软件：${previousAutoTools.join('、')}` : '';
  const retainedLines = String(existingText || '').split('\n').map(item => item.trim()).filter(item => item && item !== previousLine);
  const retained = retainedLines.join('\n');
  const additions = unique(tools.map(item => String(item || '').trim()).filter(Boolean)).filter(item => !retained.toLowerCase().includes(item.toLowerCase()));
  const automaticLine = additions.length ? `编译与配置软件：${additions.join('、')}` : '';
  return { text: [retained, automaticLine].filter(Boolean).join('\n'), automaticTools: additions };
}

function inferController(title = '', devices = []) {
  const explicit = devices.find(item => isControllerDevice(item))?.model;
  if (explicit) return explicit;
  const source = String(title || '');
  if (/ESP32/i.test(source)) return 'ESP32';
  if (/Arduino\s*(?:UNO)?|ATmega328/i.test(source)) return 'Arduino UNO';
  if (/RP2040|Raspberry\s*Pi\s*Pico/i.test(source)) return 'Raspberry Pi Pico (RP2040)';
  if (/AT89C?52|AT89/i.test(source)) return 'AT89C52';
  if (/51\s*单片机|STC/i.test(source)) return 'STC89C52RC';
  return 'STM32F103C8T6';
}

function fallbackMappings(controller, devices = []) {
  const used = new Set();
  const mappings = [];
  const externalAdc = devices.some(d=>/ADC0832|ADS1115|PCF8591/i.test(d.model));
  const relay = devices.some(d=>/继电器/.test(d.model));
  const signalsFor = device => {
    const source = `${device.interfaceType || ''} ${device.model || ''}`;
    if (/ADC0832/i.test(device.model)) return ['CS','CLK','DI','DO'];
    if (/HX711/i.test(device.model)) return ['DOUT','SCK'];
    if (/ADS1115|PCF8591/i.test(device.model)) return ['SCL','SDA'];
    if (/按键|按钮/.test(device.model) && !/矩阵/.test(device.model)) {
      const count = Math.min(16,Number(device.model.match(/[×*x]\s*(\d+)/i)?.[1]) || 1);
      return Array.from({length:count},(_,i)=>'KEY'+(i+1));
    }
    if (relay && /直流水泵|散热风扇|直流无刷风扇/.test(device.model) && !/继电器|调速|PWM/i.test(device.model)) return [];
    if (/I2C|OLED|SHT3|BH1750|INA2\d\d/i.test(source) && !/SPI/i.test(source)) return ['SCL', 'SDA'];
    if (/UART|串口|ESP-01S|蓝牙|GPS|ATGM|GNSS|北斗|GSM|4G/i.test(source)) return ['TX', 'RX'];
    if (/SPI|TFT|RFID|LoRa|NRF24/i.test(source)) return ['SCK', 'MISO', 'MOSI', 'CS'];
    if (/1-Wire|单总线|DHT|DS18/i.test(source)) return ['DATA'];
    if (/ADC|模拟|MQ-|光敏|土壤/i.test(source)) {
      if (/开关量|数字输出|\bDO\b/i.test(source)) return ['DO'];
      if (externalAdc || /STC89|AT89|51\s*单片机/i.test(controller)) return [];
      return ['AO'];
    }
    return ['CTRL'];
  };
  devices.filter(isSignalPeripheral).forEach(device => {
    const signals = signalsFor(device);
    const interfaceType = /ADC0832|HX711/i.test(device.model) ? 'GPIO' : String(device.interfaceType || (signals.includes('SCL') ? 'I2C' : signals.includes('TX') ? 'UART' : signals.includes('SCK') ? 'SPI' : signals.includes('AO') ? 'ADC' : 'GPIO'));
    signals.forEach(signal => {
      const choices = compatiblePins(controller, signal, interfaceType);
      const sharedBus = /I2C/i.test(interfaceType);
      const pin = sharedBus && mappings.some(item => item.signal === signal && item.busGroup === 'I2C1')
        ? mappings.find(item => item.signal === signal && item.busGroup === 'I2C1').pin
        : choices.find(choice => !used.has(choice)) || '待确认';
      if (pin !== '待确认') used.add(pin);
      mappings.push({ id: makeId('mapping'), device: device.model, channel:device.channel || '', interfaceType, signal, pin, alternatives: choices.slice(1, 5), busGroup: sharedBus ? 'I2C1' : '', shareAllowed: sharedBus, source: 'ai' });
    });
  });
  return mappings;
}

function controllerPinNotes(controller = '') {
  const value = String(controller).toUpperCase();
  if (is51Controller(value)) return ['51单片机P0口作通用I/O时需按实际接口核对外接上拉电阻，P3.0/P3.1优先保留给串口。'];
  if (/STM32/.test(value)) return ['PA13和PA14默认保留给SWD下载调试接口，不自动分配给普通外设。'];
  if (/ESP32/.test(value)) return ['ESP32的GPIO34、GPIO35、GPIO36和GPIO39仅作输入，GPIO6至GPIO11连接片上Flash，不用于普通外设。'];
  if (/ARDUINO|ATMEGA328/.test(value)) return ['Arduino UNO的D0/D1用于硬件串口，A4/A5用于I2C总线，D11至D13用于SPI总线。'];
  if (/RP2040|RASPBERRY\s*PI\s*PICO/.test(value)) return ['RP2040的GP26、GP27和GP28可用于ADC输入，数字外设应根据复用功能选择对应GP引脚。'];
  return [];
}

function hardwareDefaults(controller, powerNotes = [], fixedFacts = []) {
  const pcbPolicy=pcbDesignPolicy({fixedFacts},project?.paper?.materials);
  const defaults = powerNotes.length ? [] : ['依据实际模块核对供电电压、逻辑电平和共地要求。'];
  return {
    powerNotes: unique([...powerNotes.map(sanitizeTechnicalText), ...defaults]),
    fixedFacts: unique([...fixedFacts.map(sanitizeTechnicalText), ...controllerPinNotes(controller), ...(pcbPolicy.enabled ? [`默认使用PCB承载或接口连接板，主控最小系统开发板保留，制图软件为${pcbPolicy.tool}。`] : [])]),
  };
}

async function analyzeHardware(event) {
  event?.preventDefault();
  if (projectTransition) return toast('正在切换项目，请稍候', 'info');
  if (materialImportTasks.size) return toast('资料正在读取，请等待完成后再分析', 'info');
  if (requestController) return toast('当前还有任务正在运行', 'info');
  capturePaperMaterials({ invalidate: true });
  if (!project.title) {
    setPaperStep('materials', { scroll: true });
    $('paper-title-input').focus();
    return toast('请先填写论文题目', 'error');
  }
  requestController = new AbortController();
  requestTask = 'pin-analysis';
  const submit = qs('#paper-materials-form button[type="submit"]');
  const reanalyze = $('btn-reanalyze-pins');
  const inlineStatus = $('hardware-analysis-status');
  if (submit) { submit.disabled = true; submit.setAttribute('aria-busy', 'true'); submit.textContent = '正在分析器件'; }
  if (reanalyze) reanalyze.disabled = true;
  if (inlineStatus) { inlineStatus.textContent = '正在识别器件、通信方式和可用引脚，空结果会自动重试'; inlineStatus.className = 'inline-task-status is-busy'; }
  $('pin-status').textContent = '正在分析';
  const analysisRevision = project.factRevision;
  try {
    const materials = project.paper.materials;
    let resolution = resolveModels(materials);
    const raw = await callAi(Prompts.buildHardwareMessages({
      title: project.title,
      userDevices: lines(resolution.devicesText).flatMap(splitDeviceList),
      userFunctions: lines(resolution.functionsText),
      userConnections: resolution.replace(materials.connectionsText) || '用户无需填写，请根据器件通信方式和主控可用资源提出待确认的引脚建议',
      sourceCodeOrLogic: Prompts.buildSourceCodeExcerpt(materials.codeFiles, materials.codeText, 30000),
      otherNotes: resolution.replace(materials.sourceNotes) || '未提供',
      supplementalDocumentFilename: materials.sourceDocumentFilename || '',
      supplementalDocumentText: String(materials.sourceDocumentText || '').slice(0, 80000),
      selectedProgramFiles: (materials.codeFiles || []).map(item => ({ name: item.name, path: item.path, group: item.group || '', extension: item.extension, size: item.size })),
      projectTopology: materials.projectTopology || 'auto',
      schematicFiles: (materials.schematicFiles || []).map(item => ({ name: item.name, pageCount: item.pageCount, text: String(item.text || '').slice(0, 100000) })),
      schematicFilename: materials.schematicFilename || '',
      schematicText: String(materials.schematicText || '').slice(0, 100000),
    }), { reasoning: false, maxTokens: 7000, jsonMode: true, signal: requestController.signal, requestLabel: '器件与引脚分析', timeoutMs: 100000 });
    const response = await parseAiJson(raw, { signal: requestController.signal, requestLabel: '器件与引脚分析', maxTokens: 7000 });
    if (Array.isArray(response?.modelMatches) && response.modelMatches.length && !(response.boards?.length > 1)) {
      const devices = Array.isArray(response.devices) ? response.devices : [];
      const matches = response.modelMatches.filter(pair => devices.some(d => d?.model === pair?.to));
      resolution = resolveModels(materials, matches);
    }
    const result = normalizeHardwareResult(response, resolution);
    if (project.factRevision !== analysisRevision) throw new Error('分析期间资料已修改，请按最新资料重新分析');
    if (!Array.isArray(result?.devices) || !result.devices.length || (!lines(materials.functionsText).length && !result.functions?.length)) throw new Error('AI未返回完整的器件或功能资料，请重新分析；原有分析结果已保留');
    const aiDevices = expandDeviceRecords(result.devices.filter(Boolean)).map(item=>typeof item==='string'?parseDeviceLine(item):item).map((item, index) => ({
      id: `device-ai-${index + 1}`,
      model: sanitizeTechnicalText(String(item.model || item.name || '').trim()),
      role: sanitizeTechnicalText(String(item.role || item.purpose || '').trim()),
      interfaceType: String(item.interfaceType || item.interface || '').trim(),
      boardId: String(item.boardId || '').trim(),
      channel: String(item.channel || '').trim(),
    })).filter(item => item.model);
    const userDevices = lines(resolution.devicesText).flatMap(splitDeviceList).map(deviceFromLine).filter(item => item.model);
    let devices = [...userDevices,...aiDevices];
    const aiFunctions = (Array.isArray(result.functions) ? result.functions : []).map((item, index) => ({
      id: `function-ai-${index + 1}`,
      name: sanitizeTechnicalText(String(typeof item === 'string' ? item : item.name || item.description || '').trim()),
      deviceModels: Array.isArray(item.deviceModels) ? item.deviceModels.map(String) : [],
      boardIds: Array.isArray(item.boardIds) ? item.boardIds.map(String) : [],
    })).filter(item => item.name);
    const {functions:userFunctionLines,notes:limits}=separateFunctionNotes(lines(resolution.functionsText));
    // 用户填写内容是事实源。只有用户未提供功能时才采用AI建议，避免同义功能被追加成两份。
    const functions = userFunctionLines.length
      ? userFunctionLines.map((name, index) => {
        const normalizedName = name.replace(/^使用/, '').toLowerCase();
        const matched = aiFunctions.find(item => {
          const candidate = item.name.replace(/^使用/, '').toLowerCase();
          return candidate === normalizedName || candidate.includes(normalizedName) || normalizedName.includes(candidate);
        });
        return { id: `function-user-${index + 1}`, name, deviceModels: matched?.deviceModels || [], boardIds: matched?.boardIds || [] };
      })
      : separateFunctionNotes(aiFunctions).functions;
    if (!devices.length || !functions.length) throw new Error('AI未返回有效的器件或功能资料，请重新分析；原有分析结果已保留');
    const controller = controllerModel(sanitizeTechnicalText(String(result.controller || inferController(project.title, devices)).trim()));
    let boards = normalizeBoardProfiles(result.boards, materials, devices, functions, controller);
    devices = devicePlanGroups(devices, controller);
    const aiDevelopmentTools = Array.isArray(result.developmentTools)
      ? result.developmentTools
      : String(result.developmentTools || '').split(/[、，,;；\n]/);
    const requiredDevelopmentTools = unique(boards.flatMap(board => defaultDevelopmentTools(board.controller || controller, materials.codeFiles)));
    const developmentTools = requiredDevelopmentTools.length ? requiredDevelopmentTools : unique(aiDevelopmentTools);
    const mergedTools = mergeDevelopmentTools(materials.toolsText, developmentTools, materials.autoDevelopmentTools || []);
    materials.toolsText = mergedTools.text;
    materials.autoDevelopmentTools = mergedTools.automaticTools;
    const backgroundNotes = sanitizeTechnicalText(String(result.backgroundNotes || '').trim());
    if (materials.sourceDocumentText) materials.sourceBackgroundText = backgroundNotes;
    boards = normalizeBoardProfiles(boards, materials, devices, functions, controller);
    const previousMappings = new Map((project.paper.factSheet.mappings || []).filter(item => item.source === 'user' && item.pin && item.pin!=='待确认').map(item => {
      const previous = {...item,device:resolution.modelName(item.device)};
      const matched = mappedDevice(previous,devices);
      return [mappingKey({...previous,device:matched?.model || previous.device,channel:matched?.channel || previous.channel}), item];
    }));
    const schematicPinsByBoard = schematicPinLookup(materials,boards);
    const mappingIds = new Set();
    let mappings = filterSignalMappings(Array.isArray(result.mappings) ? result.mappings : [], devices).map((item, index) => {
      const matched = mappedDevice(item,devices);
      const device = String(matched?.model || item.device || item.deviceModel || '').trim();
      const requestedBoardId = String(item.boardId || '').trim();
      const boardId = boards.some(board => board.id === requestedBoardId) ? requestedBoardId : (matched?.boardId || (boards.length===1 ? boards[0]?.id : ''));
      const board = boards.find(record => record.id === boardId) || boards[0];
      const boardController = board?.controller || controller;
      const interfaceType = String(item.interfaceType || item.interface || 'GPIO').trim();
      const signal = String(item.signal || item.connection || 'CTRL').trim().toUpperCase();
      const suggested = String(item.pin || '').trim().toUpperCase();
      const alternatives = unique(Array.isArray(item.alternatives) ? item.alternatives.map(pin => String(pin).toUpperCase()) : []);
      // 多板项目按各板主控取脚；单板兼容原有 allPins(controller) 逻辑。
      const controllerPins = allPins(boardController).map(pin => String(pin).toUpperCase()); // allPins(controller)
      // AI或原理图明确给出的真实GPIO优先保留；能力表只用于排序建议，不能把真实连接替换掉。
      const proposed = !suggested || /待确认|待分配|未知|TBD|^[-?]+$/i.test(suggested) ? '待确认' : suggested;
      if (controllerPins.length && proposed!=='待确认' && !controllerPins.includes(proposed)) {
        alternatives.push(...compatiblePins(boardController,signal,interfaceType).filter(pin=>!alternatives.includes(pin)).slice(0,4));
      }
      const requestedId = String(item.id || 'mapping-'+(index+1));
      let id = requestedId;
      for (let suffix=2;mappingIds.has(id);suffix++) id=requestedId+'-'+suffix;
      mappingIds.add(id);
      const mapping = {
        id,
        device, boardId, channel: matched?.channel || String(item.channel || ''), interfaceType, signal, pin: proposed, alternatives,
        busGroup: String(item.busGroup || '').trim(), shareAllowed: Boolean(item.shareAllowed),
      };
      Object.assign(mapping, schematicPinsByBoard(mapping));
      const userMapping = previousMappings.get(mappingKey(mapping));
      if (userMapping) {
        delete mapping.evidenceIssue;
        return {...mapping,pin:userMapping.pin,source:'user'};
      }
      return mapping;
    }).filter(item => item.device && item.signal);
    if (!mappings.length && devices.length > 1 && !(Array.isArray(result.mappings) && result.mappings.length) && !materials.schematicText?.trim()) {
      mappings = boards.flatMap(board => fallbackMappings(board.controller || controller, devices.filter(device => !device.boardId || device.boardId === board.id)).map(mapping => ({ ...mapping, boardId: board.id })));
    }
    mappings = filterSignalMappings(mappings, devices);
    {
      const seen = new Set();
      mappings = mappings.filter(mapping => {
        const id = mappingKey(mapping) + '|' + mapping.pin;
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
    }
    const defaults = hardwareDefaults(controller, Array.isArray(result.powerNotes) ? result.powerNotes : [], Array.isArray(result.fixedFacts) ? result.fixedFacts : []);
    preservePaperDraft();
    project.factRevision = `facts-${Date.now()}`;
    project.paper.modelChanges = resolution.changes;
    project.paper.factSheet = applyPowerPolicy({
      controller,
      boards,
      devices,
      functions,
      mappings,
      powerNotes: defaults.powerNotes,
      fixedFacts: unique([...defaults.fixedFacts,...limits]),
      conflicts: unique([...resolution.uncertain, ...(Array.isArray(result.conflicts) ? result.conflicts : [])]),
      conflictsAcknowledged: false,
      analyzedAt: nowIso(),
      confirmedAt: '',
    }, materials);
    project.paper.outlineTemplate = Prompts.DEFAULT_OUTLINE_ID;
    project.paper.outlineCustomized = false;
    const hasPriorDraft = activeChapterRecords(project.paper).some(chapter => chapter?.content);
    if (!hasPriorDraft) project.paper.outline = [];
    project.paper.outlinePlanning = { status: hasPriorDraft ? 'stale' : 'idle', generatedAt: '', summary: '生成论文时将自动规划目录', lastError: '', source: '', inputRevision: '' };
    project.paper.outlineConfirmedAt = '';
    project.paper.artifacts = [];
    activeChapterRecords(project.paper).forEach(chapter => { if (chapter?.content) chapter.status = 'stale'; });
    if (hasPriorDraft) {
      project.paper.generation.status = 'stale';
      project.paper.generation.message = '已保存上一稿。按新引脚生成时将重新规划目录并更新正文。';
      project.paper.generation.lastError = '';
    }
    project.paper.step = 'pins';
    await persistProject({ immediate: true });
    paperStep = 'pins';
    renderPaper();
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
    toast('器件和引脚建议已整理，请核对红色项目', 'success');
    if (inlineStatus) { inlineStatus.textContent = `分析完成，已生成器件、引脚${developmentTools.length ? '并补充开发软件' : ''}`; inlineStatus.className = 'inline-task-status is-success'; }
  } catch (error) {
    toast(error.message || '器件与引脚分析失败', 'error');
    if (inlineStatus) { inlineStatus.textContent = `分析失败：${error.message || '请检查API后重试'}`; inlineStatus.className = 'inline-task-status is-error'; }
    renderPins();
  } finally {
    requestController = null;
    requestTask = '';
    if (submit) { submit.disabled = false; submit.removeAttribute('aria-busy'); submit.textContent = '下一步：分析器件'; }
    if (reanalyze) reanalyze.disabled = false;
  }
}

function pinChoices(mapping) {
  const board = (project.paper.factSheet.boards || []).find(item => item.id === mapping.boardId);
  const compatible = compatiblePins(board?.controller || project.paper.factSheet.controller, mapping.signal, mapping.interfaceType);
  return unique(['待确认', ...compatible, ...(mapping.alternatives || []), mapping.pin]);
}

function combinedPinIssues() {
  return project?.paper?.factSheet ? pinIssues(project.paper.factSheet) : [];
}

function renderPins() {
  if (!project) return;
  const facts = project.paper.factSheet;
  const mappings = filterSignalMappings(facts.mappings || [], facts.devices || []);
  const issues = combinedPinIssues();
  const issuesById = new Map();
  issues.forEach(issue => { if (!issuesById.has(issue.id)) issuesById.set(issue.id, []); issuesById.get(issue.id).push(issue); });
  $('pin-status').textContent = !facts.analyzedAt ? '等待分析' : issues.length ? `${issues.length}项提醒` : facts.confirmedAt ? '已确认' : '等待确认';
  $('pin-status').className = `status-badge ${issues.length ? 'is-danger' : facts.confirmedAt ? 'is-success' : ''}`;
  const changeBox = $('model-changes');
  const updates = facts.analyzedAt && Array.isArray(project.paper.modelChanges) ? project.paper.modelChanges : [];
  changeBox.hidden = !updates.length;
  changeBox.textContent = updates.length ? '已按原理图更新型号　' + updates.map(item=>item.from+' → '+item.to).join('、') + '。原方案保留，请核对接线。' : '';
  $('hardware-fact-strip').innerHTML = `<div class="fact-cell"><span>主控</span><strong>${escapeHtml(facts.controller || '等待分析')}</strong></div><div class="fact-cell"><span>信号外设</span><strong>${signalMappedDevices(facts.devices || [], mappings).length}项</strong></div><div class="fact-cell"><span>功能</span><strong>${facts.functions?.length || 0}项</strong></div>`;
  const boardSummary = $('board-summary');
  const boards = facts.boards || [];
  boardSummary.innerHTML = boards.length > 1 ? boards.map(board => `<div class="board-summary-card"><strong>${escapeHtml(board.name)} · ${escapeHtml(board.role)}</strong><small>主控：${escapeHtml(board.controller || '待确认')}；原理图：${escapeHtml(board.schematicFilenames.join('、') || '待确认')}；程序：${escapeHtml(board.programPaths.join('、') || '待确认')}${board.communication.length ? `；板间/对外通信：${escapeHtml(board.communication.join('、'))}` : ''}</small></div>`).join('') : '';
  const conflictBox = $('pin-conflict-summary');
  const messages = facts.analyzedAt ? paperMaterialPreflight(project).warnings.map(item => item.message) : [];
  conflictBox.hidden = !messages.length;
  conflictBox.innerHTML = messages.length ? `<strong>以下提醒不影响生成，存疑的引脚会略去脚号</strong><ul>${messages.map(message => `<li>${escapeHtml(message)}</li>`).join('')}</ul>` : '';
  $('default-power-note').hidden = !facts.powerInputDefaulted;
  $('pin-mapping-body').innerHTML = mappings.length ? mappings.map(mapping => {
    const rowIssues = issuesById.get(mapping.id) || [];
    const board = boards.find(item => item.id === mapping.boardId);
    const deviceName = mapping.device+(mapping.channel ? '（'+mapping.channel+'）' : '');
    const deviceLabel = board && boards.length > 1
      ? `<strong>${escapeHtml(deviceName)}</strong><small class="pin-board-label">${escapeHtml(board.name)} · ${escapeHtml(board.role)}</small>`
      : `<strong>${escapeHtml(deviceName)}</strong>`;
    const options = pinChoices(mapping).map(pin => `<option value="${escapeHtml(pin)}" ${pin === mapping.pin ? 'selected' : ''}>${escapeHtml(pin)}</option>`).join('');
    return `<tr data-mapping-id="${escapeHtml(mapping.id)}" class="${rowIssues.length ? 'has-issue' : ''}"><td>${deviceLabel}</td><td>${escapeHtml(mapping.interfaceType)}</td><td>${escapeHtml(mapping.signal)}</td><td><select data-mapping-pin aria-label="${escapeHtml(mapping.device)} ${escapeHtml(mapping.signal)} 引脚">${options}</select></td><td class="pin-status-cell"><span class="mapping-state ${rowIssues.length ? 'is-error' : ''}" title="${escapeHtml(rowIssues.map(issue => issue.message).join('；'))}">${rowIssues.length ? '待核对' : mapping.source === 'user' ? '用户确认' : mapping.source === 'schematic' ? '原理图识别' : 'AI建议'}</span></td><td><button class="mapping-delete" type="button" data-delete-mapping aria-label="删除${escapeHtml(mapping.device)} ${escapeHtml(mapping.signal)}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/></svg></button></td></tr>`;
  }).join('') : `<tr><td colspan="6">${facts.analyzedAt ? '未识别到主控信号连接；仅供电电路不需分配GPIO。有外设时请补充资料或添加连接。' : '尚未生成引脚建议，请返回资料页进行分析。'}</td></tr>`;
  $('hardware-notes').innerHTML = [...(facts.powerNotes || []), ...(facts.fixedFacts || [])].length
    ? `<ul>${[...(facts.powerNotes || []), ...(facts.fixedFacts || [])].map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
    : '<p>分析后会显示供电、共地和固定通信说明。</p>';
}

function markMappingEdited() {
  if (project.paper.factSheet.confirmedAt || project.paper.outlineConfirmedAt) bumpFactRevision('引脚分配已修改');
  project.paper.factSheet.confirmedAt = '';
}

function updateMappingPin(select) {
  const blocked = projectWorkBlocked();
  if (blocked) { renderPins(); return toast(blocked, 'info'); }
  const row = select.closest('[data-mapping-id]');
  const mapping = project.paper.factSheet.mappings.find(item => item.id === row?.dataset.mappingId);
  if (!mapping) return;
  markMappingEdited();
  mapping.pin = select.value;
  mapping.source = 'user';
  delete mapping.evidenceIssue;
  persistProject();
  renderPins();
}

function deleteMapping(button) {
  const blocked = projectWorkBlocked();
  if (blocked) return toast(blocked, 'info');
  const id = button.closest('[data-mapping-id]')?.dataset.mappingId;
  if (!id) return;
  markMappingEdited();
  project.paper.factSheet.mappings = project.paper.factSheet.mappings.filter(item => item.id !== id);
  persistProject();
  renderPins();
}

function openMappingDialog() {
  const blocked = projectWorkBlocked();
  if (blocked) return toast(blocked, 'info');
  $('mapping-device').value = '';
  const boardSelect = $('mapping-board');
  const boards = project?.paper?.factSheet?.boards || [];
  boardSelect.innerHTML = (boards.length ? boards : [{ id: '', name: '主板', role: '' }]).map((board, index) => `<option value="${escapeHtml(board.id || '')}">${escapeHtml(board.name || `板卡${index + 1}`)}${board.role ? ` · ${escapeHtml(board.role)}` : ''}</option>`).join('');
  boardSelect.value = boards[0]?.id || '';
  $('mapping-interface').value = 'GPIO';
  $('mapping-signal').value = '';
  $('mapping-dialog').showModal();
}

function addMapping(event) {
  event.preventDefault();
  const blocked = projectWorkBlocked();
  if (blocked) return toast(blocked, 'info');
  const device = $('mapping-device').value.trim();
  const interfaceType = $('mapping-interface').value;
  const signal = $('mapping-signal').value.trim().toUpperCase();
  const boardId = $('mapping-board').value || project.paper.factSheet.boards?.[0]?.id || '';
  if (!device || !signal) return;
  if (!filterSignalMappings([{ device, signal, interfaceType, boardId }], project.paper.factSheet.devices).length) return toast('此项属于供电或辅助电路，不需要分配主控信号引脚', 'info');
  const facts = project.paper.factSheet;
  const matched = mappedDevice({device, signal, boardId},facts.devices);
  const next = {id:makeId('mapping'), boardId, device:matched?.model || device, channel:matched?.channel || '', interfaceType, signal,
    pin:'待确认', alternatives:[], busGroup:'', shareAllowed:false, source:'user'};
  // A newly entered signal is not evidence that the first GPIO is wired.
  const index=facts.mappings.findIndex(row=>mappingKey(row)===mappingKey(next));
  if (index>=0) {
    $('mapping-dialog').close();
    $('pin-mapping-body').querySelectorAll('[data-mapping-pin]')[index]?.focus();
    return toast('已有该信号，可在对应行调整引脚', 'info');
  }
  markMappingEdited();
  facts.mappings.push(next);
  if (!matched) facts.devices.push({ id: makeId('device'), model: device, role: '外设', boardId, interfaceType });
  $('mapping-dialog').close();
  persistProject();
  renderPins();
  $('pin-mapping-body').querySelector('[data-mapping-id]:last-child [data-mapping-pin]')?.focus();
}


function artifactPlanKey(item) {
  const title = String(item.title || '').replace(/[\s，,。；;、：:（）()“”'"·.]/g, '').toLowerCase();
  const scope = (item.sourceFactIds || []).map(id=>project.paper.factSheet?.devices?.find(d=>d.id===id))
    .filter(Boolean).map(d=>[d.boardId,d.channel].filter(Boolean).join('/')).filter(Boolean).sort().join(',');
  return scope+'|'+`${item.chapterId}|${item.type}|${title}`;
}

function mergeRequiredArtifacts(outline, planned = []) {
  const facts = Prompts.factsForWriting(project.paper.factSheet);
  const devices = devicePlanGroups(facts.devices || [], facts.controller);
  const baseline = Prompts.buildArtifactPlan({ outline, devices, functions: facts.functions, mappings: facts.mappings || [], fixedFacts:facts.fixedFacts || [], materials:project.paper.materials, writingBrief:project.paper.writingBrief?.content, targetBodyChars: desiredBodyChars(), referenceText: effectiveReferenceText(project.paper.materials) });
  const merged = [];
  [...planned, ...baseline].forEach(item => {
    if (item.type === 'hardware-block') return;
    if (item.type === 'pin-table' && (item.sourceFactIds || []).length > 1
      && !devices.some(device => (item.sourceFactIds || []).every(id => device.sourceFactIds.includes(id)))) return;
    const sourceIds = unique(item.sourceFactIds || []);
    const existing = merged.find(existing => {
      if (artifactPlanKey(existing) === artifactPlanKey(item)) return true;
      if (existing.type !== item.type || existing.chapterId !== item.chapterId || !sourceIds.length) return false;
      // A large peripheral may need several individually numbered pin tables.
      if(item.type==='pin-table' && /（第\d+组）/.test(item.title+existing.title))return false;
      return sourceIds.some(id => (existing.sourceFactIds || []).includes(id));
    });
    if (!existing) merged.push({ ...item, sourceFactIds: sourceIds });
    else {
      if (String(item.instruction || '').length > String(existing.instruction || '').length) existing.instruction = item.instruction;
      if (!existing.reason && item.reason) existing.reason = item.reason;
      if (item.branchGuide) existing.branchGuide = item.branchGuide;
      if (!existing.sectionId && item.sectionId) existing.sectionId = item.sectionId;
      existing.sourceFactIds = unique([...(existing.sourceFactIds || []), ...sourceIds]);
    }
  });
  const figureCounts = new Map();
  const tableCounts = new Map();
  const formulaCounts = new Map();
  return merged.map(item => {
    const output = { ...item };
    if (FIGURE_ARTIFACT_TYPES.has(item.type)) {
      const number = (figureCounts.get(item.chapterId) || 0) + 1;
      figureCounts.set(item.chapterId, number);
      output.figureNumber = `${item.chapterId}-${number}`;
    } else if (TABLE_ARTIFACT_TYPES.has(item.type)) {
      const number = (tableCounts.get(item.chapterId) || 0) + 1;
      tableCounts.set(item.chapterId, number);
      output.tableNumber = `${item.chapterId}-${number}`;
    } else if (item.type === 'formula') {
      const number = (formulaCounts.get(item.chapterId) || 0) + 1;
      formulaCounts.set(item.chapterId, number);
      output.formulaNumber = `${item.chapterId}-${number}`;
    }
    return output;
  });
}

// The model can suggest content placement, never replace the six-chapter plan.
function normalizeOutlinePlanResult(result, chapters, referenceText) {
  const reference=parseReferenceOutline(referenceText);
  if(reference.complete) return Prompts.normalizeSuppliedPlan(result,chapters,reference);
  const valid=new Set(chapters.flatMap(c=>c.sections.map(s=>s.split(' ')[0])));
  const suggestions=Array.isArray(result?.referenceUsage)?result.referenceUsage:[];
  const referenceUsage=reference.units.map(unit=>{
    const suggestion=suggestions.find(item=>item?.referenceId===unit.id);
    const sections=Array.isArray(suggestion?.sections) ? unique(suggestion.sections.map(String).filter(n=>valid.has(n))) : [];
    const accepted=sections.length && suggestion.action!=='not-applicable' && typeof suggestion.reason==='string' && suggestion.reason.trim();
    return {fixedOutline:true,referenceId:unit.id,action:accepted?'adapted':'not-applicable',
      sections:accepted?sections:[],reason:accepted?suggestion.reason.trim().slice(0,300):'没有可靠对应的小节，保留课题原有安排'};
  });
  return {chapters,referenceUsage};
}

function outlinePlanIssues(plan, referenceText = effectiveReferenceText(project?.paper?.materials)) {
  const context={facts:project?.paper?.factSheet,materials:project?.paper?.materials};
  const reference=parseReferenceOutline(referenceText);
  if(reference.complete) return Prompts.suppliedPlanIssues(plan.chapters,reference);
  return unique([...Prompts.fixedOutlineIssues(plan.chapters),...validateOutlineStructure(plan,'',context),
    ...Prompts.deviceSelectionPlacementIssues({outline:plan.chapters,facts:context.facts,targetBodyChars:desiredBodyChars(),referenceText})]);
}

function generationArtifactPlanIssues(artifacts = [], outline = project.paper.outline || []) {
  const errors = [];
  const hasType = (type, role) => artifacts.some(item => item.type === type && hasChapterRole(outline.find(chapter => chapter.id === item.chapterId), role));
  if (!hasType('system-framework', 'overall')) errors.push('总体方案内容缺少框架图');
  if (artifacts.some(item => item.type === 'hardware-block')) errors.push('不能另建重复的硬件总体框架图');
  if (!hasType('circuit', 'hardware')) errors.push('硬件设计缺少器件电路图');
  if (!hasType('software-architecture', 'software') || !hasType('flowchart', 'software')) errors.push('软件设计缺少结构图或流程图');
  if (!hasType('test-table', 'test') || !hasType('result-image', 'test')) errors.push('测试内容缺少功能验证表或功能展示图');
  const functionalFlowcharts = artifacts.filter(item => item.type === 'flowchart' && (item.sourceFactIds || []).length);
  const resultImages = artifacts.filter(item => item.type === 'result-image');
  const testTables = artifacts.filter(item => item.type === 'test-table');
  if (artifacts.some(item => item.type === 'formula' && !Prompts.canHostFormula(outline.find(chapter => chapter.id === item.chapterId)))) errors.push('公式应放在对应的计算、建模或程序逻辑章节');
  const plannedDevices = devicePlanGroups(project.paper.factSheet.devices || [], project.paper.factSheet.controller);
  plannedDevices.forEach(device => {
    if (!artifacts.some(item => item.type === 'circuit' && (item.sourceFactIds || []).includes(device.id))) errors.push(`${device.model}缺少电路图计划`);
  });
  const selection = Prompts.planDeviceSelection({ ...project.paper.factSheet, targetBodyChars: desiredBodyChars(), referenceText: effectiveReferenceText(project.paper.materials) });
  selection.devices.forEach(device => {
    for (const type of ['comparison-table','device-image']) if (!artifacts.some(item => item.type === type && item.chapterId === selectionChapter(outline)?.id && (item.sourceFactIds || []).includes(device.id))) errors.push(`${device.model}缺少关键器件选型图表计划`);
  });
  const mappedDeviceNames = unique(Prompts.factsForWriting(project.paper.factSheet).mappings.map(mapping => mapping.device));
  mappedDeviceNames.forEach(deviceName => {
    const device = plannedDevices.find(item => matchesDevice(deviceName, item));
    if (device && !artifacts.some(item => item.type === 'pin-table' && (item.sourceFactIds || []).includes(device.id))) errors.push(`${device.model}缺少就近放置的独立引脚表`);
  });
  (Prompts.factsForWriting(project.paper.factSheet).functions || []).forEach((func, index) => {
    const id = func?.id || `function-${index + 1}`;
    const name = typeof func === 'string' ? func : func.name || func.source || func.description;
    const flowCoverage = functionalFlowcharts.filter(item => (item.sourceFactIds || []).includes(id)).length;
    const imageCoverage = resultImages.filter(item => (item.sourceFactIds || []).includes(id)).length;
    const testCoverage = testTables.filter(item => (item.sourceFactIds || []).includes(id)).length;
    if (flowCoverage !== 1) errors.push(`功能“${name}”应恰好归入一条独立程序逻辑链，当前为${flowCoverage}条`);
    if (imageCoverage !== 1) errors.push(`功能“${name}”应恰好归入一个可观察展示场景，当前为${imageCoverage}个`);
    if (testCoverage !== 1) errors.push(`功能“${name}”应恰好归入一张功能验证表，当前为${testCoverage}张`);
  });
  artifacts.filter(item => item.required).forEach(item => {
    if (String(item.instruction || '').length < 12) errors.push(`${item.title}的生成要求缺失`);
  });
  return unique(errors);
}

function prepareGenerationArtifacts() {
  const artifacts = mergeRequiredArtifacts(project.paper.outline || [], []);
  const errors = generationArtifactPlanIssues(artifacts);
  project.paper.artifacts = artifacts;
  return errors;
}

function preflightPaperGeneration() {
  const result = paperMaterialPreflight(project);
  if (!result.issues.length) {
    // Validate all deterministic dependencies before spending credits on project
    // understanding or outline planning. Optional attachments are not blockers.
    const outline = Prompts.buildProjectOutline({ title: project.title, structureId:Prompts.structureFor(project.paper,project.title).id, materials:project.paper.materials, controller:project.paper.factSheet.controller, fixedFacts:project.paper.factSheet.fixedFacts, devices: project.paper.factSheet.devices,
      functions: project.paper.factSheet.functions, targetBodyChars: desiredBodyChars() });
    const artifacts = mergeRequiredArtifacts(outline, []);
    result.warnings.push(...generationArtifactPlanIssues(artifacts, outline).map(message => ({ step: 'generate', message })));
    result.artifactCount = artifacts.length;
  }
  project.paper.preflight = { ...result, checkedAt: nowIso(), inputRevision: project.factRevision,
    status: result.issues.length ? 'needs-confirmation' : 'ready' };
  return result;
}

function synchronizeAllArtifactPresentation() {
  const chapters = project.paper.chapters || {};
  const photos = placedPhotos(activeChapterRecords(project.paper),project.paper.artifacts || []);
  (project.paper.outline || []).forEach(chapter => {
    const saved = chapters[chapter.id];
    if (!saved?.content) return;
    const artifacts = (project.paper.artifacts || []).filter(item => String(item.chapterId) === String(chapter.id));
    const aligned=Prompts.alignVerificationText(project.paper,chapter,saved.content);
    const prose=Prompts.prepareManuscriptProse(aligned);
    const withCaptions=synchronizeArtifactPresentation(prose, artifacts, photos.filter(a => String(a.chapterId) !== String(chapter.id)));
    saved.content = synchronizePaperOrganization(normalizeOtherChapterReferences(withCaptions,chapter.id,project.paper.artifacts),chapter,project.paper.outline);
  });
}

function desiredBodyChars() {
  return Math.round(Math.max(3000, Number(project?.paper?.materials?.targetBodyChars) || DEFAULT_BODY_CHARS));
}

async function planOutlineForPaper(signal, { force = false } = {}) {
  const facts = Prompts.factsForWriting(project.paper.factSheet);
  const targetBodyChars = desiredBodyChars();
  const existing = project.paper.outlinePlanning || {};
  const style = Prompts.structureFor(project.paper,project.title);
  const context = { title: project.title, facts, materials: project.paper.materials, modelChanges: project.paper.modelChanges, targetBodyChars };
  context.structureId=style.id;
  context.structureFocus=style.guide;
  const config = paperApiConfig();
  const stamp = inputStamp({ version: OUTLINE_POLICY_VERSION, context, model: config.reasoningModel || config.chatModel, provider: config.provider });
  if (!force && existing.status === 'ready' && existing.inputStamp === stamp && !outlinePlanIssues({ chapters: project.paper.outline, referenceUsage: existing.referenceUsage }).length) return;

  const generation = project.paper.generation;
  generation.phase = 'planning';
  generation.percent = 4;
  generation.activeRequestLabel = '规划论文结构';
  const referenceText=effectiveReferenceText(context.materials);
  const reference=parseReferenceOutline(referenceText);
  const supplied=Prompts.suppliedChapters(reference);
  generation.message = supplied.length ? '正在保留指定的'+supplied.length+'章目录，按每章要求补齐小节' : referenceText ? '正在将零散参考内容匹配到默认六章' : `正在根据${targetBodyChars.toLocaleString('zh-CN')}字目标和项目重点规划目录`;
  project.paper.outlinePlanning = { status: 'planning', generatedAt: '', summary: generation.message, lastError: '', source: 'ai', inputRevision: '' };
  project.paper.outlineConfirmedAt = '';
  await saveGenerationCheckpoint();

  const chapters=Prompts.buildProjectOutline({title:project.title,...facts,materials:context.materials,targetBodyChars,structureId:style.id});
  let source='local-default',result=null;
  const needsSections=chapters.some(c=>c.supplied && !c.sectionsSupplied);
  if(referenceText && (!reference.complete || needsSections)) {
    try {
      const raw=await callAi(paperWritingMessages(Prompts.buildOutlinePlanMessages(context)),{
        reasoning:true,jsonMode:true,signal,
        maxTokens:reference.complete ? Math.min(14000,4000+chapters.length*650) : Math.min(14000,3000+reference.units.length*110),
        task:reference.complete?'outline-sections':'outline-mapping',
        requestLabel:reference.complete?'按指定章节补充小节':'匹配参考目录内容',
      });
      result=parseJsonResponse(raw);
      source='ai-reference';
    } catch(error) {
      if(signal.aborted || error?.name==='AbortError') throw error;
      source='local-fallback';
    }
  }
  if(signal.aborted) throw signal.reason || new DOMException('已暂停','AbortError');
  const plan=normalizeOutlinePlanResult(result,chapters,referenceText);
  if(reference.complete) {
    source=!needsSections?'supplied':plan.suggested?'supplied-ai':'supplied-local';
    plan.summary='按指定的'+chapters.length+'章目录写作，已保留一级标题、已有小节和对应要求。'+
      (!needsSections?'':plan.suggested?'已结合课题补充缺少的小节。':'已按各章主题在本地补充小节。');
  } else {
    if(referenceText && !plan.referenceUsage.some(item=>item.sections.length)) source='local-fallback';
    plan.summary=style.focus+(source==='local-fallback'?' 参考目录未能可靠匹配，已采用课题六章目录。':'');
  }
  const issues=outlinePlanIssues(plan);
  if(issues.length) {
    project.paper.outlinePlanning={...existing,status:'failed',lastError:issues.join('；')};
    throw new Error(issues.join('；'));
  }
  const changed=applyPlannedOutline(project.paper, plan.chapters, nowIso());
  if(changed) generation.completedChapterIds=[];
  project.paper.artifacts = [];
  project.paper.outlineCustomized = false;
  project.paper.outlinePlanning = { status: 'ready', structureName:reference.complete?'指定目录 · '+chapters.length+'章':style.name, generatedAt: nowIso(), summary: plan.summary || '已按当前项目完成目录规划', referenceUsage: plan.referenceUsage, lastError: '', source, inputRevision: project.factRevision, inputStamp: stamp, policyVersion: OUTLINE_POLICY_VERSION };
  project.paper.outlineConfirmedAt = nowIso();
  generation.message = '论文目录已规划并核对参考采纳情况，正在匹配对应小节的图表和公式';
  await saveGenerationCheckpoint();
}

async function confirmPins() {
  const facts = project.paper.factSheet;
  const preflight = preflightPaperGeneration();
  if (preflight.issues.length) return toast(preflight.issues[0].message, 'error');
  // Revisiting the pin step without editing it must preserve the writing plan.
  // Actual pin edits already invalidate confirmation in markMappingEdited().
  if (!facts.confirmedAt) {
    facts.confirmedAt = nowIso();
    project.paper.outlineConfirmedAt = '';
    project.paper.outlinePlanning = { status: 'stale', generatedAt: '', summary: '将在生成论文时按目标字数、器件和功能自动规划结构', lastError: '', source: '', inputRevision: '' };
  }
  setPaperStep('layout', { scroll: true });
  await persistProject({ immediate: true });
}

const REFERENCE_DOMAIN_TERMS = Object.freeze([
  '环境','温度','湿度','浇花','宠物','喂食','门锁','停车','车位','照明','晾衣','超声波','盲人','垃圾','风扇','水泵','鱼缸','水质','养殖','水产','农业','灌溉','温室','家居','门禁','安防','消防','火灾','烟雾','燃气','老人','健康','医疗','心率','血氧','体温','跌倒','可穿戴',
  '机器人','小车','循迹','避障','导航','无人机','视觉','图像','识别','边缘计算','人工智能','物联网','云平台','无线','通信','LoRa','NB-IoT','WiFi','蓝牙','ZigBee',
  '传感器','检测','监测','温湿度','光照','压力','液位','水位','浊度','pH','报警','电机','舵机','继电器','控制','电力','电网','储能','逆变','故障诊断','预测维护','FPGA','信号处理','嵌入式','单片机','STM32','ESP32',
]);

const REFERENCE_DIRECTION_RULES = Object.freeze([
  { query: /鱼缸|水质|养殖|水产|温室|灌溉|农业|环境监测|大棚|浇花/, direction: /农业与环境|养殖/ },
  { query: /家居|门禁|照明|窗帘|家庭|喂食|宠物|晾衣/, direction: /智能家居|物联网/ },
  { query: /老人|健康|医疗|心率|血氧|体温|跌倒|可穿戴/, direction: /健康监测|可穿戴|辅助设备/ },
  { query: /机器人|小车|循迹|避障|导航|机械臂|车位|停车|车库/, direction: /移动设备与智能交通/ },
  { query: /视觉|图像|识别|摄像|边缘计算|人工智能/, direction: /边缘AI|机器视觉/ },
  { query: /消防|火灾|烟雾|燃气|工业监测|能源控制/, direction: /安全监测与预警/ },
  { query: /电网|电力|储能|逆变|变换器|充电/, direction: /电力电子|智能电网/ },
  { query: /LoRa|NB-IoT|蓝牙|ZigBee|无线|通信|传感网络/i, direction: /通信与物联网/ },
  { query: /安全|加密|认证|入侵/, direction: /物联网安全/ },
  { query: /FPGA|信号处理|滤波|频谱/, direction: /信号处理|FPGA/ },
  { query: /故障|预测维护|工业物联网|设备状态/, direction: /工业物联网|预测维护/ },
  { query: /传感|检测|监测|测量|采集/, direction: /传感与控制/ },
  { query: /单片机|STM32|ESP32|嵌入式|物联网/i, direction: /嵌入式|物联网系统/ },
]);

function referenceProjectQuery() {
  const materials = project?.paper?.materials || {};
  return [project?.title, materials.devicesText, materials.functionsText, materials.sourceNotes].filter(Boolean).join(' ');
}

function normalizeReferenceText(value) {
  return String(value || '').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
}

function referenceScore(record, query) {
  const source = `${record.direction} ${record.title} ${record.topics} ${record.evidence||""} ${record.source} ${record.authors}`;
  const normalizedQuery = normalizeReferenceText(query);
  const normalizedSource = normalizeReferenceText(source);
  const titleKey = normalizeReferenceText(record.title);
  // 对场景和连续专业词组优先匹配，减少通用主控型号对结果的干扰。
  const topic = String(query).slice(0,400).split(/基于|单片机|智能|设计|实现|系统|技术|装置|研究|应用|控制器|[的与及和]|[^\u3400-\u9fff]/).filter(v=>v.length>=2);
  const phrases=new Set();
  for(const word of topic) for(let n=2;n<=Math.min(5,word.length);n++){
    for(let j=0;j<=word.length-n;j++) phrases.add(word.slice(j,j+n));
  }
  let score = 0;
  if(record.language==='外文'){
    const matches=[
      [/温湿度|温度|湿度|DHT|温室|大棚|环境监测/i,/温度|湿度|室内环境/],
      [/电机|窗帘|转速|风扇|驱动|舵机|调速|步进/,/电机|转速|执行器|PID|张力控制|电动/],
      [/网络|物联网|通信|远程|Wi-?Fi|MQTT|蓝牙|云平台|ESP|LoRa/i,/联网|无线通信|远程控制|远程监测|集中控制/],
      [/按键|继电器|开关|限位|自动控制|自动化|联动|控制系统/,/集中控制|智能控制系统|PID控制|电动执行器/],
      [/机器人|循迹|小车|导航|避障/,/机器人|路径规划|定位|自动化搬运/],
      [/识别|视觉|摄像头|图像|OpenMV/i,/识别|目标|跟踪|检测算法|视觉/],
      [/心率|血氧|呼吸|睡眠|穿戴|健康|跌倒/,/健康|穿戴|呼吸|运动想象|疲劳|睡眠/],
      [/安全|烟雾|消防|气体|燃气|报警|火灾/,/故障|火灾|气体|异物|溺水/],
      [/电压|充电|功耗|供电|电池|光伏|能源/,/电力|光伏|供能|能量|微电网/],
      [/水质|水位|土壤|浇水|灌溉|农业/,/传感器|室内环境|农作物|湿度/],
      [/传感器|采集|监测|测量/,/传感器|信号测量|监测系统/]
    ];
    const affinity=matches.filter(([q,t])=>q.test(query)&&t.test(record.topics)).length;
    const exact=topic.some(term=>term.length>=2 && !/^(控制|自动|检测|设计|传感|功能)$/.test(term) && record.topics.includes(term));
    const english=String(query).match(/[A-Za-z]{3,}/g)||[];
    if(!affinity&&!exact&&!english.some(w=>record.title.toLowerCase().includes(w.toLowerCase())))return -1;
    score+=affinity*42+(exact?36:0);
  }
  const common=/^(控制|检测|显示|监测|测量|传感|采集|自动|模块|数据|状态|功能|报警|软件|电路|硬件)$/;
  for(const term of phrases){
    if (common.test(term)) continue;
    if(titleKey.includes(term))score+=term.length===2?20:term.length*12;
    else if(normalizedSource.includes(term))score+=term.length*3;
  }
  REFERENCE_DOMAIN_TERMS.forEach(term => {
    const key = term.toLowerCase();
    if (normalizedQuery.includes(normalizeReferenceText(key)) && normalizedSource.includes(normalizeReferenceText(key))) score += key.length >= 4 ? 16 : 11;
  });
  REFERENCE_DIRECTION_RULES.forEach(rule => {
    if (rule.query.test(query) && rule.direction.test(record.direction)) score += 38;
  });
  const latinTokens = unique(String(query).match(/[A-Za-z][A-Za-z0-9-]{2,}/g) || []);
  latinTokens.forEach(token => { if (source.toLowerCase().includes(token.toLowerCase())) score += 10; });
  if (/期刊/.test(record.type)) score += 8;
  else if (/学位论文/.test(record.type)) score += 5;
  else if (/会议论文/.test(record.type)) score += 3;
  score += Math.max(0, Math.min(5, Number(record.year) - 2021));
  score += Math.min(5, Math.log2(Number(record.citationCount || 0) + 1));
  return score;
}

function referenceLanguageTargets(count) {
  const total = clampReferenceCount(count);
  const chinese = total-Math.min(REFERENCE_LIBRARY_META.foreignCount,Math.round(total*.3));
  return { total, chinese, foreign: total - chinese };
}

function rankedReferenceCandidates(query = referenceProjectQuery(), limit = 100) {
  const ranked = REFERENCE_LIBRARY.filter(referencePublicationReady).map(record => ({ record, score: referenceScore(record, query) }))
    .sort((left, right) => right.score - left.score || Number(right.record.year) - Number(left.record.year) || Number(right.record.citationCount) - Number(left.record.citationCount));
  const chinese = ranked.filter(item => item.record.language === '中文').slice(0, limit-Math.min(REFERENCE_LIBRARY_META.foreignCount,Math.round(limit*.3)));
  const foreign = ranked.filter(item => item.record.language === '外文' && item.score>=0).slice(0, limit - chinese.length);
  return [...chinese, ...foreign].sort((left, right) => right.score - left.score).map(item => item.record);
}

function fallbackReferenceSelection(candidates, count = 15) {
  const target = referenceLanguageTargets(count);
  const chinese = candidates.filter(item => item.language === '中文').slice(0, target.chinese);
  const foreign = candidates.filter(item => item.language === '外文').slice(0, target.foreign);
  const selected = [...chinese, ...foreign];
  candidates.forEach(item => { if (selected.length < target.total && !selected.some(existing => existing.id === item.id)) selected.push(item); });
  return selected.slice(0, target.total);
}

function balanceReferenceSelection(selected, candidates, count) {
  const target = referenceLanguageTargets(count);
  const balanced = [
    ...selected.filter(item => item.language === '中文').slice(0, target.chinese),
    ...selected.filter(item => item.language === '外文').slice(0, target.foreign),
  ];
  const addFrom = (language, maximum) => {
    const current = () => balanced.filter(item => item.language === language).length;
    candidates.filter(item => item.language === language).forEach(item => {
      if (current() < maximum && !balanced.some(existing => existing.id === item.id)) balanced.push(item);
    });
  };
  addFrom('中文', target.chinese);
  addFrom('外文', target.foreign);
  candidates.forEach(item => { if (balanced.length < target.total && !balanced.some(existing => existing.id === item.id)) balanced.push(item); });
  return balanced.slice(0, target.total);
}

function recommendedReferenceRecords() {
  const ids = project?.paper?.materials?.referenceRecommendationIds || [];
  const byId = new Map(REFERENCE_LIBRARY.map(item => [item.id, item]));
  return ids.map(id => byId.get(id)).filter(Boolean);
}

function referencesByIds(ids = []) {
  const byId = new Map(REFERENCE_LIBRARY.map(item => [item.id, item]));
  return ids.map(id => byId.get(id)).filter(Boolean);
}

function updateReferenceSelectedCount() {
  const checked = qsa('#reference-result-list input[type="checkbox"]:checked').length;
  const total = qsa('#reference-result-list input[type="checkbox"]').length;
  const target = $('reference-selected-count');
  if (target) target.textContent = total ? `已选 ${checked}/${total}` : '';
  const apply = $('btn-apply-reference-recommendations');
  if (apply) apply.disabled = !checked;
}

function cnkiSource(record) {
  return '<span class="source-note">'+(record.evidence?'摘要关键词　'+escapeHtml(record.evidence)+'　':'')+(record.excerpt?'摘要节选　'+escapeHtml(record.excerpt)+'　':'')+'<a target="_blank" rel="noopener noreferrer" href="'+escapeHtml(record.url)+'">知网原条目 ↗</a></span>';
}

function authorNameReminder(records) {
  const flagged = [];
  records.forEach((record, i) => {
    const parsed = record.authors ? record : Rules.parseReferences(record.formatted || '')[0];
    const names = parsed?.authors;
    if (names && /[a-z]/i.test(String(names)) && !/[\u3400-\u9fff]/.test(String(names)) && !fullAuthorNames(names,{allowMononym:true})) flagged.push(i+1);
  });
  return flagged.length ? '第 ' + flagged.join('、') + ' 条作者姓名可能不完整，请对照知网补全。' : '';
}

function referenceTypeReminder(records) {
  const count = records.filter(item => item.documentType === 'Z').length;
  return count ? '有 ' + count + ' 篇类型未识别，已标为 [Z]，请核对。' : '';
}

function standaloneImportPreview() {
  const records=readCnkiPaste($('standalone-paste').value);
  const withSummary=records.filter(item=>item.abstract).length;
  const now=new Date().getFullYear();
  const old=records.filter(item=>{
    const year=Number(Rules.parseReferences(item.formatted)[0]?.year);
    return !year||year<now-4||year>now;
  }).length;
  $('standalone-paste-info').textContent = records.length
    ? '识别 '+records.length+' 篇，含摘要 '+withSummary+' 篇。'+(old?'有 '+old+' 篇年份缺失或不在近五年内，请核对。':'')+authorNameReminder(records)
    : '可先整理复制，原文献库不受影响。';
  $('standalone-paste-info').textContent += referenceTypeReminder(records);
  $('cnki-copy-pairs').disabled=!records.length;
  $('cnki-send-pairs').disabled=!records.length||!project;
  $('cnki-send-pairs').title=project ? '加入 '+project.name : '请先建立或打开论文项目';
  return records;
}

function mergeCnkiPaste(){
  if (!project || projectWorkBlocked()) return;
  const el=$('cnki-paste-text'), records=readCnkiPaste(el.value);
  const status=$('cnki-import-state');
  if (!records.length) {status.textContent='请检查题录中是否有作者、题名、文献类型和年份。';return;}
  capturePaperMaterials();
  const m=project.paper.materials;
  const byKey=m.abstractByCitation??={};
  const prior=new Map(referenceTextEntries(m.referencesText).map(c=>[citationKey(c),c]));
  for (const rec of records) {
    const parsed=Rules.parseReferences(rec.formatted)[0];
    const title=citationKey(rec.title||parsed?.title);
    const same=title && Array.from(prior).find(([,c])=>{
      const item=Rules.parseReferences(c)[0];
      return citationKey(item?.title)===title && item?.year===parsed?.year && citationKey(item?.source)===citationKey(parsed?.source);
    });
    const key=same?.[0]||citationKey(rec.formatted);
    if (rec.abstract) byKey[key]=rec.abstract;
    if(!prior.has(key)) prior.set(key,rec.formatted);
  }
  $('paper-references').value=Array.from(prior.values(),(c,i)=>'['+(i+1)+'] '+c.replace(/^\s*\[\d+\]\s*/,'')).join('\n');
  capturePaperMaterials();
  const introId=findRoleChapter(project.paper.outline || [],'introduction')?.id || '1';
  if(project.paper.chapters?.[introId]?.content){project.paper.chapters[introId].status='stale';project.paper.generation.status='stale';}
  prepareReferenceRecords();
  renderReferenceTool();persistProject({immediate:true});
  status.textContent='已识别 '+records.length+' 篇，其中 '+records.filter(r=>r.abstract).length+' 篇带摘要。'+authorNameReminder(records);
  status.textContent += referenceTypeReminder(records);
  el.value='';
}

function renderReferenceTool() {
  const materials = project?.paper?.materials;
  if (!materials) return;
  const enabled = materials.useReferencesInPaper !== false;
  $('intake-ref-state').textContent = !enabled ? '已关闭' : materials.referencesText.trim() ? '已加入 '+referenceTextEntries(materials.referencesText).length+' 篇' : '按课题推荐 · 可粘贴知网摘要';
  const records = recommendedReferenceRecords();
  const status = $('reference-library-status');
  if (status) status.textContent = !enabled
    ? '当前论文不使用参考文献'
    : materials.referencesText.trim()
    ? `当前已有 ${referenceTextEntries(materials.referencesText).length} 篇 · 文献库 ${REFERENCE_LIBRARY_META.count} 篇`
    : `文献库 ${REFERENCE_LIBRARY_META.count} 篇 · 留空将自动推荐`;
  const recommendButton = $('btn-recommend-references');
  const countInput = $('paper-reference-count');
  if (recommendButton) recommendButton.disabled = !enabled;
  if (countInput) countInput.disabled = !enabled;
  $('reference-field')?.classList.toggle('is-reference-disabled', !enabled);
  const panel = $('reference-recommendations');
  if (!panel) return;
  panel.hidden = !enabled || !records.length;
  if (!records.length) { $('reference-result-list').innerHTML = ''; return; }
  const reasons = materials.referenceRecommendationReasons || {};
  $('reference-recommendation-summary').textContent = materials.referenceRecommendationSummary || (materials.referenceRecommendationSource === 'ai' ? 'AI已按题目、器件和功能筛选' : '已按本地相关性排序');
  $('reference-result-list').innerHTML = records.map(record => `<label class="reference-result-item"><input type="checkbox" value="${escapeHtml(record.id)}" checked><span class="reference-result-copy"><strong>${escapeHtml(record.formatted)}</strong><span>${escapeHtml(reasons[record.id] || `${record.direction} · ${record.year}年 · ${record.language}`)}</span>${cnkiSource(record)}</span></label>`).join('');
  updateReferenceSelectedCount();
}

function standaloneRecommendedRecords() {
  return referencesByIds(standaloneReferenceState.recommendationIds || []);
}

function updateStandaloneReferenceSelection({ save = true } = {}) {
  const checked = qsa('#standalone-reference-list input[type="checkbox"]:checked').map(input => input.value);
  standaloneReferenceState.selectedIds = checked;
  const selected = referencesByIds(checked);
  const output = selected.map((record, index) => `[${index + 1}] ${String(record.formatted || '').replace(/^\s*\[\d+\]\s*/, '')}`).join('\n');
  if ($('standalone-reference-output')) $('standalone-reference-output').value = output;
  if ($('standalone-reference-selected-count')) $('standalone-reference-selected-count').textContent = standaloneRecommendedRecords().length ? `已选 ${selected.length}/${standaloneRecommendedRecords().length}` : '';
  ['btn-standalone-select-all', 'btn-standalone-clear-selection', 'btn-standalone-clear-results'].forEach(id => { if ($(id)) $(id).disabled = !standaloneRecommendedRecords().length; });
  if ($('btn-copy-standalone-references')) $('btn-copy-standalone-references').disabled = !selected.length;
  if (save) saveStandaloneReferenceState();
}

function renderStandaloneReferenceTool() {
  if (!$('standalone-reference-form')) return;
  standaloneImportPreview();
  $('standalone-reference-title').value = standaloneReferenceState.title || '';
  $('standalone-reference-notes').value = standaloneReferenceState.notes || '';
  $('standalone-reference-count').value = String(clampReferenceCount(standaloneReferenceState.count));
  const records = standaloneRecommendedRecords();
  const selectedIds = new Set(standaloneReferenceState.selectedIds || []);
  $('standalone-reference-result-status').textContent = records.length ? `${records.length}篇` : '等待推荐';
  $('standalone-reference-summary').textContent = standaloneReferenceState.summary || '填写题目后开始筛选。';
  $('standalone-reference-library-status').textContent = `知网近五年 · 中文 ${REFERENCE_LIBRARY_META.count-REFERENCE_LIBRARY_META.foreignCount} 篇 · 外文 ${REFERENCE_LIBRARY_META.foreignCount} 篇。可离线按关键词推荐。`;
  $('standalone-reference-list').innerHTML = records.length
    ? records.map(record => `<label class="reference-result-item"><input type="checkbox" value="${escapeHtml(record.id)}" ${selectedIds.has(record.id) ? 'checked' : ''}><span class="reference-result-copy"><strong>${escapeHtml(record.formatted)}</strong><span>${escapeHtml(standaloneReferenceState.reasons?.[record.id] || `${record.direction} · ${record.year}年 · ${record.language}`)}</span>${cnkiSource(record)}</span></label>`).join('')
    : '<div class="reference-empty"><strong>尚未生成文献</strong><span>推荐结果会在这里逐篇显示，可勾选后复制。</span></div>';
  updateStandaloneReferenceSelection({ save: false });
}

function referenceTextEntries(value) {
  const raw = String(value || '').trim();
  if (!raw) return [];
  const numbered = raw.split(/\n+(?=\s*\[\d+\]\s*)/).map(item => item.trim()).filter(Boolean);
  return numbered.length > 1 ? numbered : raw.split('\n').map(item => item.trim()).filter(Boolean);
}

function mergeReferencesIntoText(records) {
  const materials = project.paper.materials;
  const existing = referenceTextEntries(materials.referencesText).map(item => item.replace(/^\s*\[\d+\]\s*/, '').trim()).filter(Boolean);
  const keys = new Set(existing.map(normalizeReferenceText));
  try {
    Rules.parseReferences(existing).forEach(record => {
      const titleKey = normalizeReferenceText(record.title);
      if (titleKey) keys.add(`title:${titleKey}`);
    });
  } catch (error) {}
  records.forEach(record => {
    const citation = String(record.formatted || '').replace(/^\s*\[\d+\]\s*/, '').trim();
    const key = normalizeReferenceText(citation);
    const titleKey = normalizeReferenceText(record.title);
    if (citation && !keys.has(key) && (!titleKey || !keys.has(`title:${titleKey}`))) {
      existing.push(citation);
      keys.add(key);
      if (titleKey) keys.add(`title:${titleKey}`);
    }
  });
  materials.referencesText = existing.map((item, index) => `[${index + 1}] ${item}`).join('\n');
  $('paper-references').value = materials.referencesText;
}

async function selectReferenceRecommendations({ title, devices = [], functions = [], notes = '', count = 15, signal } = {}) {
  const target = referenceLanguageTargets(count);
  const query = [title, ...devices, ...functions, notes].filter(Boolean).join(' ');
  const candidates = rankedReferenceCandidates(query, 120);
  let selected = [];
  const reasons = {};
  let summary = '';
  let source = 'ai';
  try {
    if (!loadApiSettings().apiKey) throw new Error('使用本地筛选');
    const candidatePayload = candidates.map(item => ({ id: item.id, type: item.type, direction: item.direction, language: item.language, year: item.year, authors: item.authors, title: item.title, source: item.source, topics: item.topics, abstractTerms:item.evidence, publicExcerpt:item.excerpt, citationCount: item.citationCount }));
    const raw = await callAi(Prompts.buildReferenceRecommendationMessages({ title, devices, functions, candidates: candidatePayload, count: target.total }), { reasoning: false, maxTokens: 6000, jsonMode: true, signal, requestLabel: '参考文献推荐', timeoutMs: 100000 });
    const result = await parseAiJson(raw, { signal, requestLabel: '参考文献推荐', maxTokens: 6000 });
    const candidateMap = new Map(candidates.map(item => [item.id, item]));
    (Array.isArray(result.selected) ? result.selected : []).forEach(item => {
      const id = typeof item === 'string' ? item : String(item.id || '');
      const record = candidateMap.get(id);
      if (record && !selected.some(existing => existing.id === id)) {
        selected.push(record);
        if (typeof item === 'object' && item.reason) reasons[id] = String(item.reason).trim();
      }
    });
    summary = String(result.summary || '').trim();
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    setOperationStatus('idle', '');
    source = 'local';
    summary = '已按课题关键词、方向及年份在本地筛选';
  }
  const aiCount = selected.length;
  selected = balanceReferenceSelection(selected, candidates, target.total);
  if (source === 'ai' && aiCount < selected.length) {
    source = 'hybrid';
    summary = `${summary || 'AI已按课题相关性筛选'}；不足部分已按本地相关性补足`;
  }
  const actual = referenceLanguageTargets(selected.length);
  const chinese = selected.filter(item => item.language === '中文').length;
  const foreign = selected.filter(item => item.language === '外文').length;
  return { selected, reasons, source, summary: `${summary || '已完成相关性筛选'}；共${selected.length}篇（中文${chinese}篇、外文${foreign}篇）`, target: actual };
}

async function recommendReferences({ automatic = false, signal = null } = {}) {
  const materials = project?.paper?.materials;
  if (!project?.title) {
    if (!automatic) { $('paper-title-input')?.focus(); toast('请先填写论文题目', 'error'); }
    return [];
  }
  if (materials?.useReferencesInPaper === false) {
    if (!automatic) toast('请先开启“论文中使用参考文献”', 'info');
    return [];
  }
  let ownRequest = false;
  if (!signal) {
    if (requestController) { toast('当前还有任务正在运行', 'info'); return []; }
    requestController = new AbortController();
    requestTask = 'reference-recommendation';
    signal = requestController.signal;
    ownRequest = true;
  }
  const button = $('btn-recommend-references');
  const status = $('reference-library-status');
  if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); button.textContent = '正在匹配文献'; }
  if (status) status.textContent = `正在从 ${REFERENCE_LIBRARY_META.count} 篇文献中筛选，请稍候`;
  try {
    const count = clampReferenceCount(materials.referenceRecommendationCount);
    const resolved = resolveModels(materials, project.paper.modelChanges);
    const { selected, reasons, source, summary } = await selectReferenceRecommendations({ title: project.title, devices: lines(resolved.devicesText), functions: lines(resolved.functionsText), notes: resolved.replace(materials.sourceNotes), count, signal });
    materials.referenceRecommendationIds = selected.map(item => item.id);
    materials.referenceRecommendationReasons = reasons;
    materials.referenceRecommendationSource = source;
    materials.referenceRecommendationSummary = summary;
    materials.referenceRecommendationAt = nowIso();
    if (automatic) mergeReferencesIntoText(selected);
    await persistProject({ immediate: true });
    renderReferenceTool();
    if (!automatic) toast(source === 'local' ? `已在本地筛选 ${selected.length} 篇` : `已推荐 ${selected.length} 篇文献，请确认后加入`, source === 'local' ? 'info' : 'success');
    return selected;
  } finally {
    if (ownRequest) {
      requestController = null;
      requestTask = '';
    }
    if (button) { button.disabled = false; button.removeAttribute('aria-busy'); button.textContent = '推荐文献'; }
    renderReferenceTool();
  }
}

async function applyReferenceRecommendations() {
  const ids = qsa('#reference-result-list input[type="checkbox"]:checked').map(input => input.value);
  const byId = new Map(REFERENCE_LIBRARY.map(item => [item.id, item]));
  const selected = ids.map(id => byId.get(id)).filter(Boolean);
  if (!selected.length) return toast('请至少选择一篇文献', 'error');
  mergeReferencesIntoText(selected);
  await persistProject({ immediate: true });
  renderReferenceTool();
  $('reference-recommendations').hidden = true;
  toast(`已加入 ${selected.length} 篇文献，原有内容已保留`, 'success');
}

async function recommendStandaloneReferences(event) {
  event?.preventDefault();
  const title = $('standalone-reference-title').value.trim();
  if (!title) return toast('请先填写课题题目', 'error');
  if (requestController) return toast('当前还有任务正在运行', 'info');
  const button = $('btn-standalone-reference-search');
  standaloneReferenceState.title = title;
  standaloneReferenceState.notes = $('standalone-reference-notes').value.trim();
  standaloneReferenceState.count = clampReferenceCount($('standalone-reference-count').value);
  requestController = new AbortController();
  requestTask = 'standalone-reference-recommendation';
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.textContent = '正在筛选文献';
  $('standalone-reference-result-status').textContent = '筛选中';
  $('standalone-reference-summary').textContent = `正在从${REFERENCE_LIBRARY_META.count}篇文献中匹配`;
  try {
    const result = await selectReferenceRecommendations({ title, notes: standaloneReferenceState.notes, count: standaloneReferenceState.count, signal: requestController.signal });
    standaloneReferenceState.recommendationIds = result.selected.map(item => item.id);
    standaloneReferenceState.selectedIds = [...standaloneReferenceState.recommendationIds];
    standaloneReferenceState.reasons = result.reasons;
    standaloneReferenceState.source = result.source;
    standaloneReferenceState.summary = result.summary;
    standaloneReferenceState.updatedAt = nowIso();
    saveStandaloneReferenceState();
    renderStandaloneReferenceTool();
    toast(result.source === 'local' ? '已完成本地筛选' : '参考文献推荐完成', result.source === 'local' ? 'info' : 'success');
  } catch (error) {
    if (error?.name !== 'AbortError') toast(error.message || '参考文献推荐失败', 'error');
  } finally {
    requestController = null;
    requestTask = '';
    button.disabled = false;
    button.removeAttribute('aria-busy');
    button.textContent = '推荐文献';
  }
}

async function copyStandaloneReferences() {
  updateStandaloneReferenceSelection();
  const output = $('standalone-reference-output').value;
  if (!output) return toast('请至少选择一篇文献', 'error');
  try {
    await navigator.clipboard.writeText(output);
    toast('已复制带连续编号的参考文献', 'success');
  } catch (error) {
    $('standalone-reference-output').classList.remove('sr-only');
    $('standalone-reference-output').select();
    toast('浏览器未允许自动复制，已选中文本', 'info');
  }
}

function prepareReferenceRecords() {
  if (project.paper.materials.useReferencesInPaper === false) {
    project.paper.referenceRecords = [];
    activeChapterRecords(project.paper).forEach(chapter => {
      if (chapter?.content) chapter.content = String(chapter.content).replace(/(?<![A-Za-z0-9_\]])\[(\d+)\]/g, '');
    });
    return project.paper.referenceRecords;
  }
  let raw = project.paper.materials.referencesText.trim();
  let records = [];
  if (!raw) {
    const count = clampReferenceCount(project.paper.materials.referenceRecommendationCount);
    const fallback = fallbackReferenceSelection(rankedReferenceCandidates(referenceProjectQuery(), 120), count);
    mergeReferencesIntoText(fallback);
    raw = project.paper.materials.referencesText.trim();
  }
  if (raw) {
    const libraryByCitation = new Map(REFERENCE_LIBRARY.map(item => [normalizeReferenceText(item.formatted), item]));
    try {
      records = referenceTextEntries(raw).map((entry, index) => {
        const citation = entry.replace(/^\s*\[\d+\]\s*/, '').trim();
        const library = libraryByCitation.get(normalizeReferenceText(citation));
        if (!library) return Rules.parseReferences(`[${index + 1}] ${citation}`)?.[0];
        const documentType = library.type.match(/\[([A-Z]+(?:\/[A-Z]+)?)\]/i)?.[1] || '';
        const journalDetails = library.formatted.match(new RegExp(`[,，]\\s*${library.year}\\s*[,，]\\s*(\\d+)\\s*\\(([^)]+)\\)\\s*[:：]\\s*([A-Za-z]?\\d+(?:\\s*[-–—]\\s*[A-Za-z]?\\d+)?)`, 'i'));
        const volumeIssue = String(library.publication || '').match(/(?:\d{4}\s*[,，]\s*)?(\d+)\s*\(([^)]+)\)/);
        const pages = journalDetails?.[3] || String(library.publication || '').match(/[:：]\s*([A-Za-z]?\d+(?:\s*[-–—]\s*[A-Za-z]?\d+)?)/)?.[1] || '';
        return Rules.parseReferences([{
          id: library.id,
          authors: library.authors,
          title: library.title,
          documentType,
          source: library.source,
          year: library.year,
          volume: library.volumeNotPublished ? '' : library.volume || journalDetails?.[1] || volumeIssue?.[1] || '',
          issue: library.issue || journalDetails?.[2] || volumeIssue?.[2] || '',
          pages: (library.pages || pages).replace(/\s+/g, ''),
          volumeNotPublished: library.volumeNotPublished === true,
          institution: documentType === 'D' ? library.source : '',
          publisher: ['M', 'S'].includes(documentType) ? library.source : '',
          doi: /^10\./.test(library.identifier) ? library.identifier : '',
          url: library.url,
          language: library.language, region: library.language === '中文' ? 'domestic' : 'unknown',
          formatted: library.formatted,
          raw: library.formatted,
          originalNumber: index + 1,
        }])?.[0];
      }).filter(Boolean);
    } catch (error) { records = []; }
    if (!records.length) {
      records = lines(raw).map((line, index) => ({ id: `ref-user-${index + 1}`, authors: '', title: line.replace(/^\[\d+\]\s*/, ''), raw: line.replace(/^\[\d+\]\s*/, ''), formatted: line.replace(/^\[\d+\]\s*/, '') }));
    }
  }
  project.paper.referenceRecords = records.map((record, index) => {
    let formatted = record.formatted || record.formattedCitation || record.raw || '';
    if (!formatted && typeof Rules.formatReferenceRecord === 'function') {
      try { formatted = Rules.formatReferenceRecord(record); } catch (error) {}
    }
    const savedAbstract = project.paper.materials.abstractByCitation?.[citationKey(formatted)];
    const src=REFERENCE_LIBRARY.find(x=>x.id===record.id);
    return { ...record, abstract:savedAbstract || record.abstract || '', evidence:src?.evidence||'', excerpt:src?.excerpt||'', topics:src?.topics||'', id: record.id || `ref-${index + 1}`, citationNumber: index + 1, formatted: String(formatted || '').replace(/^\s*\[\d+\]\s*/, '') };
  });
  return project.paper.referenceRecords;
}

function synchronizeReferenceOrder() {
  if (project.paper.materials.useReferencesInPaper === false) {
    project.paper.referenceRecords = [];
    return [];
  }
  const intro = findRoleChapter(project.paper.outline || [], 'introduction') || (project.paper.outline || []).find(item => item.id === '1');
  const saved = project.paper.chapters?.[intro?.id || '1'];
  const records = project.paper.referenceRecords || [];
  if (!saved?.content || !records.length) return records;
  const firstSeen = [];
  for (const match of String(saved.content).matchAll(/\[(\d+)\]/g)) {
    const number = Number(match[1]);
    if (number >= 1 && number <= records.length && !firstSeen.includes(number)) firstSeen.push(number);
  }
  if (!firstSeen.length) return records;
  const remaining = records.map((_, index) => index + 1).filter(number => !firstSeen.includes(number));
  const order = [...firstSeen, ...remaining];
  const numberMap = new Map(order.map((oldNumber, index) => [oldNumber, index + 1]));
  saved.content = String(saved.content).replace(/\[(\d+)\]/g, (full, rawNumber) => {
    const nextNumber = numberMap.get(Number(rawNumber));
    return nextNumber ? `{{REF_${nextNumber}}}` : full;
  }).replace(/\{\{REF_(\d+)\}\}/g, '[$1]');
  project.paper.referenceRecords = order.map((oldNumber, index) => ({ ...records[oldNumber - 1], citationNumber: index + 1 }));
  project.paper.materials.referencesText = project.paper.referenceRecords.map((record, index) => `[${index + 1}] ${String(record.formatted || record.raw || '').replace(/^\s*\[\d+\]\s*/, '')}`).join('\n');
  if ($('paper-references')) $('paper-references').value = project.paper.materials.referencesText;
  return project.paper.referenceRecords;
}

function completedDigest() {
  return activeChapterRecords(project.paper).filter(chapter => chapter?.content && chapter.inputRevision === project.factRevision && !['draft', 'stale'].includes(chapter.status)).map(chapter => {
    const headings = [...String(chapter.content).matchAll(/^#{0,3}\s*(\d+[.．]\d+(?:[.．]\d+)?\s*[^\n]+)$/gm)].map(match => match[1]).slice(0, 18);
    const points = headings.map(title=>title.replace(/^\d+(?:\.\d+)+\s*/, '')).filter(t=>!t.includes('本章小结'));
    const figures = (project.paper.artifacts || []).filter(item => item.chapterId === String(chapter.id)).map(item => item.title).slice(0, 18);
    return `第${chapter.id}章已完成且后续章节不得复述：已讨论=${points.join('；') || '按目录完成'}；已使用图表=${figures.join('；') || '无'}`;
  }).join('\n');
}

function comparableParagraphs(value) {
  // A drawing may contain blank lines. Compare only the surrounding prose.
  return String(value || '').replace(/【非正文(?:·[^】]*)?】[\s\S]*?【非正文结束】|\x60{3}[\s\S]*?\x60{3}/g,'\n\n')
    .split(/\n{2,}/).map(paragraph => paragraph
    .replace(/^#{1,6}\s*/, '')
    .replace(/\s+/g, '')
    .trim())
    .filter(paragraph => paragraph.length >= 90 && !paragraph.startsWith('|') && !/^\d+(?:\.\d+){1,2}[^，。]{0,40}$/.test(paragraph));
}

function paragraphGrams(value, size = 3) {
  const text = String(value || '').replace(/[，。；：、“”‘’（）()\[\]《》,.!?！？\s]/g, '');
  const grams = new Set();
  for (let index = 0; index <= text.length - size; index += 1) grams.add(text.slice(index, index + size));
  return grams;
}

function paragraphSimilarity(left, right) {
  const lengthRatio = Math.min(left.length, right.length) / Math.max(left.length, right.length);
  if (lengthRatio < 0.38) return 0;
  const a = paragraphGrams(left);
  const b = paragraphGrams(right);
  if (!a.size || !b.size) return 0;
  let overlap = 0;
  a.forEach(item => { if (b.has(item)) overlap += 1; });
  // A paragraph may reappear as a large fragment of a longer one. Compare
  // containment as well as Jaccard, requiring a substantial shared passage.
  const contained=overlap/Math.min(a.size,b.size);
  if (overlap>=55 && contained>=.59) {
    const left5=paragraphGrams(left,5), right5=paragraphGrams(right,5);
    let shared=0;
    left5.forEach(g=>{if(right5.has(g))shared++});
    if(shared>=36 && shared>=Math.min(left5.size,right5.size)*.44)return Math.max(.82,contained);
  }
  return overlap / (a.size + b.size - overlap);
}

function crossChapterDuplicateIssues(chapterId, content) {
  const current = comparableParagraphs(content);
  const issues = [];
  activeChapterRecords(project.paper).forEach(previous => {
    // The introduction is written last. Keep detailed requirements where
    // they belong and rewrite the introductory background if both repeat.
    const here=project.paper.outline?.find(c=>String(c.id)===String(chapterId));
    const rank=c=>hasChapterRole(c,'introduction')?2.5:Number(c.id);
    if (!previous?.content || rank(previous)>=rank(here||{id:chapterId}) || previous.status==='stale') return;
    const earlier = comparableParagraphs(previous.content);
    current.forEach(paragraph => {
      const match = earlier.find(candidate => paragraph.slice(0, 180) === candidate.slice(0, 180) || paragraphSimilarity(paragraph, candidate) >= 0.78);
      if (match) issues.push(`与第${previous.id}章存在大段重复或同义复述：“${paragraph.slice(0, 72)}……”`);
    });
  });
  return unique(issues).slice(0, 8);
}

function internalDuplicateIssues(content) {
  const paragraphs = comparableParagraphs(content);
  const issues = [];
  for (let left = 0; left < paragraphs.length; left += 1) {
    for (let right = left + 1; right < paragraphs.length; right += 1) {
      if (paragraphs[left].slice(0, 180) === paragraphs[right].slice(0, 180) || paragraphSimilarity(paragraphs[left], paragraphs[right]) >= 0.82) {
        issues.push(`本章存在重复或同义复述段落：“${paragraphs[right].slice(0, 72)}……”`);
        break;
      }
    }
  }
  return unique(issues).slice(0, 6);
}

function headingRecords(content = '') {
  return [...String(content || '').replace(/．/g, '.').matchAll(/^\s*(\d+(?:\.\d+){1,2})\s+([^\n]+?)\s*$/gm)]
    .map(match => ({ number: match[1], title: match[2].replace(/[\s：:、，,。；;（）()]/g, ''), raw: `${match[1]} ${match[2].trim()}` }));
}

function duplicateHeadingIssues(content = '') {
  const records = headingRecords(content);
  const issues = [];
  const seenNumbers = new Set();
  const seenTitles = new Map();
  records.forEach(record => {
    if (seenNumbers.has(record.number)) issues.push(`本章标题编号${record.number}重复，必须只保留一个小节`);
    seenNumbers.add(record.number);
    if (record.title.length >= 6) {
      if (seenTitles.has(record.title)) issues.push(`本章存在重复小节标题：“${record.raw}”与“${seenTitles.get(record.title)}”`);
      else seenTitles.set(record.title, record.raw);
    }
  });
  return unique(issues).slice(0, 6);
}

function duplicateVisualIssues() {
  const seen = new Map();
  const issues = [];
  activeChapterRecords(project.paper).forEach(chapter => {
    const text = String(chapter?.content || '');
    const blocks = [...text.matchAll(/【非正文(?:·[^】]*)?】[\s\S]*?【非正文结束】/g)].map(match => match[0]);
    blocks.forEach(block => {
      const signature = block
        .replace(/图\s*\d+\s*[-－—]\s*\d+/g, '图号')
        .replace(/表\s*\d+\s*[-－—]\s*\d+/g, '表号')
        .replace(/\s+/g, '')
        .trim();
      if (signature.length < 12) return;
      if (seen.has(signature)) {
        issues.push(`第${chapter.id}章与第${seen.get(signature)}章存在重复图表或Mermaid内容`);
      } else {
        seen.set(signature, chapter.id);
      }
    });
  });
  return unique(issues).slice(0, 8);
}

function normalizeChapterText(value, chapter) {
  let text = sanitizeTechnicalText(value).replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^```(?:markdown|text)?\s*/i, '').replace(/```\s*$/i, '').trim();
  // Word supplies the H1 from the locked outline, never from model prose.
  // Strip a stray chapter heading, not a sentence introducing the next chapter.
  if(chapter.supplied) text=text.replace(/^(?:#{1,6}[ \t]*)?第\s*[一二两三四五六七八九十\d]+\s*章(?:[ \t：:、-]+|\s*(?=绪论|系统|硬件|软件|控制|机械|结论|总结))[^。\n，；！？]{1,75}\n+/,'');
  const escapedTitle = chapter.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  text = text.replace(new RegExp(`^#{0,3}\\s*第\\s*${chapter.id}\\s*章[\\s：:、-]*(?:${escapedTitle})?\\s*\\n+`, 'i'), '');
  text = text
    .replace(/^#{1,6}\s*(\d+[.．]\d+(?:[.．]\d+)?\s*[^\n]+)$/gm, '$1')
    .replace(/[ \t]*(【非正文(?:·[^】]*)?】)[ \t]*/g, '\n\n$1\n\n')
    .replace(/[ \t]*(【非正文结束】)[ \t]*/g, '\n\n$1\n\n')
    .replace(/(^|\n)(表\s*\d+\s*[-－—.]\s*\d+\s+[^\n|]+)[ \t]*(?=\n\|)/g, '$1$2\n')
    .replace(/【非正文·图[^】]*(?:待插入|插入)[：:]?\s*([^】]+)】/g, '【非正文·插图位置：$1】')
    .replace(/【非正文·(?:待插入|此处插入)[：:]?\s*([^】]+)】/g, '【非正文·插图位置：$1】')
    .replace(/\n{3,}/g, '\n\n');
  if (!hasChapterRole(chapter, 'introduction')) text = text.replace(/(?<![A-Za-z0-9_\]])\[(\d+)\]/g, '');
  return Prompts.prepareManuscriptProse?.(text) ?? text.trim();
}

function requiredTertiaryHeadings(chapter) {
  return (chapter?.sections || []).filter(section => /^\d+[.．]\d+[.．]\d+\s+/.test(section));
}

function missingRequiredHeadings(chapter, content) {
  const text = String(content || '').replace(/．/g,'.')
    .replace(/【非正文(?:·[^】]*)?】[\s\S]*?【非正文结束】|\x60{3}[\s\S]*?\x60{3}/g,'\n')
    .replace(/^[ \t　]*\|.*\|[ \t　]*$|^[ \t　]*[图表]\s*\d+\s*[-－—–.]\s*\d+[ \t　]+[^。\n]+$/gm,'');
  const headings=[...text.matchAll(/^[ \t　]*(?:#{1,6}[ \t]*)?(\d+(?:\.\d+){1,3})[ \t　]+[^\n]+$/gm)];
  const planned=(chapter?.sections || []).filter(section=>/^\d+(?:[.．]\d+){1,3}\s+/.test(section));
  const key=s=>s.replace(/．/g,'.').replace(/^#{1,6}/,'').replace(/\s+/g,'');
  const extras=[];
  let last=-1;
  if(chapter?.supplied) {
    const expected=planned.map(key);
    for(const heading of headings) {
      const line=heading[0].trim();
      const at=expected.indexOf(key(line));
      if(at<0) {
        if(!/[。；！？]|^\d+\.\d+\s*(?:[VvAa]|m[Aa]|k?Ω|[℃%])(?:\b|[\u3400-\u9fff])/.test(line))
          extras.push('删除或纠正目录外标题“'+line.slice(0,64)+'”');
      } else if(at<=last) extras.push('按原顺序保留一次“'+planned[at]+'”');
      else last=at;
    }
  }
  return extras.concat(planned.filter(section=>{
    const index=headings.findIndex(m=>key(m[0].trim())===key(section));
    if(index<0)return true;
    const current=headings[index], next=headings[index+1];
    if(next?.[1].startsWith(current[1]+'.'))return false;
    const body=text.slice(current.index+current[0].length,next?.index??text.length).trim();
    return !/[\p{L}]/u.test(body) || /^(?:如[图表][\d-]+所示|待补充|待完善)[。.]?$/.test(body);
  }));
}

function artifactAnchorIndex(content, artifact) {
  const text = String(content || '');
  let index = -1;
  if (FIGURE_ARTIFACT_TYPES.has(artifact.type) && artifact.figureNumber) {
    index = text.search(new RegExp(`【非正文·(?:插图位置|Mermaid(?:图|流程图)?)[：:]\\s*图\\s*${escapeRegExp(artifact.figureNumber).replace('-', '\\s*[-－—.]\\s*')}\\s+${escapeRegExp(artifact.title)}\\s*】`));
  } else if (TABLE_ARTIFACT_TYPES.has(artifact.type) && artifact.tableNumber) {
    index = text.search(new RegExp(`^\\s*表\\s*${escapeRegExp(artifact.tableNumber).replace('-', '\\s*[-－—.]\\s*')}\\s+${escapeRegExp(artifact.title)}\\s*$`, 'm'));
  } else if (artifact.type === 'formula' && artifact.formulaNumber) {
    index = text.search(new RegExp(`^.*[=＝].*[（(]\\s*${escapeRegExp(artifact.formulaNumber).replace('-', '\\s*[-－—.]\\s*')}\\s*[）)]\\s*$`, 'm'));
  }
  if (index < 0) index = text.indexOf(artifact.title);
  return index;
}

function artifactInstructionBlock(content, artifact) {
  const text = String(content || '');
  const index = artifactAnchorIndex(text, artifact);
  if (index < 0) return '';
  if (FIGURE_ARTIFACT_TYPES.has(artifact.type)) {
    // Inspect only this figure. Looking back can include the previous Mermaid diagram.
    const block = text.slice(index).match(/^【非正文·(?:插图位置|Mermaid(?:图|流程图)?)[：:][^】]+】[\s\S]*?【非正文结束】/);
    return block?.[0] || '';
  }
  const end = text.indexOf('【非正文结束】', index);
  return text.slice(Math.max(0, index - 400), end >= 0 ? end + '【非正文结束】'.length : Math.min(text.length, index + 2400));
}

function artifactCitationLedgerIssues() {
  return validateArtifactLedger({ artifacts: project.paper.artifacts || [], chapters: project.paper.chapters || {}, outline:project.paper.outline || [] });
}

function mermaidFlowIssues(block, artifactTitle = '流程图') {
  const match = String(block || '').match(/```mermaid\s*\n([\s\S]*?)```/i);
  if (!match) return [`${artifactTitle}缺少可复制的Mermaid代码块`];
  const code = match[1].trim();
  const lines = code.split('\n').map(line => line.trim()).filter(Boolean);
  const nodeIds = new Set([...code.matchAll(/\b([A-Za-z][A-Za-z0-9_]*)\s*(?=[\[({])/g)].map(item => item[1]));
  const issues = [];
  if (!/^flowchart\s+TD\s*$/im.test(code)) issues.push(`${artifactTitle}必须使用flowchart TD`);
  if ((code.match(/\(\[\s*开始\s*\]\)/g) || []).length !== 1 || (code.match(/\(\[\s*结束\s*\]\)/g) || []).length !== 1) issues.push(`${artifactTitle}必须各有且只有一个“开始”和“结束”节点`);
  if (!/\(\[\s*开始\s*\]\)/.test(code) || !/\(\[\s*结束\s*\]\)/.test(code)) issues.push(`${artifactTitle}的开始和结束必须使用圆角终止节点`);
  if (nodeIds.size < 5) issues.push(`${artifactTitle}少于5个有效节点`);
  const decisions=code.match(/\{[^{}]+\}/g)||[];
  // Two independent inputs need two decisions and their own failure exits.
  // Permit one extra short node for convergence instead of forcing the model
  // to merge both channels into one validity bit.
  const pair=decisions.length===2 && decisions.every(d=>/有效|校验|正常|成功|可用|范围/.test(d)) &&
    /采集|读取|采样|接收|测量/.test(code) && !decisions.some(d=>d.length>32);
  const taskCount=nodeIds.size-Number(/\bCycleEnd\(\[结束\]\)/.test(code));
  if (taskCount > (pair?10:9) || lines.length > 18) issues.push(`${artifactTitle}过于复杂，应精简到9个节点以内`);
  if (decisions.length>2) issues.push(`${artifactTitle}判断节点超过2个，分支需要归纳`);
  const end=code.match(/\b(\w+)\s*\(\[\s*结束\s*\]\)/)?.[1];
  const repeat=end && code.match(new RegExp('(?:^|\\n)\\s*'+end+'\\s*-->\\s*(\\w+)'))?.[1];
  const repeatsSetup=repeat && new RegExp('\\b'+repeat+'\\s*(?:\\(\\[\\s*开始|\\[[^\\]\\n]*(?:初始化|上电|复位启动))').test(code);
  const cycle=/主程序|主循环/.test(artifactTitle) && repeat && nodeIds.has(repeat) && !repeatsSetup;
  if(repeatsSetup)issues.push(artifactTitle+'的循环不能回到开始或一次性初始化，改为回到首个周期任务。');
  if ((!decisions.length&&!cycle) || (decisions.length&&!/(?:--\s*(?:是|否)\s*-->|-->\|(?:是|否)\|)/.test(code))) issues.push(`${artifactTitle}缺少简洁的是/否判断分支`);
  if (/\b(?:subgraph|classDef|style|click)\b|<\/?[A-Za-z][^>]*>/i.test(code)) issues.push(`${artifactTitle}包含不必要的样式、子图或HTML语法`);
  return issues;
}

function mermaidStructureIssues(block, artifactTitle = '结构图') {
  const match = String(block || '').match(/```mermaid\s*\n([\s\S]*?)```/i);
  if (!match) return [`${artifactTitle}缺少可复制的Mermaid代码块`];
  const code = match[1].trim();
  const nodeIds = new Set([...code.matchAll(/\b([A-Za-z][A-Za-z0-9_]*)\s*(?=[\[({])/g)].map(item => item[1]));
  const issues = [];
  if (!/^flowchart\s+(?:TD|LR)\s*$/im.test(code)) issues.push(`${artifactTitle}必须使用flowchart TD或flowchart LR`);
  if (nodeIds.size < 4) issues.push(`${artifactTitle}少于4个有效节点`);
  if (nodeIds.size > 10) issues.push(`${artifactTitle}过于复杂，应精简到10个节点以内`);
  if (/\b(?:subgraph|classDef|style|click)\b|<\/?[A-Za-z][^>]*>/i.test(code)) issues.push(`${artifactTitle}包含不必要的样式、子图或HTML语法`);
  return issues;
}

function mermaidTimingIssues(block, artifactTitle = '时序图') {
  const match = String(block || '').match(/```mermaid\s*\n([\s\S]*?)```/i);
  if (!match) return [`${artifactTitle}缺少可复制的Mermaid代码块`];
  const code = match[1].trim();
  const nodeIds = new Set([...code.matchAll(/\b([A-Za-z][A-Za-z0-9_]*)\s*(?=[\[({])/g)].map(item => item[1]));
  const issues = [];
  if (!/^flowchart\s+LR\s*$/im.test(code)) issues.push(`${artifactTitle}必须使用flowchart LR按时间从左向右横向绘制`);
  if (/^sequenceDiagram\s*$/im.test(code) || /^flowchart\s+TD\s*$/im.test(code)) issues.push(`${artifactTitle}不能使用纵向时序布局`);
  if ((code.match(/\(\[\s*开始\s*\]\)/g) || []).length !== 1 || (code.match(/\(\[\s*结束\s*\]\)/g) || []).length !== 1) issues.push(`${artifactTitle}必须各有且只有一个“开始”和“结束”节点`);
  if (/\b[A-Za-z]\w*\s*\{/.test(code)) issues.push(`${artifactTitle}用菱形判断画成了程序流程图。请按正常传输顺序串联各阶段，异常处理只在正文说明。`);
  if (/DHT[\s-]*11(?![a-z0-9])/i.test(artifactTitle) && (!/18\s*(?:ms|毫秒)/i.test(code) || !/40\s*(?:位|bit)|5\s*(?:字节|bytes?)|16\s*位[\s\S]+16\s*位[\s\S]+8\s*位/i.test(code)))
    issues.push(`${artifactTitle}应标明主机起始拉低至少18 ms及40位数据传输阶段。`);
  if (nodeIds.size < 5) issues.push(`${artifactTitle}缺少完整的发起、应答、数据传输和结束过程`);
  if (nodeIds.size > 9) issues.push(`${artifactTitle}超过9个节点，应精简横向时间过程`);
  if (/\b(?:subgraph|classDef|style|click)\b|<\/?[A-Za-z][^>]*>/i.test(code)) issues.push(`${artifactTitle}包含不必要的样式、子图或HTML语法`);
  return issues;
}

function visualContentBlocks(content = '') {
  const text = String(content || '');
  const blocks = [];
  const artifactPattern = /【非正文(?:·[^】]*)?】[\s\S]*?【非正文结束】/g;
  for (const match of text.matchAll(artifactPattern)) blocks.push({ start: match.index, end: match.index + match[0].length, type: 'figure' });
  let offset = 0;
  const linesWithOffsets = text.split('\n').map(line => {
    const item = { line, start: offset, end: offset + line.length };
    offset += line.length + 1;
    return item;
  });
  for (let index = 0; index < linesWithOffsets.length; index += 1) {
    if (!/^\s*\|.*\|\s*$/.test(linesWithOffsets[index].line)) continue;
    const startIndex = index > 0 && /^\s*表\s*\d+\s*[-－—.]\s*\d+/.test(linesWithOffsets[index - 1].line) ? index - 1 : index;
    let endIndex = index;
    while (endIndex + 1 < linesWithOffsets.length && /^\s*\|.*\|\s*$/.test(linesWithOffsets[endIndex + 1].line)) endIndex += 1;
    blocks.push({ start: linesWithOffsets[startIndex].start, end: linesWithOffsets[endIndex].end, type: 'table' });
    index = endIndex;
  }
  return blocks.sort((left, right) => left.start - right.start).filter((block, index, list) => !index || block.start >= list[index - 1].end);
}

function consecutiveVisualIssues(content = '', gap = 80) {
  const blocks = visualContentBlocks(content);
  const label=block=>{
    const start=String(content).slice(block.start,block.end);
    const number=start.match(/(?:^|[：:])\s*([图表]\s*\d+\s*[-－—.]\s*\d+)/)?.[1]
      || (block.type==='table' && String(content).slice(0,block.start).match(/(?:^|\n)\s*(表\s*\d+\s*[-－—.]\s*\d+)[^\n]*\s*$/)?.[1]);
    return number || (block.type==='figure'?'图':'表');
  };
  const issues = [];
  for (let index = 1; index < blocks.length; index += 1) {
    const between = String(content).slice(blocks[index - 1].end, blocks[index].start)
      .replace(/^\s*[图表]\s*\d+\s*[-－—.]\s*\d+\s+[^\n，。；]{1,90}$/gm, '')
      .replace(/^\s*\d+(?:\.\d+){1,2}\s+[^\n]+$/gm, '')
      .replace(/\s+/g, '');
    const substantive = (between.match(/[\u3400-\u9fffA-Za-z0-9]/g) || []).length;
    if (substantive < gap) issues.push(`${label(blocks[index-1])}与${label(blocks[index])}之间缺少实质正文段落。现有${substantive}字，不计标题题注应至少${gap}字，补充具体条件、信号变化或判断原因。`);
  }
  return unique(issues);
}

function artifactDetailIssues(content, artifacts = []) {
  const issues = [];
  artifacts.forEach(artifact => {
    if (artifact.sectionId) {
      const sectionMatch = String(content || '').match(new RegExp(`^${escapeRegExp(artifact.sectionId)}\\s+`, 'm'));
      const artifactIndex = artifactAnchorIndex(content, artifact);
      if (artifactIndex < 0) {
        issues.push(`${artifact.title}缺少插图位置`);
      } else if (sectionMatch && artifactIndex < sectionMatch.index) issues.push(`${artifact.title}没有放在${artifact.sectionId}对应正文之后`);
    }
    const block = artifactInstructionBlock(content, artifact);
    if (!block) {
      issues.push(`${artifact.title}未预留或未使用准确图名`);
      return;
    }
    if (artifact.type === 'flowchart') {
      issues.push(...mermaidFlowIssues(block, artifact.title), ...(Prompts.branchProblems?.(block,artifact,content)||[]));
    } else if (artifact.type === 'device-image' || artifact.type === 'result-image' || artifact.type === 'circuit') {
      if (!/插图位置|待插入|此处插入/.test(block)) issues.push(`${artifact.title}缺少简短插图提示`);
    } else if (['system-framework', 'software-architecture'].includes(artifact.type)) {
      issues.push(...mermaidStructureIssues(block, artifact.title));
    } else if (artifact.type === 'timing') {
      issues.push(...mermaidTimingIssues(block, artifact.title));
    } else if (['comparison-table', 'pin-table', 'test-table'].includes(artifact.type)) {
      const aroundTitle = String(content || '').slice(Math.max(0, String(content || '').indexOf(artifact.title) - 200), String(content || '').indexOf(artifact.title) + 3500);
      if (!/^\s*\|.*\|\s*$/m.test(aroundTitle) || !/^\s*\|\s*:?-{3,}/m.test(aroundTitle)) issues.push(`${artifact.title}尚未生成可用的Markdown数据表格`);
      const body=String(content||'').slice(artifactAnchorIndex(content,artifact));
      const rows=tableRowGroups(body)[0]||[];
      const limit=artifact.type==='comparison-table'?10:8;
      if(rows.length>limit+2)issues.push(artifact.title+'有'+(rows.length-2)+'行数据，最多'+limit+'行。合并同类判据，不能丢失独立分支或原有观测记录。');
      if (artifact.type === 'comparison-table' && rows.length < 5) issues.push(`${artifact.title}至少需要包含实际选用型号和2个候选型号`);
    } else if (artifact.type === 'formula') {
      if (!/[=＝]/.test(block) || !/(?:式中|其中|变量)/.test(block) || !/(?:单位|表示|用途)/.test(block)) issues.push(`${artifact.title}缺少公式、变量、单位或用途说明`);
    }
  });
  return issues;
}

async function ensureChapterStructureAndArtifacts(chapter, content, signal) {
  const chapterArtifacts = (project.paper.artifacts || []).filter(item => item.chapterId === chapter.id);
  const budget=Prompts.proseBudget(chapter,chapterArtifacts);
  let bestContent = restorePhotoSlots(chapter,synchronizeArtifactPresentation(content, chapterArtifacts),chapterArtifacts);
  for (let pass = 0; pass < 2; pass += 1) {
    const missingHeadings = missingRequiredHeadings(chapter, cleanDeliveryText(bestContent));
    const ledgerIssues = validateArtifactLedger({ artifacts: chapterArtifacts, chapters: { [chapter.id]: { id: chapter.id, content: bestContent } }, outline: project.paper.outline }).map(item => item.message);
    const gaps = missingPlannedItems([{id:chapter.id, content:bestContent}], chapterArtifacts);
    const proseIssues=txt=>[
      ...(Prompts.testContextIssues?.(project,chapter,txt)||[]),
      ...(Prompts.engineeringIssues?.(project.paper.factSheet,txt)||[]),
      ...(Prompts.citationSupportIssues?.(chapter,project.paper.referenceRecords,txt)||[]),
      ...(Prompts.editingTraces?.(txt)||[]).map(t=>'直接陈述功能和技术判据，删除这处资料或编辑说明并保留故障事实：'+t),
      ...styleWarnings(txt).slice(0,3),
    ];
    const contextIssues = proseIssues(bestContent);
    const detailIssues = unique([
      ...(cleanDeliveryText(bestContent)!==bestContent.trim()?['去除作者提示、编辑说明和未填占位，保留图位、图形代码和技术内容。']:[]),
      ...contextIssues,
      ...gaps.map(item=>'必须优先补入 '+item+'，照抄标题并按指定小节放置。图位需配独立题注，表题后紧接有表头、分隔行和数据行的 Markdown 表格。'),
      ...artifactDetailIssues(bestContent, chapterArtifacts), ...ledgerIssues]);
    const duplicateIssues = unique([...internalDuplicateIssues(bestContent), ...crossChapterDuplicateIssues(chapter.id, bestContent), ...consecutiveVisualIssues(bestContent,budget.gap)]);
    const paragraphIssues = longProseParagraphIssues(bestContent);
    const originalChars=countBodyChars(bestContent);
    const oversize=originalChars>Math.ceil(budget.target*1.32);
    if (!missingHeadings.length && !detailIssues.length && !duplicateIssues.length && !paragraphIssues.length && (!oversize||pass>0)) return bestContent;
    const raw = isKimiWorkflow() ? await requestKimiChapterRepair(chapter, bestContent, [...missingHeadings.map(item => `缺少目录标题或小节正文：${item}`), ...detailIssues, ...duplicateIssues, ...paragraphIssues], signal) : await callAi([
      {
        role: 'system',
        content: `你是本科论文章节质量补强编辑。${budget.instruction}${oversize?'现有正文约'+originalChars+'字，压缩重复背景和逐行复述表格的句子，保留有效信息。':''}请在不删减有效信息、不改变确认事实、不增加新器件/引脚/功能的前提下，修复指定章节的标题、图表说明和跨章重复问题。优先补齐problemsToRepair中列出的每一项图表、公式、表格或Mermaid流程图，不得遗漏。requiredSections中的二级、三级标题必须全部出现且顺序不变，三级标题数量以目录为准，不得擅自压缩。对标记为跨章重复的段落必须按照本章唯一职责重新组织：删除在前文已经完整介绍的参数、原理、接线或程序步骤，只保留一句必要衔接，再补入本章专属分析，禁止仅替换同义词。

每个缺失或说明不足的图表都要放在对应正文之后。正文每段只表达一个主要观点，通常${budget.paragraph}字；超过380字必须在观点转换处用空行拆分，不删减技术内容，也不把每句话机械拆段。${Prompts.visualReferenceStyle}程序流程图使用flowchart TD，必须实际写出 A([开始]) 和唯一的 Z([结束])，持续轮询先完成本轮，再从 Z 回到采集入口，不回到初始化。核对判断分支与正文，读取失败时严格按正文所述路径运行。主干自上而下、通常不超过9个节点和2个判断，两个独立输入的有效性分支可用10个节点，主程序若仅负责循环调度可把分支放在子流程图中，分支尽快汇合；系统总体功能框架图使用flowchart LR表达硬件组成及信息流，系统软件功能模块图使用flowchart TD表达程序任务及调用层级，不得逐个重复硬件节点或照搬总体方案章节连接关系；通信或严格时序图必须使用flowchart LR按时间从左向右横向展开，一次正常传输的各阶段串联，不画程序判断分支，超时与重试在正文说明，禁止sequenceDiagram和flowchart TD。所有Mermaid图保持简洁，禁止subgraph、style、classDef和HTML。硬件电路小节不得再生成总体组成图，图表仅按chapterArtifacts分配。按contentRouting中的实际章名、分工及referenceContract补写本章，不得根据章号猜测章节主题。器件图、电路图、实物图和功能展示图使用独占一行的“【非正文·插图位置：图x-x 图名】”、下一行“【非正文结束】”以及随后独占一行的“图x-x 图名”题注；Mermaid图使用带相同图号图名的非正文标记并在代码块后保留同号题注；不得写拍摄、绘制、构图或取景说明。每张引脚表只对应一个器件并紧跟该器件电路说明，不得包含“信号方向”列。选型对比表、引脚表和测试表必须直接生成可用的Markdown表格并使用准确的“表x-x 表名”表题；公式必须独占一行、行末写“（x-x）”，并解释变量、单位、参数来源和用途。任意两张图或表之间必须补入不少于80字的实质正文段落，禁止连续图图、图表或表表。只输出补强后的完整本章正文，不输出章标题、解释或质量评价。`,
      },
      { role: 'user', content: JSON.stringify({ pass: pass + 1, chapter: { id: chapter.id, title: chapter.title, kind: chapter.kind, requiredSections: chapter.sections }, chapterResponsibility: Prompts.chapterResponsibilities?.(chapter) || '', ...Prompts.chapterContext?.(project,chapter), referencePolicy:Prompts.referenceWritingPolicy?.(project,chapter), testInfo: project.paper.materials?.testInfo || '未提供', confirmedFacts: Prompts.factsForWriting(project.paper.factSheet), completedChapterLedger: completedDigest(), softwareTestContext: Prompts.controlNotesForTest?.(project,chapter), chapterArtifacts, problemsToRepair: [...missingHeadings.map(item => `缺少目录标题或小节正文：${item}`), ...detailIssues, ...duplicateIssues, ...paragraphIssues], existingChapter: bestContent }, null, 2) },
    ], { reasoning: false, task: 'repair', maxTokens: 16000, signal, requestLabel: chapterProgressLabel(chapter, `内容补强${pass ? '复核' : ''}`) });
    const revised = restorePhotoSlots(chapter,synchronizeArtifactPresentation(normalizeChapterText(raw, chapter), chapterArtifacts),chapterArtifacts);
    const revisedLedger = validateArtifactLedger({ artifacts: chapterArtifacts, chapters: { [chapter.id]: { id: chapter.id, content: revised } }, outline: project.paper.outline });
    const revisedContext = proseIssues(revised);
    const revisedProblems = Number(cleanDeliveryText(revised)!==revised.trim()) + revisedContext.length + missingRequiredHeadings(chapter, cleanDeliveryText(revised)).length + unique([...artifactDetailIssues(revised, chapterArtifacts), ...revisedLedger.map(item => item.message)]).length + unique([...internalDuplicateIssues(revised), ...crossChapterDuplicateIssues(chapter.id, revised), ...consecutiveVisualIssues(revised,budget.gap)]).length + longProseParagraphIssues(revised).length;
    const originalProblems = missingHeadings.length + detailIssues.length + duplicateIssues.length + paragraphIssues.length;
    const remaining=missingPlannedItems([{id:chapter.id,content:revised}],chapterArtifacts);
    const dropped=remaining.some(key=>!gaps.includes(key));
    const regressed=(cleanDeliveryText(revised)!==revised.trim() && cleanDeliveryText(bestContent)===bestContent.trim()) || revisedContext.some(issue=>!contextIssues.includes(issue)) || missingRequiredHeadings(chapter,cleanDeliveryText(revised)).some(h=>!missingHeadings.includes(h));
    const newChars=countBodyChars(revised);
    const shorter=oversize && newChars<originalChars && newChars>=Math.floor(budget.target*.90) &&
      revisedProblems<=originalProblems-gaps.length;
    const cited=t=>[...t.matchAll(/\[(\d+)\]/g)].map(m=>m[1]).join(',');
    if(hasChapterRole(chapter,'introduction') && cited(bestContent) && cited(bestContent)!==cited(revised)) break;
    if (dropped || regressed || !newChars || !shorter && (newChars < Math.max(Math.min(700,budget.target*.55), Math.floor(originalChars * 0.72)) ||
        (remaining.length >= gaps.length && revisedProblems >= originalProblems - gaps.length))) {
      if((gaps.length || contextIssues.length) && pass===0)continue;
      break;
    }
    bestContent = revised;
  }
  return bestContent;
}

function generationPhasePercent(generation) {
  if (generation.status === 'completed') return 100;
  const total = project.paper.outline.length || 1;
  const completed = project.paper.outline.filter(chapter => project.paper.chapters[chapter.id]?.content && project.paper.chapters[chapter.id]?.inputRevision === project.factRevision && !['draft', 'stale'].includes(project.paper.chapters[chapter.id]?.status)).length;
  if (generation.phase === 'planning') return 4;
  if (generation.phase === 'chapters') return Math.min(74, 8 + Math.round(completed / total * 66));
  if (generation.phase === 'expand') return 78;
  if (generation.phase === 'extras') return 84;
  if (generation.phase === 'audit') return 92;
  if (generation.phase === 'quality') return 97;
  if (generation.status === 'completed') return 100;
  return Number(generation.percent) || 0;
}

function renderOutlinePreview(next=suppliedOutlineState(project.paper)) {
  const panel = $('outline-preview');
  const {chapters,pending,defaultPending}=next;
  const outline = pending?chapters:project.paper.outline || [];
  panel.hidden = !outline.length;
  if (panel.hidden) return;
  const planning = project.paper.outlinePlanning || {};
  const usage = pending?[]:planning.referenceUsage || [];
  $('outline-preview-status').textContent = defaultPending?'本次将使用默认六章':pending?'本次将使用指定的 '+chapters.length+' 章':planning.policyVersion === OUTLINE_POLICY_VERSION ?
    [planning.source==='local-fallback'?'参考未匹配，已按课题规划':planning.source==='supplied-local'?'已本地补齐小节':planning.source==='ai-reference'?'已参考目录片段':'',planning.structureName || '按本项目规划'].filter(Boolean).join(' · ') : '已有稿件目录';
  $('outline-preview-content').innerHTML = outline.map(chapter => `<h4>第${escapeHtml(chapter.id)}章 ${escapeHtml(chapter.title)}</h4>${(chapter.sections || []).map(section => `<p class="${/^\d+\.\d+\.\d+\s/.test(section) ? 'outline-h3' : ''}">${escapeHtml(section)}</p>`).join('')}`).join('');
  const references = parseReferenceOutline(effectiveReferenceText(project.paper.materials)).units;
  $('outline-reference-usage').hidden = !usage.length;
  $('outline-reference-usage').innerHTML = usage.length ? `<h4>参考目录采纳说明</h4>${usage.map(item => {
    const reference = references.find(unit => unit.id === item.referenceId);
    const label = item.action === 'not-applicable' ? '不适用' : item.action === 'adapted' ? '结合项目调整' : '已采纳';
    return `<p><strong>${escapeHtml(reference?.title || reference?.text || item.referenceId)}</strong>：${label}${item.sections?.length ? `（${escapeHtml(item.sections.join('、'))}）` : ''}。${escapeHtml(item.reason)}</p>`;
  }).join('')}` : '';
}

function hasCurrentDraft() {
  return activeChapterRecords(project.paper).some(chapter =>
    String(chapter?.content || '').trim() && (!project.paper.previousDraft || chapter.status !== 'stale'));
}

function hasDraftText() {
  return hasCurrentDraft() || Boolean(project.paper.previousDraft);
}

function renderDraftActions() {
  const current = hasCurrentDraft();
  const previous = project.paper.previousDraft;
  const previousOnly = previous && !current;
  $('btn-download-draft').disabled = !current && !previous;
  $('btn-download-draft').textContent = previousOnly ? '按当前格式下载上一稿' : current ? '按当前格式下载' : '下载当前稿';
  $('btn-download-previous').hidden = previousOnly || !previous;
  $('btn-download-previous').title = previous?.title || '';
  $('btn-download-draft-top').textContent = previousOnly ? '下载上一稿' : '下载当前稿';
  $('btn-download-draft-top').disabled = !current && !previous;
  $('btn-layout-download').hidden = !current && !previous;
  $('btn-layout-download').textContent = previousOnly ? '按此格式下载上一稿' : '按此格式下载';
}

function showLayoutSummary() {
  const value = project.paper.layout;
  const {body, num} = resolvePaperLayout(value);
  const line = body.line === 'exact' ? '固定 ' + body.exact + ' 磅' : body.line === 'atLeast' ? '最小值 ' + body.exact + ' 磅' : body.multiple + ' 倍行距';
  const size = {9:'小五', 10.5:'五号', 12:'小四', 14:'四号', 15:'小三', 16:'三号'}[body.pt] || body.pt + ' 磅';
  const name = typeof value?.name === 'string' ? value.name.slice(0,40) : '';
  $('layout-summary-school').textContent = (name || '本科论文通用格式') + (value?.adjusted ? '（本篇已调整）' : '');
  $('layout-summary-detail').textContent = [body.cn + ' ' + size, line, num.levels + ' 级目录',
    '图' + num.label + '、表' + num.label, 'A4'].join(' · ');
}

let paperLayoutEditor;
function syncPaperLayout() {
  paperLayoutEditor ??= mountPaperLayout($('paper-layout'), (value, projectId) => {
    if (!project || project.id !== projectId) return;
    // Formatting stays local. It never invalidates the saved chapter text.
    project.paper.layout = value;
    persistProject();
  });
  paperLayoutEditor.setProject(project.id, project.paper.layout);
}

function renderGeneration() {
  if (!project) return;
  const generation = project.paper.generation || freshGeneration();
  project.paper.generation = generation;
  generation.percent = generationPhasePercent(generation);
  const statusMap = { idle: '尚未开始', running: '正在生成', paused: '已暂停', failed: '生成中断', completed: '已完成', stale: '资料已更新' };
  const reminders = $('generation-reminders');
  const warnings = project.paper.preflight?.inputRevision === project.factRevision ? project.paper.preflight?.warnings || [] : [];
  reminders.hidden = !warnings.length;
  reminders.innerHTML = warnings.length ? `<summary>${warnings.length} 项核对提醒，可继续生成</summary><ul>${warnings.map(item => `<li>${escapeHtml(item.message)}</li>`).join('')}</ul>` : '';
  const status = $('generation-status');
  status.textContent = statusMap[generation.status] || '尚未开始';
  status.className = `status-badge ${generation.status === 'failed' || generation.status === 'stale' ? 'is-warning' : generation.status === 'completed' ? 'is-success' : ''}`;
  $('generation-title').textContent = generation.status === 'running' ? (generation.activeRequestLabel || '正在准备下一步') : generation.status === 'completed' ? '论文内容已经保存' : generation.status === 'paused' ? '可以从已保存位置继续' : generation.status === 'failed' ? '生成遇到问题' : generation.status === 'stale' ? '需要根据新资料更新正文' : '准备生成论文';
  const quality = currentQualityReport();
  const checkedIssues = quality?.checkedAt ? quality.issues : null;
  const blockingIssueCount = checkedIssues?.filter(item => item.severity === 'blocking').length || 0;
  const warningIssueCount = checkedIssues?.filter(item => item.severity !== 'blocking').length || 0;
  const completedMessage = checkedIssues === null
    ? (canReviewCurrentDraft() && /质量规则已更新/.test(generation.message)
      ? '已有正文和排版已保留。选择「AI 复核当前稿」可按新规则检查并优化，完成后下载 Word。'
      : generation.message)
    : checkedIssues.length
      ? `论文已生成，最终仍有${blockingIssueCount ? `${blockingIssueCount}项重点问题` : ''}${blockingIssueCount && warningIssueCount ? '和' : ''}${warningIssueCount ? `${warningIssueCount}项提醒` : ''}；当前稿仍可下载`
      : '论文最终检查通过';
  $('generation-message').textContent = generation.lastError || (generation.status === 'completed' ? completedMessage : generation.message) || '点击开始后先自动规划论文结构，再逐章生成并保存。';
  $('generation-progress').style.width = `${generation.percent}%`;
  const screenNotice = $('generation-screen-notice');
  const showScreenNotice = generation.status === 'running';
  if (screenNotice) {
    screenNotice.hidden = !showScreenNotice;
    $('screen-notice-title').textContent = generation.activeRequestLabel || '正在生成论文';
    $('screen-notice-message').textContent = generation.message || '已完成内容会自动保存';
    $('screen-notice-progress').textContent = `${generation.percent}%`;
  }
  document.body.classList.toggle('has-generation-notice', showScreenNotice);
  document.title = showScreenNotice ? `${generation.percent}% · ${generation.activeRequestLabel || '正在生成论文'}` : APP_TITLE;
  const phases = [
    ['references', '文献'], ['planning', '结构规划'], ['chapters', generation.phase === 'chapters' && generation.currentChapterId ? chapterProgressLabel(project.paper.outline.find(chapter=>chapter.id===generation.currentChapterId)) : '正文'], ['expand','篇幅补充'], ['extras', '摘要'], ['audit', '技术复核'], ['quality', '本地检查'], ['export', '导出'],
  ];
  const order = phases.map(item => item[0]);
  const activeIndex = generation.status === 'completed' ? order.length : Math.max(0, order.indexOf(generation.phase));
  $('generation-phases').innerHTML = phases.map(([id, label], index) => `<span class="phase-item ${index < activeIndex || generation.status === 'completed' ? 'is-complete' : index === activeIndex && generation.status === 'running' ? 'is-active' : ''}">${label}</span>`).join('');
  const elapsedEnd = generation.status === 'running' ? Date.now() : new Date(generation.completedAt || generation.updatedAt || generation.startedAt).getTime();
  const elapsed = generation.startedAt ? Math.max(0,Math.floor((elapsedEnd - new Date(generation.startedAt).getTime()) / 1000)) : 0;
  $('generation-elapsed').textContent = formatTime(elapsed);
  const next=project.paper.materials && (project.paper.materials.outlineReferenceText || project.paper.outline?.some(c=>c.supplied))
    ? suppliedOutlineState(project.paper) : {pending:false};
  const outlineRows = (next?.pending?next.chapters:project.paper.outline || []).map(chapter => {
    const saved = next?.pending?null:project.paper.chapters[chapter.id];
    const valid = saved?.content && saved.inputRevision === project.factRevision && !['draft', 'stale'].includes(saved.status);
    const active = generation.status === 'running' && generation.currentChapterId === chapter.id;
    const detail = next.defaultPending?'根据课题重新规划小节':next.pending?'已指定章名，生成时按本章要求写作':valid ? `${countBodyChars(saved.content).toLocaleString('zh-CN')}字 · 已保存` : saved?.content ? '资料已更新，等待重写' : active ? '正在生成本章' : `目标约${Number(chapter.targetCharacters || 0).toLocaleString('zh-CN')}字 · ${!active && String(chapter.id)==='1' ? '正文完成后回填' : '等待生成'}`;
    return `<div class="chapter-row ${valid ? 'is-complete' : ''} ${active ? 'is-active' : ''}"><span class="chapter-number">${escapeHtml(chapter.id)}</span><div class="chapter-main"><strong>第${escapeHtml(chapter.id)}章 ${escapeHtml(chapter.title)}</strong><small>${escapeHtml(detail)}</small></div><span class="chapter-state">${active ? '处理中' : valid ? '已完成' : '未完成'}</span></div>`;
  }).join('');
  $('chapter-list').innerHTML = outlineRows || '<div class="chapter-empty"><strong>论文结构将在生成时建立</strong><span>未提供完整目录，默认按六章组织论文。</span></div>';
  const report=$('delivery-report');
  if(report?.dataset?.projectId && (report.dataset.projectId!==project.id || report.dataset.startedAt!==String(generation.startedAt))){
    showDeliveryReport(report);
    delete report.dataset.projectId;
  }
  const visualCheck=$('draft-visual-check');
  if(visualCheck) {
    const ready=Object.values(project.paper.chapters||{}).filter(c=>c.content&&c.status==='complete'&&c.inputRevision===project.factRevision);
    const gaps=missingPlannedItems(ready,project.paper.artifacts);
    visualCheck.hidden=!gaps.length;
    if(gaps.length){
      const summary=document.createElement('summary');
      summary.textContent='已保存章节有 '+gaps.length+' 项图表或公式需核对，仍可下载';
      const list=document.createElement('ul');
      gaps.forEach(item=>{const li=document.createElement('li');li.textContent=item;list.append(li)});
      visualCheck.replaceChildren(summary,list);
    }
  }
  renderOutlinePreview(next);
  renderDraftActions();
  const startButton = $('btn-start-generation');
  startButton.disabled = generation.status === 'running';
  startButton.textContent = generation.status === 'running' ? '正在生成' : ['paused', 'failed'].includes(generation.status) ? '继续生成' : generation.status === 'stale' ? '按新资料更新论文' : generation.status === 'completed' ? '重新生成论文' : '开始生成论文';
  const reviewButton=$('btn-review-current');
  if(reviewButton)reviewButton.hidden = generation.status!=='completed' || !canReviewCurrentDraft();
  if(generation.reviewOnly && ['failed','paused'].includes(generation.status) && canReviewCurrentDraft())startButton.textContent='继续复核';
  if(next?.pending && generation.status!=='running') {
    const prior=Object.values(project.paper.chapters || {}).some(c=>c?.content);
    startButton.textContent=(next.defaultPending?'按默认六章':'按指定的 '+next.chapters.length+' 章')+(prior?'重新生成':'生成论文');
    $('generation-title').textContent=prior?'目录已更新，原稿已保留':next.defaultPending?'已恢复默认六章':'已读取指定目录';
    $('generation-message').textContent=next.defaultPending?'当前没有完整的自拟目录，将按课题内容规划默认六章。':'将按下列 '+next.chapters.length+' 章的顺序和要求写作，已有的小节标题也会保留。';
  }
  $('btn-pause-generation').hidden = generation.status !== 'running';
  renderQuality(quality);
}

function startGenerationClock() {
  clearInterval(generationClock);
  generationClock = setInterval(() => {
    if (project?.paper?.generation?.status !== 'running') return clearInterval(generationClock);
    const started = new Date(project.paper.generation.startedAt).getTime();
    $('generation-elapsed').textContent = formatTime(Math.floor((Date.now() - started) / 1000));
  }, 1000);
}

async function saveGenerationCheckpoint() {
  project.paper.generation.updatedAt = nowIso();
  await persistProject({ immediate: true });
  renderGeneration();
}

function chapterNeedsGeneration(chapter) {
  const saved = project.paper.chapters[chapter.id];
  return !saved?.content || saved.inputRevision !== project.factRevision || ['stale', 'draft'].includes(saved.status);
}

function shareWritingBrief() {
  return ['deepseek','kimi-k3'].includes(resolveAiProfile(paperApiConfig()).id);
}

function paperWritingMessages(messages, chapter = null) {
  return shareWritingBrief() ? withKimiContext(messages, project, chapter) : messages;
}

async function prepareWritingBrief(signal) {
  if (!shareWritingBrief()) return;
  const profile = resolveAiProfile(paperApiConfig(), true);
  const stamp = inputStamp({ source: briefInput(project), model: profile.model, version: 5 });
  if (project.paper.writingBrief?.status === 'ready' && project.paper.writingBrief.inputStamp === stamp) return;
  const generation = project.paper.generation;
  generation.phase = 'planning';
  generation.message = profile.label + ' 正在统一理解方案、引脚和程序，各章将共用这份依据';
  generation.activeRequestLabel = '统一资料理解';
  project.paper.writingBrief = { status: 'analyzing', inputStamp: stamp };
  await saveGenerationCheckpoint();
  let messages = buildKimiBriefMessages(project);
  let fallbackReason = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await callAi(messages, { reasoning: true, maxTokens: 7000, jsonMode: true, schema: AI_SCHEMAS.brief, task: 'brief', signal, requestLabel: '统一资料理解' });
      const content = JSON.parse(raw);
      const problems = validateKimiBrief(content, project.paper.factSheet);
      if (!problems.length) {
        project.paper.writingBrief = { status: 'ready', source: 'ai', inputStamp: stamp, content, updatedAt: nowIso() };
        await saveGenerationCheckpoint();
        return;
      }
      fallbackReason = problems.join('；');
      messages = [...buildKimiBriefMessages(project), { role: 'user', content: `请重新整理完整资料理解，修正以下功能覆盖错误：${fallbackReason}` }];
    } catch (error) {
      if (signal.aborted || [401, 402, 403].includes(error.status)) throw error;
      fallbackReason = error.message || '资料理解响应未完成';
      break;
    }
  }
  // The auxiliary summary may fail, but the user's confirmed facts remain valid.
  // Preserve every fact rather than losing minutes of planning or guessing data.
  project.paper.writingBrief = { status: 'ready', source: 'confirmed-facts', inputStamp: stamp,
    content: buildConfirmedWritingBrief(project), fallbackReason, updatedAt: nowIso() };
  generation.message = '已按确认方案建立完整写作依据，继续规划论文';
  await saveGenerationCheckpoint();
}

async function requestKimiChapterRepair(chapter, content, problems, signal) {
  let messages = buildKimiPatchMessages({ chapter, context:Prompts.chapterContext?.(project,chapter), content, problems, facts: Prompts.factsForWriting(project.paper.factSheet),
    writingBrief: project.paper.writingBrief?.content, testInfo:project.paper.materials?.testInfo,
    softwareTestContext: Prompts.controlNotesForTest?.(project,chapter),
    artifacts: (project.paper.artifacts || []).filter(item => item.chapterId === chapter.id),
    references: hasChapterRole(chapter, 'introduction') ? project.paper.referenceRecords : [], digest: completedDigest() });
  const diagrams=(project.paper.artifacts||[]).filter(a=>a.chapterId===chapter.id && ['flowchart','timing','system-framework','software-architecture'].includes(a.type));
  const existing=new Set(artifactDetailIssues(content,diagrams));
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await callAi(messages, { task: 'patch', schema: AI_SCHEMAS.patch, jsonMode: true, maxTokens: 9000, signal, requestLabel: chapterProgressLabel(chapter, '局部修复') });
    try {
      const candidate=applyKimiPatch(content,JSON.parse(raw));
      const introduced=artifactDetailIssues(candidate,diagrams).filter(x=>!existing.has(x));
      if(introduced.length){
        if(attempt)return content;
        throw new Error('修改后图示出现新问题，须同时解决。'+introduced.join('。'));
      }
      return candidate;
    }
    catch (error) {
      if (attempt) throw error;
      messages = [...messages, { role: 'user', content: `上一版补丁不能安全应用：${error.message}。重新输出完整补丁，find必须逐字来自原章、唯一、不重叠。` }];
    }
  }
}

async function generateOneChapter(chapter, signal) {
  const generation = project.paper.generation;
  generation.phase = 'chapters';
  generation.currentChapterId = chapter.id;
  generation.message = `正在生成${chapterProgressLabel(chapter)}，完成后会立即保存`;
  generation.activeRequestLabel = chapterProgressLabel(chapter, '写作');
  await saveGenerationCheckpoint();
  const reasoning = ['mechanical','special'].includes(chapter.kind) || ['hardware', 'software'].some(role => hasChapterRole(chapter, role));
  const maxTokens = reasoning ? 16000 : 12000;
  const savedDraft = project.paper.chapters[chapter.id];
  const reusableDraft = savedDraft?.status === 'draft' && savedDraft.draftComplete && savedDraft.inputRevision === project.factRevision;
  const saveDraft = async (text, draftComplete = false) => {
    const previous = project.paper.chapters[chapter.id];
    if (!draftComplete && previous?.content && previous.status === 'stale') {
      // Keep the previous complete version available until the replacement has fully returned.
      previous.draftContent = normalizeChapterText(text, chapter);
      previous.updatedAt = nowIso();
      await saveGenerationCheckpoint();
      return;
    }
    project.paper.chapters[chapter.id] = {
      id: chapter.id, title: chapter.title, kind: chapter.kind, roles: chapter.roles, content: normalizeChapterText(text, chapter),
      status: 'draft', draftComplete, inputRevision: project.factRevision, updatedAt: nowIso(),
    };
    await saveGenerationCheckpoint();
  };
  const raw = reusableDraft ? savedDraft.content : await callAi(paperWritingMessages(Prompts.buildChapterMessages({ project, chapter, outline: project.paper.outline, artifacts: project.paper.artifacts, completedDigest: completedDigest() }), chapter), {
    reasoning, maxTokens, signal, requestLabel: chapterProgressLabel(chapter, '写作'), task: 'chapter',
    onPartial: text => saveDraft(text),
  });
  let content = synchronizePaperOrganization(normalizeChapterText(raw, chapter),chapter,project.paper.outline);
  if (countBodyChars(content) < Math.min(700,(chapter.targetCharacters || 1500)*.55)) throw new Error(`第${chapter.id}章返回内容过短，未覆盖已保存内容`);
  // Save before repair: pausing or losing the network during repair must not discard returned prose.
  await saveDraft(content, true);
  try {
    content = await ensureChapterStructureAndArtifacts(chapter, content, signal);
  } catch (error) {
    if (signal.aborted) throw error;
    project.paper.quality.aiIssues = [
      ...(project.paper.quality.aiIssues || []),
      { id: makeId('chapter-quality-warning'), severity: 'warning', type: 'artifact-repair', chapterId: chapter.id, message: '第' + chapter.id + '章正文已返回，但图表补强暂未完成：' + (error.message || 'API请求失败'), source: 'system' },
    ];
    generation.message = '第' + chapter.id + '章正文已保存，图表补强稍后自动处理';
    await saveGenerationCheckpoint();
  }
  content = synchronizePaperOrganization(synchronizeArtifactPresentation(content, (project.paper.artifacts || []).filter(item => item.chapterId === chapter.id)),chapter,project.paper.outline);
  if (countBodyChars(content) < Math.min(700,(chapter.targetCharacters || 1500)*.55)) throw new Error(`第${chapter.id}章返回内容过短，未覆盖已保存内容`);
  project.paper.chapters[chapter.id] = {
    id: chapter.id,
    title: chapter.title,
    kind: chapter.kind,
    roles: chapter.roles,
    content,
    status: 'complete',
    inputRevision: project.factRevision,
    updatedAt: nowIso(),
  };
  if (hasChapterRole(chapter, 'introduction')) synchronizeReferenceOrder();
  generation.completedChapterIds = unique([...(generation.completedChapterIds || []), chapter.id]);
  generation.currentChapterId = '';
  generation.message = `${chapterProgressLabel(chapter)}已保存`;
  await saveGenerationCheckpoint();
}

async function expandBodyIfNeeded(signal) {
  let passes = 0;
  const requiredBodyChars = Math.ceil(desiredBodyChars() * .9);
  while (totalBodyChars() < requiredBodyChars && passes < 3) {
    passes += 1;
    const candidates = project.paper.outline.filter(chapter => ['hardware', 'software', 'test'].some(role => hasChapterRole(chapter, role)) && project.paper.chapters[chapter.id]?.content);
    const target = candidates.sort((a, b) => countBodyChars(project.paper.chapters[a.id]?.content) - countBodyChars(project.paper.chapters[b.id]?.content))[0];
    if (!target) break;
    const saved = project.paper.chapters[target.id];
    const missing = requiredBodyChars - totalBodyChars();
    const generation = project.paper.generation;
    generation.phase = 'expand';
    generation.currentChapterId = target.id;
    generation.activeRequestLabel = chapterProgressLabel(target, '补充分析');
    generation.message = `正文距离${requiredBodyChars.toLocaleString('zh-CN')}字目标还差约${missing.toLocaleString('zh-CN')}字，正在补充必要设计分析`;
    await saveGenerationCheckpoint();
    const raw = await callAi([
      { role: 'system', content: '你是单片机本科论文补写编辑。只输出可插入指定章节最后一个实质分析小节末尾、本章小结之前的正文段落，不输出新标题、总结、图表或写作说明。必须补充新的设计依据、参数分析或实现细节，不得重复原文，不得改变确认的器件、引脚和功能。' },
      { role: 'user', content: JSON.stringify({ title: project.title, chapter: { id: target.id, title: target.title, kind: target.kind, requiredSections:target.sections }, ...Prompts.chapterContext?.(project,target), referencePolicy:Prompts.referenceWritingPolicy?.(project,target), testInfo: project.paper.materials?.testInfo || '未提供', confirmedFacts: Prompts.factsForWriting(project.paper.factSheet), desiredAdditionalCharacters: Math.min(2600, Math.max(1200, missing)), existingChapter: saved.content }, null, 2) },
    ], { reasoning: false, task: 'chapter', maxTokens: 8000, signal, requestLabel: chapterProgressLabel(target, '补写') });
    const addition = normalizeChapterText(raw, target);
    if (countBodyChars(addition) < 500) break;
    saved.content = synchronizeArtifactPresentation(insertChapterSupplement(saved.content, addition, target), (project.paper.artifacts || []).filter(item => item.chapterId === target.id));
    saved.updatedAt = nowIso();
    await saveGenerationCheckpoint();
  }
  project.paper.generation.currentChapterId = '';
}

function abstractPolicyIssues(abstractCn = '', abstractEn = '') {
  const combined = `${abstractCn}\n${abstractEn}`;
  const issues = [];
  const models = unique((project.paper.factSheet?.devices || []).map(device => device.model).filter(model => String(model).length >= 3 && /[a-zA-Z].*\d|\d.*[a-zA-Z]/.test(model)));
  const escapedModels = models.map(model => String(model).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if ((escapedModels.length && new RegExp(escapedModels.join('|'), 'i').test(combined)) || /\b(?:STM32[A-Z0-9-]*|STC\d+[A-Z0-9-]*|AT89[A-Z0-9-]*|DHT\d+|DS18B20|ESP[-_]?0?1S?|ESP8266|HC[-_]?SR\d+|MQ[-_]?\d+|SG90)\b/i.test(combined)) issues.push('摘要出现具体器件或芯片型号');
  if (/\bP[A-H]\d{1,2}\b|\bGPIO[A-Z0-9_]*\b|\b(?:TIM|USART|I2C|SPI)\d+_[A-Z]+\b/i.test(combined)) issues.push('摘要出现具体引脚、外设实例或寄存器式信息');
  if (/\d+(?:\.\d+)?\s*(?:%|℃|°C|V|mV|A|mA|ms|s|秒|毫秒|次|小时|h|Hz|kHz|MHz|cm|mm|m)(?![A-Za-z0-9])/i.test(combined)) issues.push('摘要出现带单位的具体测试或阈值数据');
  return issues;
}

function frontMatterPolicyIssues(result = {}) {
  const issues = abstractPolicyIssues(result.abstractCn, result.abstractEn);
  issues.push(...(Prompts.frontLanguageIssues?.(result,project.paper.factSheet)||[]));
  const traces=Prompts.editingTraces?.([result.abstractCn,result.abstractEn,result.acknowledgment].join('\n'));
  if(traces?.length)issues.push('前置页存在编辑痕迹：'+traces[0]+'。直接写研究范围、工作机制或判据，保留实际故障。');
  // 仅匹配整段占位内容。标题后有正文、致谢较短或项目缺少试验资料都不应误判。
  const isPlaceholder = (value, keyword = false) => {
    if (typeof value !== 'string') return true;
    const token = value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const content = keyword ? token : token.replace(/^(?:(?:english)?(?:paper|thesis)?title|(?:english)?abstract|acknowledg(?:e)?ments?|英文(?:题目|标题|摘要)|致谢)/, '');
    if (!content || /^(?:todo|tbd|tba|none|null|undefined|placeholder|objectobject|xxx+|无|暂无|略|占位符?|待(?:填写?|补充|完善|生成|撰写|定)|未(?:填写?|生成|提供))$/.test(content)) return true;
    if (keyword) return /^(?:keywords?|关键词|关键字)[0-9一二三四五]*$/.test(content) || /^\s*n\/a\s*$/i.test(value);
    return /^(?:na|here|text|content|内容|正文)$/.test(content);
  };
  const observation=Prompts.recordConflict?.(project.paper.materials?.testInfo,[result.abstractCn,result.abstractEn].join('\n'));
  if(observation)issues.push(observation);
  if(!Prompts.hasTestRecords(project.paper.materials?.testInfo) && Prompts.unsupportedTestClaim([result.abstractCn,result.abstractEn].join('\n')))issues.push('摘要缺少实测记录支持，改述功能设计、验证方法与判据');
  if (!Prompts.hasTestRecords(project.paper.materials?.testInfo) && /未形成实测结论|资料未提供|未提供(?:测试记录|实测数据|原理图|源程序)|no measured conclusions? (?:are|were) formed/i.test([result.abstractCn,result.abstractEn].join('\n'))) {
    issues.push('请用可验证的设计范围和判据概括结论，避免描述资料收集过程。保留实际限制，不得声称已实测。');
  }
  const abstractCn = String(result.abstractCn || '').trim();
  const abstractEn = String(result.abstractEn || '').replace(/^\W*(?:english\s*)?abstract\b/i, '');
  if (isPlaceholder(result.abstractEn) || !/[a-z]{3}/i.test(abstractEn)) issues.push('请补齐与中文摘要对应的英文摘要');
  const abstractLength = abstractCn.replace(/\s+/g, '').length;
  // Match the DOCX exporter. Some models separate paragraphs with a single LF.
  const abstractParagraphs = abstractCn.split(/\n\s*\n/.test(abstractCn)?/\n\s*\n/:/\n/).map(item => item.trim()).filter(Boolean);
  if (abstractLength < 300 || abstractLength > 500) issues.push(`中文摘要应控制在300至500字，当前约${abstractLength}字`);
  if (abstractParagraphs.length < 2 || abstractParagraphs.length > 3) issues.push('中文摘要应分为2至3个自然段');
  const titleEn = String(result.titleEn || '').trim();
  const keywordsCn = String(result.keywords || '').split(/[；;]/).map(item => item.trim()).filter(Boolean);
  const keywordsEn = String(result.keywordsEn || '').split(/[;；]/).map(item => item.trim()).filter(Boolean);
  if (isPlaceholder(result.titleEn) || !/[A-Za-z]{3}/.test(titleEn) || /[\u3400-\u9fff]/.test(titleEn)) issues.push('英文论文题目缺失、仅有占位文字或含有中文，请根据中文题目补齐');
  if (keywordsCn.length < 3 || keywordsCn.length > 5 || keywordsEn.length !== keywordsCn.length) issues.push('中英文关键词必须各3至5个且数量、顺序对应');
  else if ([...keywordsCn, ...keywordsEn].some(item => isPlaceholder(item, true))) issues.push('中英文关键词包含占位文字，请替换为与课题对应的关键词');
  if (isPlaceholder(result.acknowledgment)) issues.push('请补齐致谢正文，结合本课题的具体设计过程表达感谢');
  return unique(issues);
}

function formatEnglishKeywords(value) {
  return globalThis.PaperDocx?.normalizeEnglishKeywords?.(value) ?? String(value || '').trim();
}

async function generateExtras(signal) {
  const generation = project.paper.generation;
  generation.phase = 'extras';
  generation.activeRequestLabel = '生成英文题目与中英文摘要';
  generation.message = '正在依据完整正文生成英文题目、中英文摘要、关键词和致谢';
  await saveGenerationCheckpoint();
  const raw = await callAi(paperWritingMessages(Prompts.buildExtrasMessages(project)), { reasoning: false, maxTokens: 5500, jsonMode: true, signal, requestLabel: '英文题目与中英文摘要' });
  let result = await parseAiJson(raw, { signal, requestLabel: '摘要整理', maxTokens: 5500 });
  result=Prompts.prepareFrontMatter?.(result) ?? result;
  let policyIssues = frontMatterPolicyIssues(result);
  if (policyIssues.length && !Prompts.englishAbstractJob?.(result,policyIssues)) {
    generation.activeRequestLabel = '修正摘要表达';
    generation.message = '正在核对中英文摘要、验证依据和关键词';
    await saveGenerationCheckpoint();
    try {
      const repairedRaw = await callAi([
        { role: 'system', content: Prompts.abstractRepairGuide+'你是本科论文摘要编辑。请保持英文题目、中英文摘要、中英文关键词和致谢字段完整，只修复列出的问题。英文题目准确对应中文题目。中文摘要严格控制在300至500字并分为2至3个自然段，只概述研究目的、总体方法、主要功能、验证方式和结论，不展开器件选型、接线、程序步骤或调试过程；英文摘要语义一致。禁止具体器件型号、芯片料号、引脚、寄存器、函数名、阈值和任何带单位的具体测试数据；使用“微控制器、传感器、显示模块、无线通信模块”等类别名称。中英文关键词各3至5个且含义、顺序对应。不要引用文献、图表或章节。致谢不出现人名、学校名、单位名和模板化开头。只返回与原结构一致的JSON。' },
        { role: 'user', content: JSON.stringify({ title: project.title, problems: policyIssues, compression:Prompts.frontRepairPlan?.(result,policyIssues), testInfo: project.paper.materials?.testInfo || '', existing: result }, null, 2) },
      ], { reasoning: false, maxTokens: 5500, jsonMode: true, signal, requestLabel: '摘要质量补强' });
      const parsed = await parseAiJson(repairedRaw, { signal, requestLabel: '摘要质量补强', maxTokens: 5500 });
      const candidate=Prompts.prepareFrontMatter?.(parsed) ?? parsed;
      const nextIssues = frontMatterPolicyIssues(candidate);
      if (Prompts.canUseFrontMatterRevision(result,candidate,policyIssues,nextIssues)) {
        result=candidate;
        policyIssues=nextIssues;
      }
    } catch(error) {
      if(signal?.aborted || error?.name==='AbortError')throw error;
      generation.message='摘要补强未完成，已保留首稿并交由终审核对';
    }
  }
  project.paper.titleEn = String(result.titleEn || project.paper.titleEn || '').trim();
  project.paper.abstractCn = String(result.abstractCn || '').trim();
  project.paper.abstractEn = String(result.abstractEn || '').trim();
  project.paper.keywords = String(result.keywords || '').trim();
  project.paper.keywordsEn = formatEnglishKeywords(result.keywordsEn);
  project.paper.acknowledgment = String(result.acknowledgment || '').trim();
  project.paper.quality.abstractPolicyIssues = policyIssues;
  await saveGenerationCheckpoint();
}

function applyAuditRepairs(audit) {
  let repaired = 0;
  for (const issue of audit.issues || []) {
    if (!issue.repairable || !issue.chapterId || !issue.find || !issue.replace) continue;
    const chapter = project.paper.chapters[String(issue.chapterId)];
    if (!chapter?.content) continue;
    const occurrences = chapter.content.split(issue.find).length - 1;
    if (occurrences !== 1) continue;
    const candidate = chapter.content.replace(issue.find, () => issue.replace);
    const chapterArtifacts = (project.paper.artifacts || []).filter(item => item.chapterId === String(issue.chapterId));
    const normalized = synchronizeArtifactPresentation(candidate, chapterArtifacts);
    // A proposed caption/number change can be reverted by the fixed artifact ledger.
    // Such a patch did not fix the manuscript and must remain in the final issue list.
    if (normalized === chapter.content || (normalized.includes(issue.find) && !normalized.includes(issue.replace))) continue;
    if (countBodyChars(normalized) < Math.floor(countBodyChars(chapter.content) * 0.78) ||
        lostPlannedItems(issue.chapterId, chapter.content, normalized, chapterArtifacts).length) continue;
    // Reject a reviewer's textual fix if it would break a required diagram:
    // in particular a continuous main loop still ends each scheduling cycle.
    if(chapterArtifacts.length && /-->|flowchart|mermaid|【非正文|\(\[结束\]\)/i.test(issue.find+issue.replace)){
      const previous = new Set(artifactDetailIssues(chapter.content,chapterArtifacts));
      if(artifactDetailIssues(normalized,chapterArtifacts).some(problem=>!previous.has(problem)))continue;
    }
    chapter.content = normalized;
    chapter.updatedAt = nowIso();
    issue.autoRepaired = true;
    repaired += 1;
  }
  return repaired;
}

async function runFinalAudit(signal, { allowRepairs = false, publishAsFinal = false } = {}) {
  const generation = project.paper.generation;
  const auditStamp = inputStamp({ messages: Prompts.buildAuditMessages(project), model: paperApiConfig().reasoningModel || paperApiConfig().chatModel });
  if (publishAsFinal && project.paper.quality.auditInputStamp === auditStamp && generation.auditCompleted) {
    // The exact same final manuscript was already reviewed. Reuse only an identical snapshot.
    project.paper.quality.auditStage = 'final';
    await saveGenerationCheckpoint();
    return { issues: project.paper.quality.aiIssues || [], repaired: 0, completed: true, cached: true };
  }
  generation.phase = 'audit';
  generation.activeRequestLabel = '技术一致性复核';
  generation.message = '只检查硬件矛盾、跨章重复、图表和测试问题，不再整章重写';
  await saveGenerationCheckpoint();
  try {
    const raw = await callAi(isKimiWorkflow() ? buildKimiAuditMessages(project) : Prompts.buildAuditMessages(project), { reasoning: true, maxTokens: isKimiWorkflow() ? 5000 : 9000, jsonMode: true, signal, requestLabel: '技术一致性复核' });
    const audit = await parseAiJson(raw, { signal, requestLabel: '技术一致性复核', maxTokens: 9000 });
    const issues = mergeFinalQualityIssues([], Array.isArray(audit.issues) ? audit.issues.slice(0, 16).map((item, index) => ({ id: `ai-audit-${index + 1}`, severity: item.severity === 'blocking' ? 'blocking' : 'warning', type: item.type || 'technical', chapterId: /^(?:摘要|中文摘要|英文摘要|关键词|致谢|前置页|abstract(?:cn|en)?|front(?:matter)?|acknowledgment)$/i.test(String(item.chapterId||'').trim()) ? '' : String(item.chapterId || '').trim().replace(/^第\s*(\d+)\s*章.*$/,'$1'), message: String(item.message || '').trim(), repairable: Boolean(item.repairable), find: String(item.find || ''), replace: String(item.replace || ''), source: 'ai' })).filter(item => item.message) : []);
    const repaired = allowRepairs ? applyAuditRepairs({ issues }) : 0;
    if (repaired) synchronizeAllArtifactPresentation();
    project.paper.quality.aiSummary = String(audit.summary || '').trim();
    project.paper.quality.aiIssues = issues.filter(issue => !issue.autoRepaired);
    project.paper.quality.autoRepaired = repaired;
    project.paper.quality.auditStage = publishAsFinal ? 'final' : 'pre-repair';
    project.paper.quality.aiCheckedAt = nowIso();
    project.paper.quality.auditInputStamp = auditStamp;
    generation.auditCompleted = true;
    await saveGenerationCheckpoint();
    return { issues, repaired, completed: true };
  } catch (error) {
    if (signal.aborted) throw error;
    project.paper.quality.aiIssues = mergeFinalQualityIssues([], [
      ...(project.paper.quality.aiIssues || []).filter(issue => issue.type !== 'audit'),
      ...(publishAsFinal ? [{ id: makeId('issue'), severity: 'warning', type: 'audit', chapterId: '', message: `最终技术复检暂未完成：${error.message}`, source: 'system' }] : []),
    ]);
    project.paper.quality.auditStage = publishAsFinal ? 'final-incomplete' : 'pre-repair-incomplete';
    generation.auditCompleted = false;
    await saveGenerationCheckpoint();
    return { issues: project.paper.quality.aiIssues, repaired: 0, completed: false };
  }
}

function tableRowGroups(text) {
  const groups = [];
  let current = [];
  String(text || '').split('\n').forEach(line => {
    if (/^\s*\|.*\|\s*$/.test(line)) current.push(line);
    else if (current.length) { groups.push(current); current = []; }
  });
  if (current.length) groups.push(current);
  return groups;
}

function longProseParagraphIssues(text, maximum = 380) {
  const clean = String(text || '')
    .replace(/```mermaid[\s\S]*?```/gi, '\n\n')
    .replace(/【非正文(?:·[^】]*)?】[\s\S]*?【非正文结束】/g, '\n\n');
  const issues = [];
  clean.split(/\n{2,}/).forEach(block => {
    const paragraph = block.trim();
    if (!paragraph || /^\d+(?:[.．]\d+){1,2}\s+[^\n]+$/.test(paragraph)) return;
    if (/^\s*\|.*\|\s*$/m.test(paragraph) || /^(?:图|表)\s*\d+/m.test(paragraph)) return;
    const length = paragraph.replace(/\s+/g, '').length;
    if (length > maximum) issues.push(`存在${length}字的连续长段，应按观点转换拆分且单段不超过${maximum}字`);
  });
  return unique(issues).slice(0, 4);
}

function localQualityIssues() {
  const issues = [];
  const outline = project.paper.outline || [];
  const chapters = project.paper.chapters || {};
  const bodyChars = totalBodyChars();
  const requiredBodyChars = Math.ceil(desiredBodyChars() * .9);
  if (bodyChars > Math.ceil(desiredBodyChars()*1.1)) issues.push({id:'body-long',severity:'warning',chapterId:'',message:'正文超过目标字数的 110%，建议精简重复说明'});
  if (bodyChars < requiredBodyChars) issues.push({ id: 'body-length', severity: 'blocking', chapterId: '', message: `正文有效字数为${bodyChars.toLocaleString('zh-CN')}，低于目标范围下限${requiredBodyChars.toLocaleString('zh-CN')}字` });
  outline.forEach(chapter => {
    const saved = chapters[chapter.id];
    if (!saved?.content || saved.inputRevision !== project.factRevision) issues.push({ id: `missing-${chapter.id}`, severity: 'blocking', chapterId: chapter.id, message: `第${chapter.id}章尚未按当前资料生成完成` });
  });

  const seenParagraphs = new Map();
  activeChapterRecords(project.paper).forEach(chapter => {
    const text = String(chapter.content || '');
    (Prompts.citationSupportIssues?.(chapter,project.paper.referenceRecords,text)||[]).forEach((message,index)=>
      issues.push({id:'citation-support-'+chapter.id+'-'+index,chapterId:chapter.id,severity:'blocking',message}));
    (Prompts.engineeringIssues?.(project.paper.factSheet,text)||[]).forEach((message,index)=>
      issues.push({id:'technical-'+chapter.id+'-'+index,chapterId:chapter.id,severity:'blocking',message}));
    text.split(/\n{2,}/).map(paragraph => paragraph.replace(/\s+/g, '').replace(/^#{1,6}/, '')).filter(paragraph => paragraph.length >= 100 && !paragraph.startsWith('【')).forEach(paragraph => {
      const key = paragraph.slice(0, 180);
      if (seenParagraphs.has(key) && seenParagraphs.get(key) !== chapter.id) issues.push({ id: makeId('duplicate'), severity: 'blocking', chapterId: chapter.id, message: `第${chapter.id}章与第${seenParagraphs.get(key)}章存在重复段落` });
      else seenParagraphs.set(key, chapter.id);
    });
    if (/^(?:如图|由图|结合图).*?(?:所示|可知)[。.]?$/m.test(text)) issues.push({ id: `figure-line-${chapter.id}`, severity: 'warning', chapterId: chapter.id, message: `第${chapter.id}章存在单独成段的“如图所示”，应融入分析句` });
    if (Prompts.mentionsUnfinishedWork(text)) issues.push({ id: `self-disclose-${chapter.id}`, severity: 'warning', repairable: false, chapterId: chapter.id, message: `第${chapter.id}章提及尚未验证的内容，请对照实际完成范围核对并保留真实限制` });
    internalDuplicateIssues(text).forEach((message, index) => issues.push({ id: `internal-duplicate-${chapter.id}-${index}`, severity: 'blocking', chapterId: chapter.id, message }));
    crossChapterDuplicateIssues(chapter.id, text).forEach((message, index) => issues.push({ id: `near-duplicate-${chapter.id}-${index}`, severity: 'blocking', chapterId: chapter.id, message }));
    duplicateHeadingIssues(text).forEach((message, index) => issues.push({ id: `duplicate-heading-${chapter.id}-${index}`, severity: 'blocking', chapterId: chapter.id, message }));
    consecutiveVisualIssues(text,Prompts.proseBudget(chapter,project.paper.artifacts).gap).forEach((message, index) => issues.push({ id: `visual-spacing-${chapter.id}-${index}`, severity: 'blocking', chapterId: chapter.id, message }));
    longProseParagraphIssues(text).forEach((message, index) => issues.push({ id: `paragraph-length-${chapter.id}-${index}`, severity: 'blocking', chapterId: chapter.id, message }));
    styleWarnings(text).forEach((message,index)=>{
      const repairable=message.startsWith('相邻句反复用');
      issues.push({id:'style-'+chapter.id+'-'+index,severity:'warning',chapterId:chapter.id,
        message, type:repairable?'repeated-leads':'style',repairable});
    });
    if(cleanDeliveryText(text)!==text.trim())issues.push({id:'editor-note-'+chapter.id,severity:'blocking',chapterId:chapter.id,message:'第'+chapter.id+'章夹有编辑或补图提示，请去除提示并保留图位、数据与事实限制。'});
    for(const [index,trace] of (Prompts.editingTraces?.(text)||[]).entries())issues.push({
      id:'material-note-'+chapter.id+'-'+index,severity:'blocking',chapterId:chapter.id,
      message:'删除资料收集或写作说明“'+trace+'”，直接说明本系统的工作过程、实物参数选取方法或判据，保留实际故障与限制。'});
    (Prompts.softwareControlIssues?.(chapter,text,project.paper.factSheet)||[]).forEach((message,index)=>
      issues.push({id:'software-control-'+chapter.id+'-'+index,severity:'blocking',chapterId:chapter.id,message}));
    const missingHeadings = missingRequiredHeadings(outline.find(c=>String(c.id)===String(chapter.id)) || chapter, cleanDeliveryText(text));
    if (missingHeadings.length) issues.push({ id: `headings-missing-${chapter.id}`, severity: 'blocking', chapterId: chapter.id, message: `第${chapter.id}章缺少目录标题或小节正文：${missingHeadings.join('、')}` });
    organizationCoverageIssues(text,outline,chapter).forEach((message,index)=>issues.push({id:`organization-missing-${index}`,severity:'blocking',chapterId:chapter.id,message}));
    if (/\S[ \t]*【非正文/.test(text) || /【非正文(?:·[^】]*)?】[ \t]*\S/.test(text)) issues.push({ id: `artifact-line-${chapter.id}`, severity: 'warning', chapterId: chapter.id, message: `第${chapter.id}章存在未单独成行的图表提示` });
    tableRowGroups(text).forEach((table, index) => {
      const columns = table[0]?.split('|').filter(Boolean).length || 0;
      if (columns > 5) issues.push({ id: `table-column-${chapter.id}-${index}`, severity: 'blocking', chapterId: chapter.id, message: `第${chapter.id}章有表格超过5列，必须按指标拆分` });
      const limit=hasChapterRole(chapter,'hardware')||hasChapterRole(chapter,'test')?8:10;
      if (table.length > limit+2) issues.push({ id: `table-row-${chapter.id}-${index}`, severity: 'blocking', chapterId: chapter.id, message: `第${chapter.id}章第${index+1}张表超过${limit}行数据，按功能归并同类输入，保留独立条件和真实观测记录` });
    });
  });
  duplicateVisualIssues().forEach((message, index) => issues.push({ id: `duplicate-visual-${index}`, severity: 'blocking', chapterId: message.match(/第(\d+)章/)?.[1] || '', message }));
  artifactCitationLedgerIssues().forEach(issue => issues.push(issue));

  (project.paper.artifacts || []).filter(item => item.type === 'flowchart').forEach(item => {
    const text = String(chapters[item.chapterId]?.content || '');
    const block = artifactInstructionBlock(text, item);
    [...mermaidFlowIssues(block, item.title),...(Prompts.branchProblems?.(block,item,text)||[])].forEach((message, index) => issues.push({ id: `flow-${item.id}-${index}`, severity: 'blocking', chapterId: item.chapterId, message }));
  });
  (project.paper.artifacts || []).filter(item => item.type === 'timing').forEach(item => {
    const text = String(chapters[item.chapterId]?.content || '');
    const block = artifactInstructionBlock(text, item);
    mermaidTimingIssues(block, item.title).forEach((message, index) => issues.push({ id: `timing-${item.id}-${index}`, severity: 'blocking', chapterId: item.chapterId, message }));
  });
  (project.paper.artifacts || []).filter(item => ['device-image', 'result-image', 'circuit', 'system-framework', 'software-architecture', 'comparison-table', 'pin-table', 'test-table'].includes(item.type)).forEach(item => {
    const text = String(chapters[item.chapterId]?.content || '');
    const detail = artifactDetailIssues(text, [item]);
    if (detail.length) issues.push({ id: `artifact-detail-${item.id}`, severity: 'blocking', chapterId: item.chapterId, message: detail[0] });
  });
  (project.paper.artifacts || []).filter(item => item.type === 'formula').forEach(item => {
    const text = String(chapters[item.chapterId]?.content || '');
    if (!/[=＝]/.test(text) || !/(?:式中|其中).*(?:单位|表示)|变量|计算公式/s.test(text)) issues.push({ id: `formula-${item.id}`, severity: 'warning', chapterId: item.chapterId, message: `${item.title}缺少变量、单位或用途说明` });
  });
  (project.paper.artifacts || []).filter(item => item.type === 'system-framework').forEach(item => {
    const text = String(chapters[item.chapterId]?.content || '');
    if (!/系统总体.*(?:框架|结构)图|总体功能框架图/.test(text)) issues.push({ id: `framework-${item.id}`, severity: 'warning', chapterId: item.chapterId, message: '系统总体功能框架图尚未明确预留' });
  });
  const testChapter = findRoleChapter(outline,'test');
  const conclusion=findRoleChapter(outline,'conclusion');
  const observation=conclusion && Prompts.recordConflict?.(project.paper.materials?.testInfo,chapters[conclusion.id]?.content);
  if(observation)issues.push({id:'conclusion-records',severity:'blocking',chapterId:conclusion.id,message:observation});
  if(conclusion && !Prompts.hasTestRecords(project.paper.materials?.testInfo) && Prompts.unsupportedTestClaim(chapters[conclusion.id]?.content))
    issues.push({id:'conclusion-evidence',severity:'blocking',chapterId:conclusion.id,message:'结论引用了未提供的实测结果，请按实际资料说明设计范围与验证方法'});
  if (testChapter) {
    const text = String(chapters[testChapter.id]?.content || '');
    (Prompts.testContextIssues?.(project,testChapter,text) || []).forEach((message,index)=>
      issues.push({id:'test-conditions-'+index,chapterId:testChapter.id,severity:/设置状态下的消音|预期响应表内|操作记录中有|取消修改后若通过输出|同一小节既有单路|阈值变更试验|单点操作不能验证|独立通道测试时|验证静音清除|不同测试表重复|测试正文复述软件章/.test(message)?'blocking':'warning',message}));
    if (!/^\s*\|.*\|\s*$/m.test(text)) issues.push({ id: 'test-table', severity: 'blocking', chapterId: testChapter.id, message: '测试章节缺少功能验证表' });
    if (!Prompts.hasTestRecords(project.paper.materials?.testInfo) && Prompts.unsupportedTestClaim(text)) {
      issues.push({ id: 'test-data', severity: 'blocking', chapterId: testChapter.id, message: '未提供实测依据，请按功能写操作、预期响应及判定标准，删除无依据的测量结论' });
    }
  }

  for (const hardwareChapter of outline.filter(chapter => hasChapterRole(chapter, 'hardware'))) {
    const text = String(chapters[hardwareChapter.id]?.content || '');
    if (!hasChapterRole(hardwareChapter, 'overall') && /【非正文·Mermaid图：[^】]*(?:系统硬件组成|硬件总体结构|硬件框架)[^】]*】/.test(text)) issues.push({ id: `hardware-duplicate-framework-${hardwareChapter.id}`, severity: 'blocking', chapterId: hardwareChapter.id, message: '硬件电路小节不应重复总体框架图，只保留总体方案中的一张系统总体功能框架图' });
    if (/\|[^\n|]*信号方向[^\n|]*\|/.test(text)) issues.push({ id: 'pin-table-direction', severity: 'blocking', chapterId: hardwareChapter.id, message: '引脚关系表不应包含“信号方向”列' });
  }

  const intro = findRoleChapter(outline, 'introduction');
  const introText = String(chapters[intro?.id]?.content || '');
  const expectedRefs = project.paper.referenceRecords?.length || 0;
  const citations = [...introText.matchAll(/\[(\d+)\]/g)].map(match => Number(match[1]));
  const nonIntroCitation = outline.filter(item => item.id !== intro?.id).some(item => /(?<![A-Za-z0-9_\]])\[\d+\]/.test(chapters[item.id]?.content || ''));
  if (expectedRefs && citationOutsideReview(introText)) issues.push({id:'review-citation',severity:'blocking',chapterId:intro?.id||'1',message:'请将引用移至第一章国内外研究现状小节'});
  if (nonIntroCitation) issues.push({ id: 'citation-boundary', severity: 'blocking', chapterId: '', message: '参考文献引用出现在第一章以外的章节' });
  if (expectedRefs && citations.length !== expectedRefs) issues.push({ id: 'citation-count', severity: 'blocking', chapterId: intro?.id || '1', message: `第一章应依次引用${expectedRefs}篇文献，当前识别到${citations.length}处` });
  if (citations.some((number, index) => number !== index + 1) || new Set(citations).size !== citations.length) issues.push({ id: 'citation-order', severity: 'blocking', chapterId: intro?.id || '1', message: '正文引用编号没有按[1]、[2]顺序且每篇只引用一次' });
  if (/\[\d+\s*[-,，、]\s*\d+\]|\[\d+\]\s*\[\d+\]/.test(introText)) issues.push({ id: 'citation-group', severity: 'blocking', chapterId: intro?.id || '1', message: '存在一处同时引用多篇文献的情况' });
  const namesNotice = authorNameReminder(project.paper.referenceRecords || []);
  if (namesNotice) issues.push({id:'reference-author-names', severity:'warning', chapterId:'',message:namesNotice,repairable:false});
  if (typeof Rules.validateReferences === 'function') {
    try {
      const referenceResult = Rules.validateReferences({ references: project.paper.referenceRecords || [], chapters, requireAllSelected: true });
      const reliableReferenceCodes = new Set(['reference_publication_incomplete', 'citation_grouped', 'multiple_citations_in_sentence', 'citation_outside_ch1', 'citation_sequence', 'citation_repeated', 'citation_unknown', 'reference_unused', 'citation_author_mismatch', 'citation_title_mismatch', 'citation_token_unresolved', 'citation_token_unknown']);
      (referenceResult.errors || []).filter(item => reliableReferenceCodes.has(item.code)).forEach((item, index) => issues.push({ id: `reference-${item.code || index}`, severity: 'blocking', chapterId: item.chapter ? String(item.chapter) : '', message: item.message || String(item) }));
    } catch (error) {
      issues.push({ id: 'reference-validator', severity: 'warning', chapterId: '', message: '参考文献完整性检查暂未完成' });
    }
  }
  if (!project.paper.titleEn || !/[A-Za-z]{3}/.test(project.paper.titleEn) || /[\u3400-\u9fff]/.test(project.paper.titleEn)) issues.push({ id: 'english-title', severity: 'blocking', chapterId: '', message: '英文论文题目尚未正确生成' });
  for (const [name, value] of [['中文摘要', project.paper.abstractCn], ['英文摘要', project.paper.abstractEn]]) {
    styleWarnings(value).forEach((message, index) => issues.push({
      id: 'style-' + name + '-' + index, severity: 'warning', chapterId: '', message: name + ' · ' + message, repairable: false,
    }));
  }
  if (!project.paper.abstractCn || !project.paper.abstractEn) issues.push({ id: 'abstract', severity: 'warning', chapterId: '', message: '中英文摘要尚未生成完成' });
  if (!project.paper.keywords || !project.paper.keywordsEn) issues.push({ id: 'keywords-bilingual', severity: 'blocking', chapterId: '', message: '中英文关键词尚未完整生成' });
  const keywordsCn = String(project.paper.keywords || '').split(/[；;]/).map(item => item.trim()).filter(Boolean);
  const keywordsEn = String(project.paper.keywordsEn || '').split(/[;；]/).map(item => item.trim()).filter(Boolean);
  if (keywordsCn.length && (keywordsCn.length < 3 || keywordsCn.length > 5 || keywordsEn.length !== keywordsCn.length)) issues.push({ id: 'keywords-pairing', severity: 'blocking', chapterId: '', message: '中英文关键词应各3至5个，并保持数量和顺序对应' });
  frontMatterPolicyIssues(frontMatterSnapshot()).forEach((message, index) =>
    issues.push({ id: `abstract-policy-${index}`, severity: 'blocking', chapterId: '', message }));
  if (/时光荏苒|光阴似箭|白驹过隙|(?:感谢|感激)(?:我的|本人的)?(?:导师|指导教师)?[王李张刘陈杨黄赵吴周徐孙马朱胡郭何高林罗郑梁谢宋唐许韩冯邓曹曾彭萧肖田董袁潘于蒋蔡余杜叶程苏魏吕丁沈任姚卢傅钟姜崔谭邱陆汪范金石廖贾夏韦付方白邹孟熊秦邵江尹薛闫段雷侯龙史陶黎贺顾毛郝龚][\u4e00-\u9fa5]{1,2}(?:教授|老师|同学)/.test(project.paper.acknowledgment || '')) issues.push({ id: 'acknowledgment', severity: 'warning', chapterId: '', message: '致谢存在模板化开头或疑似人名' });
  return uniqueQualityIssues(issues);
}

function uniqueQualityIssues(issues) {
  const seen = new Set();
  return issues.filter(issue => {
    const key = `${issue.chapterId}|${issue.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function runLocalQuality({ publish = true } = {}) {
  const local = localQualityIssues();
  const combined = mergeFinalQualityIssues(local, project.paper.quality.aiIssues || []);
  const result = { ...project.paper.quality, issues: combined, bodyChars: totalBodyChars() };
  if (publish) {
    project.paper.quality.engineVersion = QUALITY_ENGINE_VERSION;
    project.paper.quality.issues = combined;
    project.paper.quality.bodyChars = result.bodyChars;
    project.paper.quality.checkedAt = nowIso();
    project.paper.quality.resultStage = 'final';
    project.paper.quality.reportInputStamp = qualityReportInputStamp();
  }
  return result;
}

function qualityReportInputStamp() {
  const paper = project.paper;
  return inputStamp({
    version: QUALITY_ENGINE_VERSION, projectId: project.id, factRevision: project.factRevision, target: desiredBodyChars(),
    outline: paper.outline, chapters: paper.chapters, artifacts: paper.artifacts, facts: paper.factSheet,
    frontMatter: frontMatterSnapshot(), references: paper.referenceRecords, aiIssues: paper.quality.aiIssues,
  });
}

function currentQualityReport() {
  const quality = project?.paper?.quality;
  if (!quality) return null;
  // Rebuild saved local findings against the actual final manuscript, including on reload.
  // Keep AI findings from the latest audit; never append the pre-repair local history.
  if (quality.checkedAt && project.paper.generation.status !== 'running' && quality.reportInputStamp !== qualityReportInputStamp()) {
    runLocalQuality();
  }
  return { ...quality, issues: mergeFinalQualityIssues(quality.issues || []) };
}

function frontMatterSnapshot() {
  return {
    titleEn: project.paper.titleEn,
    abstractCn: project.paper.abstractCn,
    abstractEn: project.paper.abstractEn,
    keywords: project.paper.keywords,
    keywordsEn: project.paper.keywordsEn,
    acknowledgment: project.paper.acknowledgment,
  };
}

async function repairFrontMatterIssues(problems, signal,{verifyAudit=false}={}) {
  const before = frontMatterSnapshot();
  const beforeIssues = frontMatterPolicyIssues(before);
  const translate=Boolean(Prompts.frontLanguageIssues?.(before,project.paper.factSheet)?.length);
  const shorten=String(before.abstractCn||'').replace(/\s/g,'').length>500;
  // Reconstruct from the facts instead of echoing both overlength abstracts.
  const englishJob=Prompts.englishAbstractJob?.(before,problems);
  if(englishJob){
    const label='分段精简英文摘要';
    const raw=await callAi(englishJob.messages,{task:'condense',schema:AI_SCHEMAS.condense,jsonMode:true,reasoning:false,signal,maxTokens:1700,requestLabel:label});
    const reply=await parseAiJson(raw,{signal,requestLabel:label,maxTokens:1700});
    const text=Prompts.assembleEnglishAbstract(englishJob,reply);
    if(!text)return false;
    const after={...before,abstractEn:Prompts.prepareManuscriptProse(text,{paragraphs:false})};
    const afterIssues=frontMatterPolicyIssues(after);
    if(!Prompts.canUseFrontMatterRevision(before,after,beforeIssues,afterIssues))return false;
    project.paper.abstractEn=after.abstractEn;
    project.paper.quality.abstractPolicyIssues=afterIssues;
    return true;
  }
  const existing=shorten ? {
    titleEn:before.titleEn, keywords:before.keywords,keywordsEn:before.keywordsEn,acknowledgment:before.acknowledgment,
    keyPoints:before.abstractCn.split(/[。；\n]+/).map(sentence=>sentence.trim()).filter(Boolean),
  } : before;
  const editBrief=shorten?'本次需重新概括。keyPoints是取材清单，选取主线归纳，禁止逐条翻译或照抄。中文首段两句，第二段三句，第三段两句，合计约350个汉字。核对长度再独立写出对应的简明英文摘要，约180词。': '';
  const raw = await callAi([
    { role: 'system', content: Prompts.abstractRepairGuide+editBrief+'优先解决problems所指的范围或事实矛盾，不能因为摘要格式合格而保留错误。依据confirmedFacts写明实际解决的问题和功能边界，排除没有对应设计措施的背景主张。中英文同步修订，清晰区分运行条件与解决的问题。你是本科论文前置内容修复编辑。保持JSON字段完整。中文摘要严格300至500字并分2至3个自然段，只概述研究目的、总体方法、主要功能、验证方式和结论，不展开器件、接线、程序或调试细节；不得出现具体型号、引脚和带单位数据。英文摘要与中文摘要含义一致。英文题目准确，中英文关键词各3至5个且顺序对应。致谢不出现人名、学校名、单位名或模板化开头。只返回JSON。' },
    { role: 'user', content: JSON.stringify({ title: project.title, problems, confirmedFacts:Prompts.factsForWriting?.(project.paper.factSheet), compression:Prompts.frontRepairPlan?.(before,problems), testInfo:project.paper.materials?.testInfo || '', existing }, null, 2) },
  ], { reasoning: shorten || translate, maxTokens: 5200, jsonMode: true, signal, requestLabel: '自动修复摘要与关键词', timeoutMs: shorten||translate?240000:100000 });
  const parsed = await parseAiJson(raw, { signal, requestLabel: '摘要与关键词修复', maxTokens: 5200 });
  const result=Prompts.prepareFrontMatter?.(parsed) ?? parsed;
  const after = {
    titleEn: String(result.titleEn || '').trim(), abstractCn: String(result.abstractCn || '').trim(), abstractEn: String(result.abstractEn || '').trim(),
    keywords: String(result.keywords || '').trim(), keywordsEn: formatEnglishKeywords(result.keywordsEn), acknowledgment: String(result.acknowledgment || '').trim(),
  };
  const afterIssues=frontMatterPolicyIssues(after);
  const addressesAudit=verifyAudit && !afterIssues.length && Object.keys(after).some(key=>after[key]!==before[key]);
  if (!addressesAudit && !Prompts.canUseFrontMatterRevision(before,after,beforeIssues,afterIssues)) return false;
  Object.assign(project.paper, after);
  project.paper.quality.abstractPolicyIssues=afterIssues;
  return true;
}

async function repairChapterBlockingIssues(chapter, problems, signal) {
  const saved = project.paper.chapters[chapter.id];
  if (!saved?.content) return false;
  const before = saved.content;
  const beforeCount = localQualityIssues().filter(issue => issue.severity === 'blocking' && issue.chapterId === chapter.id).length;
  const referenceSnapshot = hasChapterRole(chapter, 'introduction') ? { records: clone(project.paper.referenceRecords || []), text: project.paper.materials.referencesText } : null;
  const usePatch = isKimiWorkflow() || (resolveAiProfile(paperApiConfig()).id === 'deepseek' && (problems.length <= 3 || (problems.length<=8 && problems.every(msg=>/选型|候选|芯片|输入电平|对比表|器件本体|模块|开发板|针数|控制器|控制端/.test(msg)))));
  const budget = Prompts.proseBudget?.(chapter,project.paper.artifacts) || {gap:80,instruction:''};
  const raw = usePatch ? await requestKimiChapterRepair(chapter, before, [...problems,budget.instruction], signal) : await callAi([
    {
      role: 'system',
      content: `你是单片机本科论文重点问题修复编辑。只修复problems列出的重点问题，保持本章全部有效正文、目录标题顺序、确认器件、引脚和功能不变，输出修复后的完整本章正文，不输出章标题、解释或评价。

${budget.instruction}必须执行：去除重复，保留真实限制、未通过项目和故障记录。无测试记录时不声称实测通过；修复与确认事实矛盾的硬件描述；正文每段只讲一个主要观点，按篇幅合理分段，超过380字必须在观点转换处用空行拆段，禁止删减内容或逐句拆段；任意图/表之间补入不少于${budget.gap}字的实质分析段落；${Prompts.visualReferenceStyle}器件图、电路图、实物图和功能图使用“【非正文·插图位置：图x-x 图名】”、下一行“【非正文结束】”和随后独占一行的同号题注；Mermaid图使用带图号图名的非正文标记，代码块结束后保留同号题注；框架图、结构图和流程图直接使用简洁Mermaid，流程图的开始和结束各一个且为圆角终止节点，持续任务注明本轮结束后回到循环入口，不能回到初始化，主干自上而下、通常不超过9个节点和2个判断，两个独立输入的有效性分支可用10个节点，主程序若仅负责循环调度可把分支放在子流程图中；硬件设计章节不得生成硬件组成图或总体结构图；每张引脚表只对应一个器件并紧跟其电路说明，不得有“信号方向”列；表题严格使用“表x-x 表名”，功能验证表保留输入、操作和判定依据，没有测量记录时只描述预期响应，不得虚构实验结果；公式必须独占一行并在行末写“（x-x）”，随后说明变量、单位和用途；超过5列或10行数据的表格必须按功能或模块拆分成多张表，并保持每张表前后有正文分析。供电、上拉和实际器件参数以项目资料为准。禁止新增标题、器件、引脚、功能或文献。`,
    },
    { role: 'user', content: JSON.stringify({ title: project.title, chapter: { id: chapter.id, title: chapter.title, kind: chapter.kind, requiredSections: chapter.sections }, responsibility: Prompts.chapterResponsibilities?.(chapter) || '', ...Prompts.chapterContext?.(project,chapter), referencePolicy:Prompts.referenceWritingPolicy?.(project,chapter), problems, testInfo: project.paper.materials?.testInfo || '未提供', confirmedFacts: Prompts.factsForWriting(project.paper.factSheet), softwareTestContext: Prompts.controlNotesForTest?.(project,chapter), artifacts: (project.paper.artifacts || []).filter(item => item.chapterId === chapter.id), references: hasChapterRole(chapter, 'introduction') ? project.paper.referenceRecords : [], existingChapter: before }, null, 2) },
  ], { reasoning: false, task: 'repair', maxTokens: 16000, signal, requestLabel: chapterProgressLabel(chapter, '修复重点问题'), timeoutMs: 150000 });
  const candidate = normalizeChapterText(raw, chapter);
  const normalizedCandidate = synchronizePaperOrganization(synchronizeArtifactPresentation(candidate, (project.paper.artifacts || []).filter(item => item.chapterId === chapter.id)),chapter,project.paper.outline);
  if (countBodyChars(normalizedCandidate) < Math.max(Math.min(700,(chapter.targetCharacters || 1500)*.55), Math.floor(countBodyChars(before) * 0.78))) return false;
  if(lostPlannedItems(chapter.id,before,normalizedCandidate,project.paper.artifacts).length)return false;
  if(chapter.supplied) {
    const unresolved=missingRequiredHeadings(chapter,before);
    if(missingRequiredHeadings(chapter,normalizedCandidate).some(item=>!unresolved.includes(item))) return false;
  }
  saved.content = normalizedCandidate;
  if (hasChapterRole(chapter, 'introduction')) synchronizeReferenceOrder();
  const afterCount = localQualityIssues().filter(issue => issue.severity === 'blocking' && issue.chapterId === chapter.id).length;
  if (afterCount > beforeCount) {
    saved.content = before;
    if (referenceSnapshot) {
      project.paper.referenceRecords = referenceSnapshot.records;
      project.paper.materials.referencesText = referenceSnapshot.text;
      if ($('paper-references')) $('paper-references').value = referenceSnapshot.text;
    }
    return false;
  }
  saved.updatedAt = nowIso();
  const changed = normalizedCandidate !== before;
  if (changed) {
    (project.paper.quality.aiIssues || []).forEach(issue => {
      if (String(issue.chapterId || '') === String(chapter.id)) issue.pendingFinalVerification = true;
    });
  }
  return changed;
}

function needsTargetedRepair(issue){
  if(issue.pendingFinalVerification || issue.verificationReminder)return false;
  if(issue.repairable && issue.chapterId && issue.type==='repeated-leads' && issue.source!=='ai')return true;
  // Factual scope errors can be labelled as wording by the reviewer. They
  // need bilingual revision even when all six front matter fields are valid.
  return issue.severity==='blocking' || (issue.source==='ai' && !issue.chapterId &&
    /摘要|英文题目|英文标题|关键词|abstract|keyword/i.test([issue.type,issue.message].join(' ')) &&
    /不符|矛盾|未(?:涉及|设计|解决|配置)|范围|扩大|夸大|直译|不一致|无依据|不支持|不准确|未出现|不存在|未设置|不能|并未|未包含|没有|误译|不稳定|误写|误述|未说明|不对应|译法/.test(issue.message));
}

async function autoRepairImportantQuality(signal, { maxPasses = 2 } = {}) {
  let changedAny = false;
  for (let pass = 0; pass < maxPasses; pass += 1) {
    const quality = runLocalQuality({ publish: false });
    const blockers = quality.issues.filter(needsTargetedRepair);
    if (!blockers.length) break;
    const generation = project.paper.generation;
    generation.phase = 'quality';
    generation.activeRequestLabel = `自动修复重点问题（第${pass + 1}轮）`;
    generation.message = `检测到${blockers.length}项重点问题，正在自动修复并复检`;
    await saveGenerationCheckpoint();
    let changedThisPass = false;
    if (blockers.some(issue => issue.id === 'body-length')) {
      const beforeChars = totalBodyChars();
      await expandBodyIfNeeded(signal);
      changedThisPass ||= totalBodyChars() > beforeChars;
    }
    const frontProblems = blockers.filter(issue => !issue.chapterId && /摘要|关键词|英文(?:论文)?(?:题目|标题)|致谢|abstract|keyword|acknowledg/i.test([issue.type,issue.message].join(' ')));
    if (frontProblems.length) {
      const frontChanged = await repairFrontMatterIssues(frontProblems.map(item => item.message), signal,{verifyAudit:frontProblems.some(item=>item.source==='ai')});
      changedThisPass ||= frontChanged;
      if (frontChanged) {
        (project.paper.quality.aiIssues || []).forEach(issue => {
          if (frontProblems.some(front=>front.id===issue.id)) issue.pendingFinalVerification = true;
        });
      }
    }
    const chapterIds = unique(blockers.map(issue => issue.chapterId).filter(Boolean));
    for (const chapterId of chapterIds) {
      const chapter = project.paper.outline.find(item => item.id === chapterId);
      if (!chapter) continue;
      const problems = blockers.filter(issue => issue.chapterId === chapterId).map(item => item.message);
      try {
        const chapterChanged = await repairChapterBlockingIssues(chapter, problems, signal);
        changedThisPass ||= chapterChanged;
      } catch(error) {
        // An ambiguous textual match in one chapter must not cancel repairs
        // for later chapters. Its original finding stays in the quality log.
        if(signal.aborted || error?.code!=='INVALID_PATCH')throw error;
        generation.message='局部文字无法唯一定位，保留原段并继续检查其他章节';
      }
      await saveGenerationCheckpoint();
    }
    changedAny ||= changedThisPass;
    const remaining = runLocalQuality({ publish: false }).issues.filter(needsTargetedRepair).length;
    if (!changedThisPass || remaining >= blockers.length) break;
  }
  return changedAny;
}

function renderQuality(quality = currentQualityReport()) {
  const panel = $('quality-panel');
  const issues = mergeFinalQualityIssues(quality?.issues || []);
  panel.hidden = !quality?.checkedAt && !issues.length;
  if (panel.hidden) return;
  const blockers = issues.filter(item => item.severity === 'blocking').length;
  const warningCount = issues.length - blockers;
  $('quality-summary').textContent = issues.length
    ? `${quality.bodyChars?.toLocaleString('zh-CN') || 0}字 · 最终仍有${blockers ? `${blockers}项重点问题` : ''}${blockers && warningCount ? '和' : ''}${warningCount ? `${warningCount}项提醒` : ''}`
    : '论文最终检查通过';
  const filters = $('quality-filters');
  filters.hidden = !issues.length;
  const kinds = issues.map(issue => issue.severity === 'blocking' ? 'blocking' : /^style-/.test(issue.id || '') ? 'style' : 'other');
  const active = kinds.includes(filters.dataset.selected) ? filters.dataset.selected : 'all';
  filters.replaceChildren();
  for (const [key, label] of [['all','全部'],['blocking','重点问题'],['style','写作建议'],['other','其他提醒']]) {
    const count = key === 'all' ? kinds.length : kinds.filter(kind => kind === key).length;
    if (!count) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label + ' ' + count;
    button.setAttribute('aria-pressed',String(active === key));
    button.addEventListener('click', () => { filters.dataset.selected = key; renderQuality(quality); });
    filters.append(button);
  }
  const visibleIssues = issues.filter((issue, index) => active === 'all' || active === kinds[index]);
  $('quality-issues').innerHTML = issues.length
    ? visibleIssues.map(issue => `<div class="quality-issue"><span class="issue-tag ${issue.severity === 'blocking' ? 'is-danger' : ''}">${issue.severity === 'blocking' ? '重点' : '提醒'}</span><span>${issue.chapterId ? `第${escapeHtml(issue.chapterId)}章：` : ''}${escapeHtml(issue.message)}</span></div>`).join('')
    : '<p class="quality-pass"><span aria-hidden="true">✓</span> 论文最终检查通过</p>';
}

function canReviewCurrentDraft(){
  const paper=project?.paper;
  if(paper?.materials?.outlineReferenceText && suppliedOutlineState(paper).pending) return false;
  return Boolean(paper?.outline?.length && paper.factSheet?.confirmedAt &&
    paper.outline.every(chapter=>!chapterNeedsGeneration(chapter) && paper.chapters[chapter.id]?.status==='complete'));
}

async function reviewRepeatedProse(signal) {
  if(resolveAiProfile(paperApiConfig()).id!=='deepseek')return;
  const paper=project.paper;
  const first=paper.artifacts.find(a=>a.tableNumber);
  const limit=Math.ceil(desiredBodyChars()*1.10);
  const excess=totalBodyChars()-limit;
  const priority=excess>0 ? paper.outline.filter(c=>!hasChapterRole(c,'test')).map(chapter=>({
    chapter,extra:countBodyChars(paper.chapters[chapter.id]?.content||'')-(chapter.targetCharacters||Infinity)
  })).filter(c=>c.extra>180).sort((a,b)=>b.extra-a.extra).slice(0,3) : [];
  let remainingRequests=12;
  shorten: for(const {chapter} of priority){
    if(totalBodyChars()<=limit || !remainingRequests)break;
    const saved=paper.chapters[chapter.id], source=saved.content;
    const floor=Math.max(countBodyChars(source)*.82,chapter.targetCharacters*.94);
    const targets=expansionParagraphs(source,Math.min(21,6+Math.ceil((totalBodyChars()-limit)/36)));
    // Small jobs keep the editor from restating entire sections. Process the
    // last group first so previous groups keep their original string offsets.
    const groups=[];
    for(let i=0;i<targets.length;i+=3)groups.push(targets.slice(i,i+3));
    let expected=source;
    for(const [i,batch] of groups.reverse().entries()){
      if(signal.aborted)throw signal.reason;
      if(!remainingRequests || totalBodyChars()<=limit-90)break shorten;
      if(saved.content!==expected||countBodyChars(expected)<=floor)break;
      const label=chapterProgressLabel(chapter,'精简重复说明 '+(i+1)+'/'+groups.length);
      paper.generation.activeRequestLabel=label;
      await saveGenerationCheckpoint();
      const before=expected;
      remainingRequests--;
      try{
        const raw=await callAi(proseReviewMessages(project.title,batch),{
          task:'condense',schema:AI_SCHEMAS.condense,jsonMode:true,reasoning:false,signal,maxTokens:2200,requestLabel:label,
        });
        const edits=resolveParagraphEdits(batch,JSON.parse(raw).summaries);
        let after=before;
        for(const target of [...batch].reverse()){
          if(totalBodyChars()-countBodyChars(before)+countBodyChars(after)<=limit-90)break;
          const next=applyProseReview(after,[target],edits);
          if(countBodyChars(next)>=floor)after=next;
        }
        if(after===before||saved.content!==before||lostPlannedItems(chapter.id,before,after,paper.artifacts).length)continue;
        saved.content=expected=after;
        saved.updatedAt=nowIso();
      }catch(error){
        if(signal.aborted || error?.name==='AbortError')throw error;
        paper.generation.message='已保留原段，继续检查正文';
        break shorten;
      }
    }
  }
  for(const chapter of paper.outline){
    if(signal.aborted)throw signal.reason;
    const saved=paper.chapters[chapter.id];
    const before=saved?.content;
    if(!before)continue;
    const artifacts=paper.artifacts.filter(a=>a.chapterId===chapter.id);
    const targets=repeatedSentences(before,artifacts);
    if(!targets.length)continue;
    const table=first?.chapterId===chapter.id?'表'+first.tableNumber:'';
    const label=chapterProgressLabel(chapter,'优化重复句式');
    paper.generation.activeRequestLabel=label;
    paper.generation.message='只调整重复句子，保留技术参数、图表和引用';
    await saveGenerationCheckpoint();
    try{
      const raw=await callAi(proseReviewMessages(project.title,targets,table), {
        task:'patch',schema:AI_SCHEMAS.patch,jsonMode:true,reasoning:targets.length>=5,signal,maxTokens:6500,requestLabel:label,
      });
      const candidate=applyProseReview(before,targets,JSON.parse(raw).patches,table);
      if(candidate===before || saved.content!==before || countBodyChars(candidate)<countBodyChars(before)*.85)continue;
      const after=normalizeOtherChapterReferences(candidate,chapter.id,paper.artifacts);
      if(lostPlannedItems(chapter.id,before,after,artifacts).length)continue;
      saved.content=after;
      saved.updatedAt=nowIso();
    }catch(error){
      if(signal.aborted || error?.name==='AbortError')throw error;
      // An optional style pass must not prevent technical review or download.
      paper.generation.message='已保留原句，继续检查技术内容';
    }
  }
}

// Keep the original outline and every code/table block during a recheck.
// Refresh the local guidance associated with each existing diagram, without
// adding new visuals or renumbering the saved draft.
function refreshReviewGuides(){
  const paper=project.paper;
  const plan=mergeRequiredArtifacts(paper.outline);
  for(const stored of paper.artifacts||[]){
    if(!['flowchart','test-table','timing'].includes(stored.type))continue;
    const match=plan.find(a=>a.type===stored.type && a.chapterId===stored.chapterId && a.title===stored.title);
    if(!match)continue;
    stored.branchGuide=match.branchGuide || '';
    stored.instruction=match.instruction;
  }
}

async function generatePaper(reviewOnly = false) {
  if (materialImportTasks.size) return toast('资料正在读取，请等待完成后再生成论文', 'info');
  if (requestController) return toast('当前还有任务正在运行', 'info');
  const preflight = preflightPaperGeneration();
  if (preflight.issues.length) {
    setPaperStep(preflight.issues[0].step, { scroll: true });
    await persistProject({ immediate: true });
    return toast(preflight.issues.map(issue => issue.message).slice(0, 3).join('；'), 'error');
  }
  if (!project.paper.factSheet.confirmedAt) {
    setPaperStep('pins', { scroll: true });
    return toast('请先在引脚匹配页点击「下一步 · 论文排版」', 'error');
  }
  const generation = project.paper.generation;
  const previousStatus = generation.status;
  const resumeReview=Boolean(generation.reviewOnly && ['paused','failed'].includes(previousStatus) && canReviewCurrentDraft());
  reviewOnly = reviewOnly===true || resumeReview;
  if(reviewOnly && !canReviewCurrentDraft())return toast('资料或章节已变化，请按当前资料更新论文','info');
  if(reviewOnly && previousStatus === 'completed')preservePaperDraft();
  if (!reviewOnly && generation.status === 'completed') {
    if (!confirm('重新生成会按当前资料重写全部章节，原稿仍会保留到新章节分别完成。确定继续吗？')) return;
    preservePaperDraft();
    Object.values(project.paper.chapters).forEach(chapter => { if (chapter?.content) chapter.status = 'stale'; });
    project.paper.abstractCn = '';
    project.paper.abstractEn = '';
    project.paper.titleEn = '';
    project.paper.keywords = '';
    project.paper.keywordsEn = '';
    project.paper.acknowledgment = '';
  }
  requestController = new AbortController();
  requestTask = 'paper-generation';
  generationApiConfig = clone(loadApiSettings());
  generation.writingProfile = resolveAiProfile(generationApiConfig).id;
  generation.status = 'running';
  generation.reviewOnly = reviewOnly;
  generation.phase = reviewOnly ? 'extras' : 'planning';
  if (['idle', 'completed', 'stale'].includes(previousStatus) || !generation.startedAt) {
    generation.startedAt = nowIso();
    generation.completedChapterIds = reviewOnly ? project.paper.outline.map(ch=>ch.id) : [];
    generation.auditCompleted = false;
  }
  generation.updatedAt = nowIso();
  generation.completedAt = '';
  generation.lastError = '';
  generation.inputRevision = project.factRevision;
  generation.message = reviewOnly ? '正在复核当前稿，不重新生成全部章节' : '正在根据目标字数、器件和功能规划论文结构';
  project.paper.quality = freshQuality();
  startGenerationClock();
  try {
    await saveGenerationCheckpoint();
    if(reviewOnly){
      refreshReviewGuides();
      const front=Prompts.prepareFrontMatter(frontMatterSnapshot());
      Object.assign(project.paper,front,{keywordsEn:formatEnglishKeywords(front.keywordsEn)});
      project.paper.quality.abstractPolicyIssues=frontMatterPolicyIssues(front);
    }else{
      // Import already handles OCR. Unconfirmed or incomplete text is advisory only.
      if (project.paper.materials.useReferencesInPaper !== false && !project.paper.materials.referencesText.trim()) {
        generation.phase = 'references';
        generation.activeRequestLabel = '自动匹配参考文献';
        generation.message = `正在从${REFERENCE_LIBRARY_META.count}篇文献中筛选与题目相关的参考文献`;
        await saveGenerationCheckpoint();
        await recommendReferences({ automatic: true, signal: requestController.signal });
      }
      prepareReferenceRecords();
      await prepareWritingBrief(requestController.signal);
      if (requestController.signal.aborted) throw requestController.signal.reason;
      await assignStructure(project.paper,project.title);
      showStructureChoice();
      await saveGenerationCheckpoint();
      await planOutlineForPaper(requestController.signal, { force: previousStatus === 'completed' });
      const artifactErrors = prepareGenerationArtifacts();
      // Replace provisional checks with findings from the actual outline.
      project.paper.preflight.warnings = [
        ...preflight.warnings.filter(issue => issue.step !== 'generate'),
        ...artifactErrors.map(message => ({ step: 'generate', message })),
      ];
      generation.phase = 'chapters';
      generation.activeRequestLabel = '准备分章写作';
      generation.message = '论文结构和图表要求已建立，正在按规划篇幅逐章生成';
      await saveGenerationCheckpoint();
      // 先完成正文设计与验证，最后让绪论按实际章节回填结构与研究内容。
      const writingOrder = [...project.paper.outline].sort((a,b)=>Number(hasChapterRole(a,'introduction'))-Number(hasChapterRole(b,'introduction')));
      for (const chapter of writingOrder) {
        if (requestController.signal.aborted) throw requestController.signal.reason || new DOMException('已暂停', 'AbortError');
        if (!chapterNeedsGeneration(chapter)) continue;
        await generateOneChapter(chapter, requestController.signal);
      }
      try {
        await expandBodyIfNeeded(requestController.signal);
      } catch (error) {
        if (requestController.signal.aborted) throw error;
        project.paper.quality.aiIssues = [
          ...(project.paper.quality.aiIssues || []),
          { id: makeId('body-expansion-warning'), severity: 'warning', type: 'body-length', chapterId: '', message: '正文补写请求未完成，已保留当前章节：' + (error.message || 'API请求失败'), source: 'system' },
        ];
        generation.message = '章节正文已保存，字数补写请求未完成，继续进行摘要和检查';
        await saveGenerationCheckpoint();
      }
      await generateExtras(requestController.signal);
    }
    synchronizeReferenceOrder();
    synchronizeAllArtifactPresentation();
    // A validated Chinese abstract does not need another whole-paper audit
    // merely because the translation was too long. Fix that before the audit.
    const frontIssues=frontMatterPolicyIssues(frontMatterSnapshot());
    if(Prompts.englishAbstractJob?.(frontMatterSnapshot(),frontIssues)){
      generation.phase='extras';
      generation.activeRequestLabel='分段精简英文摘要';
      await saveGenerationCheckpoint();
      try{
        if(await repairFrontMatterIssues(frontIssues,requestController.signal))await saveGenerationCheckpoint();
      }catch(error){
        if(requestController.signal.aborted||error?.name==='AbortError')throw error;
        generation.message='保留原摘要，继续检查论文';
      }
    }
    if(reviewOnly && localQualityIssues().some(i=>i.chapterId && needsTargetedRepair(i))){
      // Only use problems reproduced from the imported draft. Previous AI
      // patches are never trusted as commands or modifications.
      try{
        await autoRepairImportantQuality(requestController.signal,{maxPasses:1});
        synchronizeAllArtifactPresentation();
      }catch(error){
        if(requestController.signal.aborted || error?.name==='AbortError')throw error;
        generation.message='保留当前章节，继续全文复核';
      }
    }
    await reviewRepeatedProse(requestController.signal);
    await runFinalAudit(requestController.signal, { allowRepairs: true, publishAsFinal: false });
    synchronizeReferenceOrder();
    synchronizeAllArtifactPresentation();
    generation.phase = 'quality';
    generation.activeRequestLabel = '检查并自动修复重点问题';
    generation.message = '正在检查标题、图表间距、硬件事实、摘要、引用与字数';
    await saveGenerationCheckpoint();
    runLocalQuality({ publish: false });
    try {
      await autoRepairImportantQuality(requestController.signal);
    } catch (error) {
      if (requestController.signal.aborted) throw error;
      // 质量修复属于增强阶段。API在此阶段超时不能抹掉已保存的完整章节，保留问题清单供用户继续修复。
      project.paper.quality.aiIssues = [
        ...(project.paper.quality.aiIssues || []),
        { id: makeId('quality-warning'), severity: 'warning', type: 'quality-repair', chapterId: '', message: `自动修复阶段暂未完成：${error.message || 'API请求失败'}`, source: 'system' },
      ];
      generation.message = '正文已生成，质量修复请求未完成，已保留当前稿并可下载';
      await saveGenerationCheckpoint();
    }
    synchronizeReferenceOrder();
    synchronizeAllArtifactPresentation();
    // The first recheck may reveal a precise correction in another chapter.
    // Apply it against its reviewed snapshot, then verify the changed text.
    const recheck = await runFinalAudit(requestController.signal, { allowRepairs: true, publishAsFinal: true });
    const finalBlockingIssues = runLocalQuality({ publish: false }).issues.filter(needsTargetedRepair);
    if (recheck.repaired || finalBlockingIssues.length) {
      try {
        generation.phase = 'quality';
        generation.activeRequestLabel = '修复终稿遗留问题';
        generation.message = !finalBlockingIssues.length ? "正在复核刚修正的正文与图表" : `终稿复检仍有${finalBlockingIssues.length}项重点问题，正在进行最后一轮针对性修复`;
        await saveGenerationCheckpoint();
        const finalChanged = finalBlockingIssues.length && await autoRepairImportantQuality(requestController.signal, { maxPasses: 1 });
        if (recheck.repaired || finalChanged) {
          synchronizeReferenceOrder();
          synchronizeAllArtifactPresentation();
          await runFinalAudit(requestController.signal, { allowRepairs: false, publishAsFinal: true });
        }
      } catch (error) {
        if (requestController.signal.aborted) throw error;
        project.paper.quality.aiIssues = [
          ...(project.paper.quality.aiIssues || []),
          { id: makeId('final-repair-warning'), severity: 'warning', type: 'quality-repair', chapterId: '', message: `终稿遗留问题修复请求未完成：${error.message || 'API请求失败'}`, source: 'system' },
        ];
      }
    }
    synchronizeReferenceOrder();
    synchronizeAllArtifactPresentation();
    runLocalQuality();
    generation.status = 'completed';
    generation.reviewOnly = false;
    generation.phase = 'export';
    generation.percent = 100;
    generation.currentChapterId = '';
    generation.activeRequestLabel = '';
    generation.completedAt = nowIso();
    const blockers = project.paper.quality.issues.filter(item => item.severity === 'blocking').length;
    generation.message = blockers ? `审阅稿已生成，仍有${blockers}项重点问题需要核对` : project.paper.quality.issues.length ? `审阅稿已生成，另有${project.paper.quality.issues.length}项普通提醒` : '论文最终检查通过';
    generation.lastError = '';
    await saveGenerationCheckpoint();
    toast('论文已生成，正在准备DOCX', 'success');
    await exportPaper({ automatic: true });
  } catch (error) {
    const reviewRequired=Boolean(error.referenceReview);
    const paused = error?.name === 'AbortError' || reviewRequired;
    generation.status = paused ? 'paused' : 'failed';
    const phaseLabel = generation.activeRequestLabel || ({ references: '参考文献匹配', planning: '结构规划', chapters: `第${generation.currentChapterId || ''}章写作`, expand: '正文补写', extras: '摘要与前置内容', audit: '技术复核', quality: '质量修复' }[generation.phase] || '论文生成');
    generation.message = reviewRequired ? '参考目录待核对，请在资料处确认解读结果后继续生成' : paused ? '已暂停，完成的章节均已保存' : `${phaseLabel}中断，已保存已完成章节，可以继续生成或下载当前稿`;
    generation.lastError = paused ? '' : `${phaseLabel}：${error.message || '论文生成失败'}`;
    generation.activeRequestLabel = '';
    generation.updatedAt = nowIso();
    await persistProject({ immediate: true });
    if(reviewRequired) {setPaperStep('materials',{scroll:true});renderOutlineImportStatus();}
    toast(reviewRequired ? generation.message : paused ? '论文生成已暂停' : generation.lastError, paused ? 'info' : 'error');
  } finally {
    clearInterval(generationClock);
    generationApiConfig = null;
    requestController = null;
    requestTask = '';
    renderGeneration();
  }
}

function pauseGeneration() {
  if (requestTask !== 'paper-generation' || !requestController) return;
  project.paper.generation.message = '正在停止当前请求，已完成章节不会丢失';
  renderGeneration();
  requestController.abort(new DOMException('用户暂停生成', 'AbortError'));
}

async function exportPaper(options = {}) {
  if (!project || !hasDraftText()) {
    if (!options.automatic) toast('当前还没有已保存的论文正文', 'error');
    return false;
  }
  try {
    if (!globalThis.PaperDocx?.buildPaperDocx) throw new Error('DOCX组件尚未加载，请刷新页面后重试');
    const sourceProject = project;
    const usePrevious = options.previous || !hasCurrentDraft();
    // Never import recommendations, reassign saved citations or mutate an old
    // manuscript just because somebody clicked Download.
    if (!usePrevious && !project.paper.referenceRecords?.length &&
        project.paper.materials.useReferencesInPaper !== false && project.paper.materials.referencesText?.trim()) {
      prepareReferenceRecords();
    }
    // Freeze title, content and figures together before loading any images.
    const draft = usePrevious ? project.paper.previousDraft : Store.draftSnapshot(project, {omitStale:Boolean(project.paper.previousDraft)});
    if (!draft) throw new Error('未找到可下载的稿件');
    const { paper, title } = draft;
    const completed = paper.outline.filter(chapter => paper.chapters[chapter.id]?.content).length;
    const {artifacts, redirects} = exportFigurePlan(paper.artifacts, paper.factSheet.devices);
    const current = paper.outline.map(({id,title}) => ({
      id, title, content: remapFigureNumbers(paper.chapters[id]?.content || '',redirects),
    }));
    const photos = placedPhotos(current, artifacts);
    const chapters = current.map(chapter => {
      const chapterPlan = artifacts.filter(a => String(a.chapterId) === String(chapter.id));
      const content = chapter.content ? synchronizeArtifactPresentation(chapter.content, chapterPlan, photos.filter(a => String(a.chapterId) !== String(chapter.id))) : '';
      return { id: chapter.id, title: chapter.title, content };
    });
    const exportGaps = missingPlannedItems(chapters, artifacts);
    const checks = exportGaps.map(gap=>gap+' 未完整生成');
    const figures=[];
    const front={};
    for(const [key,label] of Object.entries({titleEn:'英文题目',abstractCn:'中文摘要',abstractEn:'英文摘要',keywords:'中文关键词',keywordsEn:'英文关键词',acknowledgment:'致谢'})){
      front[key]=cleanDeliveryText((Prompts.prepareFrontMatter(paper))[key]);
      if(!front[key])checks.push(label+'缺失');
      else if(front[key]!==String(paper[key]).replace(/\r\n?/g,'\n').trim())checks.push(label+'已清理编辑内容，请核对');
    }
    for(const chapter of chapters){
      const aligned=Prompts.alignVerificationText(paper,paper.outline.find(c=>c.id===chapter.id)||chapter,chapter.content);
      const clean=cleanDeliveryText(normalizeOtherChapterReferences(Prompts.prepareManuscriptProse(aligned),chapter.id,artifacts));
      if(!clean)checks.push('第'+chapter.id+'章没有可导出的正文');
      else {
        if(clean!==chapter.content)checks.push('第'+chapter.id+'章已清理编辑内容，请核对');
        const gaps=missingRequiredHeadings(paper.outline.find(c=>c.id===chapter.id),clean);
        if(gaps.length)checks.push('缺少标题或正文 · '+gaps.join('、'));
      }
      chapter.content=clean;
    }
    const includeReferences=usePrevious ? paper.materials?.useReferencesInPaper!==false : project.paper.materials.useReferencesInPaper!==false;
    const references=orderExportReferences(chapters, paper.referenceRecords, checks, includeReferences);
    const visualIssues=validateArtifactLedger({chapters,artifacts,outline:paper.outline});
    for(const entry of visualIssues.filter(i=>/^artifact-reference-(vague|unknown|unnumbered)/.test(i.id)))checks.push(entry.message);
    const complete = !checks.length && !visualIssues.length && completed === paper.outline.length && completed>0 && paper.generation?.status==='completed' && !paper.quality?.issues?.some(i=>i.severity==='blocking') && !paper.outline.some(c=>paper.chapters[c.id]?.status==='stale') && !exportGaps.length;
    const layout = resolvePaperLayout(options.previous ? paper.layout : project.paper.layout);
    const images = await paperImages({...draft, paper:{...paper, artifacts}});
    if (project !== sourceProject) return false;
    const blob = await globalThis.PaperDocx.buildPaperDocx({
      images, wps: true, layout, artifacts, keepShortSummary:!(options.previous ? paper.layout : project.paper.layout), onFigureTask: task=>figures.push(task),
      title, ...front,
      chapters, references,
    });
    if (project !== sourceProject) return false;
    const report=$('delivery-report');
    showDeliveryReport(report,{figures, checks, previous:usePrevious});
    report.dataset.projectId=project.id;
    report.dataset.startedAt=String(project.paper.generation.startedAt);
    const suffix = usePrevious ? '论文上一稿' : figures.length ? '论文当前稿_需补'+figures.length+'张图' : complete ? '论文审阅稿' : `论文当前稿_已完成${completed}章`;
    downloadBlob(blob, `${safeFilename(title)}_${suffix}.docx`);
    if (figures.length || checks.length) toast('已下载，'+[figures.length && figures.length+' 张图需补入',checks.length && checks.length+' 项需核对'].filter(Boolean).join('，')+'。请查看“生成下载”中的清单。', 'info');
    else if (!options.automatic) toast(usePrevious ? '已下载上一稿，保留了当时的题目和正文' : 'DOCX已下载，可在WPS中继续编辑', 'success');
    return true;
  } catch (error) {
    toast(error.message || '论文文档生成失败', 'error');
    return false;
  }
}

function navigatePaperStep(step) {
  if (requestTask === 'paper-generation' && step === 'materials') {
    return toast('论文正在生成，修改资料前请先暂停', 'info');
  }
  if (step === 'pins' && !project.paper.factSheet.analyzedAt) {
    setPaperStep('materials', { scroll: true });
    return toast('填写题目后先分析器件与引脚', 'info');
  }
  if (['layout', 'generate'].includes(step) && !project.paper.factSheet.confirmedAt && !hasDraftText()) {
    if (project.paper.factSheet.analyzedAt) return confirmPins();
    setPaperStep('materials', { scroll: true });
    return toast('填写题目后先分析器件与引脚', 'info');
  }
  setPaperStep(step, { scroll: true });
  if (step === 'layout' || step === 'generate') {
    persistProject({immediate:true}).catch(error=>toast(error.message||'项目保存失败','error'));
  }
}

function bindEvents() {
  mountIntake();
  mountWorkbench(openNewProjectDialog);
  $('cnki-import').addEventListener('click',mergeCnkiPaste);
  $('standalone-paste').addEventListener('input',standaloneImportPreview);
  $('cnki-copy-pairs').addEventListener('click',async()=>{
    const records=standaloneImportPreview();
    const pairs=records.map((r,i)=>'['+(i+1)+'] '+r.formatted+(r.abstract?'\n摘要：'+r.abstract:'')).join('\n\n');
    if(!pairs)return;
    try{await navigator.clipboard.writeText(pairs);toast('题录和摘要已复制','success');}
    catch{$('standalone-paste').value=pairs;$('standalone-paste').select();toast('已选中整理结果，按 Ctrl+C 复制','info');}
  });
  $('cnki-send-pairs').addEventListener('click',()=>{
    if(!project||projectWorkBlocked()||requestController)return toast('请在当前任务结束后加入论文','info');
    const el=$('cnki-paste-text');
    const draft=el.value;
    el.value=$('standalone-paste').value;
    mergeCnkiPaste();
    el.value=draft;
    toast('已整理到「'+project.name+'」的参考文献中','success');
  });
  document.addEventListener('click', async event => {
    const routeButton = event.target.closest('[data-route]');
    if (routeButton) { setRoute(routeButton.dataset.route); return; }
    const newButton = event.target.closest('[data-action="new-project"], #btn-new-project');
    if (newButton) { openNewProjectDialog('paper'); return; }
    const projectAction = event.target.closest('[data-project-action]');
    if (projectAction) { await handleProjectAction(projectAction); return; }
    const schemeButton = event.target.closest('[data-scheme-step]');
    if (schemeButton) { setSchemeStep(schemeButton.dataset.schemeStep); return; }
    const paperButton = event.target.closest('[data-paper-step]');
    if (paperButton) { navigatePaperStep(paperButton.dataset.paperStep); return; }
    const closeButton = event.target.closest('[data-close-dialog]');
    if (closeButton) { closeButton.closest('dialog')?.close(); }
  });

  $('active-project-select').addEventListener('change', event => activateProject(event.target.value));
  $('btn-retry-save').addEventListener('click', async () => {
    try { await persistProject({ immediate: true }); }
    catch (error) { toast(error.message || '保存失败，可在项目页导出备份', 'error'); }
  });
  $('btn-backup-unsaved').addEventListener('click', () => { if (project) Store.downloadProjectBackup(project); });
  $('btn-update-app').addEventListener('click', saveAndReload);
  $('project-import-file').addEventListener('change', importProject);
  $('new-project-form').addEventListener('submit', createProjectFromDialog);
  $('api-connection-status').addEventListener('click', openSettings);
  $('settings-form').addEventListener('submit', submitApiSettings);
  $('btn-test-api').addEventListener('click', testApiConnection);
  $('btn-toggle-api-key').addEventListener('click', () => {
    const input = $('api-key');
    const visible = input.type === 'text';
    input.type = visible ? 'password' : 'text';
    $('btn-toggle-api-key').textContent = visible ? '显示' : '隐藏';
    $('btn-toggle-api-key').setAttribute('aria-label', visible ? '显示API Key' : '隐藏API Key');
  });
  $('api-provider').addEventListener('change', applyProviderPreset);
  $('deepseek-mode').addEventListener('change', chooseModelMode);
  for (const field of ['api-url','api-chat-model','api-reasoning-model']) $(field).addEventListener('input', syncModelChoice);
  $('settings-form').addEventListener('input', () => { $('api-test-status').textContent = '尚未测试'; });

  $('scheme-form').addEventListener('submit', generateScheme);
  $('btn-scheme-restart').addEventListener('click',()=>{
    if(requestController || !project)return;
    SchemeQuality.clearProgress(project.id);
    syncSchemeProgress();
    generateScheme();
  });
  $('scheme-form').addEventListener('input', captureScheme);
  qsa('[data-multi-select]').forEach(details => details.addEventListener('change', () => { renderMultiSelectSummary(details); captureScheme(); }));
  qsa('input[name="scheme-count-mode"]').forEach(input => input.addEventListener('change', () => { $('scheme-count-wrap').hidden = input.value !== 'custom' || !input.checked; captureScheme(); }));
  $('btn-regenerate-scheme').addEventListener('click', generateScheme);
  $('btn-copy-scheme').addEventListener('click', copyScheme);
  $('btn-download-scheme').addEventListener('click', downloadScheme);

  $('paper-materials-form').addEventListener('submit', analyzeHardware);
  $('paper-scheme-source').addEventListener('change', event => { $('btn-import-scheme').disabled = !event.target.value; });
  $('btn-import-scheme').addEventListener('click', importSelectedScheme);
  $('paper-scheme-text').addEventListener('input', captureSchemeSourceText);
  $('paper-scheme-file').addEventListener('change', readSchemeSourceFile);
  $('paper-outline-file').addEventListener('change', readOutlineReferenceFile);
  $('btn-analyze-outline-reference').addEventListener('click',analyzeOutlineReference);
  $('btn-confirm-outline-reference').addEventListener('click',confirmOutlineReference);
  $('btn-cancel-outline-reference').addEventListener('click',()=>{if(requestTask==='outline-import') requestController?.abort(new DOMException('已取消','AbortError'));});
  $('btn-analyze-scheme-source').addEventListener('click', analyzeImportedScheme);
  $('paper-materials-form').addEventListener('input', event => {
    if (event.target.type === 'file' || ['code-file-search', 'paper-scheme-source', 'paper-scheme-text'].includes(event.target.id)) return;
    capturePaperMaterials({ invalidate: true });
    if (project.paper.previousDraft) renderDraftActions();
    showStructureChoice();
    renderMaterialSummary();
    if (event.target.id === 'paper-devices' && project?.paper?.materials?.schematicFiles?.length) renderSchematicFileList();
    if (['paper-references', 'paper-use-references', 'paper-reference-count'].includes(event.target.id)) renderReferenceTool();
  });
  $('btn-recommend-references').addEventListener('click', () => recommendReferences());
  $('btn-apply-reference-recommendations').addEventListener('click', applyReferenceRecommendations);
  $('btn-clear-reference-recommendations').addEventListener('click', () => { $('reference-recommendations').hidden = true; });
  $('reference-result-list').addEventListener('change', updateReferenceSelectedCount);
  $('standalone-reference-form').addEventListener('submit', recommendStandaloneReferences);
  ['standalone-reference-title', 'standalone-reference-notes', 'standalone-reference-count'].forEach(id => $(id).addEventListener('input', event => {
    if (id === 'standalone-reference-title') standaloneReferenceState.title = event.target.value;
    if (id === 'standalone-reference-notes') standaloneReferenceState.notes = event.target.value;
    if (id === 'standalone-reference-count') standaloneReferenceState.count = clampReferenceCount(event.target.value);
    saveStandaloneReferenceState();
  }));
  $('standalone-reference-list').addEventListener('change', () => updateStandaloneReferenceSelection());
  $('btn-standalone-select-all').addEventListener('click', () => {
    qsa('#standalone-reference-list input[type="checkbox"]').forEach(input => { input.checked = true; });
    updateStandaloneReferenceSelection();
  });
  $('btn-standalone-clear-selection').addEventListener('click', () => {
    qsa('#standalone-reference-list input[type="checkbox"]').forEach(input => { input.checked = false; });
    updateStandaloneReferenceSelection();
  });
  $('btn-standalone-clear-results').addEventListener('click', clearStandaloneReferenceResults);
  $('btn-copy-standalone-references').addEventListener('click', copyStandaloneReferences);
  $('paper-project-folder').addEventListener('change', readCodeFiles);
  $('paper-code-folder').addEventListener('change', readCodeFiles);
  $('code-file-search').addEventListener('input', () => renderCodeFileList(project?.paper?.materials?.codeFiles || []));
  $('code-file-list').addEventListener('click', event => {
    const button = event.target.closest('[data-remove-code-file]');
    if (button) removeCodeFile(button.dataset.removeCodeFile);
  });
  $('paper-source-file').addEventListener('change', readSourceDocumentFile);
  $('btn-clear-source-file').addEventListener('click', clearSourceDocument);
  $('paper-schematic-file').addEventListener('change', readSchematicFile);
  $('schematic-file-list').addEventListener('click', event => {
    const button = event.target.closest('[data-remove-schematic-file]');
    if (button) removeSchematicFile(button.dataset.removeSchematicFile);
  });
  $('btn-reanalyze-pins').addEventListener('click', analyzeHardware);
  $('pin-mapping-body').addEventListener('change', event => { if (event.target.matches('[data-mapping-pin]')) updateMappingPin(event.target); });
  $('pin-mapping-body').addEventListener('click', event => { const button = event.target.closest('[data-delete-mapping]'); if (button) deleteMapping(button); });
  $('btn-add-mapping').addEventListener('click', openMappingDialog);
  $('mapping-form').addEventListener('submit', addMapping);
  $('btn-layout-download').addEventListener('click', () => exportPaper());
  $('btn-confirm-pins').addEventListener('click', confirmPins);
  $('btn-start-generation').addEventListener('click', () => generatePaper());
  $('btn-review-current').addEventListener('click', () => generatePaper(true));
  $('btn-pause-generation').addEventListener('click', pauseGeneration);
  $('btn-download-draft').addEventListener('click', () => exportPaper());
  $('btn-download-previous').addEventListener('click', () => exportPaper({previous:true}));
  $('btn-download-draft-top').addEventListener('click', () => exportPaper());

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && project) void persistProject({ immediate: true }).catch(error => toast(error.message || '保存失败', 'error'));
    if (document.visibilityState === 'visible' && motivationRefreshDue()) void refreshDailyMotivation({ force: true });
    if (document.visibilityState === 'visible') void checkAppVersion();
  });
  window.addEventListener('focus', () => { if (motivationRefreshDue()) void refreshDailyMotivation({ force: true }); void checkAppVersion(); });
  window.addEventListener('beforeunload', event => {
    if (!materialImportTasks.size && !requestController && saveState === 'saved') return;
    event.preventDefault();
    event.returnValue = '';
  });
  window.addEventListener('hashchange', () => {
    const route = location.hash.replace('#', '');
    if (['projects', 'scheme', 'paper', 'tools'].includes(route)) setRoute(route);
  });
}

init();
