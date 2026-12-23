import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as Prompts from '../prompts.js';
import {signalCapability,pinIsCompatible} from '../pin-data.js';
import {devicePlanGroups,mappedDevice} from '../paper-preflight.js';
import {engineeringChecks,engineeringIssues,branchProblems,remoteOperation} from '../paper-logic.js';
import {requestPolicy} from '../ai-runtime.js';

const mk=(models,ops)=>{
  const facts={controller:'STM32F103C8T6',boards:[],devices:models.map((v,i)=>({id:'dev-'+i,...(typeof v==='string'?{model:v}:v)})),functions:ops.map((name,i)=>({id:'fn'+i,name}))};
  const outline=Prompts.buildProjectOutline({title:'控制系统',...facts,materials:{}});
  const arts=Prompts.buildArtifactPlan({...facts,outline});
  const scenes=ops.map((_,i)=>arts.find(x=>x.type==='test-table'&&x.sourceFactIds.includes('fn'+i))?.title);
  assert.equal(outline.length,6);
  for(const id of facts.functions.map(f=>f.id)){
    for(const kind of ['flowchart','result-image','test-table'])assert.equal(arts.filter(x=>x.type===kind&&x.sourceFactIds.includes(id)).length,1,kind+' '+id);
  }
  return {facts,outline,arts,scenes};
};
const plants=mk(['DHT11','YL-69','ESP-01S','按键 ×6','红色LED'],[
  'DHT11周期采集温湿度，湿度模块通过ADC采样后进行干湿标定和百分比换算。',
  '自动模式下，空气温度高于温度阈值时启动风扇，等于或低于阈值时停止风扇。',
  '自动模式下，土壤湿度低于湿度阈值时启动水泵，等于或高于阈值时停止水泵。',
  '设置模式下，加键和减键调节阈值，确认键保存，取消键放弃修改。',
  'OLED显示当前的两项阈值以及风扇和水泵启停状态。',
  '温度超限或土壤湿度偏低报警，蜂鸣器鸣响且红色 LED 点亮，短按消音键只关闭声音。',
  'ESP-01S建立热点，手机通过浏览器查看空气温度及风扇与水泵状态，不设控制入口；断网时本地报警和联动继续运行。']);
assert.equal(new Set(plants.scenes).size,6);
assert.equal(plants.scenes[0],plants.scenes[4]);
for(const [index,rx] of [[1,/通风/],[2,/水泵/],[3,/参数设置/],[5,/报警/],[6,/查看/]])assert.match(plants.scenes[index],rx);
assert.ok(!plants.arts.some(a=>/照明|远程监测与交互控制/.test(a.title)));
const sect=plants.arts.find(a=>a.type==='flowchart'&&a.sourceFactIds.includes('fn0')).sectionId;
for(const a of plants.arts.filter(a=>['formula','timing'].includes(a.type)))assert.equal(a.sectionId,sect);
const water=plants.arts.find(a=>a.type==='flowchart'&&a.sourceFactIds.includes('fn2'));
assert.match(water.branchGuide,/自动模式/);
assert.match(water.branchGuide,/等于阈值时停止/);
assert.equal(remoteOperation('手机只读查看风扇和灯光开关状态，不能控制设备。'),'view');
assert.equal(remoteOperation('手机通过蓝牙下发开关指令'),'command');
const door=mk(['RC522','蜂鸣器','继电器','ESP-01S'],['RFID刷卡识别后控制门锁。','连续错误时，报警灯和蜂鸣器启动。','手机通过网络查看门锁及报警状态，禁止远程操作。']);
assert.match(door.scenes[0],/身份/);assert.match(door.scenes[1],/报警/);assert.match(door.scenes[2],/查看/);
const tank=mk(['DS18B20','水位传感器','水泵','蜂鸣器'],['DS18B20采集水温。','水位低于下限时启动水泵，高于上限时停止水泵。','水温超限发出声光报警。','LCD显示当前水位和水泵状态。']);
assert.match(tank.scenes[1],/水泵/);assert.equal(tank.scenes[0],tank.scenes[3]);
assert.ok(!tank.arts.some(a=>a.branchGuide?.includes('等于阈值时停止')));
const lamps=mk(['GL5528','LED灯','蜂鸣器'],['光敏电阻检测光照强度。','自动照明控制，在天黑时打开照明灯。','烟雾超限后驱动LED和蜂鸣器报警。']);
assert.match(lamps.scenes[1],/照明/);assert.match(lamps.scenes[2],/报警/);
const scales=mk(['HX711模块','称重梁','按键','OLED'],['采集重量并进行两点标定。','按键去皮。','OLED显示净重。','蜂鸣器提示超重报警。']);
assert.ok(!scales.arts.some(a=>a.title.startsWith('称重梁')));
assert.equal(scales.scenes[0],scales.scenes[2]);

