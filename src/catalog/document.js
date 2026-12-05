const documentId = 'river-open-day';
const header = (id, text, scope, rowSpan = 1, colSpan = 1) =>
  ({ id, text, scope, rowSpan, colSpan });
const data = (id, text, headers) => ({ id, text, headers });

function schedule(late) {
  return {
    id: 'schedule',
    caption: '静音场次与入口',
    groups: [
      { id: 'head', kind: 'thead', rows: [
        [header('place', '场地', 'col', 2), header('session', '场次', 'col', 1, 2)],
        [header('time', '开始', 'col'), header('door', '入口', 'col')],
      ] },
      { id: 'north', kind: 'tbody', rows: [
        [header('north-hall', '北厅', 'rowgroup', 2), data('north-first', '09:00'), data('north-door', '西廊')],
        [data('north-second', late ? '11:20' : '11:00'), data('north-access', '无台阶门', ['north-hall', 'session', 'door'])],
      ] },
      { id: 'south', kind: 'tbody', rows: [
        [header('south-hall', '南厅', 'row', 1), data('south-time', '13:00'), data('south-door', '东门')],
      ] },
    ],
  };
}

function sample(revision, late) {
  const accessId = late ? 'quiet-access' : 'access';
  return {
    id: documentId,
    revision,
    title: '河湾文化站开放日',
    lang: 'zh-CN',
    blocks: [
      { id: 'intro', title: '参观导语', column: 'west',
        paragraphs: [{ id: 'purpose', text: '开放日提供静音场次和手语导览。先了解入口，再查场次。' }],
        links: [{ id: 'jump', label: '跳到无台阶入口说明', target: accessId }] },
      { id: 'venues', title: '到场路线', column: 'west',
        paragraphs: [{ id: 'arrival', text: '从河堤步道到达。入口志愿者在西廊内。' }],
        links: [{ id: 'hours', label: '查看静音场次', target: 'schedule' }] },
      { id: 'sessions', title: '场次时段', column: 'east',
        paragraphs: [{ id: 'notice', text: late ? '北厅第二场推迟二十分钟。' : '北厅场次之间留有休息时间。' }],
        table: schedule(late),
        links: [{ id: 'access-link', label: '查看入口说明', target: accessId }] },
      { id: 'support', title: '无障碍说明', column: 'east',
        paragraphs: [{ id: accessId, text: '北厅西廊入口无台阶，转弯处留有通行空间。' }],
        links: [{ id: 'return-link', label: '返回参观导语', target: 'purpose' }] },
    ],
    rules: [
      { before: 'intro', after: 'venues', reason: '参观导语须先于到场路线' },
      { before: 'intro', after: 'sessions', reason: '参观导语须先于场次时段' },
      { before: 'intro', after: 'support', reason: '参观导语须先于无障碍说明' },
    ],
  };
}

