// 双语公告的语言计划与预览校验核心（纯逻辑，Node 与浏览器共用）。
//
// 规则（来自 ReadOrder 双语公告校订要求）：
// 1. 节点自身带语言说明（lang 字段）时，以自身说明为准；片段被移动/重排进别的
//    语言容器后仍然使用该语言（自身声明随语义节点走，不随容器改写）。
// 2. 自身没有声明的链接/片段，按当前所在容器的语言读取（最近的块 lang，否则文档 lang）。
// 3. 焦点落点的语言只由目标正文自身及其容器链决定，绝不从来路链接的语言推导。
// 4. 预览实际 DOM 的局部 lang 标注漏设、误设或与计划不一致时，校验给出稳定位置并阻止发布。
// 5. 发布证据保存当次的字词语言与焦点路径语言，全部按语义 ID 键控，
//    因此不同翻译版本重排片段后仍可核对当次记录。

import { mapTable } from '../table/model.js';

export const LANGUAGE_SCHEMA = 'readorder-language/1';

const LANG_TAG = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const SCRIPT_PATTERNS = [
  ['Han', /\p{Script=Han}/u],
  ['Latin', /\p{Script=Latin}/u],
  ['Hiragana', /\p{Script=Hiragana}/u],
  ['Katakana', /\p{Script=Katakana}/u],
  ['Hangul', /\p{Script=Hangul}/u],
  ['Cyrillic', /\p{Script=Cyrillic}/u],
  ['Arabic', /\p{Script=Arabic}/u],
];

const LANGUAGE_NAMES = {
  zh: '中文', 'zh-CN': '中文（简体）', 'zh-Hans': '中文（简体）', 'zh-TW': '中文（繁体）',
  'zh-Hant': '中文（繁体）', en: 'English', 'en-US': 'English（美国）', 'en-GB': 'English（英国）',
  ja: '日本語', ko: '한국어', fr: 'Français', de: 'Deutsch',
};

/** 规范化 BCP47 风格语言标记；无法识别返回 null。 */
export function normalizeLang(tag) {
  if (typeof tag !== 'string') return null;
  const raw = tag.trim();
  if (!raw) return null;
  const parts = raw.split(/[-_]/).filter(Boolean);
  if (!parts.length || !/^[A-Za-z]{2,3}$/.test(parts[0])) return null;
  const out = [parts[0].toLowerCase()];
  for (const part of parts.slice(1)) {
    if (/^[A-Za-z]{2}$/.test(part)) out.push(part.toUpperCase());
    else if (/^[A-Za-z]{4}$/.test(part)) out.push(part[0].toUpperCase() + part.slice(1).toLowerCase());
    else if (/^[A-Za-z0-9]{2,8}$/.test(part)) out.push(part);
    else return null;
  }
  const normalized = out.join('-');
  if (!LANG_TAG.test(normalized)) return null;
  return normalized;
}

export const canonicalLanguageTag = normalizeLang;
export const normalizeLanguageTag = normalizeLang;

/** 主语言子标签（zh-CN -> zh，en-US -> en）。 */
export function primaryLang(tag) {
  const normalized = normalizeLang(tag);
  return normalized ? normalized.split('-')[0] : null;
}

export const languagePrimarySubtag = primaryLang;

/** 两种标记是否属于同一语言（按主标签比较，en 与 en-US 视为同语言）。 */
export function sameLang(left, right) {
  const a = primaryLang(left);
  const b = primaryLang(right);
  return Boolean(a && b && a === b);
}

export const sameLanguage = sameLang;
export const languageMatches = sameLang;

/** 面向校订台的语言显示名。 */
export function languageName(tag) {
  const normalized = normalizeLang(tag);
  if (!normalized) return '未声明';
  if (LANGUAGE_NAMES[normalized]) return LANGUAGE_NAMES[normalized];
  if (LANGUAGE_NAMES[primaryLang(normalized)]) return LANGUAGE_NAMES[primaryLang(normalized)];
  return normalized;
}

export const languageDisplayName = languageName;
export const langLabel = languageName;

