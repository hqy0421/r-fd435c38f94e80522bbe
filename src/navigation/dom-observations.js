export function capture(root) {
  const all = [...root.querySelectorAll('*')];
  const issues = [];
  const info = new Map();
  for (const element of all) {
    if (!element.id) continue;
    if (!info.has(element.id)) info.set(element.id, []);
    info.get(element.id).push(element);
  }
  function annotate(category, element, name, detail) {
    issues.push({ category, node: element.localName, id: element.id, name, detail, element });
  }
  for (const [id, repeated] of info) {
    if (repeated.length > 1) {
      for (const element of repeated) annotate('重复标识', element, id, '当前预览出现同名 DOM 标识。');
    }
  }
  for (const element of all) {
    for (const field of ['aria-labelledby', 'aria-describedby', 'headers']) {
      if (!element.hasAttribute(field)) continue;
      const content = element.getAttribute(field).trim();
      if (!content) {
        annotate('空关系', element, field, '关系属性没有目标标识。');
        continue;
      }
      for (const token of content.split(/\s+/)) {
        const found = info.get(token);
        if (!found) annotate('引用缺失', element, token, field + ' 目标不在文档预览内。');
        else if (found.length > 1) annotate('引用歧义', element, token, field + ' 有多个候选。');
      }
    }
    if (element.getAttribute('href')?.startsWith('#')) {
      const key = element.getAttribute('href').slice(1);
      if (!info.has(key)) annotate('链接断开', element, key, '片段链接目标不在文档预览内。');
    }
    const level = element.getAttribute('lang');
    if (level !== null) {
      try {
        if (!Intl.getCanonicalLocales(level).length) throw new Error('missing');
      } catch {
        annotate('语言标记', element, level, '无法解析此语言标记。');
      }
    }
  }
  const headings = all.filter(item => /^h[1-6]$/.test(item.localName));
  let last = 0;
  for (const element of headings) {
    const level = Number(element.localName.slice(1));
    if (last && level > last + 1) annotate('标题级距', element, element.textContent.trim(), '标题级别从 ' + last + ' 跳到 ' + level + '。');
    if (!element.textContent.trim()) annotate('标题为空', element, element.localName, '标题缺少可读文本。');
    last = level;
  }
  const report = all.filter(item => item.matches('a[href], button, input, select, textarea, [tabindex]')).map(element => ({
    element,
    tag: element.localName,
    id: element.id,
    name: element.getAttribute('aria-label') || element.textContent.trim(),
    tab: element.tabIndex,
    focusable: !element.disabled && !element.closest('[hidden],[inert]'),
    dataBlock: element.closest('[data-block]')?.dataset.block || '',
  }));
  return { issues, report, headings, elements: all.length, ids: info.size };
}

export function topology(capture) {
  const categories = {};
  for (const item of capture.issues) categories[item.category] = (categories[item.category] ?? 0) + 1;
  return { categories, sequential: capture.report.filter(item => item.focusable && item.tab >= 0).length,
    targets: capture.report.filter(item => item.focusable && item.tab < 0).length };
}
