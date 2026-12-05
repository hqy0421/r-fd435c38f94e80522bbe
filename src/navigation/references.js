import { inspectDocument } from '../catalog/document.js';
import { readPath } from './focus.js';

export function references(doc, order) {
  const { errors, targets } = inspectDocument(doc);
  const byId = new Map(doc.blocks.map(row => [row.id, row.title]));
  const links = [];
  for (const [index, link] of readPath(doc, order).entries()) {
    const target = targets.get(link.target);
    links.push({
      ...link, index: index + 1, title: byId.get(link.block) ?? link.block,
      targetTitle: target ? byId.get(target.block) : '', type: target?.kind || 'missing',
      targetBlock: target?.block ?? '',
    });
  }
  const inbound = new Map([...targets].map(([id, value]) => [id, { id, ...value, title: byId.get(value.block), refs: [] }]));
  for (const link of links) inbound.get(link.target)?.refs.push(link);
  return { links, targets: [...inbound.values()], errors };
}

export function structureOfRules(doc, order) {
  const positions = new Map(order.map((id, index) => [id, index + 1]));
  const names = new Map(doc.blocks.map(item => [item.id, item.title]));
  const rules = doc.rules.map(rule => {
    const first = positions.get(rule.before) ?? 0;
    const second = positions.get(rule.after) ?? 0;
    return { ...rule, firstName: names.get(rule.before), secondName: names.get(rule.after),
      first, second, valid: Boolean(first && second && first < second) };
  });
  return { rules, firstOnly: order.filter(id => !doc.rules.some(rule => rule.after === id)),
    lastOnly: order.filter(id => !doc.rules.some(rule => rule.before === id)) };
}
