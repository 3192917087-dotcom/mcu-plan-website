// Detect identical gestures with two entry actions. A key used inside the
// settings menu can legitimately have a different purpose on the home screen.
export function keyActionIssues(functions=[]) {
  const gestures=new Map();
  const text=functions.map(f=>typeof f==='string'?f:f?.name||f?.description||'').join('\n');
  for(const line of text.split(/[\n。！；;]/)){
    const actions=/(?:短按|长按|双击)(?:下)?(?:设置|模式|确认|功能|切换|启停|调节|加|减)键/g;
    const positions=[...line.matchAll(actions)];
    for(const [i,match] of positions.entries()){
      const prev=line.slice(0,match.index).split(/[，,]/).at(-1);
      if(/再次|随后|然后|此时|菜单内|设置页|调整时|设置状态|设置模式|参数界面|手动模式下|手动状态下|禁止|不可|不能|无需/.test(prev))continue;
      const action=line.slice(match.index+match[0].length,positions[i+1]?.index).split(/[，,]/)[0];
      const kind=/(?:进入|打开|调出|启动|切入).{0,10}(?:调节|调整|阈值|设置|参数)/.test(action)?'settings':
        /(?:切换|进入|开启|转换).{0,8}(?:手动|自动)/.test(action)?'mode':'';
      if(!kind)continue;
      const key=match[0].replace('按下','按');
      if(!gestures.has(key))gestures.set(key,new Set());
      gestures.get(key).add(kind);
    }
  }
  return [...gestures].filter(([,s])=>s.size>1).map(([key])=>
    key+'同时用于进入参数设置和切换自动与手动模式。请按程序或界面状态区分入口，设计时可用长按进入设置、短按切换模式。');
}
