import { structure, textDirectory } from '../catalog/structure.js';
import { references, structureOfRules } from '../navigation/references.js';
import { origins } from '../table/diagnostics.js';
import { inspectOrder } from '../navigation/order.js';

export function summarize(doc, order) {
  return {
    structure: structure(doc, order),
    references: references(doc, order),
    rules: structureOfRules(doc, order),
    tables: origins(doc),
    paragraphs: textDirectory(doc, order),
    issues: inspectOrder(doc, order),
  };
}

function safe(value) {
  let text = String(value ?? '');
  if (typeof value === 'string' && /^[\uFEFF\s]*[+=@-]/.test(value)) text = "'" + value;
  return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

export function csv(columns, records) {
  return '\ufeff' + [columns, ...records].map(row => row.map(safe).join(',')).join('\r\n') + '\r\n';
}

export function reportCsv(report, selection) {
  if (selection === 'references') {
    return csv(['序号', '来源位置', '链接', '标签', '目标位置', '目标类型', '目标列块'],
      report.references.links.map(row => [row.index, row.block, row.id, row.label, row.target, row.type, row.targetBlock]));
  }
  if (selection === 'paragraphs') {
    return csv(['列块', '位置', '文本', '字符数', '可读字词', '句数'],
      report.paragraphs.map(row => [row.title, row.id, row.text, row.lengths.graphemes, row.lengths.words, row.lengths.sentences]));
  }
  if (selection === 'tables') {
    return csv(['表格', '数据格', '行', '列', '文本', '表头路径', '归属类型'], report.tables.flatMap(row =>
      row.entries.map(cell => [row.id, cell.id, cell.row + 1, cell.column + 1, cell.text, cell.labels.join(' › '), cell.mode])));
  }
  return csv(['序号', '列块', '来源列', '段落', '链接', '表格', '字符'],
    report.structure.blocks.map(row => [row.position, row.title, row.column, row.paragraphs, row.links, row.tables, row.characters]));
}
