import { describeEvent, recordSummary } from '../review/focus-record.js';
import { csv } from '../review/reports.js';
import { button, choice, columns, download, el, label, mute, page, row, status, summary, table } from './ui.js';

export function focusRecorder(get, reading) {
  const records = [];
  let active = false;
  let dropped = 0;
  let changed = () => {};
  function observe(event) {
    if (!active) return;
    const { doc } = get();
    const date = new Date().toISOString();
    const item = describeEvent(event, reading, { revision: doc.revision, document: doc.id }, date);
    if (!item) return;
    if (records.length >= 3000) {
      records.shift();
      dropped += 1;
    }
    records.push(item);
    changed();
  }
  for (const topic of ['focusin', 'click', 'keydown']) reading.addEventListener(topic, observe, true);

  function render() {
    const filter = choice([['','全部事件'], ['浏览器聚焦','浏览器聚焦'], ['点击','点击'], ['键盘','键盘']]);
    const pane = el('div');
    const details = el('div');
    const state = status();
    const mode = button(active ? '暂停记录' : '开始记录', () => {
      active = !active;
      mode.textContent = active ? '暂停记录' : '开始记录';
      state.textContent = active ? '请在正文预览中使用键盘或点击。' : '已暂停，此会话的已记录事件仍可导出。';
    });
    function chosen() {
      return records.filter(item => !filter.value || item.mode === filter.value);
    }
    function show() {
      if (!pane.isConnected) return;
      update();
    }
    function update() {
      const entries = chosen();
      const stats = recordSummary(entries);
      const lines = entries.slice(-120).reverse().map(item => [
        item.mode, item.revision, item.id, item.key, item.label, item.at.slice(11,23), button('查看事件', () => {
          details.replaceChildren(summary([['元素', item.tag], ['原始修订', item.revision], ['列块', item.block || '无'],
            ['记录时刻', item.at], ['文字', item.label]]));
        }),
      ]);
      pane.replaceChildren(summary([['筛选中事件', entries.length], ['参与的修订', stats.revisions.join('、') || '暂无'],
        ['达到上限后移除的事件', dropped], ...Object.entries(stats.byMode)]),
      table(['事件', '修订', '标识', '按键', '文字', 'UTC 时间', '详情'], lines));
    }
    changed = show;
    filter.addEventListener('change', update);
    update();
    return page('浏览器操作记录', row(mode, label('筛选', filter),
      button('下载本次记录 CSV', () => download('browser-events.csv',
        csv(['时间', '文档', '修订', '事件', '标识', '标签', '按键', '列块', '文字'], chosen().map(item =>
          [item.at,item.document,item.revision,item.mode,item.id,item.tag,item.key,item.block,item.label])),
        'text/csv;charset=utf-8')), button('清空记录', () => {
          if (records.length && !confirm('清空当前会话中的浏览器记录？')) return;
          records.length = 0;
          dropped = 0;
          update();
        })), state, columns(pane, details));
  }
  return render;
}
