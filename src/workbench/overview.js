import { deskOverview } from '../review/overview.js';
import { csv } from '../review/reports.js';
import { button, choice, columnsZh, download, el, label, mute, page, row, summary, table } from './ui.js';

export function overviewPage(get,locate){
  const mode=choice([['','全部列块'],['issues','有文字提示'],['tables','含表格'],['target','有片段来路']]);
  const result=el('div');
  function data(){
    const {doc,order}=get();
    const report=deskOverview(doc,order);
    const known=report.records.filter(item=>!mode.value||
      mode.value==='issues'&&item.checks||mode.value==='tables'&&item.cells||mode.value==='target'&&item.jumpIn);
    return {...report,records:known};
  }
  function explanation(report) {
    if (report.missingTargets.length) return table(['引用标签', '来源', '目标'], report.missingTargets.map(link =>
      [link.label, link.block, link.target]));
    const verified = report.records.filter(item => item.jumpIn || item.jumpOut).length;
    return summary([['显示范围', report.records.length], ['含来路或去向的列块', verified],
      ['有文字提示的列块', report.records.filter(item => item.checks).length]]);
  }
  function cells(item){
    return [item.order,item.title,columnsZh[item.column],item.paragraphs,item.sentences,item.jumpIn,item.jumpOut,
      item.headers,item.cells,item.checks];
  }
  const headers=['次序','列块','栏','段落','句子','跳入','跳出','表头','数据格','文字提示'];
  function render(){
    const report=data();
    result.replaceChildren(summary([['文档',report.document],['修订',report.revision],['文档语言',report.language],
      ['字符数',report.characters],['缺失链接目标',report.missingTargets.length]]),
    table([...headers,'定位'],report.records.map(item=>
      [...cells(item),button('定位',()=>locate(item.id,'block'))])),
    explanation(report), ...report.orderIssues.map(item=>mute(item)));
  }
  mode.addEventListener('change',render);
  render();
  return page('校对总览',row(label('显示范围',mode),button('重新读取',render),
    button('下载总览 CSV',()=>download('review-overview.csv',
      csv(headers,data().records.map(cells)),'text/csv;charset=utf-8'))),result);
}
