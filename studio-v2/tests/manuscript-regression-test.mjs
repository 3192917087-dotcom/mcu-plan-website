import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {styleWarnings} from '../writing-policy.js';
import {mentionsUnfinishedWork,prepareManuscriptProse as clean,prepareFrontMatter,editingTraces,fitRevision,frontRepairPlan} from '../manuscript.js';
import {synchronizeArtifactPresentation,normalizeOtherChapterReferences,stripArtifactBlocksForProse,validateArtifactLedger} from '../paper-quality.js';
import {resolvePaperLayout} from '../paper-layout.js';
import {fullAuthorNames} from '../reference-catalog.js';

for(const sentence of ['避免在转换尚未完成时读取暂存器。','数据发送没有完成之前不能断开。','初始化尚未完成时关闭输出。']){
  assert.equal(mentionsUnfinishedWork(sentence),false);
  assert.equal(clean(sentence),sentence);
}
for(const sentence of ['系统尚未完成标定。','实测中转换未能完成。','计时尚未完成时禁止操作。系统未完成全部功能。','样机并未实现断电保存。']){
  assert.equal(mentionsUnfinishedWork(sentence),true);
  assert.equal(clean(sentence),sentence);
}
assert.equal(clean('方案未给定固定刷新周期，程序周期应大于转换等待与通信处理时间之和。'),'程序周期应大于转换等待与通信处理时间之和。');
assert.equal(clean('保持初始状态，未记录实测数据的项目按预期响应与判据给出验证过程。'),'保持初始状态。');
assert.equal(clean('方案未给定固定刷新周期导致显示异常。'),'方案未给定固定刷新周期导致显示异常。');
assert.equal(clean('继电器端子按通断状态判断，未涉及未记录的测量数值。'),'继电器端子按通断状态判断。');
assert.equal(clean('以下各表给出操作与响应，未记录实测数据的项目按预期行为判定。'),'以下各表给出操作与响应。');
for(const [line,want]of [
  ['等于阈值时归入停止侧。','读数等于阈值时停止运行。'],
  ['读数等于阈值时归入停止一侧。','读数等于阈值时停止运行。'],
  ['温度读数等于阈值时划入停止侧。','温度读数等于阈值时停止运行。'],
  ['土壤相对湿度等于阈值归到停止侧。','土壤相对湿度等于阈值时停止运行。'],
  ['读数读数等于阈值时停止运行。','读数等于阈值时停止运行。'],
  ['模块接线简单，适合本科生毕业设计。','模块接线简单。'],
  ['开发工具链成熟，适合本科阶段方案实现与调试。','开发工具链成熟。'],
  ['电路结构简单，适用于本科教学实验。','电路结构简单，适用于本科教学实验。'],
  ['“模块接线简单，适合本科生毕业设计。”是引用原文。','“模块接线简单，适合本科生毕业设计。”是引用原文。'],
]){
  assert.equal(clean(line),want,line);
  assert.equal(clean(want),want,line);
}
const stock=['图3-1给出供电和共地方式。','图3-2给出SDA与SCL的引脚。','表3-2给出接口列表。','图3-3给出触点切换路径。'];
assert.ok(styleWarnings(stock.join('\n\n')).some(m=>/引出反复/.test(m)));
assert.deepEqual(styleWarnings(stock.map((s,i)=>'图3-'+(i+1)+' 给出引脚定义').join('\n')),[]);
assert.deepEqual(styleWarnings(stock.map(s=>'| 端子 | '+s+' |').join('\n')),[]);
const expected='验证时断开网络，观察门锁和蜂鸣器状态。';
const missing=['未提供数据。','由于未提供数据，暂不展开说明。','该课题未提供真实测量数据，暂不分析。',
  '没有提供测试记录，故暂不评价。','因为未提供测试数据，所以本节暂不分析。',
  '测试数据待补充。','暂不做实测。','缺少测试数据，暂不给出测试结果。',
  '未提供原理图、源程序和测试记录。','目前尚无实测数据。','目前尚无实际测试记录，因此本章暂不开展定量统计。','未形成实测记录的项目只说明判定依据。','上述内容为功能验证方法与预期响应，不能据此认定各项功能已通过测试。'];
