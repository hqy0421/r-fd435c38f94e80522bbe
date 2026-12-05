import { typography } from '../review/typography.js';
import { csv } from '../review/reports.js';
import { button, choice, columns, download, el, input, label, mute, options, page,
  perform, row, status, summary, table } from './ui.js';

export function typographyPage(get,locate){
  const cap=input('80','number');
  const search=input('','search');
  const mode=choice([['','全部类型']]);
  const list=el('div'), detail=el('div'), note=status();
  let data=[];
  function selected(){
    const words=search.value.toLowerCase().trim();
    return data.filter(item=>(!mode.value||item.code===mode.value)&&
      [item.id,item.title,item.code,item.text].join(' ').toLowerCase().includes(words));
  }
  function view(item){
    const points=Array.from(item.text);
    const result=el('blockquote');
    result.append(points.slice(0,item.start).join(''),el('mark',points.slice(item.start,item.end).join('')),points.slice(item.end).join(''));
    detail.replaceChildren(el('h3',item.code),summary([['列块',item.title],['片段',item.id],['详细值',item.detail],
      ['字符范围',item.start+'–'+item.end]]),result,button('定位正文',()=>locate(item.id,'paragraph')));
  }
  function draw(){
    const records=selected();
    list.replaceChildren(mute(records.length+' 项文字提示'),table(['类型','位置','现象','核对'],records.map(item=>[
      item.code,item.id,item.detail,button('查看字符',()=>view(item)),
    ])));
    detail.replaceChildren(mute('文字提示用于人工核对原文。'));
  }
  function inspect(){
    const {doc,order}=get();
    data=typography(doc,order,Number(cap.value));
    const optionsList=[...new Set(data.map(item=>item.code))];
    options(mode,[['','全部类型'],...optionsList]);
    draw();
  }
  search.addEventListener('input',draw);
  mode.addEventListener('change',draw);
  inspect();
  return page('文字排印检查',row(label('长段落阈值',cap),label('提示类型',mode),label('查找',search),
    button('重新检查排印',perform(note,inspect)),button('导出提示 CSV',()=>download('typography-review.csv',
      csv(['类型','片段','起点','终点','详细值','原文'],selected().map(item=>
        [item.code,item.id,item.start,item.end,item.detail,item.text])),'text/csv;charset=utf-8'))),
  columns(list,detail),note);
}
