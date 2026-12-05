import { selections } from '../catalog/structure.js';
import { createSelection, dumpSelections, loadSelections, plainSelection } from '../review/selections.js';
import { area, button, card, choice, columns, download, el, input, kinds, label, mute,
  options, page, perform, row, stack, status, summary, table } from './ui.js';

const preference = 'readorder/selection-list';

export function selectionPage(get, locate) {
  const state = status();
  const list = el('div');
  const outcome = el('div');
  const selected = el('div');
  const kind = choice([['','全部来源'], ...Object.entries(kinds)]);
  const chooser = choice([]);
  const title = input('');
  const reader = input('');
  const comments = area();
  const find = input('', 'search');
  const file = input('', 'file');
  file.accept = '.json,application/json';
  let entries = [];
  let positions = [];
  let current;
  let epoch = 0;
  try {
    const raw = localStorage.getItem(preference);
    if (raw) entries = loadSelections(raw);
  } catch (error) {
    state.textContent = error.message;
  }

  function refreshChoices() {
    const { doc } = get();
    const local = !current || current.revision === doc.revision && current.document === doc.id;
    const values = local ? selections(doc).filter(item => !kind.value || kind.value === item.kind) : current.fragments;
    options(chooser, values.map(item => [item.kind + '/' + item.id, item.title + ' · ' + item.id]));
    selected.replaceChildren(mute(local ? '来源为当前修订 ' + doc.revision : '仅编辑原修订 ' + current.revision + ' 的已选出处。'));
  }

  function edit(item) {
    current = item;
    title.value = item?.title || '';
    reader.value = item?.editor || reader.value;
    comments.value = item?.commentary || '';
    positions = item?.fragments.map(row => row.kind + '/' + row.id) ?? [];
    refreshChoices();
    renderPositions();
  }

  function add() {
    refreshChoices();
    if (!chooser.value || positions.includes(chooser.value)) throw new Error('请选择未加入清单的有效片段。');
    if (positions.length >= 75) throw new Error('一份摘录最多选择 75 处。');
    positions.push(chooser.value);
    renderPositions();
  }

  function reorder(index, movement) {
    const next = index + movement;
    if (next < 0 || next >= positions.length) return;
    [positions[index], positions[next]] = [positions[next], positions[index]];
    renderPositions();
  }

  function renderPositions() {
    const { doc } = get();
    const origin = current && current.revision !== doc.revision ? current.fragments : selections(doc);
    const source = new Map(origin.map(value => [value.kind + '/' + value.id, value]));
    outcome.replaceChildren(table(['顺序', '类型', '位置', '摘录', '操作'], positions.map((key, index) => {
      const item = source.get(key);
      const tools = row(button('往前', () => reorder(index,-1)), button('往后', () => reorder(index,1)),
        button('移除', () => { positions.splice(index,1); renderPositions(); }));
      if (item && (!current || current.revision === doc.revision)) tools.append(button('定位', () => locate(item.id,item.kind)));
      return [index + 1, item ? kinds[item.kind] : '', key, item?.text ?? '当前没有该位置', tools];
    })));
  }

  function show() {
    const terms = find.value.toLowerCase().trim();
    const matches = entries.filter(item => [item.title,item.editor,item.revision,item.commentary].join(' ').toLowerCase().includes(terms));
    list.replaceChildren(...(matches.length ? matches.map(item => card(item.title,
      summary([['编辑', item.editor], ['修订',item.revision], ['摘录',item.fragments.length]]), mute(item.commentary),
      row(button('打开清单', () => edit(item)), button('下载文字', () => download('reading-selection.txt',
        plainSelection(item), 'text/plain;charset=utf-8'))))) : [mute('没有符合条件的清单。')]));
  }

  function persist(next) {
    entries = next;
    try {
      localStorage.setItem(preference, dumpSelections(next));
      state.textContent = '已写入本地摘录。';
    } catch {
      state.textContent = '本地存储不可用，可下载摘录库保留。';
    }
    show();
  }

  function save() {
    if (!current && entries.length >= 30) throw new Error('最多保留 30 份清单。');
    const candidate = createSelection(get().doc,title.value,reader.value,comments.value,positions,current);
    persist(current ? entries.map(item => item.id === current.id ? candidate : item) : [...entries,candidate]);
    edit(candidate);
  }

  file.addEventListener('change', perform(state, async () => {
    const cursor = ++epoch;
    const chosen = file.files?.[0];
    if (!chosen) return;
    if (chosen.size > 6 * 1024 * 1024) throw new Error('请选择不超过 6 MiB 的文件。');
    const result = loadSelections(await chosen.text());
    if (cursor !== epoch) return;
    const combined = new Map(entries.map(item => [item.id,item]));
    for (const item of result) if (!combined.has(item.id)) combined.set(item.id,item);
    if (combined.size > 30) throw new Error('合并后超过 30 份清单。');
    persist([...combined.values()]);
    edit();
    file.value = '';
  }));
  kind.addEventListener('change',refreshChoices);
  find.addEventListener('input',show);
  edit();
  show();
  return page('阅读摘录', columns(stack(row(label('搜索清单',find),button('新摘录',()=>edit())),list),
    card('摘录编辑',row(label('标题',title),label('作者',reader)),label('用途说明',comments),selected,
      row(label('来源类型',kind),label('可选位置',chooser),button('加入摘录',perform(state,add))),
      outcome,row(button('保存清单',perform(state,save)),button('删除清单',perform(state,()=>{
        if (!current) throw new Error('请打开要删除的清单。');
        if (confirm('删除当前摘录清单？')) {
          persist(entries.filter(item=>item.id!==current.id));
          edit();
        }
      }))))),
    row(label('并入摘录库 JSON', file), button('下载摘录库', ()=>download('reading-selections.json',
      dumpSelections(entries),'application/json'))),state);
}