for(const line of missing){
  assert.equal(clean(line+expected),expected,line);
  assert.deepEqual(editingTraces(clean(line+expected)),[],line);
}
for(const line of ['传感器未提供数据时，系统保持上一帧。','未提供数据时由系统自动切换到手动模式。','实测数据缺失时采用最近的有效读数。',
  '未提供反馈信号时，控制器禁止动作。','设备没有接收到有效帧时保留最近一次读数。',
  '主控没有提供无线控制接口。','系统不提供远程控制。','ADC转换尚未完成时不更新显示。',
  '本次试验中水泵未启动，继电器触点出现故障，测试未通过。','实测为12.5 V，超出输入范围。',
  '实测3次，响应时间分别为210 ms、250 ms和270 ms。','报警解除前不得清除故障标志。',
  '出现供电抖动且继电器未吸合，不能据此认定全部测试通过。','压力停止升高后，信号仍未恢复。','非法卡不具备开锁权限。','电磁铁未吸合，检查发现线圈损坏。',
  '程序在没有实测值可用时禁止输出。','温度为30℃时风扇停止，土壤湿度为40%时水泵停止。',
  '在5 V供电条件下进行显著性检验。','“综上所述，电源接口已接通”为显示内容。']){
  assert.equal(clean(line),line,line);
}
assert.equal(clean('未提供测量数据，但现场发现水泵未启动。'),'现场发现水泵未启动。');
assert.equal(clean('未提供测量数据，实测电源电压为4.89 V。'),'实测电源电压为4.89 V。');
assert.doesNotMatch(clean('输入无效时暂不更新显示。'),/暂不|未提供数据/);
assert.match(clean('输入无效时暂不更新显示。'),/不更新显示/);
assert.equal(clean('由于课题未提供测试资料，因此'+expected),expected);
assert.match(clean('| 实测 | 传感器失效 | 待测 | 4.89 V |'),/传感器失效 \| — \| 4.89 V/);
assert.equal(clean('综上所述，值得注意的是，'+expected),expected);
assert.equal(clean('It is worth noting that the controller reads the switch.'),'The controller reads the switch.');
assert.equal(clean('No test data were provided. The valve closes.'),'The valve closes.');
assert.equal(clean('Since no measured data were provided, the display shows the state.'),'The display shows the state.');
assert.equal(clean('The sensor provided no data during the test. The motor failed to start.'),'The sensor provided no data during the test. The motor failed to start.');
assert.ok(styleWarnings('本系统通过红外检测状态。\n本系统通过按键设置参数。\n本系统通过蓝牙发送。').length);
assert.ok(styleWarnings('该方案具有广阔的应用前景。').length);
assert.ok(styleWarnings('A pivotal and multifaceted approach.').length);
assert.deepEqual(styleWarnings('反馈闭环的采样间隔为10 ms。显著性检验采用配对样本。'),[]);
const sentence='传感器每次产生的读数分别存放在当前采样区和上次有效值缓冲区。';
const draft=sentence.repeat(20);
const normal=clean(draft);
assert.ok(normal.split('\n\n').every(p=>p.length<=380));
assert.equal(normal.replace(/\s/g,''),draft);
assert.equal(clean(normal),normal);
const old={abstractCn:'甲'.repeat(644),abstractEn:'Academic text',keywords:'甲；乙；丙',acknowledgment:'感谢同组同学。'};
const mid={...old,abstractCn:'乙'.repeat(505)};
const str=n=>'中文摘要应控制在300至500字，当前约'+n+'字';
assert.ok(fitRevision(old,mid,[str(644)],[str(505)]));
assert.ok(!fitRevision(mid,old,[str(505)],[str(644)]));
assert.ok(!fitRevision(old,{...mid,abstractEn:''},[str(644)],[]));
assert.ok(!fitRevision(old,mid,[str(644)],['摘要出现芯片型号']));
assert.equal(frontRepairPlan(old).measuredChineseLength,644);
assert.equal(prepareFrontMatter(old).acknowledgment,old.acknowledgment);
assert.ok(fullAuthorNames('John Doe, Samuzzaman',{allowMononym:true}));
for(const name of ['X, Y','Z. Wang','James A. Smith','Anonymous','X Y','WANG','Li'])assert.equal(fullAuthorNames(name,{allowMononym:true}),false);