// 双语修订 r3：中文正文里混排英文词，英文链接自带 lang 说明；
// 自带说明的英文链接放在中文块中仍按英文读，无声明链接按容器中文读；
// 焦点落点语言只看目标正文。该修订的列块顺序相对 r1 重排，语义 ID 保持稳定，
// 用于跨翻译版本按身份核对字词与焦点路径语言。
function bilingualSample() {
  return {
    id: documentId,
    revision: 'r3',
    title: '河湾文化站开放日 · Riverbank Open Day',
    lang: 'zh-CN',
    blocks: [
      { id: 'intro', title: '参观导语', column: 'west',
        paragraphs: [{
          id: 'purpose',
          text: '河湾文化站开放日（Riverbank Open Day）提供静音场次与手语导览，现场有 English Q&A 咨询台。先了解入口，再查场次。',
          runs: [
            { text: '河湾文化站开放日（' },
            { text: 'Riverbank Open Day', lang: 'en' },
            { text: '）提供静音场次与手语导览，现场有 ' },
            { text: 'English Q&A', lang: 'en' },
            { text: ' 咨询台。先了解入口，再查场次。' },
          ],
        }],
        links: [
          { id: 'jump', label: '跳到无台阶入口说明', target: 'access' },
          { id: 'english-guide', label: 'English Access Guide', lang: 'en', target: 'access' },
          { id: 'map-link', label: '查看河湾步道地图 Map', target: 'arrival' },
        ] },
      { id: 'sessions', title: '场次时段', column: 'east',
        paragraphs: [{
          id: 'notice',
          text: '北厅第二场 11:20 开始，静音场次期间请将手机调至 silent 模式。',
          runs: [
            { text: '北厅第二场 11:20 开始，静音场次期间请将手机调至 ' },
            { text: 'silent', lang: 'en' },
            { text: ' 模式。' },
          ],
        }],
        table: schedule(true),
        links: [{ id: 'access-link', label: '查看入口说明', target: 'access' }] },
      { id: 'venues', title: '到场路线', column: 'west',
        paragraphs: [{
          id: 'arrival',
          text: '从河堤步道 Riverside Walk 到达。入口志愿者在西廊内，可索取英文路线单。',
          runs: [
            { text: '从河堤步道 ' },
            { text: 'Riverside Walk', lang: 'en' },
            { text: ' 到达。入口志愿者在西廊内，可索取英文路线单。' },
          ],
        }],
        links: [{ id: 'hours', label: '查看静音场次', target: 'schedule' }] },
      { id: 'support', title: '无障碍说明', column: 'east',
        paragraphs: [
          {
            id: 'access',
            text: '北厅西廊入口无台阶，转弯处留有通行空间；英语读者可参阅 Step-free Entry 说明。',
            runs: [
              { text: '北厅西廊入口无台阶，转弯处留有通行空间；英语读者可参阅 ' },
              { text: 'Step-free Entry', lang: 'en' },
              { text: ' 说明。' },
            ],
          },
          { id: 'access-en', lang: 'en',
            text: 'The west corridor entrance at North Hall is step-free, with enough turning space for wheelchairs.' },
        ],
        links: [
          { id: 'return-link', label: '返回参观导语', target: 'purpose' },
          { id: 'english-return', label: 'Back to Introduction', lang: 'en', target: 'purpose' },
        ] },
    ],
    rules: [
      { before: 'intro', after: 'venues', reason: '参观导语须先于到场路线' },
      { before: 'intro', after: 'sessions', reason: '参观导语须先于场次时段' },
      { before: 'intro', after: 'support', reason: '参观导语须先于无障碍说明' },
    ],
  };
}

const samples = [sample('r1', false), sample('r2', true), bilingualSample()];
export const revisions = samples.map(({ revision }) => revision);
export const revisionTitles = Object.fromEntries(samples.map((entry) => [entry.revision, entry.title]));

// Authored IDs identify semantic objects. DOM IDs are derived consistently in the preview.
export function domId(id) {
  return `reading-${id}`;
}

export function loadDocument(revision) {
  const found = samples.find((entry) => entry.revision === revision);
  if (!found) throw new Error(`未知修订 ${revision}`);
  return structuredClone(found);
}

export function inspectDocument(doc) {
  const errors = [];
  const identifiers = new Set();
  const targets = new Map();
  const links = [];
  function add(id) {
    if (typeof id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(id) || identifiers.has(id)) {
      errors.push(`非法或重复语义 ID：${id}`);
    }
    identifiers.add(id);
  }
  for (const block of doc.blocks) {
    add(block.id);
    for (const paragraph of block.paragraphs) {
      add(paragraph.id);
      targets.set(paragraph.id, { block: block.id, kind: 'paragraph' });
    }
    if (block.table) {
      add(block.table.id);
      targets.set(block.table.id, { block: block.id, kind: 'table' });
      for (const group of block.table.groups) {
        add(group.id);
        for (const row of group.rows) for (const cell of row) add(cell.id);
      }
    }
    for (const link of block.links) {
      add(link.id);
      links.push(link);
    }
  }
  for (const link of links) {
    if (!targets.has(link.target)) errors.push(`${link.id} 引用缺失的正文目标 ${link.target}`);
  }
  return { errors, targets };
}
