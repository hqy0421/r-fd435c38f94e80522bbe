import assert from 'node:assert/strict';
import test from 'node:test';
import { loadDocument } from '../src/catalog/document.js';
import { sourceOrder } from '../src/navigation/order.js';
import { mapTable } from '../src/table/model.js';
import { readPath } from '../src/navigation/focus.js';
import { createWorkspace } from '../src/workspace.js';
import { checkReceipt } from '../src/review/import-receipt.js';
import {
  compareLanguageRevisions,
  evaluateLanguages,
  languageAudit,
  normalizeLang,
  sameLang,
} from '../src/catalog/language.js';

function miniBilingualDoc() {
  return {
    id: 'bilingual-demo',
    revision: 't1',
    title: '双语示例',
    lang: 'zh-CN',
    blocks: [
      { id: 'zh-block', title: '中文块', column: 'west',
        paragraphs: [{ id: 'p1', text: '中文正文里有 English word。' }],
        links: [
          { id: 'declared-en', label: 'English Link', lang: 'en', target: 'p1' },
          { id: 'plain-link', label: '跳到正文', target: 'p1' },
        ] },
      { id: 'en-block', title: 'English block', column: 'east', lang: 'en',
        paragraphs: [{ id: 'p2', lang: 'en', text: 'English body target.' }],
        links: [{ id: 'to-en', label: 'To English Body', target: 'p2' }] },
    ],
    rules: [],
  };
}

// 按受控模型构造与真实浏览器观察同形的预览观察（语言部分取自正确渲染的计划）。
function buildObservation(doc, order) {
  const audit = languageAudit(doc, order);
  const paragraphs = order.flatMap((id) => {
    const block = doc.blocks.find((entry) => entry.id === id);
    return block.paragraphs.map((paragraph) => ({ block: id, id: paragraph.id, text: paragraph.text }));
  });
  const path = readPath(doc, order).map((link) => ({ id: link.id, target: link.target, present: true }));
  const tables = [];
  for (const block of doc.blocks) {
    if (!block.table) continue;
    const result = mapTable(block.table);
    tables.push({
      id: block.table.id,
      block: block.id,
      cells: Array.from(result.cells.values()).map((cell) => ({
        id: cell.id, group: cell.group, text: cell.text,
        rowSpan: cell.rowSpan, colSpan: cell.colSpan, scope: cell.scope ?? '',
        headers: result.mappings.get(cell.id)?.headers ?? [],
      })),
    });
  }
  const spots = audit.spots.map((spot) => ({
    key: spot.key, kind: spot.kind, id: spot.id, block: spot.block,
    ownLang: spot.declaredLang, rawLang: spot.declaredLang,
    effectiveLang: spot.expectedLang, text: spot.text,
  }));
  const marks = audit.spots.filter((spot) => spot.markRequired).map((spot) => ({
    key: spot.key, ownLang: spot.declaredLang, rawLang: spot.declaredLang,
    effectiveLang: spot.expectedLang,
  }));
  return { blocks: [...order], paragraphs, path, tables, languages: { spots, marks } };
}

test('语言标记规范化与同语言判定', () => {
  assert.equal(normalizeLang('zh-cn'), 'zh-CN');
  assert.equal(normalizeLang('EN_us'), 'en-US');
  assert.equal(normalizeLang('en'), 'en');
  assert.equal(normalizeLang(''), null);
  assert.equal(normalizeLang('not a tag'), null);
  assert.equal(sameLang('en', 'en-US'), true);
  assert.equal(sameLang('zh-CN', 'zh'), true);
  assert.equal(sameLang('en', 'zh-CN'), false);
});

test('自带语言说明的英文链接进入中文块后仍按英文，无声明链接按容器中文读', () => {
  const doc = miniBilingualDoc();
  const plan = languageAudit(doc, sourceOrder(doc));
  const declared = plan.spots.find((spot) => spot.key === 'link:declared-en');
  assert.equal(declared.declaredLang, 'en');
  assert.equal(declared.expectedLang, 'en');
  assert.equal(declared.markRequired, true);
  assert.equal(declared.containerLang, 'zh-CN');

  const plain = plan.spots.find((spot) => spot.key === 'link:plain-link');
  assert.equal(plain.declaredLang, null);
  assert.equal(plain.expectedLang, 'zh-CN');
  assert.equal(plain.markRequired, false);

  // 块级容器声明英文时，未声明链接继承块语言。
  const toEn = plan.path.find((row) => row.id === 'to-en');
  assert.equal(toEn.linkLang, 'en');
  assert.equal(toEn.linkDeclaredLang, null);
});

