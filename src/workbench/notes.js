import { selections } from '../catalog/structure.js';
import { categories, directory, note, parseNotes, readLocal, saveNotes, stages, writeLocal } from '../review/notes.js';
import { csv } from '../review/reports.js';
import { area, button, card, choice, columns, download, el, input, kinds, label, mute,
  options, page, perform, row, status, summary, table } from './ui.js';

export function notesPage(get, locate) {
  const state = status();
  let notes = [];
  try { notes = readLocal(); } catch (error) { state.textContent = error.message; }
  const query = input('', 'search');
  const filter = choice([['', '全部类别'], ...categories]);
  const stageFilter = choice([['', '全部状态'], ...stages]);
  const title = input('');
  title.maxLength = 120;
  const author = input('');
  author.maxLength = 100;
  const content = area();
  content.maxLength = 2000;
  const stage = choice(stages), category = choice(categories);
  const source = choice([]);
  const sources = el('div');
  const listing = el('div');
  const prepare = input('', 'file');
  prepare.accept = '.json,application/json';
  let selected;
  let count = 0;

  function choices() {
    const doc = get().doc;
    return selections(doc).map(item => [item.kind + '/' + item.id, kinds[item.kind] + ' · ' + item.title + ' · ' + item.id]);
  }

  function clear() {
    options(source, choices());
    source.disabled = false;
    selected = undefined;
    title.value = content.value = '';
    stage.value = stages[0];
    category.value = categories[0];
    sources.replaceChildren(mute('选择要附加校对记录的位置。'));
  }

  function open(item) {
    selected = item;
    options(source, choices());
    source.value = item.kind + '/' + item.target;
    source.disabled = true;
    title.value = item.title;
    author.value = item.author;
    content.value = item.content;
    stage.value = item.stage;
    category.value = item.category;
    sources.replaceChildren(summary([['原位置', item.revision + ' / ' + item.target], ['状态', item.status]]),
      el('blockquote', item.original));
  }

  function views() {
    return directory(get().doc, notes, { category: filter.value, stage: stageFilter.value, query: query.value });
  }

  function show() {
    const rows = views();
    listing.replaceChildren(mute(rows.length + ' 条校对记录'), table(['主题', '记录人', '分类', '流程', '来源', '操作'],
      rows.map(item => [item.title, item.author, item.category, item.stage, item.status,
        row(button('打开', () => open(item)), item.status === '对应原文' ? button('定位', () => locate(item.target, item.kind)) : null),
      ])));
  }

  function persist(next, text) {
    notes = next;
    try {
      writeLocal(next);
      state.textContent = text;
    } catch {
      state.textContent = text + ' 浏览器存储不可用，请下载 JSON 保存。';
    }
    show();
  }

  function save() {
    const [kind, target] = source.value.split('/');
    const current = note(get().doc, { target, kind, title: title.value, author: author.value, content: content.value,
      category: category.value, stage: stage.value }, selected);
    if (!selected && notes.length >= 1500) throw new Error('最多保留 1500 条校对记录。');
    const next = selected ? notes.map(item => item.id === selected.id ? current : item) : [...notes, current];
    persist(next, '校对记录已保存。');
    open(directory(get().doc, [current])[0]);
  }

  prepare.addEventListener('change', perform(state, async () => {
    const revision = ++count;
    const file = prepare.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) throw new Error('记录文件不超过 5 MiB。');
    const incoming = parseNotes(await file.text());
    if (revision !== count) return;
    const combined = new Map(notes.map(item => [item.id, item]));
    const conflict = incoming.filter(item => combined.has(item.id) &&
      JSON.stringify(combined.get(item.id)) !== JSON.stringify(item));
    for (const item of incoming) if (!combined.has(item.id)) combined.set(item.id, item);
    if (combined.size > 1500) throw new Error('合并后超过 1500 条校对记录。');
    persist([...combined.values()], '已导入，不同内容的同号记录保留本机版本，共 ' + conflict.length + ' 条。');
    clear();
    prepare.value = '';
  }));
  for (const item of [filter, stageFilter]) item.addEventListener('change', show);
  query.addEventListener('input', show);
  clear();
  show();
  return page('校对记录', row(label('搜索', query), label('分类', filter), label('进度', stageFilter), button('新建说明', clear)),
    columns(card('记录列表', listing), card('记录正文', sources, label('主题', title), label('记录人', author),
      row(label('分类', category), label('状态', stage)), label('正文位置', source), label('说明', content),
      row(button('保存说明', perform(state, save)), button('删除说明', perform(state, () => {
        if (!selected) throw new Error('先打开将移除的说明。');
        if (confirm('删除“' + selected.title + '”？')) {
          persist(notes.filter(item => item.id !== selected.id), '已删除校对记录。');
          clear();
        }
      }))))),
    row(label('导入阅读记录', prepare), button('下载记录 JSON', () => download('reading-notes.json', saveNotes(notes), 'application/json')),
      button('导出列表 CSV', () => download('reading-notes.csv', csv(['版本', '位置', '主题', '记录人', '分类', '进度', '内容'],
        views().map(item => [item.revision, item.target, item.title, item.author, item.category, item.stage, item.content])),
        'text/csv;charset=utf-8'))), state);
}
