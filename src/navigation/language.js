// 焦点/预览语言的导航层：重新导出纯语言计划，并提供真实 DOM 的局部语言观察采集。
export * from '../catalog/language.js';

const stripPrefix = (value) => (typeof value === 'string' && value.startsWith('reading-')
  ? value.slice('reading-'.length)
  : value ?? null);

/** 按与渲染器一致的约定，为预览元素推导稳定的语言计划键。 */
export function languageKeyForElement(element) {
  if (!element || element.nodeType !== 1) return null;
  if (element.dataset?.langSpot) return element.dataset.langSpot;
  if (element.dataset?.langRun) return `run:${element.dataset.langRun}`;
  if (element.id) {
    const id = stripPrefix(element.id);
    if (id?.startsWith('title-')) return `title:${id.slice('title-'.length)}`;
    if (element.matches('a[href]')) return `link:${id}`;
    if (element.matches('table')) return `table:${id}`;
    if (element.matches('td,th')) return `cell:${id}`;
    if (element.matches('p')) return `paragraph:${id}`;
    if (element.matches('section[data-block]')) return `block:${element.dataset.block ?? id}`;
  }
  if (element.matches('caption')) {
    const tableId = stripPrefix(element.closest('table')?.id);
    return tableId ? `caption:${tableId}` : null;
  }
  if (element.matches('section[data-block]')) return `block:${element.dataset.block}`;
  return null;
}

function recordOf(element) {
  const own = element.getAttribute('lang');
  const languageOwner = element.closest('[lang]');
  const effective = languageOwner?.getAttribute('lang') ?? null;
  return {
    key: languageKeyForElement(element),
    tag: element.localName,
    id: element.id ? stripPrefix(element.id) : null,
    block: element.closest?.('[data-block]')?.dataset.block ?? null,
    ownLang: own,
    rawLang: own,
    effectiveLang: effective,
    text: (element.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 160),
  };
}

/**
 * 采集当前预览中每处语义位置的实际局部语言：
 * - spots：所有可对应语言计划键的语义元素（含未设 lang 的继承位置）；
 * - marks：预览内全部带 lang 属性的元素（用于发现计划外的误设标注）。
 */
export function collectLanguageObservation(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return { spots: [], marks: [] };
  const selector = [
    'article',
    '[data-block]',
    '[data-block] h4[id]',
    '[data-block] p[id]',
    '[data-block] a[id]',
    'table[id]',
    'caption',
    'td[id]',
    'th[id]',
    '[data-lang-run]',
  ].join(',');
  const spots = [...root.querySelectorAll(selector)].map(recordOf);
  const marks = [...root.querySelectorAll('[lang]')].map(recordOf);
  return { spots, marks };
}

export const observeLanguagePreview = collectLanguageObservation;