/** 返回文本中出现的第一个文字体系（用于字词语言的脚本推断）。 */
export function scriptOf(text) {
  if (typeof text !== 'string' || !text) return 'Other';
  for (const [name, pattern] of SCRIPT_PATTERNS) if (pattern.test(text)) return name;
  return 'Other';
}

export const classifyScript = scriptOf;

/** 把混合文本按文字体系切成连续片段（保留标点与空白附着）。 */
export function splitScriptRuns(text) {
  const value = String(text ?? '');
  const runs = [];
  let current = '';
  let currentScript = null;
  const flush = () => {
    if (current) runs.push({ text: current, script: currentScript });
    current = '';
  };
  for (const char of Array.from(value)) {
    const script = scriptOf(char) === 'Other' ? null : scriptOf(char);
    if (script && currentScript && script !== currentScript) flush();
    if (script) currentScript = script;
    current += char;
  }
  flush();
  return runs;
}

/**
 * 脚本推断的字词语言：汉字按容器语言（通常 zh-CN），拉丁词按受控语料判为 en。
 * 仅用于“正文字词语言”清单的提示性记录；元素继承规则不使用推断结果。
 */
export function inferWordLang(script, containerTag) {
  const container = normalizeLang(containerTag);
  if (script === 'Han') return container && primaryLang(container) === 'zh' ? container : (container ?? 'zh-CN');
  if (script === 'Latin') return 'en';
  if (script === 'Hiragana' || script === 'Katakana') return 'ja';
  if (script === 'Hangul') return 'ko';
  if (script === 'Cyrillic') return 'ru';
  return container ?? null;
}

function graphemeLength(value) {
  return Array.from(String(value ?? '')).length;
}

/**
 * 单个正文段落的字词语言清单。
 * 段落可带自身 lang 与 runs（显式双语片段）；没有 runs 时按整段分词并按文字体系推断。
 * 每条记录按当次文本顺序编号，键含段落语义 ID，跨重排稳定。
 */
export function wordLanguageRows(paragraph, containerTag) {
  const rows = [];
  const container = normalizeLang(paragraph?.lang) ?? normalizeLang(containerTag);
  const pushTokens = (text, declaredTag, source, offsetGraphemes, runIndex) => {
    const declared = normalizeLang(declaredTag);
    const locale = declared ?? container ?? 'en';
    let tokens;
    try {
      tokens = [...new Intl.Segmenter(locale, { granularity: 'word' }).segment(text)]
        .filter((segment) => segment.isWordLike);
    } catch {
      tokens = [...text.matchAll(/[\p{L}\p{N}]+/gu)].map((match) => ({
        segment: match[0], index: match.index ?? 0, isWordLike: true,
      }));
    }
    let cursor = 0;
    for (const token of tokens) {
      const tokenText = token.segment;
      const leading = token.index - cursor;
      const start = offsetGraphemes + graphemeLength(text.slice(0, token.index));
      const end = start + graphemeLength(tokenText);
      cursor = token.index + tokenText.length;
      const script = scriptOf(tokenText);
      const lang = declared ?? inferWordLang(script, container);
      rows.push({
        key: `${paragraph.id}#${rows.length}`,
        paragraph: paragraph.id,
        run: runIndex ?? null,
        index: rows.length,
        text: tokenText,
        lang,
        langName: languageName(lang),
        source: declared ? source : (source === 'run' ? 'script-in-run' : 'script'),
        script,
        start,
        end,
        _leading: leading,
      });
    }
  };
  if (Array.isArray(paragraph?.runs) && paragraph.runs.length) {
    let offset = 0;
    paragraph.runs.forEach((run, runIndex) => {
      const runText = typeof run?.text === 'string' ? run.text : '';
      if (runText) {
        pushTokens(runText, run?.lang ?? paragraph.lang ?? null, run?.lang ? 'declared-run' : 'container-run',
          offset, runIndex);
        offset += graphemeLength(runText);
      }
    });
  } else if (typeof paragraph?.text === 'string') {
    pushTokens(paragraph.text, paragraph?.lang ?? null, paragraph?.lang ? 'declared-paragraph' : 'paragraph', 0, null);
  }
  for (const row of rows) delete row._leading;
  return rows;
}

