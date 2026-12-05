import { installDesk } from './desk.js';
import { domId, revisions } from '../catalog/document.js';
import { mapTable } from '../table/model.js';
import { createWorkspace } from '../review/workspace.js';
import { collectLanguageObservation } from '../navigation/language.js';

const byId = (id) => document.getElementById(id);
const reading = byId('reading');
const workspace = createWorkspace();
let desk;
const stripPrefix = (value) => value?.startsWith('reading-') ? value.slice(8) : '';
const columnNames = { west: '左栏', east: '右栏' };

function element(tag, attributes = {}, content) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (typeof content === 'string') node.textContent = content;
  else if (content) node.append(...content);
  return node;
}

function renderTable(model) {
  const { mappings } = mapTable(model);
  const tableAttrs = { id: domId(model.id), tabindex: -1 };
  if (model.lang) tableAttrs.lang = model.lang;
  const table = element('table', tableAttrs);
  table.append(element('caption', { 'data-lang-spot': `caption:${model.id}` }, model.caption));
  for (const group of model.groups) {
    const section = element(group.kind, { 'data-group': group.id });
    for (const row of group.rows) {
      const tr = element('tr');
      for (const cell of row) {
        const attrs = { id: domId(cell.id), rowspan: cell.rowSpan ?? 1, colspan: cell.colSpan ?? 1 };
        if (cell.scope) attrs.scope = cell.scope;
        else attrs.headers = (mappings.get(cell.id)?.headers ?? []).map(domId).join(' ');
        if (cell.lang) attrs.lang = cell.lang;
        tr.append(element(cell.scope ? 'th' : 'td', attrs, cell.text));
      }
      section.append(tr);
    }
    table.append(section);
  }
  return table;
}

function renderParagraph(paragraph) {
  const attrs = { id: domId(paragraph.id), tabindex: -1 };
  if (paragraph.lang) attrs.lang = paragraph.lang;
  const node = element('p', attrs);
  if (Array.isArray(paragraph.runs) && paragraph.runs.length) {
    paragraph.runs.forEach((run, index) => {
      const runAttrs = { 'data-lang-run': `${paragraph.id}:${index}` };
      if (run.lang) runAttrs.lang = run.lang;
      node.append(element('span', runAttrs, run.text));
    });
  } else {
    node.textContent = paragraph.text;
  }
  return node;
}

function renderBlock(block) {
  const sectionAttrs = {
    'data-block': block.id,
    class: `reading-block ${block.column}`,
    'aria-labelledby': domId(`title-${block.id}`),
  };
  if (block.lang) sectionAttrs.lang = block.lang;
  const section = element('section', sectionAttrs, [element('h4', { id: domId(`title-${block.id}`) }, block.title)]);
  for (const paragraph of block.paragraphs) {
    section.append(renderParagraph(paragraph));
  }
  if (block.table) section.append(renderTable(block.table));
  for (const link of block.links) {
    const linkAttrs = {
      id: domId(link.id),
      href: `#${domId(link.target)}`,
    };
    if (link.lang) linkAttrs.lang = link.lang;
    section.append(element('a', linkAttrs, link.label));
  }
  return section;
}

function renderDraft(focusAfterMove = '') {
  const { doc, order } = workspace.state();
  const indexes = new Map(doc.blocks.map((block) => [block.id, block]));
  byId('order').replaceChildren(...order.map((id, index) => {
    const block = indexes.get(id);
    const item = element('li', { 'data-order': id }, [
      element('strong', {}, block.title),
      element('span', { class: 'column' }, columnNames[block.column]),
    ]);
    const actions = element('div', { class: 'move-actions' });
    for (const [direction, label] of [[-1, '前移'], [1, '后移']]) {
      const button = element('button', {
        type: 'button',
        'aria-label': `${label}${block.title}`,
        id: `move-${id}-${direction}`,
      }, label);
      button.disabled = index + direction < 0 || index + direction >= order.length;
      button.addEventListener('click', () => {
        const errors = workspace.move(id, direction);
        if (errors.length) {
          message(errors.join('；'));
          return;
        }
        renderDraft(button.id);
        message('已调整列块读序，请重新校验。');
      });
      actions.append(button);
    }
    item.append(actions);
    return item;
  }));
  byId('rules').replaceChildren(...doc.rules.map((rule) => element('li', {}, rule.reason)));
  const blocks = element('div', { class: 'reading-columns' }, order.map((id) => renderBlock(indexes.get(id))));
  reading.replaceChildren(element('article', { lang: doc.lang, 'data-lang-spot': 'document' }, [element('h3', {}, doc.title), blocks]));
  const select = byId('cell');
  const selection = select.value;
  select.replaceChildren(...doc.blocks.flatMap(({ table }) => table ?
    Array.from(mapTable(table).mappings.values(), ({ id, text }) =>
      element('option', { value: `${table.id}/${id}` }, `${table.caption} · ${text}`)) : []));
  if ([...select.options].some(({ value }) => value === selection)) select.value = selection;
  showContext();
  desk?.refresh();
  byId('publish').disabled = true;
  if (focusAfterMove) {
    const button = byId(focusAfterMove);
    if (!button.disabled) button.focus();
    else button.parentElement.querySelector('button:enabled')?.focus();
  }
}

