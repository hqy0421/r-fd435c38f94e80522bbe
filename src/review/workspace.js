import { loadDocument } from '../catalog/document.js';
import { makeRelease, verifyReading } from '../review/evidence.js';
import { adjacentFocus, readPath } from '../navigation/focus.js';
import { moveBlock, sourceOrder } from '../navigation/order.js';

export function createWorkspace(revision = 'r1', now = () => new Date().toISOString()) {
  let doc;
  let order;
  let active;
  let verification;
  const history = [];

  function load(next) {
    const nextDocument = loadDocument(next);
    doc = nextDocument;
    order = sourceOrder(doc);
    active = null;
    verification = null;
  }
  load(revision);

  return {
    load,
    state() {
      return structuredClone({ doc, order, active, verification, history });
    },
    move(id, direction) {
      const result = moveBlock(doc, order, id, direction);
      if (!result.errors.length) {
        order = result.order;
        verification = null;
      }
      return result.errors;
    },
    rememberFocus(id) {
      if (readPath(doc, order).some((link) => link.id === id)) active = id;
    },
    advance(direction) {
      const next = adjacentFocus(readPath(doc, order), active, direction);
      if (next) active = next.id;
      return next;
    },
    verify(observed) {
      verification = verifyReading(doc, order, observed);
      return structuredClone(verification.errors);
    },
    publish(observed) {
      if (!verification || verification.errors.length) {
        throw new Error('请先显式校验当前修订与读序');
      }
      const current = verifyReading(doc, order, observed);
      if (current.errors.length ||
          JSON.stringify(current.reading) !== JSON.stringify(verification.reading)) {
        verification = null;
        throw new Error('预览已变化，请重新校验');
      }
      const snapshot = makeRelease(verification, `RO-${history.length + 1}`, now());
      history.push(snapshot);
      return structuredClone(snapshot);
    },
  };
}
