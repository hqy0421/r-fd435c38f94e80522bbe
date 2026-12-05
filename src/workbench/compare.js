import { loadDocument, revisions } from '../catalog/document.js';
import { changedLines, editorialComparison } from '../catalog/compare.js';
import { sourceOrder } from '../navigation/order.js';
import { csv } from '../review/reports.js';
import { button, card, choice, columns, download, el, input, label, mute, page, row,
  summary, table, wrap } from './ui.js';

export function comparisonPage(get, locate) {
  const a = choice(revisions,revisions[0]);
  const b = choice(revisions,revisions.at(-1));
  const kind = choice([['','全部段落'],'文字变动','新增','未出现','来源块变动','相同文字']);
  const words = input('', 'search');
  const output = el('div');
  const inspect = el('div');
  const count = el('div');
  let latest;
  function review() {
    const before = loadDocument(a.value), after = loadDocument(b.value);
    const { doc, order } = get();
    latest = editorialComparison(before,after,doc.revision===before.revision?order:sourceOrder(before),
      doc.revision===after.revision?order:sourceOrder(after));
    build();
  }
  function see(item) {
    const makeLine = (left, right, name) => {
      if (!left) return card(name,mute('未出现。'));
      const pieces = item.text;
      const wrapText = pieces ? wrap('blockquote','', pieces.prefix, el(right ? 'ins' : 'del',right?pieces.added:pieces.removed), pieces.suffix)
        : el('blockquote',left.text);
      return card(name,summary([['列块',left.title],['读序位置',left.index]]),wrapText);
    };
    const choose = get().doc.revision === latest.before ? item.old :
      get().doc.revision === latest.after ? item.next : undefined;
    inspect.replaceChildren(el('h3',item.key),mute(item.status),
      columns(makeLine(item.old,false,latest.before),makeLine(item.next,true,latest.after)),
      choose ? button('定位当前修订中的原文',()=>locate(choose.id,'paragraph')) : mute('当前修订没有该原文位置。'));
  }
  function selected() { return changedLines(latest,kind.value,words.value); }
  function build() {
    const list = selected();
    count.replaceChildren(summary([['较早修订',latest.before],['参照修订',latest.after],['显示位置',list.length]]));
    output.replaceChildren(table(['原文标识','结果','较早列块','参照列块','查看'],list.map(item=>[
      item.key,item.status,item.old?.title??'—',item.next?.title??'—',button('阅读两份文字',()=>see(item)),
    ])));
    inspect.replaceChildren(mute('按相同语义位置标识比较文字。'));
  }
  kind.addEventListener('change',build);
  words.addEventListener('input',build);
  for (const select of [a,b]) select.addEventListener('change',review);
  review();
  return page('正文修订对照',row(label('较早修订',a),label('参照修订',b),label('结果',kind),label('查找',words)),
    row(button('重新对照',review),button('下载文字差异',()=> download('revision-text.csv',csv(
      ['较早修订','参照修订','位置','状态','早版原文','参照原文'],
      selected().map(item=>[latest.before,latest.after,item.key,item.status,item.old?.text,item.next?.text])),
      'text/csv;charset=utf-8'))),count,output,inspect);
}
