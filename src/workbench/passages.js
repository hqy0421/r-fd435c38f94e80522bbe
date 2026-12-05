import { draftIndex, draftMatches, parseDraft } from '../catalog/passage.js';
import { csv } from '../review/reports.js';
import { area, button, card, choice, columns, download, el, input, label, mute, page, perform, row,
  status, summary, table } from './ui.js';

export function passagePage(get, locate) {
  const file = input('', 'file');
  file.accept = '.txt,.md,text/plain';
  const filter = choice([['', '全部段落'], ['match', '有候选'], ['empty', '无候选'], ['exact', '文字相同']]);
  const editor = area('', 6);
  const result = el('div');
  const detail = el('div');
  const totals = el('div');
  const info = status();
  const changed = mute('');
  let data = [];
  let ticket = 0;
  let offset = 0;
  let currentRevision = '';
  const batch = 40;
  function rows() {
    return data.filter(item => filter.value === 'match' ? item.visible.length :
      filter.value === 'empty' ? !item.visible.length :
      filter.value === 'exact' ? item.visible.some(candidate => candidate.exact) : true);
  }
  function display() {
    const entries = rows();
    const view = entries.slice(offset, offset + batch);
    const next = button('下一组', () => { offset += batch; display(); });
    const prev = button('上一组', () => { offset -= batch; display(); });
    next.disabled = offset + batch >= entries.length;
    prev.disabled = offset === 0;
    const values = view.map(item => [
      item.start, item.title, item.stats.graphemes, item.visible.length,
      item.text.length > 100 ? item.text.slice(0, 98) + '…' : item.text,
      button('核对段落', () => select(item)),
    ]);
    const index = draftIndex(data);
    totals.replaceChildren(summary([
      ['核对的受控修订', currentRevision || '尚未生成'], ['外来段落总数', data.length], ['显示结果', entries.length],
      ['有相同文字', index.exact], ['无候选', index.unmapped],
      ['外来文稿中的同文组', index.repeats.map(item => item.join('、')).join(' / ') || '无'],
    ]));
    result.replaceChildren(table(['文件行号', '节标题', '字素数', '候选', '外来正文', '查看'], values),
      row(prev, mute(entries.length ? '第 ' + (offset + 1) + '–' + (offset + view.length) + ' 条 / ' + entries.length : '无结果'), next));
  }
  function select(item) {
    const { doc } = get();
    const url = item.visible.map(value => [
      value.title, value.id, value.exact ? '相同' : Math.round(value.score * 100) + ' %', value.text,
      button('查看受控位置', () => {
        if (doc.revision !== currentRevision) {
          info.textContent = '已切换受控修订，请回到核对时所用修订或重新生成。';
          return;
        }
        locate(value.id, 'paragraph');
      }),
    ]);
    detail.replaceChildren(el('h3', item.title), mute('外来文字 · 第 ' + item.start + ' 行'),
      el('blockquote', item.text), table(['候选列块', '位置', '文字接近度', '受控正文', '来源'], url));
  }
  function run() {
    const { doc, order } = get();
    const parsed = parseDraft(editor.value);
    data = draftMatches(parsed, doc, order);
    currentRevision = doc.revision;
    changed.textContent = '';
    offset = 0;
    detail.replaceChildren(mute('选择一段外来文字来查看可能对应的受控正文。'));
    display();
  }
  file.addEventListener('change', perform(info, async () => {
    const serial = ++ticket, target = file.files?.[0];
    if (!target) return;
    if (target.size > 950000) throw new Error('请选择小于 950 KB 的文本资料。');
    const source = await target.text();
    if (ticket !== serial) return;
    editor.value = source;
    run();
    file.value = '';
  }));
  filter.addEventListener('change', () => { offset = 0; display(); });
  editor.addEventListener('input', () => {
    changed.textContent = '文字已改变，生成新的对照后表格才会更新。';
  });
  display();
  return page('外来文字对照', row(label('打开 TXT 或 Markdown', file)), label('粘贴外来文稿', editor), changed,
    row(button('生成文字对照', perform(info, run)), label('筛选', filter), button('下载对照结果', perform(info, () => {
      const values = rows().flatMap(item => item.visible.length ? item.visible.map(value =>
        [currentRevision, item.start, item.title, item.text, value.id, value.title, value.score, value.exact]) :
        [[currentRevision, item.start, item.title, item.text, '', '', '', '']]);
      download('draft-comparison.csv', csv(['受控修订', '起始行号', '节标题', '外来正文', '候选', '列块', '文字接近度', '完全匹配'],
        values), 'text/csv;charset=utf-8');
    }))), totals, columns(result, detail), info);
}