const plan=[],paragraphs={};
for(const chapterId of ['2','3']){
  const blocks=[];
  for(let n=1;n<=11;n++){
    const num=chapterId+'-'+n;
    const art={type:'device-image',chapterId,title:'气压传感器'+n+'外观',figureNumber:num};
    const tbl={type:'comparison-table',chapterId,title:'信号'+n+'对照表',tableNumber:num};
    plan.push(art,tbl);
    blocks.push('接口分布如图'+num+'所示。','【非正文·插图位置：图'+num+' '+art.title+'】\n【非正文结束】',
      '图'+num+' '+art.title,'如图'+num+'所示，数据线位于右侧。引脚定义如表'+num+'所示。',
      '表'+num+' '+tbl.title,'| 项目 | 接口 |\n|---|---|\n| 数据 | A |\n| 同步 | B |','如表'+num+'所示，同步信号由主控发出。');
  }
  if(chapterId==='3')blocks.push('开关状态如图2-1所示。其余输入见表2-10。');
  paragraphs[chapterId]={id:chapterId,content:blocks.join('\n\n')};
}
const normalize=(s,chapterId)=>normalizeOtherChapterReferences(synchronizeArtifactPresentation(s,plan.filter(x=>x.chapterId===chapterId)),chapterId,plan);
const exported=structuredClone(paragraphs);
for(const ch of Object.values(exported)){
  ch.content=normalize(ch.content,ch.id);
  assert.equal(normalize(ch.content,ch.id),ch.content);
}
const prose=Object.values(exported).map(ch=>stripArtifactBlocksForProse(ch.content)).join('\n');
assert.equal(prose.match(/如图\d+-\d+所示/g)?.length,1);
assert.equal(prose.match(/如表\d+-\d+所示/g)?.length,1);
assert.doesNotMatch(prose,/如[图表]所示|所示所示|[该此上下][图表]|见见/);
assert.match(prose,/接口分布见图3-10/);
assert.deepEqual(validateArtifactLedger({artifacts:plan,chapters:exported}),[]);
const body='图2-1中的气压传感器设有接线端子。\n【非正文·插图位置：图2-1 气压传感器1外观】\n【非正文结束】\n图2-1 气压传感器1外观';
assert.deepEqual(validateArtifactLedger({artifacts:[plan[0]],chapters:{2:{content:body}}}),[]);
const protectedBlock='【非正文·Mermaid图：图2-1 接口图】\n~~~mermaid\nflowchart LR\nA[如图2-1所示]\n~~~\n【非正文结束】';
assert.equal(clean(protectedBlock),protectedBlock);
assert.equal(normalizeOtherChapterReferences(protectedBlock,'3',plan),protectedBlock);
assert.equal(normalizeOtherChapterReferences('| 电平 | 如表2-2所示 |','3',plan),'| 电平 | 如表2-2所示 |');
assert.equal(normalizeOtherChapterReferences('表2-1对蜂鸣器与振动电机作简要比较。','2',plan),'蜂鸣器与振动电机的对比如表2-1所示。');
assert.equal(normalizeOtherChapterReferences('两类接口的比较见表2-1。','2',plan),'两类接口的比较如表2-1所示。');
assert.equal(normalizeOtherChapterReferences('表2-10对压力与温度作简要比较。','2',plan),'表2-10对压力与温度作简要比较。');
assert.equal(normalizeOtherChapterReferences('表2-1对压力与温度作简要比较。','3',plan),'表2-1对压力与温度作简要比较。');
const select='表2-1从电压、接口和功耗三方面比较控制器A与控制器B。';
assert.equal(normalizeOtherChapterReferences(select,'2',plan),'控制器A与控制器B在电压、接口和功耗三方面的对比如表2-1所示。');
const unneeded='电压升高时指示灯应随之熄灭。表2-2给出场景。';
const merged='电压升高时指示灯应随之熄灭（表2-2）。';
assert.equal(normalizeOtherChapterReferences(unneeded,'2',plan),merged);
assert.equal(normalizeOtherChapterReferences(merged,'2',plan),merged);
for(const raw of ['| '+unneeded+' |', '【非正文·Mermaid图：图2-1】\n'+unneeded+'\n【非正文结束】','“'+unneeded+'”',unneeded.replace('表2-2','表2-77'),unneeded.replace('。表','。\n\n表')])
  assert.equal(normalizeOtherChapterReferences(raw,'2',plan),raw);