const devices=[{model:'3.3 V 继电器',role:'风扇控制',channel:'风扇'},{model:'3.3V继电器',role:'水泵控制',channel:'水泵'},
  {model:'3.3V继电器模块（两个通道，共用同一型号器件项）',role:'通道1控制风扇、通道2控制水泵'},
  '红色LED','红色LED（串限流电阻）','按键 ×6','轻触按键（6个：设置、加、减、确认、取消、消音）'];
const groups=devicePlanGroups(devices);
assert.equal(groups.length,4);
assert.equal(mappedDevice({device:devices[2].model,signal:'IN_FAN'},groups).channel,'风扇');
assert.equal(mappedDevice({device:devices[2].model,signal:'IN_PUMP'},groups).channel,'水泵');
assert.equal(mappedDevice({device:devices[2].model,signal:'IN'},groups),undefined);
assert.equal(devicePlanGroups([{model:'3.3V继电器模块',role:'2个独立通道，分别控制风扇和水泵'},'3.3V继电器模块（2通道）']).length,1);
assert.equal(devicePlanGroups(['5V继电器模块（通道1）','5V继电器模块（通道2）']).length,2);
assert.equal(devicePlanGroups(['5V继电器模块（2通道）','3.3V继电器模块（2通道）']).length,2);
assert.equal(devicePlanGroups(['5V继电器模块（2通道）','5V继电器模块（4通道）']).length,2);
assert.equal(devicePlanGroups([{model:'独立按键（6个）',boardId:'a'},{model:'按键 ×6',boardId:'b'}]).length,2);
for(const [model,role] of [['风扇','排气'],['DHT11','空气温湿度采集'],['红色LED','报警，GPIO串联限流电阻'],['按键','6个，设置、确认、返回、加、减、消音'],['0.96英寸OLED','数据显示'],['ESP-01S','WiFi只读网页']]){
  const full=model+'（'+role+'）';
  const list=devicePlanGroups([{model,role,id:'device-user-1'},{model:full,role:'另一种说明',id:'device-ai-2'}]);
  assert.equal(list.length,1);
  assert.equal(list[0].model,model);
  assert.equal(mappedDevice({device:full,signal:'CTRL'},list).role,role);
  assert.equal(devicePlanGroups(list).length,1);
}
assert.equal(devicePlanGroups([{model:'风扇',role:'排气',id:'device-user-1'},{model:'风扇（进气）',id:'device-ai-1'}]).length,2);
const mcu='STM32F103C8T6';
for(const [signal,pin,type] of [['TXD（ESP-01S发送→MCU接收，接USART2_RX）','PA3','uart_rx'],['RXD（MCU发送USART2_TX→ESP-01S接收）','PA2','uart_tx'],
  ['TX（连接至主控USART2_RX）','PA3','uart_rx'],['RX（主控 RX 接模块 TX）','PA3','uart_rx'],['TX（接 ESP-01S RX）','PA2','uart_tx']]){
  assert.equal(signalCapability(signal,'USART2'),type);
  assert.ok(pinIsCompatible(mcu,pin,signal,'USART2'));
  assert.ok(!pinIsCompatible(mcu,pin==='PA2'?'PA3':'PA2',signal,'USART2'));
}
assert.equal(signalCapability('I2C数据（主控接收）','I2C'),'i2c_sda');

