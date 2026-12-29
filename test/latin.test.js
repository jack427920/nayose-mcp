import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nameKey, reconcile } from '../src/nayose.js';

test('英字の社名の中にある INC / LTD / LLC は消さない', () => {
  assert.equal(nameKey('株式会社PRINCE').key, 'PRINCE');
  assert.equal(nameKey('LINCOLN').key, 'LINCOLN');
  assert.equal(nameKey('LINCOLN').entity, null);
});

test('独立した INC / LTD は法人格として外す', () => {
  for (const n of ['ABC INC.', 'ABC, Inc', 'ABC CO.,LTD.', 'ＡＢＣ Co.,Ltd', 'ABC LLC', 'ABC K.K.', 'ABC株式会社']) {
    assert.equal(nameKey(n).key, 'ABC', n);
  }
});

test('PRINCE への請求に、別会社 PRE の入金を当てない', () => {
  const r = reconcile([{ name: 'PRE', amount: 5000 }], [{ id: 'A', name: '株式会社PRINCE', amount: 5000 }]);
  assert.equal(r.payments[0].result, '該当なし');
});
