// Only local device/signal text can substantiate a pin. A board-wide list
// of pin names or a visually similar crop is not a connection record.
const pin = /^(?:P[A-K]\d{1,2}|GPIO\d{1,2}|P\d\.\d|GP\d{1,2}|D\d{1,2}|A[0-9])$/;
const words = text => String(text || '').normalize('NFKC').toUpperCase()
  .match(/[A-Z]\d\.\d|[A-Z0-9]+(?:[_-][A-Z0-9]+)*/g) || [];
const word = value => value.replace(/[-_]/g,'');
const compact = value => String(value || '').normalize('NFKC').toUpperCase().replace(/[\s_()-]/g,'');
const models = name => words(name).filter(v=>/[A-Z]/.test(v) && /\d/.test(v) && v.length>=3 && !/^(?:I2C|\d+V|KEY\d+)$/.test(v));

function evidenceBlocks(file) {
  const crops = (file.crops || []).filter(c=>c?.notes)
    .map(c=>({label:String(c.label||''),text:String(c.notes)}));
  // Old projects and text-only PDFs may have no crops. Separate pages,
  // lines and labelled circuits before looking for any local association.
  const plain = String(file.text||'').split(/\n|[;；]|(?=(?:^|\s)[^\s]{1,14}电路(?:图)?(?:\s|$))/)
    .filter(Boolean).map(text=>({label:'',text}));
  return {crops,plain};
}

function localConnection(block, device, signal) {
  const context = block.label+' '+block.text;
  const name = compact(device);
  const tokens = words(context);
  const model = models(device);
  const keys = /按键|按钮|独立键/.test(name);
  if (model.length) {
    if (!model.some(id=>tokens.some(t=>word(t)===word(id)))) return [];
  } else if (keys) {
    if (!/按键|按钮|独立键|\bKEY\d*\b/i.test(context)) return [];
  } else {
    const label=name.replace(/模块|传感器|显示屏|独立|轻触|×\d+/g,'');
    if (label.length<2 || !compact(context).includes(label) || (label==='LED' && !/(?:^|[^A-Z])LED/i.test(context))) return [];
  }
  const pins = tokens.filter(t=>pin.test(t));
  if (!pins.length) return [];
  const peer = String(signal).match(/(?:主控|MCU)\s*(?:TX|RX)\s*(?:接|连|→).{0,16}?\b(TX|RX)\b/i)?.[1];
  const signalKey = peer?.toUpperCase() || word(words(String(signal).split(/[（(]/)[0])[0] || '').replace(/^(?:UART|USART|I2C|SPI)\d*/, '');
  const pairs=[];
  for (const [i,t] of tokens.entries()) {
    if (!pin.test(t)) continue;
    const adjacent = tokens[i-1];
    if (adjacent && signalKey && word(adjacent)===signalKey) pairs.push(t);
  }
  if (pairs.length) return pairs;
  if (pins.length!==1) return [];
  if (signalKey && tokens.some(t=>word(t)===signalKey)) return pins;
  if (keys && /^(KEY\d*|CTRL|IN|SW\d*)$/.test(signalKey)) return pins;
  if (model.length && !tokens.some(t=>/^(?:TX|RX|SDA|SCL|DATA|SCK|MISO|MOSI|DO|AO|KEY\d*)$/.test(t))) return pins;
  return [];
}

export function schematicPinLookup(materials = {}, boards = []) {
  const files = materials.schematicFiles?.length ? materials.schematicFiles
    : [{name:materials.schematicFilename || '',text:materials.schematicText || ''}];
  const blocks = files.map(file=>({name:file.name,...evidenceBlocks(file)}));
  const scoped = new Map(boards.map(board=>[board.id,blocks.filter(file=>{
    if (boards.length===1) return !board.schematicFilenames?.length || board.schematicFilenames.includes(file.name);
    // A PDF assigned to both boards cannot prove which controller owns a pin.
    const owners = boards.filter(b=>b.schematicFilenames?.includes(file.name));
    return owners.length===1 && owners[0].id===board.id;
  })]));
  return mapping => {
    const relevant = boards.length ? scoped.get(mapping.boardId) || [] : blocks;
    const evidence = field=>new Set(relevant.flatMap(file=>file[field].flatMap(block=>
      localConnection(block, mapping.device, mapping.signal))));
    let matches = evidence('crops');
    if (!matches.size) matches = evidence('plain');
    if (matches.size!==1) return {source:'ai'};
    const [seen] = matches;
    if (seen===mapping.pin) return {source:'schematic'};
    return {source:'ai',evidenceIssue:mapping.device+' '+mapping.signal+' 的建议引脚 '+mapping.pin+' 与局部图纸标注 '+seen+' 不同，请按原图核对'};
  };
}
