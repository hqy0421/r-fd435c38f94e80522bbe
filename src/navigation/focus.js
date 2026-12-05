import { inspectDocument } from '../catalog/document.js';

export function readPath(doc, order) {
  const blocks = new Map(doc.blocks.map((block) => [block.id, block]));
  const { targets } = inspectDocument(doc);
  return order.flatMap((id) => (blocks.get(id)?.links ?? []).map((link) => ({
    ...link,
    block: id,
    targetBlock: targets.get(link.target)?.block ?? null,
  })));
}

export function adjacentFocus(path, active, direction) {
  if (!path.length || ![-1, 1].includes(direction)) return null;
  const index = path.findIndex(({ id }) => id === active);
  if (index < 0) return direction === 1 ? path[0] : path.at(-1);
  return path[index + direction] ?? null;
}

export function inspectPath(path, observed) {
  const errors = [];
  if (path.length !== observed.length ||
      path.some((link, index) => link.id !== observed[index]?.id)) {
    errors.push('预览中的链接顺序与校订读序不同');
  }
  for (const link of path) {
    const match = observed.find((entry) => entry.id === link.id);
    if (!link.targetBlock || !match || match.target !== link.target || !match.present) {
      errors.push(`${link.id} 的正文锚点无法从预览到达`);
    }
  }
  return errors;
}
