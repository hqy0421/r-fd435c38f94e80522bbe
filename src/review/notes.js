import { find } from '../catalog/structure.js';

const key = 'readorder/reading-notes/1';
export const categories = ['需讨论', '校对意见', '读序说明', '出处记录'];
export const stages = ['未处理', '已核对', '已完成'];

function text(value, name, limit) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > limit) {
    throw new Error(name + '须为 1–' + limit + ' 字。');
  }
  return value.trim();
}

export function note(doc, values, old) {
  const item = old ? null : find(doc, '', '', '').find(row => row.id === values.target && row.kind === values.kind);
  if (!old && !item) throw new Error('请选择当前文档中的一处正文位置。');
  if (!categories.includes(values.category) || !stages.includes(values.stage)) throw new Error('记录类别或状态无效。');
  const base = old ?? { id: crypto.randomUUID(), document: doc.id, revision: doc.revision,
    target: item.id, kind: item.kind, original: item.text, created: new Date().toISOString() };
  return { ...base, title: text(values.title, '主题', 120), author: text(values.author, '记录人', 100),
    content: text(values.content, '记录内容', 2000),
    category: values.category, stage: values.stage, updated: new Date().toISOString() };
}

export function noteStatus(doc, item) {
  if (item.document !== doc.id) return '另一文档';
  if (item.revision !== doc.revision) return '另一修订';
  const value = find(doc, '', item.kind, '').find(row => row.id === item.target);
  if (!value) return '找不到原位置';
  return value.text === item.original ? '对应原文' : '原文不同';
}

export function directory(doc, notes, options = {}) {
  const words = (options.query ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  return notes.filter(item => {
    if (options.category && options.category !== item.category ||
        options.stage && options.stage !== item.stage) return false;
    const all = [item.title, item.content, item.original, item.target, item.author].join(' ').toLowerCase();
    return words.every(word => all.includes(word));
  }).map(item => ({ ...item, status: noteStatus(doc, item) }))
    .sort((left, right) => right.updated.localeCompare(left.updated));
}

export function parseNotes(raw) {
  const saved = JSON.parse(raw);
  if (saved?.format !== key || !Array.isArray(saved.notes) || saved.notes.length > 1500) {
    throw new Error('阅读校对记录文件版本或数量无效。');
  }
  const ids = new Set();
  return saved.notes.map(row => {
    if (!row || !categories.includes(row.category) || !stages.includes(row.stage) ||
        !Number.isFinite(Date.parse(row.created)) || !Number.isFinite(Date.parse(row.updated))) throw new Error('记录状态或日期无效。');
    const id = text(row.id, '记录编号', 64);
    if (ids.has(id)) throw new Error('记录编号重复。');
    ids.add(id);
    return { id, document: text(row.document, '文档', 90), revision: text(row.revision, '修订', 90),
      target: text(row.target, '位置', 90), kind: text(row.kind, '位置类型', 30),
      original: text(row.original, '原文', 12000), created: row.created, updated: row.updated,
      title: text(row.title, '主题', 120), content: text(row.content, '记录内容', 2000),
      author: text(row.author, '记录人', 100), category: row.category, stage: row.stage };
  });
}

export function saveNotes(notes) {
  return JSON.stringify({ format: key, notes }, null, 2) + '\n';
}

export function readLocal() {
  const raw = localStorage.getItem(key);
  return raw ? parseNotes(raw) : [];
}

export function writeLocal(notes) {
  localStorage.setItem(key, saveNotes(notes));
}
