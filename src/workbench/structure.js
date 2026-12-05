import { find, structure, textDirectory } from '../catalog/structure.js';
import { references, structureOfRules } from '../navigation/references.js';
import { csv, reportCsv, summarize } from '../review/reports.js';
import { button, card, choice, columns, columnsZh, download, el, input, kinds,
  label, mute, options, page, perform, row, stack, status, summary, table } from './ui.js';

export function structurePage(get, locate) {
  const details = el('div');
  const filter = choice([['', '全部列块'], ['west', '左栏'], ['east', '右栏']]);
  const results = el('div');
  function show() {
    const { doc, order } = get();
    const profile = structure(doc, order);
    const selected = profile.blocks.filter(item => !filter.value || filter.value === item.column);
    const rows = selected.map(item => [item.position, item.title, columnsZh[item.column], item.paragraphs,
      item.links, item.tables, item.characters,
      row(button('查看', () => {
        const list = el('ul', '', 'desk-list');
        for (const rule of item.rules) list.append(el('li', rule.reason));
        if (!item.rules.length) list.append(el('li', '该块没有明示的前置约束。'));
        details.replaceChildren(summary([['列块', item.title], ['文字', item.characters], ['链接', item.links]]), list);
      }), button('定位预览', () => locate(item.id, 'block')))]);
    results.replaceChildren(summary([['文档', profile.title], ['修订', profile.revision], ['语言', profile.language],
      ['全部段落', profile.paragraphCount], ['全部表格实体', profile.cells], ['原生表头', profile.headers]]),
      table(['顺序', '列块', '视觉栏', '段落', '链接', '表格', '文字', '操作'], rows));
    details.replaceChildren(mute('点击“查看”可阅读该列块涉及的前置约束。'));
  }
  filter.addEventListener('change', show);
  show();
  return page('正文结构', row(label('显示范围', filter), button('刷新结构', show), button('下载结构 CSV', () => {
    const { doc, order } = get();
    download('reading-structure.csv', reportCsv(summarize(doc, order), 'structure'), 'text/csv;charset=utf-8');
  })), results, details);
}

export function referencePage(get, locate) {
  const mode = choice([['links', '链接列表'], ['targets', '目标说明'], ['rules', '前置约束']]);
  const filter = input('', 'search');
  const result = el('div');
  const details = el('div');
  function show() {
    const { doc, order } = get();
    const data = references(doc, order);
    const word = filter.value.toLocaleLowerCase().trim();
    const match = (...values) => values.join(' ').toLocaleLowerCase().includes(word);
    details.replaceChildren();
    if (mode.value === 'rules') {
      const document = structureOfRules(doc, order);
      const rows = document.rules.filter(item => match(item.before, item.after, item.reason)).map(item => [
        item.firstName || item.before, item.first || '缺失', item.secondName || item.after, item.second || '缺失',
        item.valid ? '通过' : '待核对', item.reason, button('定位起点', () => locate(item.before, 'block')),
      ]);
      result.replaceChildren(table(['前置', '当前位次', '受约束', '当前位次', '结果', '依据', '位置'], rows));
    } else if (mode.value === 'targets') {
      const items = data.targets.filter(item => match(item.id, item.title, item.kind));
      result.replaceChildren(table(['目标', '列块', '类型', '来路数量', '操作'], items.map(item => [
        item.id, item.title, item.kind === 'table' ? '表格' : '正文段', item.refs.length,
        row(button('展示来路', () => details.replaceChildren(el('h3', item.id),
          table(['来路链接', '原列块'], item.refs.map(link => [link.label, link.title])))),
        button('定位目标', () => locate(item.id, item.kind))),
      ])));
    } else {
      const items = data.links.filter(item => match(item.id, item.label, item.target, item.title));
      result.replaceChildren(table(['顺序', '来源列块', '链接文本', '目标位置', '状态', '定位'], items.map(item => [
        item.index, item.title, item.label, item.target, item.type === 'missing' ? '目标不存在' : '可达',
        row(button('来源', () => locate(item.id, 'link')), item.targetBlock ? button('目标', () => locate(item.target, item.type)) : null),
      ])));
    }
    if (data.errors.length) details.replaceChildren(...data.errors.map(item => mute(item)));
  }
  mode.addEventListener('change', show);
  filter.addEventListener('input', show);
  show();
  return page('链接与约束', row(label('检查方式', mode), label('查找', filter), button('刷新', show), button('下载链接 CSV', () => {
    const { doc, order } = get();
    download('reading-references.csv', reportCsv(summarize(doc, order), 'references'), 'text/csv;charset=utf-8');
  })), result, details);
}

