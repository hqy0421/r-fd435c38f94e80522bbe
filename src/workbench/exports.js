import { readCopy, renderHtml, renderPlain } from '../catalog/brief.js';
import { checkReceipt, releaseLines } from '../review/import-receipt.js';
import { csv, reportCsv, summarize } from '../review/reports.js';
import { button, card, choice, columns, download, el, input, label, mute, page, perform,
  row, stack, status, summary, table } from './ui.js';

export function copyPage(get) {
  const kind = choice([['text','仅正文'], ['links','正文与链接说明'], ['full','附表格读法']]);
  const result = el('pre');
  result.className = 'desk-copy';
  const state = status();
  let value;
  function collect() {
    const { doc, order } = get();
    return readCopy(doc, order, kind.value);
  }
  function show() {
    value = collect();
    result.textContent = renderPlain(value);
  }
  kind.addEventListener('change', show);
  show();
  return page('阅读稿导出', row(label('包含内容', kind), button('预览阅读稿', show),
    button('下载纯文字', () => download('reading-copy.txt', renderPlain(collect()), 'text/plain;charset=utf-8')),
    button('下载独立网页', () => download('reading-copy.html', renderHtml(collect()), 'text/html;charset=utf-8')),
    button('复制为文本', perform(state, async () => {
      await navigator.clipboard.writeText(renderPlain(collect()));
      state.textContent = '已复制当前阅读稿。';
    }))), result, state);
}

export function reportsPage(get) {
  const type = choice([['structure','列块结构'], ['references','链接目标'], ['paragraphs','正文字数'], ['tables','表格路径']]);
  const result = el('div');
  const state = status();
  const build = () => {
    const { doc, order } = get();
    return summarize(doc, order);
  };
  function show() {
    const document = build();
    result.replaceChildren(summary([
      ['文档', document.structure.title], ['修订', document.structure.revision], ['列块', document.structure.blocks.length],
      ['段落', document.paragraphs.length], ['链接', document.references.links.length],
      ['原生表格', document.tables.length], ['次序诊断', document.issues.length],
    ]), el('pre', reportCsv(document, type.value).replace(/^\uFEFF/, ''), 'desk-copy'));
  }
  type.addEventListener('change', show);
  show();
  return page('校对分析表', row(label('报告内容', type), button('刷新', show),
    button('下载 CSV', perform(state, () => download(type.value + '.csv', reportCsv(build(), type.value), 'text/csv;charset=utf-8'))),
    button('下载检查 JSON', perform(state, () => download('readorder-inspection.json',
      JSON.stringify(build(), null, 2) + '\n', 'application/json')))), result, state);
}

