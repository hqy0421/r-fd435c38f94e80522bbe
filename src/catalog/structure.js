import { mapTable } from '../table/model.js';
import { readPath } from '../navigation/focus.js';

export function structure(doc, order) {
  const map = new Map(doc.blocks.map(item => [item.id, item]));
  const records = [];
  const links = readPath(doc, order);
  for (const [position, id] of order.entries()) {
    const block = map.get(id);
    if (!block) continue;
    records.push({
      id, title: block.title, position: position + 1, column: block.column,
      paragraphs: block.paragraphs.length, characters: block.paragraphs.reduce((sum, item) =>
        sum + Array.from(item.text).length, 0),
      links: links.filter(link => link.block === id).length,
      tables: Number(Boolean(block.table)), rules: doc.rules.filter(rule => rule.before === id || rule.after === id),
    });
  }
  const cells = doc.blocks.flatMap(block => block.table ? Array.from(mapTable(block.table).cells.values()) : []);
  return { id: doc.id, title: doc.title, revision: doc.revision, language: doc.lang, blocks: records,
    paragraphCount: records.reduce((sum, row) => sum + row.paragraphs, 0),
    links: links.length, cells: cells.length, headers: cells.filter(cell => cell.scope).length };
}

export function selections(doc) {
  return doc.blocks.flatMap(block => [
    { block: block.id, title: block.title, kind: 'block', id: block.id, text: block.title },
    ...block.paragraphs.map(row => ({ block: block.id, title: block.title, kind: 'paragraph', id: row.id, text: row.text })),
    ...block.links.map(row => ({ block: block.id, title: block.title, kind: 'link', id: row.id, text: row.label })),
    ...(block.table ? [{ block: block.id, title: block.title, kind: 'table',
      id: block.table.id, text: block.table.caption }, ...Array.from(mapTable(block.table).cells.values(), row =>
      ({ block: block.id, title: block.title, kind: row.scope ? 'header' : 'cell', id: row.id, text: row.text }))] : []),
  ]);
}

export function find(doc, text, kind, block) {
  const terms = text.normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean);
  return selections(doc).filter(item => {
    if (kind && kind !== item.kind || block && block !== item.block) return false;
    const comparison = [item.id, item.title, item.text].join(' ').normalize('NFKC').toLowerCase();
    return terms.every(term => comparison.includes(term));
  });
}

export function wordStats(text, locale) {
  if (!locale) throw new Error('文档缺少语言标记。');
  const tokens = [...new Intl.Segmenter(locale, { granularity: 'word' }).segment(text)];
  const words = tokens.filter(item => item.isWordLike);
  const sentences = [...new Intl.Segmenter(locale, { granularity: 'sentence' }).segment(text)]
    .filter(item => item.segment.trim());
  const clusters = [...new Intl.Segmenter(locale, { granularity: 'grapheme' }).segment(text)];
  return { words: words.length, sentences: sentences.length, graphemes: clusters.length,
    whitespace: tokens.filter(item => !item.segment.trim()).length, characters: Array.from(text).length };
}

export function textDirectory(doc, order) {
  return order.flatMap(id => {
    const block = doc.blocks.find(row => row.id === id);
    if (!block) return [];
    const records = [];
    for (const item of block.paragraphs) {
      records.push({ id: item.id, block: id, title: block.title, text: item.text,
        lengths: wordStats(item.text, doc.lang) });
    }
    return records;
  });
}