assert.equal(normalize('表2-1列出温度与压力传感器的比较。','2'),'温度与压力传感器的比较如表2-1所示。');
const figures=[
  ['按键分别接入图3-8所示六个GPIO。','按键分别接入图3-8中的六个GPIO。'],
  ['读入图3-2所示的状态变量。','读入图3-2中的状态变量。'],
  ['按键分别接入见图3-8六个GPIO。','按键分别接入图3-8中的六个GPIO。'],
  ['采集关系由图3-3所示流程约束。','采集关系由图3-3中的流程约束。'],
  ['采集关系见图3-3流程约束。','采集关系由图3-3中的流程约束。'],
  ['依据如表2-1所示规则返回。','依据表2-1中的规则返回。'],
  ['图3-3所示可知，输入为低电平。','由图3-3可知，输入为低电平。'],
  ['连接关系见图3-3。','连接关系见图3-3。'],
  ['连接关系见图3-3，设置方式见表2-8。','连接关系见图3-3，设置方式见表2-8。'],
];
for(const [input,want]of figures){
  assert.equal(normalize(input,'3'),want);
  assert.equal(normalize(want,'3'),want);
}
const leads='电源控制流程见图3-1。正常出口闭合触点。\n输入判断见图3-2。记录输入。\n输出调节见图3-3。调节转速。';
assert.equal(normalize(leads,'3'),leads.replace('电源控制流程见图3-1。','在图3-1的电源控制流程中，'));
assert.equal(normalize(leads.split('\n')[0],'3'),leads.split('\n')[0]);
const eq=[{type:'formula',formulaNumber:'4-1',title:'分压换算公式',chapterId:'4'}];
const eqText=synchronizeArtifactPresentation('换算关系如式（4-1）所示。\n\nU = I R （4-1）\n\n式中，U表示电压。式（4-1）用于换算电阻。',eq);
assert.equal(eqText.match(/式（4-1）/g)?.length,1);
assert.match(eqText,/该式用于换算/);

const require=createRequire(import.meta.url);
globalThis.docx=require('../vendor/docx.umd.js');
require('../docx-export.js');
const ready=PaperDocx.normalizePayload({chapters:Object.values(paragraphs)}).chapters.map(v=>v.content).join('\n\n');
assert.equal(ready.match(/如图\d+-\d+所示/g)?.length,1);
assert.equal(ready.match(/如表\d+-\d+所示/g)?.length,1);
assert.equal(PaperDocx.normalizeRepeatedFigureIntroductions('接入如图3-2所示六个GPIO。信号路径如图3-3所示。'),
  '接入图3-2中的六个GPIO。信号路径如图3-3所示。');
assert.equal(PaperDocx.normalizeRepeatedFigureIntroductions('配置如表2-1所示。按如表2-2所示参数采样。'),
  '配置如表2-1所示。按表2-2中的参数采样。');
const layout=resolvePaperLayout();
assert.equal(layout.toc1.multiple,1.35);
assert.equal(layout.en.multiple,1.25);
assert.equal(layout.ref.keepLines,true);
assert.equal(resolvePaperLayout({id:'u123',diff:{}}).ref.keepLines,false);
assert.equal(resolvePaperLayout({styles:{ref:{keepLines:false}}}).ref.keepLines,false);
assert.equal(layout.body.multiple,1.5);
assert.equal(resolvePaperLayout({id:'u123',diff:{}}).toc1.multiple,1.5);
assert.equal(resolvePaperLayout({styles:{toc1:{multiple:1.65}}}).toc1.multiple,1.65);
const JSZip=require('../vendor/jszip.min.js');
for(const keepShortSummary of [true,false]){
  const sample=await PaperDocx.buildPaperDocx({title:'分页核对',layout,wps:true,keepShortSummary,chapters:[
    {id:'5',title:'系统验证',content:'5.1 功能验证\n\n保留一般正文。\n\n5.2 本章小结\n\n测试覆盖输入边界。'}]});
  const xml=await (await JSZip.loadAsync(await sample.arrayBuffer())).file('word/document.xml').async('string');
  const rows=xml.match(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g);
  assert.equal(rows.find(x=>x.includes('保留一般正文。')).includes('w:keepLines'),false);
  assert.equal(rows.find(x=>x.includes('测试覆盖输入边界。')).includes('w:keepLines'),keepShortSummary);
}
console.log('OK manuscript evidence, front matter, style, 44 numbered visuals, DOCX fallback and saved layouts');
