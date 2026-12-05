import { bulletinMarkdown, bulletinText, importBulletin, makeBulletin, priorities } from '../catalog/bulletin.js';
import { area, button, card, choice, columns, download, el, input, label, mute, page,
  perform, row, stack, status } from './ui.js';

export function bulletinPage(get) {
  const title = input('阅读校对说明');
  const reader = input('');
  const author = input('');
  const name = input('');
  const priority = choice(priorities);
  const text = area();
  const source = input('');
  const upload = input('', 'file');
  upload.accept = '.json,application/json';
  const list = stack();
  const output = el('pre','','desk-copy');
  const detail = mute('');
  const notice = status();
  let edit = -1;
  let entries = [];
  let transfer = 0;

  function current() {
    return makeBulletin({title:title.value,audience:reader.value,author:author.value,entries});
  }
  function invalidate() {
    output.textContent = '生成预览后查看独立附页。';
    draw();
  }
  function fill(item,index = -1) {
    edit = index;
    name.value = item?.title ?? '';
    priority.value = item?.priority ?? priorities[0];
    text.value = item?.text ?? '';
    source.value = item?.source ?? get().doc.title + ' · ' + get().doc.revision;
    detail.textContent = edit >= 0 ? '正在编辑第 ' + (index+1) + ' 项' : '新建说明项';
  }
  function save() {
    const item = {title:name.value,text:text.value,source:source.value,priority:priority.value};
    const tested = makeBulletin({title:'校对附页',audience:'内部核查',author:'当前制作者',entries:[item]}).entries[0];
    if (edit < 0) {
      if (entries.length >= 40) throw new Error('说明附页最多 40 项。');
      entries.push(tested);
    } else entries[edit]=tested;
    fill();
    invalidate();
  }
  function move(index,delta) {
    const destination=index+delta;
    if(destination<0||destination>=entries.length)return;
    [entries[destination],entries[index]]=[entries[index],entries[destination]];
    fill();
    invalidate();
  }
  function draw() {
    if(!entries.length) { list.replaceChildren(mute('还没有录入说明项。')); return; }
    list.replaceChildren(...entries.map((item,index)=>card(item.title,mute(item.priority + ' · ' + item.source),
      el('p',item.text), row(button('编辑说明',()=>fill(item,index)),
        button('提前',()=>move(index,-1)),button('推后',()=>move(index,1)),
        button('删除此项',()=>{
          if (!confirm('删除说明项“'+item.title+'”？')) return;
          entries.splice(index,1);
          fill();
          invalidate();
        })))));
  }
  function preview() { output.textContent=bulletinText(current()); }
  upload.addEventListener('change',perform(notice,async()=>{
    const round=++transfer;
    const file=upload.files?.[0];
    if(!file)return;
    if(file.size>3*1024*1024)throw new Error('请选择不超过 3 MiB 的附页。');
    const candidate=importBulletin(await file.text());
    if(round!==transfer)return;
    entries=candidate.entries;
    title.value=candidate.title;
    reader.value=candidate.audience;
    author.value=candidate.author;
    fill();
    invalidate();
    upload.value='';
  }));
  for(const control of [title,reader,author])control.addEventListener('input',invalidate);
  fill();
  invalidate();
  return page('校对说明附页',row(label('标题',title),label('适用读者',reader),label('编写人',author)),
    columns(card('说明事项',list),card('编辑事项',detail,label('事项名称',name),label('说明级别',priority),
      label('原始资料出处',source),label('说明正文',text), row(button('记录此项',perform(notice,save)),
        button('新建事项',()=>fill())))),
    row(button('生成独立附页',perform(notice,preview)),button('下载 Markdown',perform(notice,()=>
      download('review-bulletin.md',bulletinMarkdown(current()),'text/markdown;charset=utf-8'))),
      button('下载附页 JSON',perform(notice,()=>download('review-bulletin.json',JSON.stringify(current(),null,2),
        'application/json'))),label('载入附页 JSON',upload)),output,notice);
}