const scope=plants.facts;
assert.ok(engineeringChecks(scope).some(x=>x.includes('18 ms')));
assert.ok(engineeringIssues(scope,'DHT11由主机拉低总线约1ms。').length);
assert.ok(engineeringIssues(scope,'DHT11接收温度整数、温度小数、湿度整数和湿度小数。').length);
assert.ok(engineeringIssues(scope,'YL-69的加热器由稳压电路供电。').length);
assert.ok(engineeringIssues(scope,'模块TX接主控TX。').length);
assert.deepEqual(engineeringIssues(scope,'DHT11主机起始低电平持续18 ms。湿度整数、湿度小数、温度整数、温度小数加和的低8位用于校验。模块TX接主控RX。'),[]);
assert.deepEqual(engineeringIssues({devices:['DHT22']},'主机拉低总线1ms。'),[]);
assert.deepEqual(engineeringIssues({devices:['MQ-2']},'气敏元件内部含有加热丝。'),[]);
assert.ok(!engineeringChecks(tank.facts).some(x=>/DHT11/.test(x)));
assert.ok(engineeringChecks(tank.facts).some(x=>/DS18B20/.test(x)));


const code=(item,body)=>branchProblems('\x60\x60\x60mermaid\nflowchart TD\n'+body+'\n\x60\x60\x60',item);
const bad='A([开始]) --> B{自动且湿度低于阈值}\nB -->|是| C[启动水泵]\nB -->|否| D[停止水泵]\nC --> Z([结束])\nD --> Z';
const good='A([开始]) --> B{处于自动模式}\nB -- 否 --> E[退出本次联动]\nB -- 是 --> F{湿度低于阈值}\nF -->|是| C[启动水泵]\nF -->|否| D[停止水泵]\nC --> Z([结束])\nD --> Z\nE --> Z';
assert.ok(code(water,bad).length);
assert.deepEqual(code(water,good),[]);
const redundant='A([开始]) --> B{处于自动模式?}\nB -- 是 --> C[读取已保存阈值]\nB -- 否 --> C\nC --> Z([结束])';
assert.ok(code(water,redundant).some(msg=>/直接到达相同节点/.test(msg)));
const editing = {functionCoverage:[{softwareFocus:'设置期间采集、显示和自动联动仍以已保存阈值工作。'}]};
const saved=Prompts.buildArtifactPlan({...plants.facts,outline:plants.outline,writingBrief:editing});
for (const type of ['flowchart','test-table']) {
  const instruction=saved.find(x=>x.type===type&&x.sourceFactIds.includes('fn2')).branchGuide;
  assert.doesNotMatch(instruction,/先判断是否在自动模式/);
  assert.match(instruction,/已保存阈值/);
}
const override=Prompts.buildArtifactPlan({...plants.facts,outline:plants.outline,writingBrief:{functionCoverage:[...editing.functionCoverage,{softwareFocus:'手动模式下可用按键控制泵。'}]}});
assert.match(override.find(x=>x.type==='flowchart'&&x.sourceFactIds.includes('fn2')).branchGuide,/先判断是否在自动模式/);
const confirmLater={functionCoverage:[{softwareFocus:'设置态仍按最近一次确认的阈值判断；保存之后新阈值才参与判定。'}]};
const continuous=Prompts.buildArtifactPlan({...plants.facts,outline:plants.outline,writingBrief:confirmLater}).find(x=>x.type==='flowchart'&&x.sourceFactIds.includes('fn2'));
assert.match(continuous.branchGuide,/设置期间自动判定仍按/);
assert.ok(code(continuous,good).some(issue=>/跳过判定/.test(issue)));
assert.ok(engineeringIssues({controller:'STM32F103C8T6'},'STC89C52RC采用8位内核，ADC与UART需外扩。').length);
assert.deepEqual(engineeringIssues(scope,'STC89C52RC已带UART，ADC需要外扩。'),[]);
const timing=saved.find(x=>x.type==='timing');
assert.match(timing.title,/时序示意图/);
assert.match(timing.instruction,/至少18 ms/);

