// Keep the abstract keyed to the bibliographic entry, independent of its position.
export const citationKey = value => String(value || '').replace(/^\s*\[\d+\]\s*/,'').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'');
const label=/^\s*(?:【摘\s*要】\s*[:：]?|(?:摘\s*要|abstract|summary)\s*[:：])\s*/i;
function taggedType(raw) {
  const type=raw.trim().toUpperCase();
  if (/^THES$|THESIS|学位|DISSERTATION|硕士|博士/.test(type)) return 'D';
  if (/^CPAPER$|^CONF$|CONFERENCE|PROCEEDINGS|会议/.test(type)) return 'C';
  if (/^(?:BOOK|EBOOK|CHAP|EDBOOK)$|BOOK SECTION|专著|图书/.test(type)) return 'M';
  if (/^RPRT$|REPORT|报告/.test(type)) return 'R';
  if (/^STAND$|STANDARD|标准/.test(type)) return 'S';
  if (/^PAT$|PATENT|专利/.test(type)) return 'P';
  if (/^NEWS$|NEWSPAPER|报纸/.test(type)) return 'N';
  if (/^JOUR$|^JFULL$|^EJOUR$|JOURNAL|期刊/.test(type)) return 'J';
  return 'Z';
}
export function readCnkiPaste(raw){
  const txt=String(raw||'').replace(/\r/g,'').replace(/^\uFEFF/,'').trim();
  if (!txt) return [];
  const entries=[];
  const tagged=/^(?:RT\s+|%0 |TY\s*-\s+)/m.test(txt);
  if (tagged) {
    for(const rec of txt.split(/\n(?=RT\s+|%0 |TY\s*-\s+)/)){
      const dict={}; let last='';
      for (const line of rec.split('\n')){
        if (/^ER\s*-\s*$/.test(line)) break;
        const m=line.match(/^(%[A-Z0-9]|[A-Z][A-Z0-9])(?:\s*-\s*|\s+)(.+)$/);
        if(m){last=m[1];(dict[last]??=[]).push(m[2].trim());}
        else if(last && line.trim() && !/^ER\s*-/.test(line))dict[last][dict[last].length-1]+=' '+line.trim();
      }
      const get=(...keys)=>keys.map(k=>dict[k]?.join(' ')).find(Boolean)||'';
      const title=get('T1','TI','%T'), authors=(dict.A1||dict.AU||dict['%A']||[]).join(', ').replace(/[;；]\s*/g,', ').replace(/,\s*$/,'');
      const type=taggedType(get('RT','%0','TY'));
      const source= type==='D'||type==='M' ? get('PB','%I','IN','T2','%B','JF','JO') : get('JF','JO','T2','BT','%J','%B','PB','%I');
      const year=get('YR','PY','%D','Y1','DA').match(/\d{4}/)?.[0];
      const volume=get('VL','VO','%V'),issue=get('IS','%N'),pages=get('SP','%P')+(get('EP')?'-'+get('EP'):'');
      const doi=get('DO','%R');
      if(!title||!authors||!year||!source) continue;
      const formatted=authors+'. '+title+'['+type+']. '+source+', '+year+(volume?', '+volume:'')+(issue?'('+issue+')':'')+(pages?': '+pages:'')+'.'+(doi?' DOI:'+doi+'.':'');
      entries.push({title,formatted,abstract:get('AB','%X','N2').replace(label,''),documentType:type});
    }
  } else {
    const blocks=txt.split(/\n+(?=\s*\[\d+\]|\s*(?!摘要|Abstract).{1,290}?\[[JDCMBRS](?:\/OL)?\])/i);
    for(const block of blocks) {
      const parts=block.trim().split(/\n+|\s+(?=(?:【?摘要】?|Abstract)\s*[：:])/i);
      const formatted=parts.shift().replace(/^\s*\[\d+\]\s*/,'').trim();
      if(!/\[[A-Z]+(?:\/OL)?\]/i.test(formatted))continue;
      const abstract=parts.join(' ').replace(label,'').split(/(?:关键词|Keywords)\s*[:：]/i)[0].trim();
      entries.push({formatted,abstract});
    }
  }
  return entries;
}
export function citationOutsideReview(content) {
  let inside=false,found=false,miss=false;
  for(const line of String(content||'').split('\n')){
    const h=line.match(/^\s*(?:#+\s*)?1[.．]\d+(?:[.．]\d+)?\s*(.+)$/);
    if(h){
      const review=/(?:现状|进展|国内外研究|相关研究|研究动态|文献综述|研究综述|相关工作)/.test(h[1]);
      if(!/^1[.．]\d+[.．]\d+/.test(line.trim())||review) inside=review;
      if(review)found=true;
    }
    if(!inside&&/\[\d+\]/.test(line)) miss=true;
  }
  return miss || (/\[\d+\]/.test(content)&&!found);
}