test('焦点落点语言只以目标正文的语言为准，不从来路链接推导', () => {
  const doc = miniBilingualDoc();
  const plan = languageAudit(doc, sourceOrder(doc));
  // 英文链接 declared-en 指向中文段落 p1：链接是英文，落点仍是中文。
  const enToZh = plan.path.find((row) => row.id === 'declared-en');
  assert.equal(enToZh.linkLang, 'en');
  assert.equal(enToZh.landing.targetId, 'p1');
  assert.equal(enToZh.landing.expectedLang, 'zh-CN');
  assert.equal(enToZh.landing.declaredLang, null);
  // 中文容器里的无声明链接 plain-link 同样落到中文 p1。
  const plainToZh = plan.path.find((row) => row.id === 'plain-link');
  assert.equal(plainToZh.linkLang, 'zh-CN');
  assert.equal(plainToZh.landing.expectedLang, 'zh-CN');
  // 指向自带 en 标记的英文段落时，落点为英文。
  const toEn = plan.path.find((row) => row.id === 'to-en');
  assert.equal(toEn.landing.expectedLang, 'en');
  assert.equal(toEn.landing.declaredLang, 'en');
});

test('重排片段只改变位次，语言键与当次记录保持稳定', () => {
  const doc = miniBilingualDoc();
  const reordered = ['en-block', 'zh-block'];
  const plan = languageAudit(doc, reordered);
  assert.deepEqual(plan.order, reordered);
  assert.equal(plan.path[0].id, 'to-en');
  assert.equal(plan.path[1].id, 'declared-en');
  assert.equal(plan.path[2].id, 'plain-link');
  assert.ok(plan.spots.some((spot) => spot.key === 'link:declared-en' && spot.expectedLang === 'en'));
  const words = plan.words;
  assert.ok(words.some((word) => word.text === 'English' && word.lang === 'en'));
  assert.ok(words.every((word) => word.key.startsWith(word.paragraph + '#')));
});

test('正确预览观察通过语言核对；漏设、误设、错生效语言与多余标注都指出位置', () => {
  const doc = miniBilingualDoc();
  const order = sourceOrder(doc);
  const good = buildObservation(doc, order);
  assert.deepEqual(evaluateLanguages(doc, order, good).errors, []);

  // 漏设：自带 en 的链接在真实预览中没有 lang。
  const missing = buildObservation(doc, order);
  const target = missing.languages.spots.find((spot) => spot.key === 'link:declared-en');
  target.ownLang = null; target.rawLang = null; target.effectiveLang = 'zh-CN';
  const missingResult = evaluateLanguages(doc, order, missing);
  assert.ok(missingResult.errors.some((message) => message.includes('declared-en') && message.includes('缺少局部语言')));
  assert.equal(missingResult.findings.some((finding) => finding.code === 'lang-missing' && finding.key === 'link:declared-en'), true);

  // 误设：英文链接被改成 zh-CN。
  const wrong = buildObservation(doc, order);
  const wrongSpot = wrong.languages.spots.find((spot) => spot.key === 'link:declared-en');
  wrongSpot.ownLang = 'zh-CN'; wrongSpot.rawLang = 'zh-CN'; wrongSpot.effectiveLang = 'zh-CN';
  const wrongResult = evaluateLanguages(doc, order, wrong);
  assert.ok(wrongResult.errors.some((message) => message.includes('declared-en') && message.includes('局部语言错误')));
  assert.ok(wrongResult.findings.some((finding) => finding.code === 'lang-wrong' && finding.key === 'link:declared-en'));

  // 给无声明的中文链接私自加 en：误设局部语言。
  const unexpected = buildObservation(doc, order);
  const plain = unexpected.languages.spots.find((spot) => spot.key === 'link:plain-link');
  plain.ownLang = 'en'; plain.rawLang = 'en'; plain.effectiveLang = 'en';
  const unexpectedResult = evaluateLanguages(doc, order, unexpected);
  assert.ok(unexpectedResult.errors.some((message) => message.includes('plain-link') && message.includes('误设局部语言')));

  // 落点元素语言与目标正文计划不符。
  const landing = buildObservation(doc, order);
  const p1 = landing.languages.spots.find((spot) => spot.key === 'paragraph:p1');
  p1.effectiveLang = 'en';
  const landingResult = evaluateLanguages(doc, order, landing);
  assert.ok(landingResult.errors.some((message) =>
    message.includes('declared-en') && message.includes('落点') && message.includes('p1')));

  // 计划外的 lang 标注。
  const rogue = buildObservation(doc, order);
  rogue.languages.marks.push({ key: 'rogue-span', rawLang: 'fr', ownLang: 'fr', effectiveLang: 'fr' });
  const rogueResult = evaluateLanguages(doc, order, rogue);
  assert.ok(rogueResult.errors.some((message) => message.includes('rogue-span') && message.includes('多余局部语言')));
});

