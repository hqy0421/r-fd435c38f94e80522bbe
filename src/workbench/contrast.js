import { criteria, ratio, readableBackground, solidPair } from '../review/contrast.js';
import { csv } from '../review/reports.js';
import { button, card, choice, columns, download, el, input, label, mute, options,
  page, perform, row, status, summary, table } from './ui.js';

const roles=[['body','普通文本'],['large','大文字'],['ui','非文字图形或控件']];
const precision=value=>value.toFixed(2)+':1';

export function contrastPage(reading) {
  const ink=input('#303b32','color'), paper=input('#ffffff','color');
  const role=choice(roles);
  const wording=input('开放日提供静音场次。');
  const preview=el('p','','contrast-preview');
  const report=el('div'), history=el('div'), extracted=el('div');
  const state=status();
  const selected=choice([]);
  const findings=[];
  let nodes=[];
  function update(){
    preview.style.color=ink.value;
    preview.style.backgroundColor=paper.value;
    preview.className='contrast-preview '+(role.value==='large'?'large':'');
    preview.textContent=wording.value||'文字样例';
    const result=criteria(ratio(ink.value,paper.value),role.value);
    report.replaceChildren(summary([['实测比值',precision(result.value)],
      ['目标比值',precision(result.baseline)],['基本条件',result.pass?'达到':'未达到'],
      ['更高文字条件',result.passEnhanced===null?'未指定':result.passEnhanced?'达到':'未达到']]));
    return result;
  }
  function record(){
    const item=update();
    findings.push({ink:ink.value,paper:paper.value,role:role.value,value:item.value,pass:item.pass});
    redraw();
  }
  function redraw(){
    history.replaceChildren(table(['前景','背景','口径','比值','基本条件'],findings.map(item=>[
      item.ink,item.paper,roles.find(pair=>pair[0]===item.role)[1],precision(item.value),item.pass?'达到':'低于门槛',
    ])));
  }
  function inspect(){
    nodes=[...reading.querySelectorAll('h3,h4,p,a,caption,th,td')];
    options(selected,nodes.map((item,index)=>[String(index),item.localName+' · '+item.textContent.trim().slice(0,40)]));
    extracted.replaceChildren(mute('可抽取 '+nodes.length+' 个元素的计算样式。'));
  }
  function read(){
    const item=nodes[Number(selected.value)];
    if(!item?.isConnected)throw new Error('当前元素不可用，请重读预览。');
    const colors=solidPair(item,window);
    if(!colors)throw new Error('此元素包含透明混合、背景图或非纯色，当前只能核对纯色组合。');
    ink.value=colors.foreground;
    paper.value=colors.background;
    wording.value=item.textContent.trim();
    const style=window.getComputedStyle(item);
    const size=parseFloat(style.fontSize), weight=Number(style.fontWeight);
    role.value=size>=24||(size>=18.67&&weight>=700)?'large':'body';
    update();
    extracted.replaceChildren(summary([['元素',item.localName],['DOM 标识',item.id||'无'],
      ['字号',style.fontSize],['字重',style.fontWeight]]));
  }
  for(const control of [ink,paper,wording])control.addEventListener('input',update);
  role.addEventListener('change',update);
  inspect();
  redraw();
  update();
  return page('文字色彩对比',columns(card('对比测试',row(label('前景',ink),label('背景',paper),label('口径',role)),
    label('样例文字',wording),preview,report,row(button('记录此组合',record),button('试用黑底或白底',()=>{
      const best=readableBackground(ink.value);
      paper.value=best.color;
      update();
    }))),card('抽取当前预览的纯色样式',label('元素',selected),row(button('更新元素',inspect),
      button('读入元素颜色',perform(state,read))),extracted)),
    card('这次测试的记录',history,row(button('下载对比 CSV',()=>download('contrast-checks.csv',
      csv(['前景','背景','口径','比值','基本条件'],findings.map(item=>[item.ink,item.paper,item.role,precision(item.value),item.pass])),
      'text/csv;charset=utf-8')))),state);
}
