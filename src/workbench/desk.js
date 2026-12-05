import { contrastPage } from './contrast.js';
import { overviewPage } from './overview.js';
import { bulletinPage } from './bulletin.js';
import { sentencePage } from './sentence-path.js';
import { typographyPage } from './typography.js';
import { comparisonPage } from './compare.js';
import { devicePage } from './device-review.js';
import { domPage } from './dom-observations.js';
import { focusRecorder } from './focus-record.js';
import { checksPage } from './checklists.js';
import { copyPage, receiptsPage, reportsPage } from './exports.js';
import { notesPage } from './notes.js';
import { passagePage } from './passages.js';
import { selectionPage } from './selections.js';
import { referencePage, searchPage, structurePage, textPage } from './structure.js';
import { tablesPage } from './table-view.js';
import { languagePage } from './language.js';
import { button, el, row } from './ui.js';
import { domId } from '../catalog/document.js';

export function installDesk(root, get, reading) {
  const menu = row();
  menu.setAttribute('aria-label','校对工具');
  const body = el('div');
  const state = el('p');
  state.setAttribute('role','status');
  const locate = (id, kind) => {
    const ident = kind === 'block' ? domId('title-' + id) : domId(id);
    const entry = document.getElementById(ident);
    if (!entry || !reading.contains(entry)) {
      state.textContent = '当前预览中没有该位置，请核对修订。';
      return;
    }
    entry.scrollIntoView({ block: 'center' });
    if (entry.matches('a,[tabindex]')) entry.focus({ preventScroll: true });
    document.getElementById('status').textContent = '已定位正文中的 ' + id + '。';
    state.textContent = '';
  };
  const track = focusRecorder(get, reading);
  const sections = [
    ['正文结构', () => structurePage(get,locate)],
    ['链接与约束', () => referencePage(get,locate)],
    ['语言核对', () => languagePage(get,locate,reading)],
    ['查找正文', () => searchPage(get,locate)],
    ['表格检查', () => tablesPage(get,locate)],
    ['文字统计', () => textPage(get,locate)],
    ['阅读稿', () => copyPage(get)],
    ['分析导出', () => reportsPage(get)],
    ['发布文件', () => receiptsPage(get)],
    ['校对记录', () => notesPage(get,locate)],
    ['复核清单', () => checksPage(get,locate)],
    ['外来文字', () => passagePage(get,locate)],
    ['浏览器巡检', () => domPage(reading)],
    ['浏览器操作', track],
    ['阅读摘录', () => selectionPage(get,locate)],
    ['正文对照', () => comparisonPage(get,locate)],
    ['视窗试读', () => devicePage(get)],
    ['说明附页', () => bulletinPage(get)],
    ['逐句核读', () => sentencePage(get,locate)],
    ['排印检查', () => typographyPage(get,locate)],
    ['对比度测试', () => contrastPage(reading)],
    ['校对总览', () => overviewPage(get,locate)],
  ];
  const persist = new Set(['校对记录','复核清单','外来文字','阅读摘录','发布文件','说明附页']);
  const pages = new Map();
  let current = 0;
  function show(index, direct = false) {
    current = index;
    state.textContent = '';
    const [title, build] = sections[index];
    try {
      if (!pages.has(index) || !persist.has(title) || direct) pages.set(index, build());
      body.replaceChildren(pages.get(index));
    } catch (error) {
      body.replaceChildren(el('p',error instanceof Error ? error.message : String(error)));
    }
    for (const [number, control] of Array.from(menu.children).entries()) control.setAttribute('aria-pressed',String(index===number));
  }
  const tools = sections.map(([label],index) => button(label,()=>show(index)));
  menu.replaceChildren(...tools);
  root.replaceChildren(el('h2','校对与交接工具'),menu,body,state);
  show(0);
  return {
    refresh() {
      const [title] = sections[current];
      if (persist.has(title)) {
        body.dataset.revision = get().doc.revision;
        state.textContent = '当前受控修订已更新。此表单中未保存的内容仍保留。';
      } else show(current);
    },
  };
}
