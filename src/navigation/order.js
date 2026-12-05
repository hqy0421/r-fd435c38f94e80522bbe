export const sourceOrder = (doc) => doc.blocks.map(({ id }) => id);

export function inspectOrder(doc, order) {
  const ids = new Set(sourceOrder(doc));
  const positions = new Map(order.map((id, index) => [id, index]));
  const errors = [];
  if (order.length !== ids.size || positions.size !== ids.size ||
      order.some((id) => !ids.has(id))) {
    errors.push('读序必须包含当前修订的全部列块，每块一次');
  }
  for (const rule of doc.rules) {
    const before = positions.get(rule.before);
    const after = positions.get(rule.after);
    if (before === undefined || after === undefined || before >= after) {
      errors.push(rule.reason);
    }
  }
  return errors;
}

export function moveBlock(doc, order, id, shift) {
  const index = order.indexOf(id);
  const target = index + shift;
  if (index < 0 || ![-1, 1].includes(shift) || target < 0 || target >= order.length) {
    return { order, errors: ['所选列块不能再向该方向移动'] };
  }
  const moved = order.slice();
  [moved[index], moved[target]] = [moved[target], moved[index]];
  const errors = inspectOrder(doc, moved);
  return { order: errors.length ? order : moved, errors };
}
