export function el(tag, value = '', className = '') {
  const item = document.createElement(tag);
  if (value) item.textContent = value;
  if (className) item.className = className;
  return item;
}

export function wrap(tag, style, ...children) {
  const surface = el(tag, '', style);
  surface.append(...children.flat().filter(item => item !== null && item !== undefined));
  return surface;
}

export const row = (...items) => wrap('div', 'desk-row', items);
export const stack = (...items) => wrap('div', 'desk-stack', items);
export const columns = (left, right) => wrap('div', 'desk-columns', left, right);
export const mute = text => el('p', text, 'desk-muted');
export const card = (title, ...items) => wrap('section', 'desk-card desk-stack', el('h3', title), items);

export function button(text, handle) {
  const control = el('button', text);
  control.type = 'button';
  control.addEventListener('click', handle);
  return control;
}

export function input(value = '', type = 'text') {
  const control = el('input');
  control.type = type;
  control.value = value;
  return control;
}

export function area(value = '', size = 4) {
  const control = el('textarea');
  control.rows = size;
  control.value = value;
  return control;
}

export function label(text, item) {
  return wrap('label', 'desk-label', el('span', text), item);
}

export function options(control, items, current = control.value) {
  control.replaceChildren(...items.map(item => Array.isArray(item) ? new Option(item[1], item[0]) : new Option(item, item)));
  if (items.some(item => (Array.isArray(item) ? item[0] : item) === current)) control.value = current;
}

export function choice(items, initial) {
  const control = el('select');
  options(control, items, initial);
  return control;
}

export function table(columns, rows) {
  const root = el('table');
  const headings = root.createTHead().insertRow();
  for (const col of columns) {
    const node = el('th', col);
    node.scope = 'col';
    headings.append(node);
  }
  const body = root.createTBody();
  for (const values of rows) {
    const line = body.insertRow();
    for (const item of values) {
      const cell = line.insertCell();
      if (item instanceof Node) cell.append(item);
      else cell.textContent = String(item ?? '');
    }
  }
  return wrap('div', 'desk-table', root);
}

export function summary(values) {
  const grid = el('dl', '', 'desk-summary');
  for (const [name, value] of values) grid.append(el('dt', name), el('dd', String(value ?? '—')));
  return grid;
}

export function status(value = '') {
  const area = el('p', value, 'desk-status');
  area.setAttribute('role', 'status');
  return area;
}

export function perform(where, action) {
  return async event => {
    const source = event?.currentTarget;
    if (source instanceof HTMLButtonElement) source.disabled = true;
    where.textContent = '';
    try {
      await action();
    } catch (error) {
      where.textContent = error instanceof Error ? error.message : String(error);
    } finally {
      if (source instanceof HTMLButtonElement) source.disabled = false;
    }
  };
}

export function download(filename, data, contentType) {
  const target = el('a');
  const temporary = URL.createObjectURL(new Blob([data], { type: contentType }));
  target.href = temporary;
  target.download = filename;
  document.body.append(target);
  target.click();
  target.remove();
  setTimeout(() => URL.revokeObjectURL(temporary), 1000);
}

export function text(value, name, limit) {
  const content = value.value.trim();
  if (!content || content.length > limit) throw new Error(name + '须为 1–' + limit + ' 字。');
  return content;
}

export function page(title, ...items) {
  return wrap('section', 'desk-stack', el('h2', title), items);
}

export const columnsZh = { west: '左栏', east: '右栏' };
export const kinds = { block: '列块', paragraph: '正文', link: '链接', table: '表格', header: '表头', cell: '数据格' };
