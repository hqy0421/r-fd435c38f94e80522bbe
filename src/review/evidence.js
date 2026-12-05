import { inspectDocument } from '../catalog/document.js';
import { inspectPath, readPath } from '../navigation/focus.js';
import { inspectOrder } from '../navigation/order.js';
import { mapTable } from '../table/model.js';
import { evaluateLanguages } from '../catalog/language.js';

export function verifyReading(doc, order, observed) {
  const errors = [...inspectDocument(doc).errors, ...inspectOrder(doc, order)];
  const path = readPath(doc, order);
  errors.push(...inspectPath(path, observed.path));
  if (order.length !== observed.blocks.length ||
      order.some((id, index) => id !== observed.blocks[index])) {
    errors.push('预览的列块顺序与校订读序不同');
  }
  const paragraphs = order.flatMap((id) => (doc.blocks.find((block) => block.id === id)?.paragraphs ?? [])
    .map((paragraph) => ({ block: id, id: paragraph.id, text: paragraph.text })));
  if (JSON.stringify(paragraphs) !== JSON.stringify(observed.paragraphs)) {
    errors.push('预览的正文片段与受控修订不同');
  }
  const tables = [];
  for (const block of doc.blocks) {
    if (!block.table) continue;
    const result = mapTable(block.table);
    errors.push(...result.errors);
    const table = observed.tables.find(({ id }) => id === block.table.id);
    const cells = Array.from(result.cells.values());
    if (!table || table.block !== block.id || cells.length !== table.cells.length ||
        cells.some((cell, index) => {
          const actual = table.cells[index];
          const headers = result.mappings.get(cell.id)?.headers ?? [];
          return actual.id !== cell.id || actual.group !== cell.group ||
            actual.scope !== (cell.scope ?? '') || actual.text !== cell.text ||
            actual.rowSpan !== cell.rowSpan || actual.colSpan !== cell.colSpan ||
            headers.join(' ') !== actual.headers.join(' ');
        })) {
      errors.push(`${block.table.id} 的原生表格上下文与校验模型不同`);
    }
    tables.push({
      id: block.table.id,
      block: block.id,
      context: Array.from(result.mappings.values()),
    });
  }
  if (tables.length !== observed.tables.length) errors.push('预览中的表格数量与受控修订不同');
  // 双语语言计划核对：漏设/误设局部 lang、落点语言不符都会给出位置并阻止发布。
  const languageResult = evaluateLanguages(doc, order, observed);
  errors.push(...languageResult.errors);
  return {
    errors,
    reading: {
      document: doc.id,
      revision: doc.revision,
      title: doc.title,
      order: [...order],
      columns: order.map((id) => {
        const block = doc.blocks.find((entry) => entry.id === id);
        return { id, title: block?.title ?? id, column: block?.column ?? null };
      }),
      path,
      paragraphs,
      tables,
      rules: structuredClone(doc.rules),
      languages: languageResult.audit,
    },
  };
}

export function makeRelease(verification, id, publishedAt) {
  return {
    schema: 'readorder-release/1',
    id,
    publishedAt,
    ...structuredClone(verification.reading),
  };
}