assert.ok(code(water,good.replace('E --> Z','')).length);
assert.ok(code(water,good.replace('-- 否','-- 是')).length);
const mute=plants.arts.find(a=>a.type==='flowchart'&&a.sourceFactIds.includes('fn5'));
assert.ok(code(mute,'A([开始]) --> B{有异常}\nB -- 是 --> C[短按消音]\nB -- 否 --> Z([结束])\nC --> Z').length);
const web=plants.arts.find(a=>a.type==='flowchart'&&a.sourceFactIds.includes('fn6'));
assert.ok(code(web,'A([开始]) --> B[刷新浏览器] --> C{发送成功}\nC -- 是 --> D[完成]\nC -- 否 --> E[退出]\nD --> Z([结束])\nE --> Z').length);
assert.deepEqual(code(web,'A([开始]) --> B[发送状态] --> C{发送成功}\nC -- 是 --> D[浏览器刷新]\nC -- 否 --> E[退出]\nD --> Z([结束])\nE --> Z'),[]);

const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const text=src.slice(src.indexOf('function artifactPlanKey('),src.indexOf('function generationArtifactPlanIssues('));
const many=Array.from({length:10},(_,i)=>({id:'pin-'+i,device:'独立按键（10个）',pin:'PA'+i,signal:'KEY'+i}));
const populated={...plants.facts,devices:[{model:devices[0].model,id:'r1',role:'风扇控制'},{model:devices[1].model,id:'r2',role:'水泵控制'},{model:devices[2].model,id:'r3',role:'风扇及水泵控制'},{model:'独立按键（10个）',id:'keys'}],mappings:many};
const sandbox=vm.createContext({project:{paper:{factSheet:populated,materials:{}}},Prompts,devicePlanGroups,unique:a=>[...new Set(a)],TABLE_ARTIFACT_TYPES:new Set(["pin-table","test-table","comparison-table"]),FIGURE_ARTIFACT_TYPES:new Set(['circuit','flowchart','device-image','result-image','timing','system-framework','software-architecture']),
  effectiveReferenceText:()=>'',desiredBodyChars:()=>15000});
vm.runInContext(text,sandbox);
const placed=sandbox.mergeRequiredArtifacts(plants.outline);
assert.equal(placed.filter(a=>a.type==='circuit'&&a.title.includes('继电器')).length,2);
assert.equal(placed.filter(a=>a.type==='pin-table').length,2);
assert.ok(placed.some(a=>a.type==='pin-table'&&a.instruction.includes('KEY9')));
// A recheck can revisit the previous findings without trusting old patches.
// Newly generated manuscripts never inherit these questions.
const switches='| 比较项 | 双通道继电器 | 5V继电器模块 | 固态继电器 |\n|---|---|---|---|\n| 输入电平 | 见规格 | 需电平转换 | 与3.3V匹配 |';
assert.equal(engineeringIssues({},switches).length,2);
assert.deepEqual(engineeringIssues({},switches.replace('需电平转换','依输入级确定').replace('与3.3V匹配','按型号核对')),[]);
assert.deepEqual(engineeringIssues({},switches.replace('5V继电器模块','5V继电器模块（仅5V触发）').replace('固态继电器','指定SSR器件')),[]);
const voltages='| 项目 | 芯片甲 | 芯片乙 |\n|---|---|---|\n| 逻辑电平 | 3.3V | 3.3V |';
assert.ok(engineeringIssues({},'芯片乙的逻辑电平不同。\n'+voltages).length);
assert.ok(engineeringIssues({},voltages+'\n芯片乙引脚电平与开发方式不同。').length);
assert.deepEqual(engineeringIssues({},voltages+'\n芯片乙接口电平与外设不同。'),[]);
assert.deepEqual(engineeringIssues({},voltages+'\n芯片乙的引脚数量和开发方式不同。'),[]);
const previousDraft={paper:{quality:{aiIssues:[
  {source:'ai',chapterId:'3',message:'确认一路失效不影响其他有效通道',find:'旧文',replace:'未经核验的改写'},
  {source:'ai',chapterId:'2',message:'已修复的疑点',autoRepaired:true},
  {source:'system',message:'未完成的网络请求'}
]}}};
const current={title:'独立双路测量',paper:{generation:{reviewOnly:true},factSheet:plants.facts,
  previousDraft,outline:plants.outline,artifacts:placed,chapters:{},materials:{}}};
