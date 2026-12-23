// Work on an export copy. Keep the source, drawing instructions and any
// adverse test observations intact for subsequent revisions.
const editingLabel = /^(?:编辑(?:说明|备注|提示)|撰写(?:说明|要求|提示)|写作(?:要求|说明|建议|提示)|修改(?:说明|建议|提示)|给(?:作者|用户|学生)的(?:提示|说明|建议)|插图(?:位置|说明|提示)|补图(?:说明|提醒)|(?:WPS\s*(?:在线)?\s*)?(?:流程图|框图|绘图|画图|制图)(?:AI)?提示(?:词)?|当前稿说明|模板提示|系统提示词|AI(?:回复|提示|说明)|editor(?:ial)?(?:'s)? note|author note|note to (?:the )?author|TODO|FIXME)\s*[：:｜|]/i;
const instruction = /^(?:(?:请|待|此处|这里|可在此处|在此处|请根据实际情况|请后续|后续|由作者|由学生|人工|于此处|根据实际情况|请根据实测结果|请按实际情况|再|另行|自行|手动|按实际情况)\s*){1,3}(?:插入|放置|贴入|添加|补入|补充|补全|补齐|填写|填入|替换|粘贴|上传|提供|绘制|删除|删去|修改|完善|补图|配图|放图)(?=.{0,35}(?:照片|图片|实物图|截图|图表|图\s*\d|流程图|原理图|电路图|框图|文献|引用|题注|实际|数据|测试结果|姓名|学校|内容|此段|本段|本行|提示|图像|图名|模块图|图示|图纸|段落|表格))|^(?:定稿前删除|本段仅供参考|请根据实际情况(?:自行)?调整|(?:please\s+)?(?:insert|replace|add|paste|upload)\b.{0,40}\b(?:figure|chart|table|photo|diagram|picture|screenshot|image|here)\b)/i;
const placeholder = /^(?:此处(?:插图|放图|配图)|待(?:插图|补图|补充|完善|填写|替换|插入|添加|填入|定稿)|(?:本章|正文)尚未生成|(?:摘要|内容|图表|图片|数据|实测数据|测试结果|致谢|关键词)待(?:填写|补充|插入|添加|完善)|(?:Abstract|Keywords?|Acknowledg(?:e)?ments?)(?:\s+pending)?|(?:TBD|TODO)|(?:中文|英文)?(?:摘要|关键词|题目)|致谢|Title|待填|请填写)[。.！!…：:]*$/i;
const reply = /^(?:(?:好的|当然可以|没问题)[，,。！! ]*)?(?:(?:以下是|下面是|下文是|以下为|下面给出)(?=.{0,42}(?:按要求|您|章节|摘要|修改后|论文|正文|优化后))|这是为您|这是为你|根据(?:您|你)提供的|按照(?:您|你)的要求|作为(?:一个|一名)?(?:AI|人工智能助手|语言模型)|如(?:您|你)(?:还)?需(?:要)?(?:修改|调整|补充|其他)|here (?:is|are) (?:the|your|a) (?:requested |revised )?(?:abstract|chapter|thesis|draft))/i;

function isNote(raw) {
  const line=raw.replace(/^[\s>*#·•-]+|[\s*]+$/g,'');
  return editingLabel.test(line) || placeholder.test(line) || instruction.test(line) || reply.test(line);
}

export function cleanDeliveryText(value) {
  const raw=String(value || '').replace(/\r\n?/g,'\n').replace(/<think>[\s\S]*?<\/think>/gi,'');
  // Drawing blocks must reach the DOCX renderer to populate the separate
  // WPS list. Never apply prose rules to the diagram syntax.
  return raw.split(/(【非正文(?:·[^】]*)?】[\s\S]*?【非正文结束】|\x60{3}mermaid[\s\S]*?\x60{3})/gi).map((chunk,index)=>{
    if(index%2)return chunk;
    return chunk.split('\n').map(line=>{
      const clean=line.replace(/【([^【】\n]+)】|（([^（）\n]+)）|\[([^\[\]\n]+)\]|\(([^()\n]+)\)/g,
        (all,...parts)=>isNote(parts.slice(0,4).find(Boolean))?'':all);
      if(/^\s*\|.*\|\s*$/.test(clean))return clean.split('|').map(cell=>isNote(cell)?' ':cell).join('|');
      if(isNote(clean) && !/^[^。！？]*[。！？]\s*\S/.test(clean))return '';
      return clean.replace(/([^。！？\n]+)[。！？]?/g,(all,sentence)=>
        (instruction.test(sentence.trim()) || editingLabel.test(sentence.trim()) || reply.test(sentence.trim()))?'':all);
    }).join('\n');
  }).join('').replace(/\n{3,}/g,'\n\n').trim();
}

// DOM nodes are populated via textContent, including all AI-provided strings.
export function showDeliveryReport(panel, {figures=[],checks=[],previous=false} = {}) {
  if(!panel)return;
  panel.replaceChildren();
  panel.hidden=!figures.length && !checks.length;
  if(panel.hidden)return;
  const add=(parent,tag,value)=>{
    const node=document.createElement(tag);
    if(value)node.textContent=value;
    parent.append(node);
    return node;
  };
  const header=add(panel,'summary',(previous?'上一稿':'本次下载')+' · '+[
    figures.length && figures.length+' 张图需补入',checks.length && checks.length+' 项需核对',
  ].filter(Boolean).join('，'));
  header.setAttribute('aria-live','polite');
  if(checks.length) {
    const ul=add(panel,'ul');
    for(const item of checks)add(ul,'li',item);
  }
  if(figures.length)add(panel,'p','按图号在 WPS 中找到题注，将图片插在题注上方的空行。绘图提示仅在这里显示。');
  for(const {number,title,prompt} of figures){
    const label='图'+number+'　'+title;
    const row=add(panel,prompt?'details':'div');
    row.className='delivery-figure';
    if(!prompt){add(row,'span',label);continue}
    add(row,'summary',label+' · 绘图提示');
    const source=add(row,'textarea');
    source.value=Array.isArray(prompt)?prompt.join('\n'):prompt;
    source.readOnly=true;
    source.setAttribute('aria-label',label+' 的 WPS 绘图提示');
    const copy=add(row,'button','复制绘图提示');
    copy.className='button button-secondary';
    copy.type='button';
    copy.addEventListener('click',async()=>{
      try{await navigator.clipboard.writeText(source.value);copy.textContent='已复制'}
      catch{source.focus();source.select();copy.textContent='已选中，请按 Ctrl+C'}
    });
  }
  panel.open=true;
}

// Only renumber the downloaded copy. A partial chapter export must never
// acquire an uncited list of recommendations or references from another draft.
export function orderExportReferences(chapters, records=[], checks=[], enabled=true) {
  const ordered=[], numbers=new Map(), missing=new Set();
  for(const chapter of chapters){
    const intro=String(chapter.id)==='1';
    const pattern=intro ? /\[(\d+)\]/g : /(?<![A-Za-z0-9_\]])\[(\d+)\]/g;
    chapter.content=chapter.content.replace(/【非正文(?:·[^】]*)?】[\s\S]*?【非正文结束】|\x60{3}[\s\S]*?\x60{3}|[^【\x60]+/g,part=>{
      if(part.startsWith('【非正文') || part.startsWith('\x60\x60\x60'))return part;
      return part.replace(pattern,(original,n)=>{
        if(!enabled)return '';
        const number=Number(n), ref=records?.[number-1];
        if(!intro) {
          missing.add('第'+chapter.id+'章含第一章以外的引用 '+original+'，请核对');
          return original;
        }
        if(!ref){
          missing.add('第一章引用 '+original+' 没有对应题录，请核对');
          return original;
        }
        if(!numbers.has(number)){
          const index=ordered.push({...ref,citationNumber:ordered.length+1});
          numbers.set(number,index);
          if(/出版信息待补充/.test(ref.formatted))checks.push('参考文献 ['+index+'] 缺少出版信息，请核对原始题录');
        }
        return '['+numbers.get(number)+']';
      });
    });
  }
  checks.push(...missing);
  if(enabled && records?.length>ordered.length && chapters.some(c=>String(c.id)==='1'&&c.content))
    checks.push('第一章未引用的 '+(records.length-ordered.length)+' 篇题录已保留在项目中，请核对引用范围');
  return ordered;
}