/** 按读序枚举全部正文字词的语言（键以段落 ID 开头，重排不改变键）。 */
export function bodyWordLanguages(doc, order) {
  const rows = [];
  for (const id of order ?? doc.blocks.map((block) => block.id)) {
    const block = doc.blocks.find((entry) => entry.id === id);
    if (!block) continue;
    for (const paragraph of block.paragraphs ?? []) {
      for (const row of wordLanguageRows(paragraph, block.lang ?? doc.lang)) {
        rows.push({ ...row, block: block.id });
      }
    }
  }
  return rows;
}

export const languageWords = bodyWordLanguages;

/** 解析单个节点的生效语言：自身声明优先，否则使用传入的容器语言。 */
export function resolveNodeLanguage(node, containerTag) {
  const own = normalizeLang(node?.lang);
  if (own) return { lang: own, declared: true, source: 'self' };
  const container = normalizeLang(containerTag);
  return { lang: container, declared: false, source: container ? 'container' : 'none' };
}

export const resolveLanguage = resolveNodeLanguage;
export const languageOfNode = resolveNodeLanguage;

function truncate(text, cap = 120) {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim();
  return value.length > cap ? value.slice(0, cap - 1) + '…' : value;
}

function makeSpot(init) {
  const declaredLang = normalizeLang(init.declaredLang);
  const containerLang = normalizeLang(init.containerLang);
  const expectedLang = declaredLang ?? containerLang;
  return {
    key: init.key,
    kind: init.kind,
    id: init.id ?? null,
    block: init.block ?? null,
    location: init.location ?? init.key,
    text: truncate(init.text),
    declaredLang,
    containerLang,
    expectedLang,
    langName: languageName(expectedLang),
    markRequired: Boolean(declaredLang),
    source: declaredLang ? 'self' : (init.inheritSource ?? 'container'),
  };
}

/** 找到链接落点对应的正文目标（段落或表格），返回目标节点与其所属块。 */
export function findLanguageTarget(doc, targetId) {
  for (const block of doc.blocks ?? []) {
    const paragraph = (block.paragraphs ?? []).find((item) => item.id === targetId);
    if (paragraph) return { kind: 'paragraph', id: paragraph.id, node: paragraph, block };
    if (block.table?.id === targetId) return { kind: 'table', id: block.table.id, node: block.table, block };
  }
  return null;
}

/**
 * 焦点路径的语言索引：每一跳同时记录“链接自身语言”和“落点正文语言”。
 * 落点语言只读取目标节点自己的 lang 与目标所在块/文档容器，与链接无关。
 */
export function focusLanguagePath(doc, order) {
  const blocks = new Map((doc.blocks ?? []).map((block) => [block.id, block]));
  const sequence = order ?? doc.blocks.map((block) => block.id);
  const path = [];
  for (const blockId of sequence) {
    const block = blocks.get(blockId);
    if (!block) continue;
    const blockContainer = block.lang ?? doc.lang;
    for (const link of block.links ?? []) {
      const linkResolution = resolveNodeLanguage(link, blockContainer);
      const target = findLanguageTarget(doc, link.target);
      let landing = null;
      if (target) {
        const targetContainer = target.block.lang ?? doc.lang;
        const resolution = resolveNodeLanguage(target.node, targetContainer);
        landing = {
          targetId: target.id,
          kind: target.kind,
          key: target.kind === 'table' ? `table:${target.id}` : `paragraph:${target.id}`,
          text: truncate(target.node.text ?? target.node.caption ?? ''),
          declaredLang: resolution.declared ? resolution.lang : null,
          containerLang: normalizeLang(targetContainer),
          expectedLang: resolution.lang,
          langName: languageName(resolution.lang),
          source: resolution.source,
          block: target.block.id,
        };
      }
      path.push({
        index: path.length + 1,
        id: link.id,
        block: blockId,
        label: link.label ?? '',
        target: link.target,
        targetBlock: target?.block.id ?? null,
        targetKind: target?.kind ?? 'missing',
        linkKey: `link:${link.id}`,
        linkLang: linkResolution.lang,
        linkLangName: languageName(linkResolution.lang),
        linkDeclaredLang: normalizeLang(link.lang),
        linkSource: linkResolution.source,
        landing,
      });
    }
  }
  return path;
}

export const languagePath = focusLanguagePath;
export const pathLanguageIndex = focusLanguagePath;