const currentPayload=()=>JSON.parse(Prompts.buildAuditMessages(current).at(-1).content);
assert.deepEqual(currentPayload().priorQuestions,[['3','确认一路失效不影响其他有效通道']]);
assert.ok(!JSON.stringify(currentPayload()).includes('未经核验的改写'));
const history=previousDraft.paper.quality;
history.issues=[{source:'system',message:'旧校验提示'},...history.aiIssues];
delete history.aiIssues;
assert.deepEqual(currentPayload().priorQuestions,[['3','确认一路失效不影响其他有效通道']]);
current.paper.generation.reviewOnly=false;
assert.equal(currentPayload().priorQuestions,undefined);
const cfg={provider:'deepseek',chatModel:'deepseek-flash',reasoningModel:'deepseek-flash',apiUrl:'https://api.deepseek.com/chat/completions'};
assert.ok(requestPolicy(cfg,{task:'audit',reasoning:true,jsonMode:true}).timeoutMs>=420000);
assert.equal(requestPolicy(cfg,{task:'audit',timeoutMs:12345}).timeoutMs,12345);
const temp='| 比较项 | A | B | C |\n|---|---|---|---|\n| 测量量 | 温度、湿度 | 温度与湿度 | 仅温度 |';
assert.ok(engineeringIssues({},'B可测湿度，C只能测温，均需额外传感器。\n'+temp).some(x=>/单测温/.test(x)));
assert.deepEqual(engineeringIssues({},'B可测温湿度，C只能测温，若选C则需额外器件。\n'+temp),[]);
const portTable='| 指标 | 模块A | 模块B |\n|---|---|---|\n| 与主控接口 | UART | 串口 |';
assert.ok(engineeringIssues({},'模块B的引脚占用较大。\n'+portTable).length);
assert.deepEqual(engineeringIssues({},'模块B还要另接流控线，引脚占用较大。\n'+portTable),[]);
assert.ok(engineeringIssues({},'图2-8中的温度传感器为四针模块形式。').some(x=>/排针数量/.test(x)));
assert.deepEqual(engineeringIssues({devices:['四针模块']},'图2-8中的温度传感器为四针模块形式。'),[]);
assert.deepEqual(engineeringIssues({},'设备的四针模块接口分别接电源、地、时钟和数据线。'),[]);
const relaySupply={devices:['继电器模块','直流水泵'],powerNotes:['水泵经继电器常开触点供电。']};
assert.ok(engineeringIssues(relaySupply,'输入5V一路直接送至两路继电器触点和水泵接线端子。').some(x=>/并列直连/.test(x)));
assert.deepEqual(engineeringIssues(relaySupply,'输入5V接继电器的公共端，常开触点与水泵相连。'),[]);
assert.ok(engineeringIssues(relaySupply,'板载稳压器同时为ESP通信模块和继电器供电。').some(x=>/散热/.test(x)));
assert.deepEqual(engineeringIssues(relaySupply,'板载稳压器同时为ESP通信模块和继电器供电，需按总电流校核散热。'),[]);
const station={devices:[{model:'MX-32',role:'模拟量采集'}],functions:[{name:'两路可单独或同时工作。'}],powerNotes:['MX-32按模块标称供电接入。']};
assert.ok(engineeringIssues(station,'若电流过大，可限制两路同时工作。').some(x=>/并发/.test(x)));
assert.deepEqual(engineeringIssues(station,'按峰值电流校核供电，不应限制两路同时工作。'),[]);
assert.deepEqual(engineeringIssues({...station,functions:['两路不得同时工作。']},'供电电流有限，禁止同时工作。'),[]);
assert.ok(engineeringIssues(station,'稳压后得到3.3V后供给芯片、MX-32模块和按键。').some(x=>/标称电源/.test(x)));
assert.deepEqual(engineeringIssues(station,'3.3V供给主控，MX-32按标称电压接入。'),[]);
assert.deepEqual(engineeringIssues({...station,powerNotes:['MX-32按照3.3V接入。']},'3.3V供给主控、MX-32。'),[]);
const introRole={id:'1',kind:'introduction'},testRole={id:'5',kind:'test',title:'系统验证'};
const overview={outline:[introRole,testRole],chapters:{5:{content:'| 操作 | 预期响应 | 判定标准 |'}},materials:{}};
const inventory='第一章为绪论。第5章为系统验证，介绍测试过程与结果。第6章为总结。';
assert.equal(Prompts.alignVerificationOverview(overview,introRole,inventory),inventory.replace('测试过程与结果','测试操作、预期响应与判据'));
assert.equal(Prompts.alignVerificationOverview(overview,introRole,'文献[1]第5章为系统验证，介绍测试过程与结果。'),'文献[1]第5章为系统验证，介绍测试过程与结果。');
assert.equal(Prompts.alignVerificationOverview({...overview,materials:{testInfo:'实测记录：电机短按后未启动。'}},introRole,inventory),inventory);
assert.equal(Prompts.alignVerificationOverview(overview,testRole,inventory),inventory);
const softwareRole={id:'4',kind:'software',title:'软件设计'};
const testPaper={...overview,outline:[introRole,softwareRole,testRole],chapters:{...overview.chapters,4:{content:'设定转速时，编辑值调整后按上下限限幅。'}}};
const sample=[
  '通电后继电器应闭合，断电时触点释放，电机停止。',
  '| 场景 | 初始条件 | 测试操作 | 预期结果 | 判据 |',
  '|---|---|---|---|---|',
  '| 断线 | 断开DS18B20数据线 | 等待两个周期 | 显示上次有效读数 | 温度不清零 |',
  '| 调整 | 设置状态 | 按加键 | 参数值应增加 | 仅当前项改变 |',
  '| 上限 | 设置状态 | 按加键 | 参数值不再增加 | 到达上限 |',
  '| 通信 | 上位机已连接 | 串口中断 | 保留最后一次有效帧 | 显示不变 |',
  '| 输出 | 自动模式 | 超过上限 | 继电器应闭合 | 触点闭合 |',
  '| 冷启动 | 断开DS18B20数据线 | 等待两个周期 | 没有显示上次有效读数 | 保持断开 |',
  '| 实测 | 设置状态 | 按加键 | 参数值应增加 | 实测不变 |',
].join('\n');
const setup=Prompts.alignVerificationText(testPaper,testRole,sample);
assert.equal(setup,sample.replaceAll('继电器应闭合','继电器应吸合').replace('触点释放','触点断开')
  .replace('断开DS18B20数据线 | 等待两个周期','已取得该通道的有效读数 | 断开DS18B20数据线，等待两个周期')
  .replace('调整 | 设置状态','调整 | 设置状态，当前值位于上下限之间')
  .replace('上位机已连接','上位机已显示一组有效数据'));
