// Offline. Validate the same component and scenario rules used by the generate button.
import assert from 'node:assert/strict';
import {buildSchemePolicy, completeSchemeAdc, schemeResultIssues} from '../scheme-policy.js';

const stm='STM32F103C8T6';
const part=(model,role='')=>({model,role});
let checked=0;
function check({keys='独立按键',main=stm, selected=main, title='桌面演示', req='', parts=[], feature='使用按键控制状态', error, before, count}){
  const policy=buildSchemePolicy({preferences:{controller:selected},title,requirements:req,functionCount:3});
  const input={devices:[part(main,'主控'),part(keys),part('OLED','显示烟雾采样值及声音强度'),part('蜂鸣器','超阈值发出声音报警'),
    ...parts.map(p=>typeof p==='string'?part(p):p)],functions:[...feature.split('\n'),'通过按键切换模式','使用OLED显示当前模式']};
  const issues=()=>schemeResultIssues(input,policy);
  if(before)assert.match(issues().join(),before);
  completeSchemeAdc(input,policy);
  const output=structuredClone(input);
  completeSchemeAdc(input,policy);
  assert.deepEqual(input,output,'整理器件重复运行结果必须一致');
  if(error)assert.match(issues().join(),error,feature+' '+issues().join());
  else assert.deepEqual(issues(),[],main+' '+title+' '+feature);
  if(count!==undefined)assert.deepEqual(input.devices.filter(d=>/ADC0832/.test(d.model)).map(d=>d.model),count);
  checked++;
  return input;
}

for(const main of [stm,'STM32F407ZGT6','ESP32','STC12C5A60S2','Arduino UNO']){
  for(const selected of [main,'auto']){
    for(const extra of ['ADC0832','PCF8591','ADS1115','ADC模块']){
      const result=check({main,selected,parts:['光敏电阻',extra],feature:'光敏电阻接片内ADC模块采集光照强度',before:/片内 ADC/,count:[]});
      assert.ok(!result.devices.some(d=>d.model===extra));
    }
    check({main,selected,parts:['光敏电阻','ADC0832'],feature:'使用ADC0832读取光敏电阻模拟量',error:/已有片内 ADC/});
    check({main,selected,parts:['电位器','ADS1115'],feature:'使用ADS1115采集电位器电压',req:'明确使用外置ADS1115'});
  }
}
for(const main of ['STC89C52RC','AT89C52','AT89S51']){
  for(const selected of [main,'auto']){
    const analog=[part('MQ-2','气体模块AO输出'),part('光敏电阻','模拟量输出'),part('电位器','模拟输出')];
    for(const n of [1,2,3]){
      const feature='按键切换显示采样值';
      const count=n===3?['ADC0832×2']:['ADC0832'];
      check({main,selected,parts:analog.slice(0,n),feature,count});
      check({main,selected,parts:analog.slice(0,n).concat(Array(n).fill('ADC0832')),feature,count});
    }
    check({main,selected,parts:['DHT11','ADC0832'],feature:'使用DHT11采集温湿度',count:[]});
    check({main,selected,parts:[part('光敏电阻模块','DO输出'),'ADC0832'],feature:'光敏电阻模块只读DO口判断明暗',count:[]});
    check({main,selected,parts:['电位器','ADC0832'],feature:'使用片内ADC采集电压',error:/没有片内 ADC/});
  }
}
check({main:'STC89C52RC',parts:['电位器×3','ADC0832 两片'],feature:'采集三路模拟电压',count:['ADC0832 两片']});
check({main:'STC89C52RC',parts:['电位器×3','ADC0832'],req:'每路独立转换',feature:'采集三路模拟电压',error:/最多接两路/});
check({parts:['电位器','ADC0832'],req:'不要ADC0832，使用片内ADC',count:[]});
check({parts:['电位器','ADC0832'],req:'对比ADC0832和ADS1115',count:[]});
check({parts:['电位器','ADC0832'],req:'使用ADC0832',count:['ADC0832']});
check({parts:['电位器','ADC0832'],req:'要求16位ADC',error:/分辨率/});
check({parts:['称重传感器','HX711'],feature:'使用HX711读取称重传感器重量'});
check({parts:['HX711模块'],feature:'通过HX711实现称重'});
check({parts:[part('XPT2046','触摸控制器')],feature:'触摸选择显示模式'});
check({parts:[part('PCF8591','DAC数模转换')],feature:'使用PCF8591的DAC输出调节电压'});
check({main:'ESP32',parts:['ESP-01S'],req:'WiFi通信',feature:'通过WiFi连接本地终端',error:/重复的 ESP/});
check({main:'ESP32-S3-N16R8',req:'低功耗蓝牙BLE发送数据',feature:'ESP32片内BLE广播温度，手机端BLE调试工具可扫描读取温度'});
check({main:'ESP32-S3-N16R8',req:'低功耗蓝牙BLE发送数据',feature:'手机端自制APP通过BLE调试工具读取温度',error:/手机APP/});
check({main:'ESP32',req:'WiFi通信',feature:'手机连接局域网WiFi热点后通过浏览器查看网页'});
check({main:'ESP32',req:'WiFi通信',feature:'手机APP连接WiFi热点后控制继电器',error:/手机APP/});
check({parts:['ASRPRO','LED灯板',part('5V风扇','接受语音控制的负载'),'TB6612','JQ8900','扬声器','DHT11'],
  req:'语音控制与温度播报',feature:'ASRPRO识别语音控制灯和风扇，JQ8900通过扬声器播报DHT11温度'});
