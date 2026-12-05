import { selections } from '../catalog/structure.js';

const scheme = 'readorder-reader-selections/1';
const limit = 30;

function clean(title, maximum, type) {
  if (typeof title !== 'string' || !title.trim() || title.length > maximum) throw new Error('填写' + type + '，最多 ' + maximum + ' 字。');
  return title.trim();
}

export function createSelection(doc, title, editor, commentary, ids, previous) {
  const values = selections(doc);
  const lookup = new Map(values.map(item => [item.kind + '/' + item.id, item]));
  if (!ids.length || ids.length > 75 || new Set(ids).size !== ids.length) throw new Error('请选择 1–75 个不同的位置。');
  const prior = previous ? new Map(previous.fragments.map(item => [item.kind + '/' + item.id, item])) : new Map();
  const fragments = ids.map(key => {
    if (previous && (previous.revision !== doc.revision || previous.document !== doc.id)) {
      if (!prior.has(key)) throw new Error('仅能调整来自其他修订的既有片段。');
      return prior.get(key);
    }
    const entry = lookup.get(key);
    if (!entry) throw new Error('当前修订无法定位 ' + key + '。');
    return entry;
  });
  return { id: previous?.id ?? crypto.randomUUID(), title: clean(title, 120, '标题'),
    editor: clean(editor, 100, '作者'), commentary: clean(commentary, 1200, '说明'),
    document: previous?.document ?? doc.id, revision: previous?.revision ?? doc.revision, fragments,
    savedAt: new Date().toISOString() };
}

export function loadSelections(raw) {
  const data = JSON.parse(raw);
  if (data?.format !== scheme || !Array.isArray(data.lists) || data.lists.length > limit) {
    throw new Error('摘录清单格式不符或条目超出限制。');
  }
  const ids = new Set();
  const types = new Set(['block','paragraph','link','table','header','cell']);
  return data.lists.map(list => {
    if (!list || !Array.isArray(list.fragments) || list.fragments.length < 1 || list.fragments.length > 75 ||
      !Number.isFinite(Date.parse(list.savedAt))) throw new Error('摘录的范围或保存时间不合规。');
    const id = clean(list.id,64,'编号');
    if (ids.has(id)) throw new Error('摘录清单编号重复。');
    ids.add(id);
    const seen = new Set();
    const fragments = list.fragments.map(item => {
      if (!item || !types.has(item.kind)) throw new Error('摘录位置类别无效。');
      const label = clean(item.id, 90, '位置');
      const key = item.kind + '/' + label;
      if (seen.has(key)) throw new Error('同一清单重复引用相同位置。');
      seen.add(key);
      return { id: label, kind: item.kind, block: clean(item.block, 90, '列块'), title: clean(item.title,160,'来源标题'),
        text: clean(item.text, 18000, '摘录文字') };
    });
    return { id, fragments, editor: clean(list.editor,100,'作者'), title: clean(list.title,120,'标题'),
      commentary: clean(list.commentary,1200,'说明'), document: clean(list.document,100,'文档'),
      revision: clean(list.revision,100,'修订'), savedAt: list.savedAt };
  });
}

export function dumpSelections(lists) {
  return JSON.stringify({ format: scheme, lists }, null, 2) + '\n';
}

export function plainSelection(item) {
  return [item.title, item.editor, item.revision, item.commentary, '',
    ...item.fragments.flatMap((item, index) => [(index+1) + '. ' + item.title + ' / ' + item.id, item.text, ''])].join('\n');
}
