import { wordStats } from './structure.js';

const sectionRe = /^(#{1,4})\s+(.+)$/u;
const textLimit = 250000;

export function parseDraft(raw) {
  if (typeof raw !== 'string' || raw.length > textLimit || raw.includes('\u0000')) {
    throw new Error('纯文字资料最多 250,000 个字符，且不能包含空字符。');
  }
  const lines = raw.replace(/^\uFEFF/, '').split(/\r?\n/);
  const blocks = [];
  let heading = { level: 1, title: '未命名段落', line: 1 };
  let current = [];
  let start = 0;
  let total = 0;
  function append() {
    if (!current.length) return;
    blocks.push({ ...heading, key: 'line-' + start, start, lines: current.length, text: current.join('\n') });
    current = [];
  }
  for (const [index, value] of lines.entries()) {
    const marked = sectionRe.exec(value);
    if (marked) {
      append();
      heading = { level: marked[1].length, title: marked[2], line: index + 1 };
    } else if (!value.trim()) append();
    else {
      if (!current.length) start = index + 1;
      current.push(value);
      total += 1;
    }
  }
  append();
  return { blocks, lines: lines.length, nonEmpty: total };
}

function standard(text) {
  return text.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
}

function boundedScore(first, second) {
  if (first === second) return 1;
  const pairs = string => {
    const chars = Array.from(string);
    return new Set(chars.slice(0, -1).map((value, index) => value + chars[index + 1]));
  };
  const a = pairs(first), b = pairs(second);
  if (!a.size || !b.size) return 0;
  const agree = [...a].filter(item => b.has(item)).length;
  return 2 * agree / (a.size + b.size);
}

export function draftMatches(draft, doc, order) {
  if (draft.blocks.length > 2000) throw new Error('一份预检最多对照 2000 段文字。');
  const options = new Map(doc.blocks.map(block => [block.id, block]));
  const originals = order.flatMap(key => (options.get(key)?.paragraphs ?? []).map(item => ({
    ...item, title: options.get(key).title, block: key, cleaned: standard(item.text),
  })));
  return draft.blocks.map((section, index) => {
    const cleaned = standard(section.text);
    const candidates = originals.map(item => ({
      original: item, score: boundedScore(cleaned, item.cleaned),
    })).filter(item => item.score >= 0.35).sort((a,b) => b.score - a.score).slice(0, 5);
    return { ...section, position: index + 1, stats: wordStats(section.text, doc.lang),
      visible: candidates.map(({original, score}) => ({ id: original.id, title: original.title,
        text: original.text, block: original.block, score, exact: score === 1 && original.cleaned === cleaned })) };
  });
}

export function draftIndex(data) {
  const grouped = new Map();
  for (const item of data) {
    const signature = standard(item.text);
    const same = grouped.get(signature) ?? [];
    same.push(item.start);
    grouped.set(signature, same);
  }
  return {
    exact: data.filter(item => item.visible.some(candidate => candidate.exact)).length,
    unmapped: data.filter(item => item.visible.length === 0).length,
    repeats: [...grouped].filter(([, locations]) => locations.length > 1).map(([, positions]) => positions),
  };
}