export function searchPage(get, locate) {
  const query = input('', 'search');
  const type = choice([['', '全部类型'], ...Object.entries(kinds)]);
  const block = choice([]);
  const results = el('div');
  const details = el('div');
  const state = status();
  function load() {
    const { doc } = get();
    options(block, [['', '全部列块'], ...doc.blocks.map(item => [item.id, item.title])]);
    const hits = find(doc, query.value, type.value, block.value);
    state.textContent = doc.revision + ' · ' + hits.length + ' 个结果';
    results.replaceChildren(table(['类别', '列块', '内容', '操作'], hits.map(item => [
      kinds[item.kind], item.title, item.text.length > 95 ? item.text.slice(0, 93) + '…' : item.text,
      row(button('查看原文', () => show(item)), button('定位', () => locate(item.id, item.kind))),
    ])));
    details.replaceChildren(el('h3', '全文'), mute('选择结果读完整文字。'));
  }
  function show(item) {
    details.replaceChildren(el('h3', item.title), summary([['类别', kinds[item.kind]], ['位置', item.id]]),
      el('blockquote', item.text));
  }
  query.addEventListener('input', load);
  type.addEventListener('change', load);
  block.addEventListener('change', load);
  load();
  return page('查找正文', row(label('词或位置标识', query), label('类型', type), label('列块', block), button('刷新', load)),
    state, columns(results, details));
}

export function textPage(get, locate) {
  const columnsList = choice([]);
  const filter = input('', 'search');
  const totals = el('div');
  const results = el('div');
  const details = el('div');
  const state = status();
  const records = () => {
    const { doc, order } = get();
    const phrase = filter.value.toLowerCase().trim();
    return textDirectory(doc, order).filter(item => (!columnsList.value || item.block === columnsList.value) &&
      [item.id, item.text, item.title].join(' ').toLowerCase().includes(phrase));
  };
  function display() {
    const { doc } = get();
    options(columnsList, [['', '全部列块'], ...doc.blocks.map(item => [item.id, item.title])]);
    const reading = records();
    const count = reading.reduce((numbers, item) => {
      for (const name of ['words', 'sentences', 'graphemes']) numbers[name] += item.lengths[name];
      return numbers;
    }, { words: 0, sentences: 0, graphemes: 0 });
    totals.replaceChildren(summary([['语言', doc.lang], ['段落', reading.length], ['字词', count.words],
      ['句数', count.sentences], ['字素', count.graphemes]]));
    results.replaceChildren(table(['列块', '片段', '字词', '句数', '字素', '操作'], reading.map(item => [
      item.title, item.id, item.lengths.words, item.lengths.sentences, item.lengths.graphemes,
      row(button('看原文', () => details.replaceChildren(el('h3', item.id), el('blockquote', item.text))),
        button('定位', () => locate(item.id, 'paragraph'))),
    ])));
    details.replaceChildren(mute('可点选片段查看全部文字。'));
  }
  columnsList.addEventListener('change', display);
  filter.addEventListener('input', display);
  display();
  return page('段落文字统计', row(label('来源块', columnsList), label('检索', filter), button('刷新统计', perform(state, display)),
    button('导出分段文字 CSV', () => download('reading-text.csv', csv(['列块', '片段', '正文', '字数', '段数'],
      records().map(item => [item.title, item.id, item.text, item.lengths.graphemes, item.lengths.sentences])), 'text/csv;charset=utf-8'))),
    totals, columns(results, details), state);
}
