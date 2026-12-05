const format = 'readorder/bulletin/1';
export const priorities = ['参考', '注意', '需优先校对'];

function content(value, field, cap) {
  if (typeof value !== 'string' || !value.trim() || value.length > cap) throw new Error(field + '须为 1–' + cap + ' 字。');
  return value.trim();
}

export function makeBulletin(form) {
  const title = content(form.title,'附页标题',140);
  const audience = content(form.audience,'适用读者',120);
  const author = content(form.author,'制作者',90);
  if (!Array.isArray(form.entries) || form.entries.length < 1 || form.entries.length > 40) {
    throw new Error('附页应录入 1–40 项内容。');
  }
  const entries = form.entries.map((item,index) => {
    if (!item || !priorities.includes(item.priority)) throw new Error('第 ' + (index+1) + ' 项优先等级不明。');
    return { title: content(item.title,'说明标题',110), text: content(item.text,'说明正文',2000),
      source: content(item.source,'资料来源',150), priority: item.priority };
  });
  return { format, title, audience, author, entries };
}

export function importBulletin(raw) {
  const value = JSON.parse(raw);
  if (value?.format !== format) throw new Error('当前并非 ReadOrder 说明附页。');
  return makeBulletin(value);
}

export function bulletinText(value) {
  return [value.title, '适用读者　' + value.audience, '编写人　' + value.author, '', ...value.entries.flatMap((item,index) =>
    [(index+1) + '．' + item.title + '（' + item.priority + '）',item.text,'依据　' + item.source,''])].join('\n');
}

export function bulletinMarkdown(value) {
  const escape = text => text.replace(/[<>&]/g, char => ({'<':'&lt;','>':'&gt;','&':'&amp;'}[char]));
  const lines = ['# ' + escape(value.title),'','适用读者　' + escape(value.audience),'编写人　' + escape(value.author),''];
  for (const item of value.entries) lines.push('## ' + escape(item.title),'',escape(item.priority),'',
    escape(item.text),'','出处　' + escape(item.source),'');
  return lines.join('\n');
}