/**
 * 生成当前读序下“每处应使用的语言”的完整计划。
 * 返回 spots（元素位置）、words（字词语言）、path（焦点路径语言）与 modelErrors。
 */
export function buildLanguagePlan(doc, order) {
  const modelErrors = [];
  const docLang = normalizeLang(doc?.lang);
  if (!docLang) modelErrors.push(`文档 ${doc?.id ?? '?'} 缺少有效的 lang 语言标记。`);
  const spots = [];
  const add = (init) => spots.push(makeSpot(init));

  add({
    key: 'document', kind: 'document', id: doc?.id ?? null, block: null,
    location: `文档根 ${doc?.title ?? doc?.id ?? ''}`, text: doc?.title ?? '',
    declaredLang: doc?.lang ?? null, containerLang: null, inheritSource: 'document',
  });

  const sequence = order ?? (doc.blocks ?? []).map((block) => block.id);
  for (const blockId of sequence) {
    const block = (doc.blocks ?? []).find((entry) => entry.id === blockId);
    if (!block) {
      modelErrors.push(`读序中的列块 ${blockId} 不在受控文档中。`);
      continue;
    }
    const blockLang = normalizeLang(block.lang);
    if (block.lang && !blockLang) modelErrors.push(`列块 ${block.id} 的 lang 标记无法解析：${block.lang}`);
    const blockContainer = blockLang ?? docLang;

    add({
      key: `block:${block.id}`, kind: 'block', id: block.id, block: block.id,
      location: `列块 ${block.title ?? block.id}（${block.id}）`, text: block.title,
      declaredLang: block.lang ?? null, containerLang: docLang, inheritSource: 'document',
    });
    add({
      key: `title:${block.id}`, kind: 'title', id: block.id, block: block.id,
      location: `${block.id} / 列块标题`, text: block.title,
      declaredLang: null, containerLang: blockContainer, inheritSource: blockLang ? 'block' : 'document',
    });

    for (const paragraph of block.paragraphs ?? []) {
      const paragraphLang = normalizeLang(paragraph.lang);
      if (paragraph.lang && !paragraphLang) {
        modelErrors.push(`正文片段 ${paragraph.id} 的 lang 标记无法解析：${paragraph.lang}`);
      }
      const paragraphContainer = paragraphLang ?? blockContainer;
      add({
        key: `paragraph:${paragraph.id}`, kind: 'paragraph', id: paragraph.id, block: block.id,
        location: `${block.id} / 正文 ${paragraph.id}`, text: paragraph.text,
        declaredLang: paragraph.lang ?? null, containerLang: blockContainer,
        inheritSource: paragraphLang ? 'self' : (blockLang ? 'block' : 'document'),
      });
      (paragraph.runs ?? []).forEach((run, runIndex) => {
        const runLang = normalizeLang(run?.lang);
        if (run?.lang && !runLang) {
          modelErrors.push(`正文片段 ${paragraph.id} 的第 ${runIndex + 1} 个语言片段 lang 无法解析：${run.lang}`);
        }
        add({
          key: `run:${paragraph.id}:${runIndex}`, kind: 'run', id: paragraph.id, block: block.id,
          location: `${paragraph.id} / 语言片段 ${runIndex + 1}`, text: run?.text ?? '',
          declaredLang: run?.lang ?? null, containerLang: paragraphContainer,
          inheritSource: paragraphLang ? 'paragraph' : (blockLang ? 'block' : 'document'),
        });
      });
    }

    if (block.table) {
      const table = block.table;
      const tableLang = normalizeLang(table.lang);
      if (table.lang && !tableLang) modelErrors.push(`表格 ${table.id} 的 lang 标记无法解析：${table.lang}`);
      const tableContainer = tableLang ?? blockContainer;
      add({
        key: `table:${table.id}`, kind: 'table', id: table.id, block: block.id,
        location: `${block.id} / 表格 ${table.caption ?? table.id}`, text: table.caption,
        declaredLang: table.lang ?? null, containerLang: blockContainer,
        inheritSource: tableLang ? 'self' : (blockLang ? 'block' : 'document'),
      });
      add({
        key: `caption:${table.id}`, kind: 'caption', id: table.id, block: block.id,
        location: `${table.id} / 表题`, text: table.caption,
        declaredLang: null, containerLang: tableContainer,
        inheritSource: tableLang ? 'table' : (blockLang ? 'block' : 'document'),
      });
      try {
        const mapped = mapTable(table);
        modelErrors.push(...mapped.errors);
        for (const cell of mapped.cells.values()) {
          const cellLang = normalizeLang(cell.lang);
          if (cell.lang && !cellLang) modelErrors.push(`表格格 ${cell.id} 的 lang 标记无法解析：${cell.lang}`);
          add({
            key: `cell:${cell.id}`, kind: 'cell', id: cell.id, block: block.id,
            location: `${table.id} / 数据格 ${cell.id}`, text: cell.text,
            declaredLang: cell.lang ?? null, containerLang: tableContainer,
            inheritSource: cellLang ? 'self' : (tableLang ? 'table' : (blockLang ? 'block' : 'document')),
          });
        }
      } catch (error) {
        modelErrors.push(`表格 ${table.id} 语言计划生成失败：${error.message}`);
      }
    }

    for (const link of block.links ?? []) {
      const linkLang = normalizeLang(link.lang);
      if (link.lang && !linkLang) modelErrors.push(`链接 ${link.id} 的 lang 标记无法解析：${link.lang}`);
      add({
        key: `link:${link.id}`, kind: 'link', id: link.id, block: block.id,
        location: `${block.id} / 链接 ${link.id}`, text: link.label,
        declaredLang: link.lang ?? null, containerLang: blockContainer,
        inheritSource: blockLang ? 'block' : 'document',
      });
    }
  }

  const words = bodyWordLanguages(doc, sequence);
  const path = focusLanguagePath(doc, sequence);
  const counts = {
    spots: spots.length,
    declared: spots.filter((spot) => spot.markRequired).length,
    inherited: spots.filter((spot) => !spot.markRequired).length,
    words: words.length,
    path: path.length,
    englishWords: words.filter((word) => primaryLang(word.lang) === 'en').length,
    chineseWords: words.filter((word) => primaryLang(word.lang) === 'zh').length,
  };
  return { schema: LANGUAGE_SCHEMA, docId: doc?.id ?? null, revision: doc?.revision ?? null,
    documentLang: docLang, spots, words, path, modelErrors, counts };
}

