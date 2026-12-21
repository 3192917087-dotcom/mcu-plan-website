import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {pairCircuits} from '../circuit-match.js';
import {devicePlanGroups} from '../paper-preflight.js';
import {synchronizeArtifactPresentation} from '../paper-quality.js';
import {controllerScore} from '../controller-region.js';
import {packGroup} from '../photo-pack.js';
import {buildSchemePolicy,schemeResultIssues} from '../scheme-policy.js';
import {parseDeviceLine} from '../hardware-models.js';

const app=await readFile(new URL('../app.js',import.meta.url),'utf8');
const normalize=vm.runInNewContext(app.slice(app.indexOf('function sanitizeTechnicalText'),app.indexOf('function isValidSchemeFunction'))+'\nnormalizeSchemeDevice',{parseDeviceLine});
for(const input of ['DHT11（温湿度）（外设）',{model:'DHT11（温湿度）',role:'外设'},{model:'DHT11（温湿度）',role:'温湿度'}]){
  const {model,role}=normalize(input);
  assert.equal(model,'DHT11');
  assert.equal(role,'温湿度');
}
assert.equal(normalize({model:'红外（左）',role:'入口计数'}).model,'红外（左）');
assert.equal(normalize('DHT11（2个）',true).model,'DHT11 2个');
assert.equal(normalize('小型干簧管浮球开关（立式）（×2）（低水位检测）；',true).model,'小型干簧管浮球开关（立式） ×2');
const deviceFromLine=vm.runInNewContext(app.slice(app.indexOf('function sanitizeTechnicalText'),app.indexOf('// 方案中的'))+
  app.slice(app.indexOf('function deviceFromLine'),app.indexOf('function mappingKey'))+'\ndeviceFromLine',{parseDeviceLine});
for(const [model,role] of [
  ['电阻式水位检测板（三针模拟输出）','模拟量水位检测'],
  ['小型干簧管浮球开关（立式）','低水位检测'],
  ['小型干簧管浮球开关（立式）','立式，低水位检测'],
  ['小型干簧管浮球开关（立式）',''],
  ['电阻式水位检测板（三针模拟输出） ×2','采集水位（AO）'],
]){
  const generated=normalize({model,role},true);
  const saved=normalize(generated);
  assert.equal(saved.model,model);
  assert.equal(saved.role,role);
  const device=deviceFromLine(saved.model+(saved.role?'（'+saved.role+'）':''));
  assert.equal(device.model,model);
  assert.equal(device.role,role);
}
const main='主控最小系统电路图',one={label:'主控'},double=[main,main];
assert.equal(pairCircuits(double,[one]).chosen.size,1);
assert.equal(pairCircuits([main],[one,one]).chosen.size,0);
assert.equal(pairCircuits(double,[{...one,board:0},{...one,board:1}],(i,c)=>i===c.board).chosen.size,2);
assert.equal(devicePlanGroups([{model:'STM32F103C8T6'},{model:'STM32F103C8T6核心板'}],'STM32F103C8T6').length,1);
assert.equal(devicePlanGroups([{model:'DHT11',boardId:'A'},{model:'DHT11',boardId:'B'}]).length,2);
const text='【非正文·插图位置：图3-1 '+main+'】\n【非正文结束】\n图3-1 '+main;
const result=synchronizeArtifactPresentation(text+'\n保留正文。\n'+text,[{type:'circuit',title:main,figureNumber:'3-1'}]);
assert.equal((result.match(/插图位置/g)||[]).length,1);
assert.ok(result.includes('保留正文。'));
assert.equal(controllerScore([{t:'PA0 PB1 NRST GND'}]),0);
const parts=['蓝牙HC-05','定位ATGM336H','温度DS18B20模块','防水温度DS18B20探头','气体MQ-2','反射式红外ITR20001-T','语音识别ASRPRO'].map(module=>({module}));
for(const wrong of ['HC-06','GPS模块','MQ-20','XL-ITR20001'])assert.equal(packGroup(wrong+'器件图',parts),undefined);
for(const [title,i] of [['HC05',0],['ATGM336H',1],['DS18B20',2],['DS18B20防水探头',3],['MQ2',4],['ASRPRO',6]]){
  assert.equal(packGroup(title+'器件图',parts)?.files[0],parts[i]);
}
const policy=buildSchemePolicy({title:'28BYJ-48步进电机控制',requirements:'',functionCount:3});
assert.deepEqual(policy.modules.motorDriver.models,['ULN2003']);
const stepper={devices:[{model:'28BYJ-48',role:'步进电机'},{model:'ULN2003A',role:'电机驱动'}],functions:['使用步进电机开合','使用按键控制方向','使用按键切换模式']};
assert.ok(!schemeResultIssues(stepper,policy).some(s=>s.includes('驱动')));
console.log('Illustration and scheme checks passed');