export function receiptsPage(get) {
  const inputFile = input('', 'file');
  inputFile.accept = '.json,application/json';
  inputFile.multiple = true;
  const records = el('div');
  const contents = el('div');
  const statusLine = status();
  let loaded = [];
  let serial = 0;

  function downloadRegister(data) {
    const facts = data.columns.flatMap((column, index) => {
      const originals = data.blocks.filter(row => row.block === column.id);
      return originals.map(row => [data.document, data.revision, data.release, index + 1,
        column.id, column.title, row.id, row.text]);
    });
    download('released-readorder.csv', csv(['文档', '修订', '发布编号', '列块位置',
      '列块标识', '列块标题', '段落标识', '原文'], facts), 'text/csv;charset=utf-8');
  }

  function read(item) {
    if (!item.data) {
      contents.replaceChildren(el('h3', item.label), mute(item.error));
      return;
    }
    const { data } = item;
    contents.replaceChildren(summary([
      ['发布记录', data.release], ['文档', data.title], ['修订', data.revision], ['时间', data.stamp],
      ['列块', data.columns.length],
      ['正文位置', data.blocks.length],
      ['数据格', data.cells.length],
      ['片段链接', data.path.length],
      ['前置约束', data.rules.length],
    ]), card('录入时的读序', el('ol', '', 'desk-list')),
    table(['表格', '数据格', '表头路径', '原始内容'], data.cells.map(item => [item.table, item.id, item.route, item.text])),
    card('发布时的焦点引用', table(['原链接', '目标', '所在列块'], data.path.map(link => [
      link.label, link.target, link.block,
    ]))),
    row(button('下载历史纯文字', () => download('released-text.txt', releaseLines(data), 'text/plain;charset=utf-8')),
        button('下载历史读序 CSV', () => downloadRegister(data))));
    if (data.rules.length) contents.append(
      card('发布时的前置条件', table(['前置列块', '受约束列块', '依据'], data.rules.map(rule =>
        [rule.before, rule.after, rule.reason]))));
    if (data.languages) {
      const lang = data.languages;
      const languageCsv = () => csv(['类型', '键或标识', '位置', '自身语言说明', '应使用语言', '依据/来源'], [
        ...(lang.spots ?? []).map(item => ['语言位置', item.key, item.location, item.declaredLang ?? '',
          item.expectedLang ?? '', item.source]),
        ...(lang.path ?? []).map(item => ['焦点路径', item.id, `#${item.index} 列块 ${item.block}`,
          item.linkDeclaredLang ?? '', item.linkLang ?? '', item.linkSource]),
        ...(lang.words ?? []).map(item => ['正文字词', item.key, `片段 ${item.paragraph} · 词序 ${item.index + 1} · 字词「${item.text}」`,
          '', item.lang ?? '', item.source]),
      ]);
      const languageDetails = el('details');
      languageDetails.append(el('summary', `当次正文字词语言（${lang.words?.length ?? 0} 条，表内显示前 200 条）`),
        table(['正文片段', '字词', '语言', '来源'], (lang.words ?? []).slice(0, 200).map(word =>
          [word.paragraph, word.text, word.lang, word.source])));
      contents.append(card('发布当次 · 语言核对（按语义 ID 键控，翻译版本重排片段后仍可核对）',
        summary([['文档容器语言', lang.documentLang ?? '—'], ['语言位置', lang.spots?.length ?? 0],
          ['字词记录', lang.words?.length ?? 0], ['焦点路径跳数', lang.path?.length ?? 0]]),
        table(['#', '焦点链接', '链接自身语言', '落点目标', '落点正文语言（只按目标）'],
          (lang.path ?? []).map(link => [
            link.index, link.id, link.linkLang ?? '—',
            link.landing ? link.landing.targetId : `${link.target}（缺失）`,
            link.landing ? (link.landing.expectedLang ?? '—') : '—',
          ])),
        languageDetails,
        row(button('下载语言核对 CSV', () =>
          download(`language-${data.revision}-${data.release}.csv`, languageCsv(), 'text/csv;charset=utf-8')))));
    }
    const list = contents.querySelector('ol');
    for (const block of data.columns) list.append(el('li', block.title));
  }

  function show() {
    const rows = loaded.map(item => [item.label, item.data?.revision ?? '', item.data?.release ?? '',
      item.data ? '结构可读' : '读入失败', item.error || '', button('查看记录', () => read(item))]);
    const good = loaded.filter(item => item.data).length;
    records.replaceChildren(mute(good + ' 份结构可读 · ' + (rows.length - good) + ' 份读入失败'),
      table(['文件或记录', '修订', '编号', '结果', '问题', '操作'], rows));
  }

  function test(label, value) {
    try { return { label, data: checkReceipt(value) }; }
    catch (error) { return { label, error: error.message }; }
  }

  inputFile.addEventListener('change', perform(statusLine, async () => {
    const request = ++serial;
    const files = Array.from(inputFile.files ?? []);
    if (!files.length) return;
    if (files.length > 35) throw new Error('最多选择 35 份发布记录。');
    const list = [];
    for (const item of files) {
      if (request !== serial) return;
      if (item.size > 3 * 1024 * 1024) list.push({ label: item.name, error: '该文件大于 3 MiB。' });
      else list.push(test(item.name, await item.text()));
    }
    if (request !== serial) return;
    loaded = list;
    contents.replaceChildren();
    show();
    inputFile.value = '';
  }));
  show();
  return page('发布文件阅读器', row(label('打开历史记录 JSON', inputFile),
    button('读取当前会话的发布记录', () => {
      loaded = get().history.map(item => test(item.id, JSON.stringify(item)));
      contents.replaceChildren();
      show();
    }), button('导出文件浏览结果', () => download('receipt-register.csv',
      csv(['文件', '修订', '编号', '问题'], loaded.map(item => [item.label, item.data?.revision, item.data?.release, item.error])),
      'text/csv;charset=utf-8'))), columns(records, contents), statusLine);
}
