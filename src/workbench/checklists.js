import { exportTasks, makeTask, phases, readTasks, tasks, tasksFor } from '../review/checklists.js';
import { csv } from '../review/reports.js';
import { area, button, card, choice, columns, download, el, input, label, mute, options, page, perform, row,
  status, summary, table } from './ui.js';

const storage = 'readorder/checklist/1';

export function checksPage(get, locate) {
  let items = [];
  let active;
  const state = status();
  try {
    const saved = localStorage.getItem(storage);
    if (saved) items = readTasks(saved);
  } catch (error) {
    state.textContent = error.message;
  }
  const scan = input('', 'search');
  const stageFilter = choice([['', '全部阶段'], ...phases]);
  const revisionFilter = choice([['', '全部修订'], ['active', '当前修订']]);
  const rows = el('div');
  const report = el('div');
  const owner = input('');
  const desc = area();
  const due = input('', 'date');
  const kind = choice(tasks);
  const phase = choice(phases);
  const block = choice([]);
  const origin = el('div');
  const file = input('', 'file');
  file.accept = '.json,application/json';
  let sequence = 0;

  function open(item) {
    active = item;
    const { doc } = get();
    const contexts = [['', '整份文档'], ...doc.blocks.map(item => [item.id, item.title])];
    if (item?.block && contexts.every(([key]) => key !== item.block)) contexts.push([item.block, item.block]);
    options(block, contexts, item?.block ?? '');
    origin.replaceChildren(mute(item ? '来自 ' + item.document + '/' + item.revision : '新任务以当前修订为来源。'));
    owner.value = item?.owner ?? '';
    desc.value = item?.description ?? '';
    due.value = item?.due ?? '';
    kind.value = item?.kind ?? tasks[0];
    phase.value = item?.phase ?? phases[0];
    block.disabled = Boolean(item && item.revision !== doc.revision);
  }

  function selected() {
    return tasksFor(items, { phase: stageFilter.value, word: scan.value,
      revision: revisionFilter.value ? get().doc.revision : '' });
  }

  function draw() {
    const { doc } = get();
    const shown = selected();
    const counts = Object.fromEntries(phases.map(key => [key, shown.filter(item => item.phase === key).length]));
    report.replaceChildren(summary([...Object.entries(counts), ['逾期', shown.filter(item => item.late).length]]));
    rows.replaceChildren(table(['类型', '来源修订', '担当', '期限', '阶段', '操作'], shown.map(item => [
      item.kind, item.revision, item.owner, item.due || '未指定', item.phase + (item.late ? ' · 逾期' : ''),
      row(button('打开任务', () => open(item)), (doc.id === item.document && doc.revision === item.revision && item.block)
        ? button('定位列块', () => locate(item.block, 'block')) : null),
    ])));
  }

  function save(next) {
    items = next;
    try {
      localStorage.setItem(storage, exportTasks(items));
      state.textContent = '本地复核清单已更新。';
    } catch {
      state.textContent = '本浏览器无法保存，请下载 JSON。';
    }
    draw();
  }

  function store() {
    const item = makeTask(get().doc, { block: block.value, owner: owner.value, kind: kind.value,
      phase: phase.value, description: desc.value, due: due.value }, active);
    if (!active && items.length >= 1800) throw new Error('清单最多包含 1800 项。');
    save(active ? items.map(row => row.id === active.id ? item : row) : [...items, item]);
    open(item);
  }

  file.addEventListener('change', perform(state, async () => {
    const serial = ++sequence;
    const target = file.files?.[0];
    if (!target) return;
    if (target.size > 5 * 1024 * 1024) throw new Error('清单文件不能超过 5 MiB。');
    const list = readTasks(await target.text());
    if (serial !== sequence) return;
    save(list);
    open();
    file.value = '';
  }));
  stageFilter.addEventListener('change', draw);
  revisionFilter.addEventListener('change', draw);
  scan.addEventListener('input', draw);
  draw();
  open();
  return page('复核清单', row(label('查找', scan), label('修订范围', revisionFilter), label('流程', stageFilter),
    button('新建任务', () => open())), report, columns(rows,
    card('任务信息', origin, label('正文范围', block), row(label('负责人', owner), label('截止日期', due)),
      row(label('类型', kind), label('进度', phase)), label('复核说明', desc),
      row(button('保存任务', perform(state, store)), button('删除任务', perform(state, () => {
        if (!active) throw new Error('请先打开一项任务。');
        if (confirm('删除当前复核任务？')) {
          save(items.filter(item => item.id !== active.id));
          open();
        }
      }))))),
    row(label('读取清单 JSON', file), button('下载清单 JSON', () => download('review-checklist.json',
      exportTasks(items), 'application/json')), button('导出清单 CSV', () => download('review-checklist.csv',
      csv(['文档', '修订', '列块', '负责人', '类型', '进度', '截止', '说明'], selected().map(item =>
        [item.document, item.revision, item.block, item.owner, item.kind, item.phase, item.due, item.description])),
      'text/csv;charset=utf-8'))), state);
}