assert.equal(Prompts.alignVerificationText(testPaper,testRole,setup),setup);
assert.equal(Prompts.alignVerificationText({...testPaper,materials:{testInfo:'实测结果为2V'}},testRole,sample),sample);
assert.equal(Prompts.alignVerificationText(overview,testRole,sample).includes('位于上下限之间'),false);
assert.equal(Prompts.alignVerificationText(testPaper,softwareRole,sample),sample);
for(const raw of [
  sample.slice(sample.indexOf('|')).replace('预期结果','实际结果'),
  sample.slice(sample.indexOf('|')).replace('判据','实测结果'),
  '固态继电器应闭合，另一路触点释放。',
  '常闭触点释放，继电器应闭合。',
  '“继电器应闭合，触点释放”是面板显示文字。',
  '【非正文·插图位置】\n'+sample+'\n【非正文结束】',
])assert.equal(Prompts.alignVerificationText(testPaper,testRole,raw),raw);
const atLimit='表5-1中，在限值处继续按加键或减键，编辑值应不再变化。';
assert.equal(Prompts.alignVerificationText(testPaper,testRole,atLimit),'表5-1中，在上限按加键、在下限按减键，编辑值应不再变化。');
assert.equal(Prompts.alignVerificationText(overview,testRole,atLimit),atLimit);
assert.equal(Prompts.alignVerificationText(testPaper,testRole,'实测结果是'+atLimit),'实测结果是'+atLimit);
const procedure='维护模式下依次扫描模式切换键和两个调节键。检测到增加事件时先修改当前编辑缓存，然后刷新显示缓冲区中的设定转速，松开按键后保持当前转速设定，退出编辑时将设定转速写入非易失存储器。';
const copiesProject={factRevision:'r1',paper:{...testPaper,chapters:{4:{...softwareRole,content:procedure,status:'complete',inputRevision:'r1'}}}};
const reworded='表5-6中，'+procedure.replace('维护模式','调整模式').replace('编辑缓存','设定值');
assert.deepEqual(Prompts.repeatedSoftwareExplanations(copiesProject,reworded),[reworded]);
assert.ok(Prompts.testContextIssues(copiesProject,testRole,reworded).some(x=>x.includes('复述软件章')));
for(const independent of [
  '连续按两次增加键，分别记录设定转速与当前转速。若只有设定转速变化，检查返回运行界面后当前转速是否随之升高。',
  '松开按键后保持当前转速设定，退出编辑时将设定转速写入非易失存储器。',
  '| 场景 | '+procedure+' |','【非正文·绘图】'+procedure+'【非正文结束】','实际操作后未通过。'+procedure
])assert.deepEqual(Prompts.repeatedSoftwareExplanations(copiesProject,independent),[]);
assert.deepEqual(Prompts.repeatedSoftwareExplanations({...copiesProject,factRevision:'r2'},procedure),[]);
assert.deepEqual(Prompts.repeatedSoftwareExplanations({...copiesProject,paper:{...copiesProject.paper,materials:{testInfo:'实测转速为1200 rpm'}}},procedure),[]);
const switchDrive={devices:[{model:'NPN三极管'}]};
assert.ok(engineeringChecks(switchDrive).some(t=>t.includes('复位偏置')));
for(const line of [
  '基极下拉电阻不可省略；其阻值应明显小于基极串联电阻。',
  '基极与发射极之间接入下拉电阻，其阻值必须远小于基极限流电阻。'
])assert.ok(engineeringIssues(switchDrive,line).some(t=>t.includes('分流')));
for(const line of [
  '基极下拉电阻不应当太小，也不应明显小于基极串联电阻。',
  '基极下拉电阻的阻值要保证复位可靠截止，导通时需扣除分流电流。',
  '实测基极下拉电阻远小于基极串联电阻，控制输出高电平时电机无法启动。',
  '传感器下拉电阻宜明显小于输入电阻。'
])assert.deepEqual(engineeringIssues(switchDrive,line),[]);
const mixedSources={powerNotes:['距离模块AO输出须分压后接入ADC。']};
for(const line of ['所有外设信号均为3.3V逻辑。','主控的3.3V逻辑与各模块电平一致。'])
  assert.ok(engineeringIssues(mixedSources,line).some(t=>t.includes('模拟输出')));