export const languagePlan = buildLanguagePlan;
export const planLanguage = buildLanguagePlan;
export const collectLanguageSpots = buildLanguagePlan;

/** 发布证据中保存的当次语言核对记录（纯数据、确定性、按语义 ID 键控）。 */
export function languageAudit(doc, order) {
  const plan = buildLanguagePlan(doc, order);
  return {
    schema: LANGUAGE_SCHEMA,
    document: doc?.id ?? null,
    revision: doc?.revision ?? null,
    title: doc?.title ?? '',
    documentLang: plan.documentLang,
    order: [...(order ?? (doc.blocks ?? []).map((block) => block.id))],
    modelErrors: plan.modelErrors,
    counts: plan.counts,
    spots: plan.spots.map((spot) => ({
      key: spot.key, kind: spot.kind, id: spot.id, block: spot.block, location: spot.location,
      text: spot.text, declaredLang: spot.declaredLang, containerLang: spot.containerLang,
      expectedLang: spot.expectedLang, source: spot.source, markRequired: spot.markRequired,
    })),
    words: plan.words.map((word) => ({
      key: word.key, block: word.block, paragraph: word.paragraph, run: word.run, index: word.index,
      text: word.text, lang: word.lang, source: word.source, start: word.start, end: word.end,
    })),
    path: plan.path.map((row) => ({
      index: row.index, id: row.id, block: row.block, label: row.label, target: row.target,
      targetBlock: row.targetBlock, targetKind: row.targetKind,
      linkLang: row.linkLang, linkDeclaredLang: row.linkDeclaredLang, linkSource: row.linkSource,
      landing: row.landing ? {
        key: row.landing.key,
        targetId: row.landing.targetId, kind: row.landing.kind, block: row.landing.block,
        expectedLang: row.landing.expectedLang, declaredLang: row.landing.declaredLang,
        containerLang: row.landing.containerLang, source: row.landing.source, text: row.landing.text,
      } : null,
    })),
  };
}

