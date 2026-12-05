import { mapTable } from './model.js';

function occupies(item, row, column) {
  return row >= item.row && row < item.row + item.rowSpan &&
    column >= item.column && column < item.column + item.colSpan;
}

export function tableReport(table) {
  const { cells, mappings, errors } = mapTable(table);
  const rows = [...cells.values()];
  const columnCount = rows.reduce((total, row) => Math.max(total, row.column + row.colSpan), 0);
  const rowCount = table.groups.reduce((total, group) => total + group.rows.length, 0);
  const grid = Array.from({ length: rowCount }, (_, line) =>
    Array.from({ length: columnCount }, (_, column) => rows.filter(item => occupies(item, line, column))
      .map(item => ({ id: item.id, primary: item.row === line && item.column === column }))));
  const usage = new Map();
  for (const map of mappings.values()) {
    for (const id of map.headers) {
      if (!usage.has(id)) usage.set(id, []);
      usage.get(id).push(map.id);
    }
  }
  const headers = rows.filter(row => row.scope).map(row => ({ ...row, uses: usage.get(row.id) ?? [] }));
  const entries = [...mappings.values()].map(row => ({
    ...row,
    mode: cells.get(row.id).headers ? '显式' : '自动推断',
  }));
  const vacant = grid.flatMap((row, y) => row.flatMap((values, x) => values.length ? [] : [[y, x]]));
  return { id: table.id, caption: table.caption, columnCount, rowCount, grid, errors, headers, entries, vacant };
}

export function cellDetails(report, key) {
  const item = report.entries.find(row => row.id === key);
  if (item) return { role: '数据格', description: item.labels.join(' › '), refs: item.headers, item };
  const header = report.headers.find(row => row.id === key);
  if (!header) throw new Error('此格不在所选表格中。');
  return { role: '表头', description: '关联 ' + header.uses.length + ' 个数据格', refs: header.uses, item: header };
}

export function origins(doc) {
  return doc.blocks.filter(block => block.table).map(block => ({ ...tableReport(block.table), block: block.id }));
}