function showContext() {
  const [tableId, cellId] = byId('cell').value.split('/');
  const block = workspace.state().doc.blocks.find(({ table }) => table?.id === tableId);
  const context = block && mapTable(block.table).mappings.get(cellId);
  byId('context').textContent = context ? context.labels.join(' › ') : '没有可检查的数据格';
}

function observation() {
  return {
    blocks: [...reading.querySelectorAll('[data-block]')].map((block) => block.dataset.block),
    paragraphs: [...reading.querySelectorAll('[data-block] p')].map((paragraph) => ({
      block: paragraph.closest('[data-block]').dataset.block,
      id: stripPrefix(paragraph.id),
      text: paragraph.textContent,
    })),
    path: [...reading.querySelectorAll('a[href]')].map((link) => {
      const target = link.getAttribute('href')?.slice(1);
      return {
        id: stripPrefix(link.id),
        target: stripPrefix(target),
        present: reading.contains(byId(target)),
      };
    }),
    tables: [...reading.querySelectorAll('table')].map((table) => ({
      id: stripPrefix(table.id),
      block: table.closest('[data-block]')?.dataset.block,
      cells: [...table.rows].flatMap((row) => [...row.cells].map((cell) => ({
        id: stripPrefix(cell.id),
        group: row.parentElement.dataset.group,
        text: cell.textContent,
        rowSpan: cell.rowSpan,
        colSpan: cell.colSpan,
        scope: cell.scope ?? '',
        headers: cell.headers.split(/\s+/).filter(Boolean).map(stripPrefix),
      }))),
    })),
    languages: collectLanguageObservation(reading),
  };
}

function message(text) {
  byId('status').textContent = text;
}

function advance(direction) {
  const target = workspace.advance(direction);
  if (target) byId(domId(target.id))?.focus();
  else byId('focus-state').textContent = '已到达路径边界';
}

function showRelease(snapshot) {
  const receipt = byId('receipt');
  receipt.textContent = JSON.stringify(snapshot, null, 2);
  receipt.hidden = false;
}

function appendRelease(snapshot) {
  const label = `${snapshot.id} · ${snapshot.revision}`;
  const open = element('button', { type: 'button' }, `查看 ${label}`);
  open.addEventListener('click', () => showRelease(snapshot));
  const download = element('button', { type: 'button' }, `下载 ${label}`);
  download.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = element('a', { href: url, download: `${snapshot.id}-${snapshot.revision}.json` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  byId('history').append(element('li', {}, [open, download]));
  showRelease(snapshot);
}

byId('revision').append(...revisions.map((revision) => element('option', {}, revision)));
byId('revision').addEventListener('change', (event) => {
  workspace.load(event.currentTarget.value);
  byId('focus-state').textContent = '尚未选择焦点';
  renderDraft();
  message('已载入受控文档修订，请显式校验。');
});
byId('cell').addEventListener('change', showContext);
byId('previous').addEventListener('click', () => advance(-1));
byId('next').addEventListener('click', () => advance(1));
reading.addEventListener('focusin', (event) => {
  if (event.target.matches('a[href]')) workspace.rememberFocus(stripPrefix(event.target.id));
  byId('focus-state').textContent = `当前焦点 · ${event.target.textContent}`;
});
reading.addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="#"]');
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const target = byId(link.hash.slice(1));
  if (reading.contains(target)) {
    event.preventDefault();
    target.focus();
  }
});
byId('verify').addEventListener('click', () => {
  const errors = workspace.verify(observation());
  byId('publish').disabled = Boolean(errors.length);
  message(errors.length ? errors.join('；') : '已校验当前修订、列块、焦点路径与表头映射。');
});
byId('publish').addEventListener('click', () => {
  try {
    const snapshot = workspace.publish(observation());
    appendRelease(snapshot);
    message(`已发布 ${snapshot.id} · ${snapshot.revision}`);
  } catch (error) {
    byId('publish').disabled = true;
    message(error.message);
  }
});

renderDraft();
message('当前读序待校验。');

desk = installDesk(byId('review-desk'), () => workspace.state(), reading);
