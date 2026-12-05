export function describeEvent(event, article, origin, at) {
  const element = event.target;
  if (!article.contains(element)) return null;
  const mode = event.type === 'focusin' ? '浏览器聚焦' : event.type === 'click' ? '点击' : '键盘';
  const key = event.type === 'keydown' ? event.key : '';
  if (mode === '键盘' && !['Tab', 'Enter', 'Escape', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', ' '].includes(key)) return null;
  const id = element.id || element.getAttribute('name') || '';
  const block = element.closest('[data-block]')?.dataset.block || '';
  const tag = element.localName;
  const label = element.getAttribute('aria-label') || (element.textContent ?? '').trim().slice(0, 160);
  return { at, mode, key, id, block, tag, label, revision: origin.revision, document: origin.document };
}

export function recordSummary(records) {
  const byMode = {};
  const byBlock = {};
  for (const item of records) {
    byMode[item.mode] = (byMode[item.mode] ?? 0) + 1;
    if (item.block) byBlock[item.block] = (byBlock[item.block] ?? 0) + 1;
  }
  return { byMode, byBlock, first: records[0]?.at ?? '', last: records.at(-1)?.at ?? '',
    revisions: [...new Set(records.map(row => row.revision))] };
}
