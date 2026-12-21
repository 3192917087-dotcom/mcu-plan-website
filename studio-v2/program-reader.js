// Local extraction only. Keep application functions before third-party boilerplate.
const library=/(?:^|\/)(?:CMSIS|Libraries|Middlewares|STM32\w+_HAL_Driver|third[_-]?party|vendor|node_modules|FreeRTOS|system\/lib)\//i;
const generated=/(?:^|\/)(?:Objects|Listings|Debug|Release|\.git|\.pio|node_modules|__pycache__|\.vscode|build|dist|out|CMakeFiles)\//i;
export function shouldReadProgram(file){
  const name=file.webkitRelativePath||file.path||file.name||'';
  return !generated.test(name)&& !/(^|\/)(?:\.env(?:\..*)?|credentials|secrets?|private[-_]key)\b/i.test(name);
}
const privateName = /(?:pwd|passw(?:or)?d|passphrase|wifi[_-]?pass|token|secret|auth[_-]?key|api[_-]?key|access[_-]?key|ssid|psk|mqtt[_-]?pass|^pass$|密码|口令)/i;
export function maskSecrets(value) {
  // Redact before sampling. In particular, a C string may contain escaped quotes,
  // line continuations or an inline AT command, even without a named password.
  return String(value??'')
    .replace(/\bAT\+(CWJAP|CWSAP|MQTTUSERCFG|MQTTPASSWORD|MQTTCONNCFG)(?:_CUR|_DEF)?\s*=\s*(?:[^\r\n\\]|\\(?:\r?\n|[^\r\n]))*/gi,'AT+$1=[已隐藏]')
    .replace(/\b((?:WiFi|wifiMulti)\.(?:begin|softAP|addAP)|esp_wifi_connect|connectWifi|wifi_connect)\s*\([^)]*\)/gi,'$1([已隐藏])')
    .replace(/\b((?:strcpy|strncpy|sprintf|snprintf|memcpy)\s*\(\s*([\w.>[\]-]+)\s*,)[^;]*/gi,
      (all,prefix,name)=>privateName.test(name)?prefix+' "[已隐藏]")':all)
    .replace(/((?:\b(?=[\w-]{0,96}(?:pwd|pass|token|secret|auth[_-]?key|api[_-]?key|access[_-]?key|ssid|psk))[\w-]+|密码|口令)["']?(?:[ \t]*\[[^\]\r\n]*\])*[ \t]*(?:(?:[:=])[ \t\r\n]*|[ \t]+))((?:(?:u8|[LuU])?"(?:\\[\s\S]|[^"\\\n])*"(?:[ \t]*\\?\r?\n?[ \t]*(?="))?)+|'(?:\\[\s\S]|[^'\\\n])*'|\{[^{}]{1,4096}\}|[^\s,;(){}\[\]"'=]+)/gi,
      (all,prefix,raw)=>{
        const name=prefix.split(/["'\s\[:=]/)[0];
        if(!privateName.test(name) || (!/[:=]/.test(prefix) && !/^["']/.test(raw) && !/^[A-Z0-9_]+$/.test(name)))return all;
        return prefix+'"[已隐藏]"';
      })
    .replace(/\b(?:sk-|AIza)[\w-]{16,}/g,'[已隐藏]')
    .replace(/\bBearer[ \t]+[\w./+~=-]{8,}/gi,'Bearer [已隐藏]');
}

// Last check for historic project data, pasted notes, analysis and retries.
// Parse JSON content first, otherwise escaped quotes hide strings from the scanner.
export function privateSafeMessages(messages) {
  return messages.map(message=>{
    if(typeof message.content!=='string')return message;
    const value=message.content;
    if (/^\s*[\[{]/.test(value)) {
      try {
        let changed=false;
        const data=JSON.parse(value,(key,v)=>{
          if(typeof v!=='string')return v;
          const safe=/^(?:password|pwd|passphrase|api_?key|ssid|wifi_?pass|access_token|secret|psk)$/i.test(key)?'[已隐藏]':maskSecrets(v);
          if(safe!==v)changed=true;
          return safe;
        });
        return changed?{...message,content:JSON.stringify(data)}:message;
      } catch { /* ordinary prose starting with a bracket */ }
    }
    return {...message,content:maskSecrets(value)};
  });
}
// Strip comments before ranking or sampling, so a cut cannot expose part of a block comment.
// The project keeps the original source. Strings, preprocessor directives and operands survive.
export function stripProgramComments(raw, path='') {
  const text=String(raw || '').replace(/\r\n?/g,'\n');
  const ext=path.toLowerCase().split('.').pop();
  if (/^(uvprojx|uvoptx|ewp|xml)$/.test(ext)) return text.replace(/<!--[\s\S]*?(?:-->|$)/g,' ');
  const python=ext==='py';
  const hash=python || /^(ioc|cfg|conf|ini|yaml|yml|toml|mk|kconfig|cmake)$/.test(ext);
  const asm=/^(s|asm|a51|src|inc)$/.test(ext);
  const cpp=!python && !hash;
  const legacy=!path || ext==='txt';
  const pieces=[];
  let i=0, start=0;
  function omit(end) {
    pieces.push(text.slice(start,i), text.slice(i,end).includes('\n') ? '\n' : ' ');
    i=start=end;
  }
  while (i<text.length) {
    const c=text[i], n=text[i+1];
    if (cpp && c==='/' && n==='*') {
      const close=text.indexOf('*/',i+2);
      omit(close===-1 ? text.length : close+2);
    } else if ((cpp && c==='/' && n==='/' && !(legacy && text[i-1]===':')) ||
      (c==='#' && (hash || (legacy && !/^#\s*(?:include|define|undef|if|ifdef|ifndef|elif|else|endif|pragma|error|warning|line)\b/.test(text.slice(i,i+80))))) ||
      (c===';' && (asm || ext==='ini')) || (asm && c==='@' && /[ \t]/.test(text[i-1]||' '))) {
      let end=text.indexOf('\n',i);
      while(cpp && c==='/' && end>0 && text[end-1]==='\\')end=text.indexOf('\n',end+1);
      omit(end<0?text.length:end);
    } else if (c==='"' || c==="'") {
      const triple=(python||legacy) && text.startsWith(c.repeat(3),i);
      const quoted=triple ? c.repeat(3) : c;
      const doc=triple && !text.slice(text.lastIndexOf('\n',i-1)+1,i).trim();
      let j=i+quoted.length;
      while(j<text.length){
        if(text[j]==='\\'){j+=2;continue;}
        if(text.startsWith(quoted,j)){j+=quoted.length;break;}
        if(text[j]==='\n' && !triple)break;
        j++;
      }
      if(doc) omit(j); else i=j;
    } else i++;
  }
  return (pieces.join('')+text.slice(start)).replace(/[ \t]+$/gm,'').replace(/\n{3,}/g,'\n\n');
}

export function extractProgram(files=[],fallback='',maxChars=26000){
  const limit=Math.max(2000,Number(maxChars)||26000);
  const records=(Array.isArray(files)?files:[]).filter(v=>v.content&&shouldReadProgram(v)).map(file=>{
    const name=file.path||file.name||'程序文件';
    const main=/(^|\/)(?:main\.(?:c|cpp|py)|[^/]+\.ino)$/i.test(name);
    const weight=(main?100:0)+(/\.ioc$|it\.c$/i.test(name)?30:0)+(/\.(?:c|cpp|py|ino)$/i.test(name)?10:0)-(library.test(name)?90:0);
    return {name,weight,src:maskSecrets(stripProgramComments(file.content,name))};
  }).filter(r=>r.src.trim()).sort((a,b)=>b.weight-a.weight);
  if(!records.length)return files?.length ? '无可分析程序' : maskSecrets(stripProgramComments(fallback||'未提供')).slice(0,limit);
  const full=records.map(r=>'/* 文件：'+r.name+' */\n'+r.src).join('\n\n');
  if(full.length<=limit)return full;
  const snippets=[];
  let left=limit;
  for(const [idx,{name,src,weight}] of records.entries()){
    if(left<90)break;
    const title='/* 文件：'+name+' */\n';
    const n=Math.min(left-title.length-2,Math.max(weight>=100?Math.floor(limit*.28):weight<0?240:560,Math.floor(left/Math.min(records.length-idx,15))));
    if(n<48)continue;
    let body=src;
    if(src.length>n){
      const key=src.split('\n').filter(x=>/^\s*(?:#define|(?:static\s+)?(?:void|int|float|double|u?int\d+_t|u\d+|def)\s+\w+\s*\(|(?:while|if|case|switch|for)\b)|GPIO_PIN|HAL_GPIO|GPIO_Pin|[Tt]hreshold|\.Signal=|Callback|digitalWrite|analogRead|delay_ms/i.test(x)).map(x=>x.trim()).join('\n');
      const a=Math.floor(n*.3), b=Math.floor(n*.4);
      body=src.slice(0,a)+'\n/* 关键行 */\n'+key.slice(0,b)+'\n/* 文件末尾 */\n'+src.slice(-Math.max(10,n-a-Math.min(key.length,b)-32));
    }
    const part=title+body.slice(0,n);
    snippets.push(part);left-=part.length+2;
  }
  return snippets.join('\n\n').slice(0,limit);
}
export function templateMode(text){
 const v=String(text||'');
 if(!v.trim())return '';
 const chapter=/第\s*[一二三四五六七八九十\d]+\s*章|^\s*\d+[.．]\d+\s*[\u3400-\u9fff]/m;
 if(!chapter.test(v)&&/页边距|宋体|黑体|磅值|行间距|行距|页眉|页脚|字号|字体/.test(v))return 'format';
 if(/齿轮强度|机械加工工艺|建筑平面|机械加工|轴承校核|翻译策略|教学策略|财务报表|营销策略|施工组织|文学作品|会计核算|护理干预|建筑结构|问卷调查/.test(v)&&!/嵌入式|单片机|硬件电路|主控|程序设计/.test(v))return 'other';
 return '';
}
