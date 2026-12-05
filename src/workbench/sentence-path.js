import { sentencePath, textPosition } from '../navigation/text-path.js';
import { csv } from '../review/reports.js';
import { button, choice, download, el, label, mute, options, page,
  row, status, summary, table } from './ui.js';

export function sentencePage(get, locate) {
  const item=choice([]);
  const block=choice([]);
  const pane=el('div');
  const directory=el('div');
  const state=status();
  const previous=button('上一句',()=>step(-1));
  const following=button('下一句',()=>step(1));
  let current;
  let path=[];
  function disclose(record) {
    current=record;
    if (record) item.value=record.key;
    pane.replaceChildren(record?summary([['来源',record.title],['片段',record.id],
      ['字符范围',record.start+'–'+record.end],['句子',record.text]]):mute('没有句子可读。'));
    previous.disabled=!!record&&!textPosition(path,record.key,-1);
    following.disabled=!!record&&!textPosition(path,record.key,1);
  }
  function step(direction){
    const next=textPosition(path,current?.key,direction);
    if(next){disclose(next);state.textContent=next.text;}
  }
  function update(){
    const {doc,order}=get();
    options(block,[['','整篇文档'],...doc.blocks.map(row=>[row.id,row.title])]);
    path=sentencePath(doc,order).filter(row=>!block.value||row.block===block.value);
    options(item,path.map((row,index)=>[row.key,(index+1)+'. '+row.text]));
    disclose(path.find(row=>row.key===item.value));
    directory.replaceChildren(table(['序位','列块','文字','操作'],path.map((row,index)=>[
      index+1,row.title,row.text,button('打开此句',()=>disclose(row)),
    ])));
  }
  item.addEventListener('change',()=>disclose(path.find(row=>row.key===item.value)));
  block.addEventListener('change',update);
  update();
  return page('逐句核读',row(label('来源区块',block),label('句子',item),previous,following,
    button('定位原段落',()=>{if(current)locate(current.id,'paragraph');}),
    button('下载核读 CSV',()=>download('reading-sentences.csv',csv(['块','段','起','止','句子'],
      path.map(row=>[row.title,row.id,row.start,row.end,row.text])),'text/csv;charset=utf-8'))),
  pane,directory,state);
}
