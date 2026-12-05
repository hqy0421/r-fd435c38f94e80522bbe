import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectDocument, loadDocument } from '../src/document.js';
import { adjacentFocus, readPath } from '../src/focus.js';
import { inspectOrder, moveBlock, sourceOrder } from '../src/order.js';
import { mapTable } from '../src/table.js';
import { createWorkspace } from '../src/workspace.js';

function observation(revision, blocks) {
  const late = revision === 'r2';
  const anchor = late ? 'quiet-access' : 'access';
  const links = {
    intro: ['jump', anchor], venues: ['hours', 'schedule'],
    sessions: ['access-link', anchor], support: ['return-link', 'purpose'],
  };
  const paragraphs = {
    intro: ['purpose', '开放日提供静音场次和手语导览。先了解入口，再查场次。'],
    venues: ['arrival', '从河堤步道到达。入口志愿者在西廊内。'],
    sessions: ['notice', late ? '北厅第二场推迟二十分钟。' : '北厅场次之间留有休息时间。'],
    support: [anchor, '北厅西廊入口无台阶，转弯处留有通行空间。'],
  };
  const cell = (id, group, text, scope = '', rowSpan = 1, colSpan = 1, headers = []) =>
    ({ id, group, text, scope, rowSpan, colSpan, headers });
  return {
    blocks,
    paragraphs: blocks.map((block) => ({ block, id: paragraphs[block][0], text: paragraphs[block][1] })),
    path: blocks.map((id) => ({ id: links[id][0], target: links[id][1], present: true })),
    tables: [{
      id: 'schedule',
      block: 'sessions',
      cells: [
        cell('place', 'head', '场地', 'col', 2),
        cell('session', 'head', '场次', 'col', 1, 2),
        cell('time', 'head', '开始', 'col'),
        cell('door', 'head', '入口', 'col'),
        cell('north-hall', 'north', '北厅', 'rowgroup', 2),
        cell('north-first', 'north', '09:00', '', 1, 1, ['north-hall', 'session', 'time']),
        cell('north-door', 'north', '西廊', '', 1, 1, ['north-hall', 'session', 'door']),
        cell('north-second', 'north', late ? '11:20' : '11:00', '', 1, 1, ['north-hall', 'session', 'time']),
        cell('north-access', 'north', '无台阶门', '', 1, 1, ['north-hall', 'session', 'door']),
        cell('south-hall', 'south', '南厅', 'row'),
        cell('south-time', 'south', '13:00', '', 1, 1, ['south-hall', 'session', 'time']),
        cell('south-door', 'south', '东门', '', 1, 1, ['south-hall', 'session', 'door']),
      ],
    }],
  };
}

const r1Order = ['intro', 'venues', 'sessions', 'support'];
const editedOrder = ['intro', 'sessions', 'venues', 'support'];

test('document revisions own separate semantic targets, with dangling references diagnosed', () => {
  const first = loadDocument('r1');
  const second = loadDocument('r2');
  assert.equal(inspectDocument(first).targets.get('access').block, 'support');
  assert.equal(inspectDocument(second).targets.has('access'), false);
  assert.equal(inspectDocument(second).targets.get('quiet-access').block, 'support');
  second.blocks[0].links[0].target = 'access';
  assert.match(inspectDocument(second).errors[0], /jump.*access/);
  assert.deepEqual(inspectDocument(first).errors, []);
});

test('bounded column move enforces dependencies without partially changing draft', () => {
  const doc = loadDocument('r1');
  assert.deepEqual(sourceOrder(doc), r1Order);
  assert.deepEqual(moveBlock(doc, r1Order, 'sessions', -1), { order: editedOrder, errors: [] });
  assert.deepEqual(moveBlock(doc, r1Order, 'venues', -1).order, r1Order);
  assert.match(moveBlock(doc, r1Order, 'venues', -1).errors[0], /参观导语/);
  assert.notEqual(inspectOrder(doc, ['intro', 'venues', 'venues', 'support']).length, 0);
});

test('table logical columns survive covered slots, explicit headers and row group boundaries', () => {
  const table = loadDocument('r1').blocks[2].table;
  const { mappings, errors } = mapTable(table);
  assert.deepEqual(errors, []);
  assert.equal(mappings.get('north-second').column, 1);
  assert.deepEqual(mappings.get('north-second').labels, ['北厅', '场次', '开始']);
  assert.deepEqual(mappings.get('north-access').headers, ['north-hall', 'session', 'door']);
  assert.deepEqual(mappings.get('south-door').headers, ['south-hall', 'session', 'door']);
  table.groups[1].rows[1][1].headers = ['north-first'];
  assert.match(mapTable(table).errors[0], /north-access/);
});

test('focus follows edited column order but resolves body anchors by semantic identity', () => {
  const path = readPath(loadDocument('r2'), editedOrder);
  assert.deepEqual(path.map(({ id, targetBlock }) => [id, targetBlock]), [
    ['jump', 'support'], ['access-link', 'support'], ['hours', 'sessions'], ['return-link', 'intro'],
  ]);
  assert.equal(adjacentFocus(path, 'hours', -1).id, 'access-link');
  assert.equal(adjacentFocus(path, 'return-link', 1), null);
});

test('explicit re-verification protects both edited order and changed DOM while snapshots stay frozen', () => {
  const work = createWorkspace('r1', () => '2026-12-01T00:00:00Z');
  const source = observation('r1', r1Order);
  assert.throws(() => work.publish(source), /显式校验/);
  assert.deepEqual(work.verify(source), []);
  assert.notEqual(work.move('venues', -1).length, 0);
  const initial = work.publish(source);
  assert.equal(initial.id, 'RO-1');
  assert.deepEqual(work.move('sessions', -1), []);
  const edited = observation('r1', editedOrder);
  assert.throws(() => work.publish(edited), /显式校验/);
  assert.deepEqual(work.verify(edited), []);
  edited.tables[0].cells[8].headers[0] = 'south-hall';
  assert.throws(() => work.publish(edited), /预览已变化/);
  assert.notEqual(work.verify(edited).length, 0);
  work.load('r2');
  const revised = observation('r2', r1Order);
  assert.throws(() => work.publish(revised), /显式校验/);
  assert.deepEqual(work.verify(revised), []);
  const later = work.publish(revised);
  assert.equal(later.path[0].target, 'quiet-access');
  initial.order.reverse();
  assert.deepEqual(work.state().history[0].order, r1Order);
  assert.equal(work.state().history[0].tables[0].context[2].text, '11:00');
  assert.equal(work.state().history[1].tables[0].context[2].text, '11:20');
});
