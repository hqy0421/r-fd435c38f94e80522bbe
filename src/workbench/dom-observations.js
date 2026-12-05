import { capture, topology } from '../navigation/dom-observations.js';
import { csv } from '../review/reports.js';
import { button, card, choice, columns, download, el, label, mute, page, row,
  status, summary, table } from './ui.js';

export function domPage(reading) {
  const kind = choice([['issues','结构问题'], ['focus','原生可聚焦元素'], ['headings','标题结构'], ['groups','焦点分布']]);
  const records = el('div');
  const detail = el('div');
  const subject = el('div');
  const state = status();
  let model;
  let engine = 0;
  function jump(element) {
    if (!element.isConnected || !reading.contains(element)) {
      state.textContent = '预览已改变，请刷新浏览器检查。';
      return;
    }
    element.scrollIntoView({ block: 'center' });
    if (element.matches('a, input, select, button, [tabindex]')) element.focus({ preventScroll: true });
    state.textContent = '已定位原始预览元素。';
  }
  function showIssue(entry) {
    detail.replaceChildren(el('h3', entry.category),
      summary([['标签', entry.node], ['DOM 标识', entry.id || '无'], ['名字或引用', entry.name], ['原因', entry.detail]]),
      button('定位对应元素', () => jump(entry.element)));
  }
  function showElement(item) {
    detail.replaceChildren(el('h3', item.tag),
      summary([['标签内部文本', item.name], ['DOM 标识', item.id || '无'], ['来源列块', item.dataBlock || '无'],
        ['tabIndex', item.tab], ['状态', item.focusable ? '未隐藏且未禁用' : '隐藏或禁用']]),
      button('定位原始元素', () => jump(item.element)));
  }
  function focusGroups() {
    const groups = new Map();
    for (const item of model.report) {
      const key = item.dataBlock || '预览容器';
      const records = groups.get(key) ?? [];
      records.push(item);
      groups.set(key, records);
    }
    const lines = [];
    for (const [key, entries] of groups) {
      const sequential = entries.filter(item => item.focusable && item.tab >= 0);
      const targets = entries.filter(item => item.focusable && item.tab < 0);
      const inactive = entries.filter(item => !item.focusable);
      const buttonFor = title => button(title, () => {
        detail.replaceChildren(el('h3', key), table(['标识', '节点', '原生焦点值', '文本', '操作'],
          entries.map(item => [item.id, item.tag, item.tab, item.name,
            button('定位', () => jump(item.element))])));
      });
      lines.push([key, sequential.length, targets.length, inactive.length, buttonFor('查看分布')]);
    }
    return table(['列块','顺序可达','仅程序定位','不可聚焦','操作'], lines);
  }
  function refresh() {
    model = capture(reading);
    engine += 1;
    render();
  }
  function render() {
    const counts = topology(model);
    subject.replaceChildren(summary([['记录次数', engine], ['元素数', model.elements], ['唯一标识数', model.ids],
      ['顺序可聚焦', counts.sequential], ['程序化焦点目标', counts.targets], ['问题数', model.issues.length]]));
    if (kind.value === 'issues') records.replaceChildren(table(['发现', '标签', '标识', '解释', '定位'], model.issues
      .map(item => [item.category, item.node, item.id || '无', item.detail, button('检查', () => showIssue(item))])));
    else if (kind.value === 'focus') records.replaceChildren(table(['标签', '名称', '标识', 'tabIndex', '状态', '定位'],
      model.report.map(item => [item.tag, item.name, item.id, item.tab, item.focusable ? '可访问' : '不参与顺序',
        button('检查', () => showElement(item))])));
    else if (kind.value === 'groups') records.replaceChildren(focusGroups());
    else records.replaceChildren(table(['级别', '标题', 'DOM 标识', '定位'], model.headings.map(item => [
      item.localName, item.textContent.trim(), item.id, button('定位', () => jump(item)),
    ])));
    detail.replaceChildren(mute('选择一条发现查看原生元素。'), ...Object.entries(counts.categories).map(([key, count]) =>
      mute(key + ' · ' + count)));
  }
  kind.addEventListener('change', render);
  refresh();
  return page('浏览器结构巡检', row(label('展示', kind), button('检查当前预览', refresh), button('下载浏览器问题 CSV', () =>
    download('dom-observations.csv', csv(['发现', '标签', '标识', '名称', '原因'], model.issues.map(item =>
      [item.category, item.node, item.id, item.name, item.detail])), 'text/csv;charset=utf-8'))),
    subject, columns(records, card('结构详情', detail)), state);
}
