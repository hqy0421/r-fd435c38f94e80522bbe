import { textDirectory } from './structure.js';

export function compareText(left, right) {
  const before = Array.from(left);
  const after = Array.from(right);
  let prefix = 0;
  let suffix = 0;
  while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix]) prefix += 1;
  while (suffix < before.length - prefix && suffix < after.length - prefix &&
    before.at(-1 - suffix) === after.at(-1 - suffix)) suffix += 1;
  return { prefix: before.slice(0,prefix).join(''), removed: before.slice(prefix,before.length-suffix).join(''),
    added: after.slice(prefix,after.length-suffix).join(''), suffix: suffix ? before.slice(-suffix).join('') : '' };
}

function identity(doc, order) {
  return new Map(textDirectory(doc, order).map((row,index) => [row.id,{ ...row, index: index+1 }]));
}

export function editorialComparison(before, after, beforeOrder, afterOrder) {
  const left = identity(before,beforeOrder);
  const right = identity(after,afterOrder);
  const results = [];
  for (const key of new Set([...left.keys(),...right.keys()])) {
    const old = left.get(key);
    const next = right.get(key);
    const status = !old ? '新增' : !next ? '未出现' : old.text !== next.text ? '文字变动' :
      old.block !== next.block ? '来源块变动' : '相同文字';
    results.push({ key, old, next, status, text: old && next ? compareText(old.text,next.text) : null });
  }
  return { before: before.revision, after: after.revision, results };
}

export function changedLines(report, scope, word) {
  const filter = word.toLowerCase().trim();
  return report.results.filter(item => (!scope || item.status === scope) &&
    [item.key,item.status,item.old?.text,item.next?.text,item.old?.title,item.next?.title].join(' ').toLowerCase().includes(filter));
}