export const languageReport = languageAudit;
export const buildLanguageAudit = languageAudit;
export const collectLanguageAudit = languageAudit;

/**
 * 把浏览器采集的语言观察归一化为按 key 索引的记录。
 * 接受 collectLanguageObservation 的 {spots,marks}，也接受数组或 {elements} 等形态，
 * 便于 Node 测试直接构造预览观察。语义 spots/elements 比 marks 更权威
 * （真实 DOM 中二者来自同一批元素，测试夹具可能只改其中一侧）。
 */
export function normalizeLanguageObservation(observed) {
  if (observed == null) return null;
  const payload = observed.languages ?? observed.languageObservation ?? observed.langObservation ?? observed;
  const groups = [];
  if (Array.isArray(payload)) groups.push({ records: payload, authoritative: true });
  else if (payload && typeof payload === 'object') {
    if (Array.isArray(payload.spots)) groups.push({ records: payload.spots, authoritative: true });
    if (Array.isArray(payload.elements)) groups.push({ records: payload.elements, authoritative: true });
    if (Array.isArray(payload.marks)) groups.push({ records: payload.marks, authoritative: false });
  }
  if (!groups.length || groups.every((group) => !group.records.length)) return null;
  const byKey = new Map();
  const marks = [];
  const remember = (record, authoritative) => {
    if (!record || typeof record !== 'object') return;
    const key = record.key ?? (record.kind && record.id ? `${record.kind}:${record.id}` : null);
    const ownRaw = record.ownLang ?? record.lang ?? null;
    const ownLang = ownRaw ? normalizeLang(ownRaw) : null;
    const effectiveRaw = record.effectiveLang ?? ownRaw ?? null;
    const effectiveLang = effectiveRaw ? normalizeLang(effectiveRaw) : null;
    const normalized = { key, tag: record.tag ?? null, id: record.id ?? null, block: record.block ?? null,
      ownLang, rawLang: ownRaw ?? null, effectiveLang, text: record.text ?? '' };
    if (key) {
      const existing = byKey.get(key);
      if (!existing) byKey.set(key, normalized);
      else if (authoritative) {
        // 权威记录补全/覆盖：优先采用非空的自身标注与生效语言。
        byKey.set(key, {
          ...existing,
          ...normalized,
          ownLang: normalized.ownLang ?? existing.ownLang,
          rawLang: normalized.rawLang ?? existing.rawLang,
          effectiveLang: normalized.effectiveLang ?? existing.effectiveLang,
        });
      }
    }
    if (ownRaw) marks.push(normalized);
  };
  for (const group of groups) for (const record of group.records) remember(record, group.authoritative);
  return { byKey, marks };
}

/**
 * 对照语言计划与实际预览观察，产出结构化问题与中文错误串。
 * observed 为空（例如旧版 Node 观察夹具）时只做模型层校验，不猜测 DOM。
 */
