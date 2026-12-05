import { textDirectory } from '../catalog/structure.js';

export function sentencePath(doc, order) {
  const rows = textDirectory(doc, order);
  const scanner = new Intl.Segmenter(doc.lang, { granularity: 'sentence' });
  return rows.flatMap(row => {
    const spans = [];
    for (const word of scanner.segment(row.text)) {
      const body = word.segment.trim();
      if (!body) continue;
      const first = word.index + word.segment.indexOf(body);
      const start = Array.from(row.text.slice(0, first)).length;
      spans.push({ id: row.id, block: row.block, title: row.title, key: row.id + '/' + spans.length,
        text: body, start, end: start + Array.from(body).length });
    }
    return spans;
  });
}

export function textPosition(path, key, direction) {
  if (![-1,1].includes(direction)) throw new Error('请选择上一句或下一句。');
  const index=path.findIndex(item=>item.key===key);
  const next=index<0?(direction<0?path.length-1:0):index+direction;
  return path[next];
}
