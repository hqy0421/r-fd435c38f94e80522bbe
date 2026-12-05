import { textDirectory } from '../catalog/structure.js';

const rules = [
  { code: '方向控制符', expression: /[\u202a-\u202e\u2066-\u2069]/gu },
  { code: '软连字符', expression: /[\u00ad]/gu },
  { code: '连续空白', expression: /[^\S\r\n]{2,}/gu },
  { code: '不间断空格', expression: /[\u00a0\u202f]/gu },
  { code: '不可见空格', expression: /[\u200b\u2060\ufeff]/gu },
  { code: '重复标点', expression: /([。！？!?])\1+/gu },
  { code: '换行前空白', expression: /[^\S\r\n]+(?=\r?\n|$)/gu },
];

export function typography(doc,order,maximum=160) {
  if(!Number.isInteger(maximum)||maximum<15||maximum>1000)throw new Error('长段阈值须为 15–1000 个字素。');
  const rows=[];
  for(const entry of textDirectory(doc,order)){
    for(const item of rules){
      for(const match of entry.text.matchAll(item.expression)){
        const first=Array.from(entry.text.slice(0,match.index)).length;
        rows.push({id:entry.id,block:entry.block,title:entry.title,code:item.code,start:first,
          end:first+Array.from(match[0]).length,text:entry.text,
          detail:Array.from(match[0],symbol=>'U+'+symbol.codePointAt(0).toString(16).toUpperCase()).join(' ')});
      }
    }
    if(entry.lengths.graphemes>maximum)rows.push({id:entry.id,block:entry.block,title:entry.title,code:'长段落',
      start:0,end:Array.from(entry.text).length,text:entry.text,detail:entry.lengths.graphemes+' 个字素'});
  }
  return rows;
}
