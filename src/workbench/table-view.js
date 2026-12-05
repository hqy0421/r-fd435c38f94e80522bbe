import { cellDetails, origins } from '../table/diagnostics.js';
import { csv } from '../review/reports.js';
import { button, choice, columns, download, el, label, mute, options, page, row, stack, status,
  summary, table, wrap } from './ui.js';

export function tablesPage(get, locate) {
  const chosen = choice([]);
  const mode = choice([['grid', '逻辑格网'], ['cells', '数据格目录'], ['headers', '表头使用']]);
  const output = el('div');
  const detail = el('div');
  const message = status();
  const facts = el('div');
  let selected;
  function show(item) {
    if (!selected) return;
    const value = cellDetails(selected, item);
    const model = value.item;
    detail.replaceChildren(el('h3', model.id), summary([
      ['类型', value.role], ['正文', model.text], ['行组', model.group],
      ['开始行、列', (model.row + 1) + '、' + (model.column + 1)],
      ['跨行、跨列', model.rowSpan + '、' + model.colSpan], ['归属或使用', value.description],
      ['关系标识', value.refs.join('，') || '没有'],
    ]), button('定位原始格', () => locate(item, value.role === '表头' ? 'header' : 'cell')));
  }

  function buildGrid(data) {
    const entries = data.grid.map((line, index) => [
      index + 1,
      ...line.map(spots => spots.length ? row(spots.map(item => {
        const control = button((item.primary ? '' : '↳ ') + item.id, () => show(item.id));
        control.setAttribute('aria-label', (item.primary ? '起始格 ' : '跨行列覆盖 ') + item.id);
        return control;
      })) : '空格'),
    ]);
    return table(['行', ...Array.from({ length: data.columnCount }, (_, index) => '列 ' + (index + 1))], entries);
  }

  function render() {
    if (!selected) {
      output.replaceChildren(mute('当前文档没有原生表格。'));
      return;
    }
    const data = selected;
    facts.replaceChildren(summary([['名称', data.caption], ['逻辑行', data.rowCount],
      ['逻辑列', data.columnCount], ['未占用位置', data.vacant.length], ['当前诊断', data.errors.join('，') || '无']]));
    if (mode.value === 'headers') {
      output.replaceChildren(table(['表头', '原文', '作用范围', '数据格数', '检查'], data.headers.map(item => [
        item.id, item.text, item.scope, item.uses.length, button('显示关系', () => show(item.id)),
      ])));
    } else if (mode.value === 'cells') {
      output.replaceChildren(table(['数据格', '原文', '表头路径', '判定方式', '检查'], data.entries.map(item => [
        item.id, item.text, item.labels.join(' › '), item.mode, button('显示关系', () => show(item.id)),
      ])));
    } else {
      output.replaceChildren(buildGrid(data));
    }
    detail.replaceChildren(mute('点击逻辑格网或目录中的条目以查看字段。'));
  }

  function refresh() {
    const all = origins(get().doc);
    options(chosen, all.map(item => [item.id, item.caption]));
    selected = all.find(item => item.id === chosen.value);
    render();
  }
  chosen.addEventListener('change', refresh);
  mode.addEventListener('change', render);
  refresh();
  return page('原生表格检查', row(label('表格', chosen), label('检查角度', mode), button('刷新', refresh),
    button('导出当前表格', () => {
      if (!selected) {
        message.textContent = '没有可导出的表格。';
        return;
      }
      download('table-headers.csv', csv(['数据格', '行', '列', '原文', '表头', '方式'], selected.entries
        .map(item => [item.id, item.row + 1, item.column + 1, item.text, item.labels.join(' › '), item.mode])),
      'text/csv;charset=utf-8');
    })), facts, columns(output, detail), message);
}