test('r3 双语修订覆盖英文词、英文链接与中文正文，且模型自检无错误', () => {
  const doc = loadDocument('r3');
  const order = sourceOrder(doc);
  const audit = languageAudit(doc, order);
  assert.deepEqual(audit.modelErrors, []);
  assert.equal(audit.documentLang, 'zh-CN');
  const guide = audit.path.find((row) => row.id === 'english-guide');
  assert.equal(guide.linkDeclaredLang, 'en');
  assert.equal(guide.linkLang, 'en');
  assert.equal(guide.landing.expectedLang, 'zh-CN');
  assert.equal(guide.landing.targetId, 'access');
  const mapLink = audit.path.find((row) => row.id === 'map-link');
  assert.equal(mapLink.linkDeclaredLang, null);
  assert.equal(mapLink.linkLang, 'zh-CN');
  assert.ok(audit.words.some((word) => word.text === 'Riverbank' && word.lang === 'en' &&
    word.source === 'declared-run'));
  assert.ok(audit.words.some((word) => word.text === 'silent' && word.lang === 'en'));
  assert.ok(audit.spots.some((spot) => spot.key === 'paragraph:access-en' && spot.expectedLang === 'en'));
  // r3 块顺序相对 r1 重排：sessions 在 venues 之前。
  assert.deepEqual(order, ['intro', 'sessions', 'venues', 'support']);
});

test('工作区校验把语言问题纳入发布闸门，发布证据保存当次语言记录', () => {
  const work = createWorkspace('r3', () => '2026-12-05T00:00:00Z');
  const doc = loadDocument('r3');
  const order = sourceOrder(doc);
  const observation = buildObservation(doc, order);
  assert.deepEqual(work.verify(observation), []);
  const release = work.publish(observation);
  assert.equal(release.id, 'RO-1');
  assert.equal(release.revision, 'r3');
  assert.equal(release.languages.schema, 'readorder-language/1');
  assert.ok(release.languages.path.some((row) => row.id === 'english-guide' &&
    row.linkLang === 'en' && row.landing.expectedLang === 'zh-CN'));
  assert.ok(Array.isArray(release.languages.words) && release.languages.words.length > 10);

  // 预览漏设英文链接局部语言：校验指出位置并阻止发布。
  const tampered = buildObservation(doc, order);
  const guide = tampered.languages.spots.find((spot) => spot.key === 'link:english-guide');
  guide.ownLang = null; guide.rawLang = null;
  const errors = work.verify(tampered);
  assert.ok(errors.some((message) => message.includes('english-guide') && message.includes('缺少局部语言')),
    errors.join('\n'));
  assert.throws(() => work.publish(tampered), /显式校验|预览已变化/);

  // 旧版无 languages 观察的完整夹具不产生语言误报，r1 流程保持兼容。
  const r1 = loadDocument('r1');
  const legacy = buildObservation(r1, sourceOrder(r1));
  delete legacy.languages;
  const legacyWork = createWorkspace('r1', () => '2026-12-05T00:00:00Z');
  assert.deepEqual(legacyWork.verify(legacy), []);
});

test('发布文件阅读器认领语言审计，并支持跨翻译版本按语义 ID 核对重排', () => {
  const work = createWorkspace('r3', () => '2026-12-05T00:00:00Z');
  const doc = loadDocument('r3');
  const observation = buildObservation(doc, sourceOrder(doc));
  work.verify(observation);
  const release = work.publish(observation);
  const receipt = checkReceipt(JSON.stringify(release));
  assert.equal(receipt.languages?.schema, 'readorder-language/1');
  assert.equal(receipt.languages.path.length, release.languages.path.length);
  assert.equal(checkReceipt(JSON.stringify({ ...release, languages: undefined })).languages, null);

  const r1 = loadDocument('r1');
  const report = compareLanguageRevisions(r1, sourceOrder(r1), doc, sourceOrder(doc));
  const newEnglishLink = report.rows.find((row) => row.id === 'english-guide');
  assert.equal(newEnglishLink.status, '仅后版出现');
  const reordered = report.rows.find((row) => row.id === 'access-link');
  assert.equal(reordered.status, '路径重排');
  assert.equal(reordered.before.position, 3);
  assert.equal(reordered.after.position, 4);
});
