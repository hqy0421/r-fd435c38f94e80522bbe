export const phases = ['计划', '进行中', '已完成'];
export const tasks = ['原文对照', '表头复核', '片段复核', '发布检查', '其他'];
const format = 'readorder-checklist/1';

function text(value, label, maximum) {
  if (typeof value !== 'string' || !value.trim() || value.length > maximum) {
    throw new Error(label + '须为 1–' + maximum + ' 个字符。');
  }
  return value.trim();
}

function dueDate(value) {
  if (!value) return '';
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('日期格式须为 YYYY-MM-DD。');
  const parsed = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new Error('计划日期不在日历中。');
  }
  return value;
}

export function makeTask(doc, form, prior) {
  if (!tasks.includes(form.kind) || !phases.includes(form.phase)) throw new Error('未知的复核内容或阶段。');
  if (form.block && !doc.blocks.some(item => item.id === form.block) && !prior) throw new Error('请选择当前文档的列块。');
  const when = new Date().toISOString();
  const own = prior ?? { id: crypto.randomUUID(), document: doc.id, revision: doc.revision, created: when };
  return { ...own, owner: text(form.owner, '负责人', 100), kind: form.kind, phase: form.phase,
    description: text(form.description, '描述', 1000), due: dueDate(form.due), block: form.block || '',
    updated: when };
}

export function readTasks(raw) {
  const source = JSON.parse(raw);
  if (source?.format !== format || !Array.isArray(source.items) || source.items.length > 1800) {
    throw new Error('任务文件格式无效。');
  }
  const ids = new Set();
  return source.items.map(item => {
    if (!item || !tasks.includes(item.kind) || !phases.includes(item.phase) ||
        !Number.isFinite(Date.parse(item.created)) || !Number.isFinite(Date.parse(item.updated))) {
      throw new Error('任务分类、进度或时间无效。');
    }
    const id = text(item.id, '任务编号', 80);
    if (ids.has(id)) throw new Error('任务标识重复。');
    ids.add(id);
    return { id, document: text(item.document,'文档',100), revision: text(item.revision,'修订',80),
      owner: text(item.owner,'负责人',100), kind: item.kind, phase: item.phase,
      description: text(item.description,'描述',1000), due: dueDate(item.due), block: item.block ? text(item.block,'列块',100) : '',
      updated: item.updated, created: item.created };
  });
}

export function exportTasks(items) {
  return JSON.stringify({ format, items }, null, 2) + '\n';
}

export function tasksFor(items, scope, today = new Date().toISOString().slice(0, 10)) {
  const term = (scope.word ?? '').toLowerCase().trim();
  const current = items.filter(item => (!scope.phase || scope.phase === item.phase) &&
    (!scope.revision || scope.revision === item.revision) &&
    [item.owner, item.description, item.block, item.revision].join(' ').toLowerCase().includes(term));
  return current.map(item => ({ ...item, late: item.phase !== '已完成' && Boolean(item.due && item.due < today) }))
    .sort((a,b) => (a.phase === '已完成') - (b.phase === '已完成') ||
      (a.due || '9999').localeCompare(b.due || '9999') || a.created.localeCompare(b.created));
}
