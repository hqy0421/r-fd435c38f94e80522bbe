import {
  compareLanguageRevisions,
  evaluateLanguages,
  languageAudit,
  languageName,
  primaryLang,
} from '../catalog/language.js';
import { collectLanguageObservation } from '../navigation/language.js';
import { loadDocument, revisions } from '../catalog/document.js';
import { sourceOrder } from '../navigation/order.js';
import { button, card, choice, columns, el, label, mute, page, row, status, summary, table } from './ui.js';

const kindNames = {
  document: '文档', block: '列块', title: '列块标题', paragraph: '正文', run: '双语片段',
  link: '链接', table: '表格', caption: '表题', cell: '表格格',
};

function locateButton(locate, spot) {
  const targetKind = spot.kind === 'title' ? 'block' : spot.kind;
  const targetId = spot.kind === 'run' ? spot.id : spot.id;
  return button('定位预览', () => locate(targetId, targetKind));
}

export function languagePage(get, locate, reading) {
  const { doc, order } = get();
  const audit = languageAudit(doc, order);
  const state = status();
  const checkResult = el('div');
  const spotFilter = choice([['', '全部位置'], ['declared', '自带语言说明'], ['inherited', '容器继承'], ['link', '链接位置']]);
  const wordFilter = choice([['', '全部字词'], ['en', 'English 词'], ['zh', '中文词']]);
  const compareRevision = choice(revisions.filter((id) => id !== doc.revision).map((id) => [id, `对照修订 ${id}`]));
  const compareResult = el('div');

  function renderCheck() {
    const result = evaluateLanguages(doc, order, { languages: collectLanguageObservation(reading) });
    checkResult.replaceChildren();
    if (!result.errors.length) {
      checkResult.append(card('当前预览语言核对',
        summary([['核对位置', result.counts.spots], ['语言问题', '0'], ['结论', '一致 · 可通过发布校验']]),
        mute('真实 DOM 的每处局部 lang 与语言计划一致；漏设或误设都会在“校验当前读序”时指出位置并阻止发布。')));
      state.textContent = '语言核对通过：每处应使用的语言与实际预览一致。';
      return;
    }
    state.textContent = `发现 ${result.errors.length} 处语言问题，请按位置修正预览后重新校验；发布已被阻止。`;
    checkResult.append(card(`语言问题（${result.errors.length} 处，阻止发布）`,
      table(['代码', '位置', '应为', '实际', '说明'], result.findings.map((finding) => [
        finding.code,
        finding.location ?? '—',
        finding.expected ? `${finding.expected} ${languageName(finding.expected)}` : '—',
        finding.actual ?? '缺失',
        finding.message,
      ]))));
  }

  function renderSpots() {
    const mode = spotFilter.value;
    const rows = audit.spots.filter((spot) => {
      if (mode === 'declared') return spot.markRequired;
      if (mode === 'inherited') return !spot.markRequired;
      if (mode === 'link') return spot.kind === 'link';
      return true;
    }).map((spot) => [
      spot.location,
      kindNames[spot.kind] ?? spot.kind,
      spot.text ? spot.text.slice(0, 42) + (spot.text.length > 42 ? '…' : '') : '—',
      spot.declaredLang ? `${spot.declaredLang} ${languageName(spot.declaredLang)}` : '无（不设局部 lang）',
      spot.containerLang ?? '—',
      `${spot.expectedLang ?? '?'} ${languageName(spot.expectedLang)}`,
      spot.source === 'self' ? '自身声明（移动后仍生效）' : `按${spot.source === 'document' ? '文档' : spot.source === 'block' ? '列块' : '容器'}继承`,
      locateButton(locate, spot),
    ]);
    return table(['位置', '类别', '文字摘要', '自身语言说明', '容器语言', '应使用语言', '依据', '操作'], rows);
  }

  function renderWords() {
    const mode = wordFilter.value;
    const words = audit.words.filter((word) => !mode || primaryLang(word.lang) === mode);
    const rows = words.slice(0, 400).map((word) => [
      word.paragraph,
      word.index + 1,
      word.text,
      `${word.lang} ${languageName(word.lang)}`,
      word.source === 'declared-run' || word.source === 'declared-paragraph' ? '语言说明' : '脚本/容器判定',
    ]);
    const node = table(['正文片段', '词序', '字词', '语言', '来源'], rows);
    if (words.length > 400) node.append(mute(`仅显示前 400 条，共 ${words.length} 条；完整记录已写入发布 JSON 的 languages.words。`));
    return node;
  }

  function renderCompare() {
    const otherId = compareRevision.value;
    if (!otherId) {
      compareResult.replaceChildren(mute('没有可对照的其他修订。'));
      return;
    }
    let other;
    try {
      other = loadDocument(otherId);
    } catch (error) {
      compareResult.replaceChildren(mute(error.message));
      return;
    }
    const report = compareLanguageRevisions(doc, order, other, sourceOrder(other));
    const rows = report.rows.filter((item) => item.status !== '语言一致').map((item) => [
      item.kind === 'focus-path' ? `焦点链接 ${item.id}` : `正文片段 ${item.id}`,
      item.status,
      item.before ? (item.before.linkLang ?? item.before.lang ?? '—') +
        (item.before.landingLang ? ` / 落点 ${item.before.landingLang}` : '') +
        `（位次 ${item.before.position ?? '—'}）` : '—',
      item.after ? (item.after.linkLang ?? item.after.lang ?? '—') +
        (item.after.landingLang ? ` / 落点 ${item.after.landingLang}` : '') +
        `（位次 ${item.after.position ?? '—'}）` : '—',
    ]);
    compareResult.replaceChildren(summary([
      ['前版', `${report.before.revision} · ${report.before.documentLang}`],
      ['对照版', `${report.after.revision} · ${report.after.documentLang}`],
      ['语言/重排差异', report.changes],
    ]), rows.length ? table(['语义对象', '核对结果', `${report.before.revision} 当次`, `${report.after.revision} 当次`], rows)
      : card('跨修订语言核对', mute('按语义 ID 配对后没有语言或位次差异；片段重排不影响键控核对。')));
  }

  const spotsHost = el('div');
  const wordsHost = el('div');
  function refreshLists() {
    spotsHost.replaceChildren(renderSpots());
    wordsHost.replaceChildren(renderWords());
  }
  spotFilter.addEventListener('change', refreshLists);
  wordFilter.addEventListener('change', refreshLists);
  compareRevision.addEventListener('change', renderCompare);
  refreshLists();
  renderCompare();

  const pathCard = card('焦点路径语言（链接语言与落点语言分别记录，落点只以目标正文为准）',
    table(['#', '链接', '链接自身语言', '自身声明', '落点目标', '落点正文语言', '落点依据', '操作'],
      audit.path.map((row) => [
        row.index,
        `${row.label}（${row.id}）`,
        `${row.linkLang ?? '?'} ${languageName(row.linkLang)}`,
        row.linkDeclaredLang ? `lang="${row.linkDeclaredLang}"` : '无（容器继承）',
        row.landing ? `${row.landing.targetId}（${row.landing.kind === 'table' ? '表格' : '正文'}）` : `${row.target}（缺失）`,
        row.landing ? `${row.landing.expectedLang ?? '?'} ${languageName(row.landing.expectedLang)}` : '—',
        row.landing ? (row.landing.source === 'self' ? '目标自身 lang' : `目标容器 ${row.landing.containerLang ?? '?'}`) : '—',
        row.landing ? button('定位落点', () => locate(row.landing.targetId, row.landing.kind))
          : button('定位链接', () => locate(row.id, 'link')),
      ])));

  return page('语言核对',
    row(
      button('按当前预览核对语言', renderCheck),
      label('位置筛选', spotFilter),
      label('字词筛选', wordFilter),
      button('刷新清单', refreshLists),
    ),
    summary([
      ['当前修订', audit.revision],
      ['文档容器语言', `${audit.documentLang ?? '?'} ${languageName(audit.documentLang)}`],
      ['语言位置', audit.counts.spots],
      ['自身声明（局部 lang）', audit.counts.declared],
      ['容器继承位置', audit.counts.inherited],
      ['正文字词记录', audit.counts.words],
      ['English 词', audit.counts.englishWords],
      ['焦点路径跳数', audit.counts.path],
    ]),
    checkResult,
    card('每处应使用的语言（预演渲染与发布证据共用此计划）', spotsHost),
    pathCard,
    card('当次正文字词的语言（发布 JSON 的 languages.words 保存完整记录）', wordsHost),
    card('不同翻译版本的语言与重排核对（按语义 ID 配对）',
      row(label('对照修订', compareRevision), button('核对两个修订', renderCompare)), compareResult),
    state);
}
