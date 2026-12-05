import { textDirectory } from './structure.js';
import { references } from '../navigation/references.js';
import { origins } from '../table/diagnostics.js';

function esc(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export function readCopy(doc, order, kind) {
  const paragraphs = textDirectory(doc, order);
  const grouped = new Map(order.map(id => [id, []]));
  for (const item of paragraphs) grouped.get(item.block)?.push(item);
  const links = references(doc, order).links;
  const tables = origins(doc);
  return {
    document: doc.id,
    revision: doc.revision,
    lang: doc.lang,
    title: doc.title,
    kind,
    blocks: order.flatMap(id => {
      const item = doc.blocks.find(block => block.id === id);
      if (!item) return [];
      const currentTable = tables.find(value => value.block === id);
      return [{
        id,
        title: item.title,
        paragraphs: grouped.get(id).map(value => ({ id: value.id, text: value.text })),
        links: kind === 'text' ? [] : links.filter(link => link.block === id).map(value => ({
          target: value.target, id: value.id, label: value.label, targetBlock: value.targetBlock,
        })),
        table: kind === 'full' && currentTable ? {
          id: currentTable.id, caption: currentTable.caption, entries: currentTable.entries,
        } : null,
      }];
    }),
  };
}

export function renderPlain(document) {
  const content = [document.title, document.revision];
  for (const block of document.blocks) {
    content.push('', block.title, ...block.paragraphs.map(item => item.text));
    if (block.table) {
      content.push(block.table.caption);
      for (const cell of block.table.entries) content.push(cell.labels.join(' › ') + '｜' + cell.text);
    }
    for (const link of block.links) content.push('链接 ' + link.label + ' → ' + link.target);
  }
  return content.join('\n') + '\n';
}

export function renderHtml(copy) {
  function blockHtml(block) {
    const linked = new Set(copy.blocks.flatMap(item => item.paragraphs.map(row => row.id)
      .concat(item.table ? [item.table.id] : [])));
    const paragraphs = block.paragraphs.map(item => '<p id="' + esc(item.id) + '">' + esc(item.text) + '</p>').join('');
    const table = block.table ? '<section id="' + esc(block.table.id) + '"><h3>' + esc(block.table.caption) +
      '</h3><dl>' + block.table.entries.map(entry =>
        '<dt>' + esc(entry.labels.join(' › ')) + '</dt><dd>' + esc(entry.text) + '</dd>').join('') + '</dl></section>' : '';
    const links = block.links.map(item => linked.has(item.target)
      ? '<li><a href="#' + esc(item.target) + '">' + esc(item.label) + '</a></li>'
      : '<li>' + esc(item.label) + ' · 此阅读稿未包含目标</li>').join('');
    return '<section><h2>' + esc(block.title) + '</h2>' + paragraphs + table + (links ? '<ul>' + links + '</ul>' : '') + '</section>';
  }
  return '<!doctype html><html lang="' + esc(copy.lang) + '"><meta charset="UTF-8"><meta name="viewport" content="width=device-width">' +
    '<title>' + esc(copy.title) + '</title><style>body{font:17px system-ui,sans-serif;max-width:55rem;margin:2rem auto;padding:0 1rem}' +
    'dd{margin-bottom:.45rem}section+section{margin-top:1.5rem}</style><main><h1>' + esc(copy.title) +
    '</h1><p>' + esc(copy.revision) + ' · 阅读稿</p>' + copy.blocks.map(blockHtml).join('') + '</main></html>\n';
}