for(const line of ['数字外设信号均为3.3V逻辑。','不应认为外设信号均为3.3V逻辑。','主控逻辑与各数字模块电平一致。'])
  assert.deepEqual(engineeringIssues(mixedSources,line),[]);
assert.deepEqual(engineeringIssues({},'外设信号均为3.3V逻辑。'),[]);
assert.equal(Prompts.prepareManuscriptProse('按继电器输入有效电平设置停止侧。'),'按继电器输入有效电平预置负载停止时的输出电平。');
// A failed sample can bypass the update while letting the next sensor run.
const parallelFlow=['~~~mermaid','flowchart TD','A([开始]) --> B[采集传感器]','B --> C{校验有效}',
  'C -- 是 --> D[更新温度]','C -- 否 --> E[采集压力]','D --> E','E --> Z([结束])','~~~'].join('\n').replaceAll('~',String.fromCharCode(96));
const labelled=Prompts.alignVerificationText(testPaper,softwareRole,parallelFlow);
assert.equal(labelled,parallelFlow.replace('否 -->','否，不更新温度 -->'));
assert.equal(Prompts.alignVerificationText(testPaper,softwareRole,labelled),labelled);
assert.equal(Prompts.alignVerificationText(testPaper,testRole,parallelFlow),parallelFlow);
for(const variant of [parallelFlow.replace('D --> E','D --> Z'),parallelFlow.replace('更新温度','点亮指示灯'),parallelFlow.replace('校验有效','采集失败')])
  assert.equal(Prompts.alignVerificationText(testPaper,softwareRole,variant),variant);
