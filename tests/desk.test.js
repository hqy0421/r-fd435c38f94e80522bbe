import assert from 'node:assert/strict';
import test from 'node:test';
import { loadDocument } from '../src/catalog/document.js';
import { sourceOrder } from '../src/navigation/order.js';
import { compareText } from '../src/catalog/compare.js';
import { references } from '../src/navigation/references.js';
import { origins } from '../src/table/diagnostics.js';
import { luminance, ratio, criteria } from '../src/review/contrast.js';
import { sentencePath } from '../src/navigation/text-path.js';
import { draftMatches, parseDraft } from '../src/catalog/passage.js';

test('references and occupancy reports preserve original identity in revised content', () => {
  const doc=loadDocument('r2');
  const found=references(doc,sourceOrder(doc));
  assert.equal(found.links.find(row=>row.id==='jump').target,'quiet-access');
  const grid=origins(doc)[0];
  assert.equal(grid.entries.find(row=>row.id==='north-second').text,'11:20');
  assert.deepEqual(grid.entries.find(row=>row.id==='north-second').labels,['北厅','场次','开始']);
});

test('Unicode changes and line positions remain distinct', () => {
  const diff=compareText('甲🙂乙','甲😀乙');
  assert.deepEqual(diff,{prefix:'甲',removed:'🙂',added:'😀',suffix:'乙'});
  const doc=loadDocument('r1');
  const path=sentencePath(doc,sourceOrder(doc));
  assert.ok(path.every(item=>item.start<item.end));
  const snippet=parseDraft('# 入口介绍\n\n'+doc.blocks[0].paragraphs[0].text);
  const first=draftMatches(snippet,doc,sourceOrder(doc))[0];
  assert.equal(first.start,3);
  assert.equal(first.visible[0].exact,true);
});

test('contrast output uses linear light values and distinguishes roles', () => {
  assert.equal(luminance('#000000'),0);
  assert.equal(ratio('#ffffff','#000000'),21);
  assert.equal(criteria(3.3,'body').pass,false);
  assert.equal(criteria(3.3,'large').pass,true);
});