export function evaluateLanguages(doc, order, observed) {
  const audit = languageAudit(doc, order);
  const errors = [...audit.modelErrors];
  const findings = audit.modelErrors.map((message) => ({
    code: 'lang-invalid', key: null, location: null, expected: null, actual: null, message,
  }));
  const observation = normalizeLanguageObservation(observed);

  if (observation) {
    const planByKey = new Map(audit.spots.map((spot) => [spot.key, spot]));
    for (const spot of audit.spots) {
      const actual = observation.byKey.get(spot.key);
      if (!actual) {
        // 采集到了语言观察却缺少该语义位置：预览结构可能漏渲染。
        const message = `语言位置缺失：${spot.location}（${spot.key}）在实际预览中找不到对应元素，无法核对局部语言。`;
        errors.push(message);
        findings.push({ code: 'lang-spot-missing', key: spot.key, location: spot.location,
          expected: spot.expectedLang, actual: null, message });
        continue;
      }
      if (spot.markRequired) {
        if (!actual.ownLang) {
          const message = `缺少局部语言：${spot.location}（${spot.key}）自身带语言说明，应标注 lang="${spot.declaredLang}"，实际预览漏设。`;
          errors.push(message);
          findings.push({ code: 'lang-missing', key: spot.key, location: spot.location,
            expected: spot.declaredLang, actual: null, message });
        } else if (!sameLang(actual.ownLang, spot.declaredLang)) {
          const message = `局部语言错误：${spot.location}（${spot.key}）应使用 ${spot.declaredLang}（${languageName(spot.declaredLang)}），预览误设 lang="${actual.rawLang}"。`;
          errors.push(message);
          findings.push({ code: 'lang-wrong', key: spot.key, location: spot.location,
            expected: spot.declaredLang, actual: actual.rawLang, message });
        }
      } else if (actual.ownLang) {
        const message = `误设局部语言：${spot.location}（${spot.key}）没有自身语言说明，应按容器语言 ${spot.expectedLang ?? '?'}（${languageName(spot.expectedLang)}）读取，预览却设置 lang="${actual.rawLang}"。`;
        errors.push(message);
        findings.push({ code: 'lang-unexpected', key: spot.key, location: spot.location,
          expected: spot.expectedLang, actual: actual.rawLang, message });
      }
      if (actual.effectiveLang && spot.expectedLang && !sameLang(actual.effectiveLang, spot.expectedLang)) {
        const message = `生效语言不符：${spot.location}（${spot.key}）应按 ${spot.expectedLang}（${languageName(spot.expectedLang)}）朗读，预览最近语言容器给出 ${actual.effectiveLang}。`;
        errors.push(message);
        findings.push({ code: 'lang-effective', key: spot.key, location: spot.location,
          expected: spot.expectedLang, actual: actual.effectiveLang, message });
      }
    }

    // 焦点落点：只以目标正文的计划语言为准，核对真实落点元素的生效语言。
    for (const row of audit.path) {
      if (!row.landing) {
        const message = `焦点落点无法核对：路径 #${row.index} 链接 ${row.id} 的目标 ${row.target} 不在受控正文中。`;
        errors.push(message);
        findings.push({ code: 'landing-missing-target', key: row.linkKey, location: `焦点路径 #${row.index} / ${row.id}`,
          expected: null, actual: null, message });
        continue;
      }
      const actualTarget = observation.byKey.get(row.landing.key);
      const actualLang = actualTarget?.effectiveLang ?? actualTarget?.ownLang ?? null;
      if (!actualTarget) {
        const message = `焦点落点语言无法核对：链接 ${row.id} → ${row.target}（${row.landing.key}）在实际预览中缺失。`;
        errors.push(message);
        findings.push({ code: 'landing-spot-missing', key: row.landing.key,
          location: `焦点路径 #${row.index} / ${row.id} → ${row.target}`,
          expected: row.landing.expectedLang, actual: null, message });
      } else if (actualLang && row.landing.expectedLang && !sameLang(actualLang, row.landing.expectedLang)) {
        const message = `焦点落点语言不符：链接 ${row.id} 自身语言为 ${row.linkLang}，落点 ${row.target} 只按目标正文判定应为 ${row.landing.expectedLang}（${languageName(row.landing.expectedLang)}），预览实际为 ${actualLang}。`;
        errors.push(message);
        findings.push({ code: 'landing-lang', key: row.landing.key,
          location: `焦点路径 #${row.index} / ${row.id} → ${row.target}`,
          expected: row.landing.expectedLang, actual: actualLang, message });
      }
    }

    // 预览里出现了计划之外的局部 lang 标注（例如给无声明元素私自加 lang）。
    const plannedKeys = new Set(audit.spots.map((spot) => spot.key));
    for (const mark of observation.marks) {
      if (mark.key && plannedKeys.has(mark.key)) continue;
      const where = mark.key ?? `${mark.tag ?? '元素'}${mark.id ? '#' + mark.id : ''}`;
      const message = `多余局部语言：预览位置 ${where} 设置了 lang="${mark.rawLang}"，但受控语言计划中该位置没有语言说明。`;
      errors.push(message);
      findings.push({ code: 'lang-unknown', key: mark.key, location: where,
        expected: null, actual: mark.rawLang, message });
    }
  }

  return { errors, findings, audit, plan: audit.spots, counts: audit.counts };
}