check({parts:['ASRPRO','DHT11'],req:'温度播报',feature:'蜂鸣器发出提示音完成播报',error:/扬声器/});

for(const title of ['人体红外夜灯','人来灯亮','PIR感应灯','人体感应台灯','人体检测装置','红外感应灯']){
  check({title,parts:['TCRT5000','白色 LED'],feature:'白卡贴近TCRT5000探头时点亮LED，移开后熄灭'});
  check({title,parts:['HC-SR501'],feature:'使用人体感应模块检测到有人后亮灯',error:/TCRT5000/});
}
for(const title of ['红外遥控','人体红外测温','红外循迹','超声波测距','红外对射','不要人体感应']){
  assert.equal(buildSchemePolicy({title}).proximityDemo,false,title);
}
check({title:'感应台灯',parts:['TCRT5000'],feature:'TCRT5000检测3米外的人体热量',error:/近距离反射/});
check({title:'红外循迹小车',parts:['TCRT5000'],feature:'TCRT5000读取地面反射信号，识别黑线'});
check({parts:['28BYJ-48','ULN2003'],feature:'通过ULN2003驱动28BYJ-48步进电机'});
check({parts:['28BYJ-48','TB6612'],feature:'驱动步进电机',error:/ULN2003/});
check({parts:['SG90'],feature:'使用SG90舵机开盖，移开后关闭'});
check({parts:['直流水泵'],feature:'主控直接驱动水泵',error:/驱动/});
check({parts:['继电器','风扇'],feature:'使用继电器进行PWM调速',error:/只做通断/});
check({parts:['5V风扇','TB6612'],feature:'显示当前转速',error:/测速/});
check({feature:'通过DS18B20读取水温',error:/未在器件清单/});
check({feature:'使用传感器采集',parts:['传感器'],error:/笼统/});
check({title:'智慧药盒',feature:'按键确认后记录已服药',error:/按键只能/});
check({title:'自动窗帘',feature:'按光照条件自动开合',error:/光照采集模块/});
check({title:'自动补水水箱',feature:'设置上下限，水位低于下限后开启水泵',parts:['水泵','继电器'],error:/上限/});
const pump={title:'水箱水位自动控制系统',req:'低水位补水和手动开关泵，按键设置上下限',parts:['水泵','继电器']};
check({...pump,feature:'按手动键启动水泵，达到上限自动停泵，再次短按手动键可启动',error:/再次按键停泵/});
check({...pump,feature:'手动模式短按按键开泵，再按一次停泵，切回自动模式后水位低于下限自动补水，达到上限强制停泵'});
check({...pump,feature:'自动模式下低于下限启动水泵，到上限停泵。按键切换到手动模式，短按控制水泵启停'});
check({title:'停车场',parts:['红外对射 ×2'],feature:'入口、出口分别检测到达车辆，两组探头均无遮挡后落杆并计数',error:/独立判断/});
check({title:'停车场',parts:['红外对射 ×2'],feature:'入口、出口分别检测到达车辆，本通道无遮挡后落杆并计数。两组探头均无遮挡时按键复位车位数'});
check({...pump,req:'不要手动开关泵',feature:'中途不允许手动停泵，到上限停止补水'});
check({...pump,req:'水位低于25%补水，到75%停泵，手动也禁止超过上限',feature:'水位低于25%启动水泵，水位达到75%时立即停止水泵\n手动模式下水位达到75%时立即停止水泵并禁止继续补水\n水位达到75%上限时蜂鸣器鸣响'});
check({...pump,req:'自动补水，高水位停泵',feature:'水位低于25%启动水泵，到75%停泵。手动模式可绕过上限继续启动',error:/上限/});
check({...pump,req:'自动补水，高水位停泵',feature:'水位低于25%启动水泵，到75%停泵。手动模式不能绕过上限'});
check({...pump,req:'达到上限停止补水',feature:'水位低于25%启动水泵，达到上限时不停泵',error:/上限/});
check({keys:'按键',feature:'按设置键进入调整，加键调高，减键调低',error:/按键 ×3/});
check({title:'停车场',feature:'出口检测车辆到达后抬杆，完全通过后落杆并计数\n出口车辆到达立刻抬杆，完全通过且无遮挡后落杆',error:/流程写了多次/});
check({title:'停车场',feature:'出口检测车辆完全通过，落杆后允许下一辆再次抬杆'});
check({title:'停车场',feature:'出口红外对射检测车辆完全通过，主控驱动出口SG90抬杆',error:/到达时抬杆/});
check({keys:'按键 ×3',feature:'按设置键进入调整，加键调高，减键调低。模式键切换模式，启停键开关泵',error:/按键数量/});
check({keys:'按键 ×3',feature:'按设置键进入调整，加键调高，减键调低。非设置时加键兼作模式键，减键兼作启停键'});
check({feature:'在设置页面按下减键调高上限，长按减键消音',error:/加键调高/});
check({feature:'温度加号键调低设定值',error:/减键调低/});
check({keys:'按键 ×2',feature:'加键调高，减键调低，长按减键消音。加键和减键分别调高和调低阈值'});
check({title:'停车场',feature:'入口第一组检测到达时抬杆，车辆移开后入口杆落回；入口第二组检测车辆完整通过后计数',error:/第一组仅检测到达/});
check({title:'停车场',feature:'入口第一组检测到达时抬杆，入口第二组检测车辆完全通过且两组均无遮挡后计数并落杆'});
check({title:'停车场',feature:'入口第一组检测，车辆离开后落杆。出口第二组检测，车辆移开后出口杆落回'});
check({title:'停车场',feature:'短按后主控将入口与出口道闸落回并清零车辆计数',error:/禁止强制落杆/});
check({title:'停车场',feature:'通道无车时，按下复位键落杆并清零计数'});
check({title:'宠物喂食器',feature:'检测粮仓重量和食盆重量',parts:['HX711','称重梁'],error:/单套称重/});
check({title:'停车场',feature:'有车辆时抬杆，余位为零显示满位',error:/满位禁止/});
check({title:'停车场',feature:'余位大于零时抬杆，余位为零保持落杆'});
check({title:'烟雾报警',parts:['MQ-2'],feature:'通过打火机演示报警',error:/桌面低压/});
check({title:'烟雾报警',parts:['MQ-2'],feature:'按键调低阈值触发报警，恢复阈值后解除'});
assert.equal(buildSchemePolicy({title:'基于STM32的温室'}).controller,stm);
assert.equal(buildSchemePolicy({title:'51单片机台灯'}).controller,'STC89C52RC');
assert.equal(buildSchemePolicy({preferences:{controller:'AT89C52'},requirements:'改用STM32'}).controller,stm);
check({title:'调风系统',parts:['5V风扇','TB6612'],feature:'控制风扇电机正反转',error:/单向/});
check({title:'调风系统',parts:['直流电机','TB6612'],feature:'控制风扇正反转',req:'需要正反转'});
check({title:'垃圾桶',feature:'满溢后按键消音，OLED继续显示满溢提示'});
check({title:'垃圾桶',feature:'满溢后按键消音并清除所有信息',error:/消音/});
check({title:'烟雾报警',parts:['MQ-2'],feature:'手指靠近MQ-2检测烟雾，调低阈值报警',error:/气敏模块/});
check({title:'浇花装置',parts:['光敏电阻模块'],feature:'湿度低于下限时启动浇水，光照不足时不启动',error:/统一自动浇水/});
check({title:'环境采集',parts:['电位器'],feature:'电位器的5V模拟输出直接送入主控',error:/分压/});
console.log(JSON.stringify({checked,paidApiCalls:0}));
