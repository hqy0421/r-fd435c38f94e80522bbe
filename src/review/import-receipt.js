const validId = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,100}$/.test(value);

export function checkReceipt(raw) {
  if (typeof raw !== 'string' || raw.length > 3 * 1024 * 1024) throw new Error('请选择 3 MiB 以内的发布记录。');
  const value = JSON.parse(raw);
  if (!value || value.schema !== 'readorder-release/1' || !value.id || !validId(value.document) ||
      !validId(value.revision) || typeof value.title !== 'string' || typeof value.id !== 'string' ||
      !Number.isFinite(Date.parse(value.publishedAt))) throw new Error('发布记录的版本或身份不合法。');
  for (const key of ['order', 'columns', 'path', 'paragraphs', 'tables', 'rules']) {
    if (!Array.isArray(value[key]) || value[key].length > 10000) throw new Error('发布记录字段缺失或过多：' + key);
  }
  const order = new Set(value.order);
  if (!value.order.every(validId) || order.size !== value.order.length ||
      value.columns.length !== order.size || !value.columns.every((entry, index) => entry &&
        entry.id === value.order[index] && ['west', 'east'].includes(entry.column) && typeof entry.title === 'string')) {
    throw new Error('发布列块身份或顺序无效。');
  }
  const blocks = [];
  const targetKeys = new Set();
  for (const item of value.paragraphs) {
    if (!item || !order.has(item.block) || !validId(item.id) ||
        typeof item.text !== 'string' || targetKeys.has(item.id)) throw new Error('正文定位有缺失或重复。');
    targetKeys.add(item.id);
    blocks.push(item);
  }
  const cells = [];
  for (const item of value.tables) {
    if (!item || !order.has(item.block) || !validId(item.id) ||
        targetKeys.has(item.id) || !Array.isArray(item.context)) throw new Error('表格定位有缺失或重复。');
    targetKeys.add(item.id);
    const seenCells = new Set();
    for (const slot of item.context) {
      if (!slot || !validId(slot.id) || !Array.isArray(slot.headers) || !Array.isArray(slot.labels) ||
          slot.headers.length !== slot.labels.length || !slot.headers.every(validId) ||
          !slot.labels.every(label => typeof label === 'string')) throw new Error('表头上下文结构有误。');
      if (seenCells.has(slot.id) || typeof slot.text !== 'string') throw new Error('表格含重复记录或未提供文字。');
      seenCells.add(slot.id);
      cells.push({ table: item.id, id: slot.id, route: slot.labels.join(' › '), text: slot.text });
    }
  }
  const seen = new Set();
  for (const link of value.path) {
    if (!link || !validId(link.id) || !order.has(link.block) || !targetKeys.has(link.target) ||
        typeof link.label !== 'string' || seen.has(link.id)) throw new Error('发布焦点引用没有唯一有效目标。');
    seen.add(link.id);
  }
  for (const item of value.rules) {
    if (!item || !order.has(item.before) || !order.has(item.after) ||
        value.order.indexOf(item.before) >= value.order.indexOf(item.after)) throw new Error('发布前置约束与读序冲突。');
  }
  // 语言审计为可选的当次核对记录（旧版发布没有该字段）；只做结构认领，内容由阅读器展示。
  let languages = null;
  if (value.languages && typeof value.languages === 'object' && !Array.isArray(value.languages) &&
      typeof value.languages.documentLang === 'string' &&
      Array.isArray(value.languages.spots) && Array.isArray(value.languages.words) &&
      Array.isArray(value.languages.path)) {
    languages = value.languages;
  }
  return { document: value.document, release: value.id, title: value.title, revision: value.revision,
    stamp: value.publishedAt, columns: value.columns, cells, blocks, path: value.path, rules: value.rules,
    languages };
}

export function releaseLines(receipt) {
  const paragraphs = new Map(receipt.columns.map(item => [item.id, []]));
  for (const row of receipt.blocks) paragraphs.get(row.block)?.push(row.text);
  const result = [receipt.title, receipt.revision + ' · ' + receipt.release, receipt.stamp, ''];
  for (const item of receipt.columns) result.push(item.title, ...paragraphs.get(item.id), '');
  return result.join('\n') + '\n';
}
