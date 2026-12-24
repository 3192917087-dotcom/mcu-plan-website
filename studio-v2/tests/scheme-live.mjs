// Opt-in paid test. No browser storage or project data. Run only with an explicit list of synthetic case IDs.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import vm from 'node:vm';
import {buildSchemePolicy,completeSchemeAdc,prepareSchemeParts,schemeResultIssues} from '../scheme-policy.js';
import {buildSchemeIntentMessages,buildSchemeMessages} from '../prompts.js';
import {parseDeviceLine} from '../hardware-models.js';
import {createSchemeRun, requestAi} from '../ai-runtime.js';
import {AI_SCHEMAS} from '../ai-schemas.js';
import * as SchemeQuality from '../scheme-quality.js';
import mockReview from './scheme-review-fixture.cjs';
import '../github-config.js';

const cases=[
  ['台灯','基于STM32的人体感应智能台灯','STM32F103C8T6','用光敏电阻采集模拟亮度，人体红外检测有人靠近时自动开灯，离开后延时关灯，按键手动开关。'],
  ['温室','基于STM32的温室控制系统','STM32F103C8T6','模拟量土壤湿度和光照，过干自动浇水，可按键控制，屏幕显示。'],
  ['烟雾','宿舍烟雾报警装置','STC89C52RC','MQ-2 的 AO 连续采集，按键调整报警阈值，声光报警。'],
  ['红外51','51单片机人体红外感应小夜灯','AT89C52','数字开关量检测，白天不亮，天黑靠近时亮灯。'],
  ['风扇','基于单片机的手势调风系统','STM32F407ZGT6','手势控制小型直流电机调速，温度过高自动通风，手动自动切换。'],
  ['鱼缸','基于ESP32的智能鱼缸','ESP32','水温检测、缺水提醒、定时投食、通过 WiFi 在局域网查看。','wifi'],
  ['窗帘','基于单片机的智能窗帘','STM32F103C8T6','28BYJ-48驱动缩小模型，自动和手动开合，限位保护。'],
  ['宠物','智能宠物喂食器','STM32F103C8T6','定时定量投粮，称重控制，缺粮提醒。'],
  ['药盒','基于单片机的智能药盒','auto','提醒服药时间，按键确认，漏服报警。'],
  ['停车','小型智能停车场模型','auto','车辆检测、舵机道闸、车位计数。'],
  ['门禁','基于单片机的宿舍门禁','STM32F103C8T6','刷卡开门，蓝牙手机APP开门，错误刷卡提示。','bluetooth'],
  ['垃圾桶','感应式垃圾桶','auto','人体靠近自动开盖，移开自动关闭，检测垃圾是否已满。'],
  ['语音','语音控制的智能家居模型','STM32F103C8T6','离线语音控制灯和风扇，温度播报，人体感应灯。'],
  ['光照51','基于51单片机的温室监测','STC89C52RC','分别读取三路模拟量：土壤湿度、光敏电阻、雨滴模块 AO，屏幕显示和阈值报警。'],
  ['水位','水箱水位自动控制系统','STM32F103C8T6','用模拟量水位传感器检测水位、低水位补水和手动开关泵，按键设置上下限。'],
  ['水质','水质监测装置','STM32F103C8T6','明确使用外置ADS1115读取模拟信号，水温和浊度超限提示。'],
  ['晾衣','基于STM32的智能晾衣架','auto','下雨时自动收回，手动展开，按行程开关停止。'],
  ['双路51','基于51单片机的自动浇花系统','STC89C52RC','土壤湿度和光敏模块均采集 AO，土壤干燥时自动浇水，按键控制水泵。'],
  ['数字51','宿舍温湿度报警器','STC89C52RC','采用 DHT11 读取温湿度，超过设定上限时蜂鸣器提醒，按键调整温湿度阈值。'],
  ['简易','基于STM32的循迹小车','auto','双路红外循迹，小车用两个小型直流减速电机，超声波避障停车。'],
  ['无需联网','基于STM32的简易电压表','STM32F103C8T6','电位器模拟量采集，显示电压和最大值，不要外接ADC，不联网。','none'],
  ['电子秤','基于51单片机的厨房电子秤','STC89C52RC','按键去皮、重量显示、超重提醒。'],
  ['蓝牙','基于ESP32的桌面温度监测','ESP32','使用低功耗蓝牙BLE发送当前温湿度，按键设置温度上限，超限报警。','bluetooth'],
  ['定位','基于STM32的位置记录仪','STM32F103C8T6','北斗定位，经纬度显示，按键保存当前坐标和查询上次记录。'],
  ['手势备选','基于STM32的手势控制台灯','STM32F103C8T6','手势识别明确使用APDS-9960，挥手改变灯板亮度，按键控制开关。'],
  ['时钟备选','桌面智能闹钟','STC89C52RC','明确使用DS3231显示时间、按键校时、定时时间到蜂鸣器提醒。'],
  ['土壤备选','智能盆栽监测系统','STM32F103C8T6','使用电容式土壤湿度传感器SEN0193，显示相对干湿程度，过干时提示。'],
  ['继电器','手动电磁柜锁演示装置','STM32F103C8T6','使用12V电磁柜锁，3.3V继电器控制，按键申请开锁，短时通电脉冲后自动断电。'],
  ['车灯','自行车智能尾灯','STM32F103C8T6','亮度自动调节，按键控制左右转向灯。'],
];
// Replay locally saved raw responses without reading credentials or reaching the API.
const replay=process.argv[2]==='--replay';
const ids=replay?cases.map(c=>c[0]):process.argv.slice(2);
if(!ids.length || ids.some(id=>!cases.some(c=>c[0]===id)) || (!replay && ids.length>12))throw Error('请指定 1 至 12 个测试课题编号，未调用 API');
const app=await readFile(new URL('../app.js',import.meta.url),'utf8');
const normalize=app.slice(app.indexOf('function sanitizeTechnicalText'),app.indexOf('function escapeHtml'));
const generate=app.slice(app.indexOf('async function generateScheme('),app.indexOf('async function copyScheme('));
const config=globalThis.MCU_PAGE_CONFIG;
if(config.apiUrl!=='https://api.deepseek.com/chat/completions' || config.chatModel!=='deepseek-flash')throw Error('默认模型或服务地址已变更，请核对');
const file=process.env.MCU_TEST_KEY_FILE;
if(!replay && !file)throw Error('仅在本机指定临时密钥文件路径后可运行');
const key=replay?'':(await readFile(file,'utf8')).replaceAll('\0','').trim().match(/sk-[A-Za-z0-9_-]{16,}/)?.[0];
if(!replay && !key)throw Error('本地文件没有可用密钥');
// Keep the previously reviewed samples intact.
const dir=new URL(replay?'output/scheme-live-20261221-4/':'output/scheme-live-intent/',import.meta.url);
if(!replay)await mkdir(dir,{recursive:true});
let calls=0;
let fatal=false;
async function run([id,title,controller,requirements,communicationMode='auto']){
  const preferences={controller,communicationMode,display:'auto',programmingSoftware:[],cloudPlatforms:[],appSoftware:[]};
  const project={title,scheme:{title,requirements,preferences,functionCount:6,countMode:'custom'}};
  const output=new URL(encodeURIComponent(id)+'.json',dir);
  const prior=replay?JSON.parse(await readFile(output,'utf8')):null;
  const attempts=[];
  let intent=null;
  let error='';
  const ctx=vm.createContext({project,requestController:null,requestTask:'',schemeStep:'input',AbortController,materialImportTasks:new Set(),
    beginSchemeRun:()=>({...createSchemeRun(),saving(){},finish(){}}),SchemeQuality,syncSchemeProgress(){},
    parseDeviceLine,buildSchemePolicy,schemeResultIssues,completeSchemeAdc,prepareSchemeParts,Prompts:{buildSchemeIntentMessages,buildSchemeMessages},parseJsonResponse:JSON.parse,captureScheme(){},renderSchemePreview(){},renderScheme(){},
    nowIso:()=>'',qs:()=>({setAttribute(){},removeAttribute(){}}),$:()=>({replaceChildren(){},prepend(){}}),document:{createElement:()=>({setAttribute(){}})},parseAiJson:async raw=>JSON.parse(raw),schemeText:JSON.stringify,
    persistProject:async()=>{},toast:(msg,kind)=>{if(kind==='error')error=msg;},
    async callAi(messages,opts){
      const isIntent=opts.task==='scheme-intent';
      if(replay){
        // Original fixtures have no intent response. Never consume a draft
        // or contact a provider for this optional step during replay.
        if(isIntent)return '{}';
        if(opts.task==='scheme-review')return mockReview(messages);
        const old=prior.attempts[attempts.length];
        if(!old)throw Error('录制结果已用完');
        attempts.push(old);
        return JSON.stringify(old.raw);
      }
      if(fatal)throw Error('停止测试');
      const task=opts.task;
      const response=await requestAi({...config,provider:'deepseek',apiKey:key},messages,
        {...opts,task,schema:opts.schema||AI_SCHEMAS[task]}, {fetch:async(url,init)=>{
          if(fatal || url!==config.apiUrl || ++calls>ids.length*10)throw Error('停止测试');
          const res=await fetch(url,{...init,redirect:'error'});
          if([401,402,403,429].includes(res.status))fatal=true;
          return res;
        }});
      const data=response.text;
      if(data.includes(key))throw Error('异常返回，已忽略');
      const raw=JSON.parse(data);
      if(task==='scheme-review')return data;
      if(isIntent){
        intent={raw,model:config.chatModel,tokens:response.usage?.total_tokens};
        return data;
      }
      attempts.push({raw,issues:schemeResultIssues(raw,buildSchemePolicy({title,requirements,preferences,functionCount:6})),tokens:response.usage?.total_tokens});
      return data;
    }});
  vm.runInContext(normalize+generate,ctx);
  await ctx.generateScheme();
  const result=project.scheme.structured;
  const report={id,title,requirements,preferences,intent,attempts,result,error};
  if(replay) {
    const same=!!result && JSON.stringify(result)===JSON.stringify(prior.result);
    if(!same){console.log('Replay changed:',id,error);process.exitCode=1;}
    return;
  }
  await writeFile(output,JSON.stringify(report,null,2));
  console.log(JSON.stringify({id,ok:!!result,intent:!!intent,attempts:attempts.length,parts:result?.devices.map(d=>d.model),first:attempts[0]?.issues,error}));
  if(!result)process.exitCode=1;
}
console.log('Model',config.chatModel);
for(let i=0;i<ids.length&&!fatal;i+=2)await Promise.all(ids.slice(i,i+2).map(id=>run(cases.find(c=>c[0]===id))));
console.log('Calls',calls);
if(replay&&!process.exitCode)console.log('Verified saved results:',ids.length);