export const inspectLanguagePreview = evaluateLanguages;
export const verifyLanguagePreview = evaluateLanguages;
export const verifyLanguages = evaluateLanguages;
export const checkLanguages = evaluateLanguages;

function positionInOrder(order, id) {
  const index = order.indexOf(id);
  return index < 0 ? null : index + 1;
}

/**
 * 跨翻译版本核对语言：按语义 ID（而非位置）配对焦点路径与正文片段，
 * 因此片段被重排后仍能指出同一对象的语言变化与位次变化。
 */
export function compareLanguageAudits(beforeAudit, afterAudit) {
  const beforePath = new Map(beforeAudit.path.map((row) => [row.id, row]));
  const afterPath = new Map(afterAudit.path.map((row) => [row.id, row]));
  const beforePara = new Map(beforeAudit.spots.filter((spot) => spot.kind === 'paragraph')
    .map((spot) => [spot.id, spot]));
  const afterPara = new Map(afterAudit.spots.filter((spot) => spot.kind === 'paragraph')
    .map((spot) => [spot.id, spot]));
  const beforeOrder = beforeAudit.order ?? [];
  const afterOrder = afterAudit.order ?? [];
  const rows = [];
  const pathKeys = new Set([...beforePath.keys(), ...afterPath.keys()]);
  for (const id of pathKeys) {
    const old = beforePath.get(id);
    const next = afterPath.get(id);
    const oldLang = old?.linkLang ?? null;
    const nextLang = next?.linkLang ?? null;
    const oldLanding = old?.landing?.expectedLang ?? null;
    const nextLanding = next?.landing?.expectedLang ?? null;
    const oldPos = old ? old.index : null;
    const nextPos = next ? next.index : null;
    let status = '语言一致';
    if (!old) status = '仅后版出现';
    else if (!next) status = '仅前版存在';
    else if (!sameLang(oldLang, nextLang) || !sameLang(oldLanding, nextLanding)) status = '语言变化';
    else if (oldPos !== nextPos) status = '路径重排';
    rows.push({
      kind: 'focus-path', id,
      before: old ? { position: oldPos, block: old.block, linkLang: oldLang, landingLang: oldLanding,
        target: old.target } : null,
      after: next ? { position: nextPos, block: next.block, linkLang: nextLang, landingLang: nextLanding,
        target: next.target } : null,
      status,
    });
  }
  const paraKeys = new Set([...beforePara.keys(), ...afterPara.keys()]);
  for (const id of paraKeys) {
    const old = beforePara.get(id);
    const next = afterPara.get(id);
    const oldPos = old ? positionInOrder(beforeOrder, old.block) : null;
    const nextPos = next ? positionInOrder(afterOrder, next.block) : null;
    let status = '语言一致';
    if (!old) status = '仅后版出现';
    else if (!next) status = '仅前版存在';
    else if (!sameLang(old.expectedLang, next.expectedLang) ||
        Boolean(old.declaredLang) !== Boolean(next.declaredLang)) status = '语言变化';
    else if (oldPos !== nextPos) status = '片段重排';
    rows.push({
      kind: 'paragraph', id,
      before: old ? { position: oldPos, block: old.block, lang: old.expectedLang,
        declaredLang: old.declaredLang } : null,
      after: next ? { position: nextPos, block: next.block, lang: next.expectedLang,
        declaredLang: next.declaredLang } : null,
      status,
    });
  }
  return {
    schema: LANGUAGE_SCHEMA,
    before: { document: beforeAudit.document, revision: beforeAudit.revision, documentLang: beforeAudit.documentLang },
    after: { document: afterAudit.document, revision: afterAudit.revision, documentLang: afterAudit.documentLang },
    rows,
    changes: rows.filter((row) => row.status !== '语言一致').length,
  };
}

export const compareLanguages = compareLanguageAudits;

/** 直接用两份受控文档与各自读序做跨版本语言核对。 */
export function compareLanguageRevisions(beforeDoc, beforeOrder, afterDoc, afterOrder) {
  return compareLanguageAudits(
    languageAudit(beforeDoc, beforeOrder ?? beforeDoc.blocks.map((block) => block.id)),
    languageAudit(afterDoc, afterOrder ?? afterDoc.blocks.map((block) => block.id)),
  );
}
