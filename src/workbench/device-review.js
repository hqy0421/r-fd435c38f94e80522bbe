import { readCopy, renderHtml } from '../catalog/brief.js';
import { button, choice, download, el, input, label, mute, page, perform, row, status, summary } from './ui.js';

const choices = [['360', '手机 360 px'], ['540','窄栏 540 px'], ['740','平板 740 px'], ['1000','桌面 1000 px']];

export function devicePage(get) {
  const type = choice(choices,'540');
  const font = choice([['17','17 px'],['21','21 px'],['26','26 px'],['32','32 px']], '17');
  const scope = choice([['full','附表格读法'],['links','正文和链接'],['text','仅正文']]);
  const width = input('540','number');
  width.min = '240';
  width.max = '1400';
  const container = el('div','','desk-device');
  const report = el('div');
  const state = status();
  const editor = el('iframe');
  editor.title = '阅读稿的视窗模拟';
  editor.setAttribute('sandbox','');
  let current;
  function update() {
    const count = Number(width.value);
    const expected = Number(font.value);
    if (!Number.isInteger(count) || count<240 || count>1400 || !width.value) throw new Error('视窗宽度须为 240–1400 的整数。');
    const { doc,order } = get();
    const text = renderHtml(readCopy(doc,order,scope.value));
    const adjusted = text.replace('font:17px','font:'+expected+'px').replace('max-width:55rem','max-width:none');
    current = { value: adjusted, width: count, font: expected, revision: doc.revision };
    editor.style.width=count+'px';
    editor.srcdoc = current.value;
    report.replaceChildren(summary([['修订',current.revision],['模拟宽度',count+' px'],['基础字号',expected+' px']]));
  }
  type.addEventListener('change',perform(state,()=>{width.value=type.value;update();}));
  font.addEventListener('change',perform(state,update));
  scope.addEventListener('change',perform(state,update));
  container.append(editor);
  update();
  return page('阅读稿视窗试读',row(label('常用窗口',type),label('自定宽度',width),
    label('字号',font),label('阅读内容',scope),button('更新视窗',perform(state,update))),
  report,container,row(button('下载此次独立阅读稿',perform(state,()=>{
    update();
    download('reading-width-'+current.width+'.html',current.value,'text/html;charset=utf-8');
  }))),mute('试读使用线性阅读稿中的同一读序。'),state);
}