const followups=[1,2,3].map((n,i)=>{
  const id='表5-'+n,topic=['增加与减少两条路径的观察点不同','连接中断一行用于确认本地调节可用','连接中断一行用于区分网络异常与本地异常'][i];
  return '对应操作见'+id+'。\n'+id+' 转速设置\n| 场景 | 操作 | 预期响应 |\n| 连接中断 | 断开连接 | 设置仍可用 |\n'+id+'中'+topic+'：先记录电机转速，按增加键或减少键，比较设定值。'+'核对转速变化方向和是否达到调节边界。'.repeat(4);
});
const casesSource=followups.join('\n\n'), adjusted=Prompts.alignVerificationText(overview,testRole,casesSource);
assert.ok(!/^表5-\d中/m.test(adjusted));
assert.equal(adjusted.match(/对应操作见表5-/g).length,3);
assert.match(adjusted,/为确认本地调节可用，先记录/);
assert.match(adjusted,/连接中断测试用于区分网络异常与本地异常。/);
assert.equal(Prompts.alignVerificationText(overview,testRole,adjusted),adjusted);
assert.equal(Prompts.alignVerificationText(overview,testRole,followups[0]),followups[0]);
for(const raw of [casesSource.replaceAll('预期响应','实际结果'),casesSource.replace(/对应操作见表5-\d。/g,''),casesSource.replaceAll('先记录','现场先记录')])
  assert.equal(Prompts.alignVerificationText(overview,testRole,raw),raw);
assert.equal(Prompts.alignVerificationText({...overview,materials:{testInfo:'测试未通过'}},testRole,casesSource),casesSource);
console.log('OK case routing, independent relay channels, UART endpoints, timing, branches, alarms, pin table planning and audit budget');
