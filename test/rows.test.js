// 請求番号の重複・当てる順番・入金額のない行のテスト（架空のデータ）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reconcile } from '../src/nayose.js';

const ya = (id, amount) => ({ id, name: '株式会社山田商事', kana: 'ヤマダショウジ', amount });
const Y = 'ｶ)ﾔﾏﾀﾞｼﾖｳｼﾞ';

test('請求番号が重複しても、払われた行だけ入金済にする', () => {
  const r = reconcile([{ name: Y, amount: 22000 }], [ya('A', 55000), ya('A', 22000)]);
  assert.deepEqual(r.invoices.map((x) => x.status), ['未入金', '入金済']);
  assert.equal(r.summary.unpaid_invoices, 1);
  assert.deepEqual(r.payments[0].invoice_ids, ['A']);
  assert.deepEqual(r.payments[0].invoice_rows, [2]);
});

test('重複した番号の先にある行にも当たる', () => {
  const r = reconcile([{ name: Y, amount: 55000 }], [ya('1', 55000), { id: '1', name: '鈴木一郎', kana: 'スズキイチロウ', amount: 22000 }]);
  assert.equal(r.payments[0].result, '入金済');
  assert.deepEqual(r.invoices.map((x) => x.status), ['入金済', '未入金']);
});

test('請求番号がない一覧でも、1行ずつ別の請求として扱う', () => {
  const r = reconcile([{ name: Y, amount: 22000 }], [ya(undefined, 55000), ya(undefined, 22000)]);
  assert.deepEqual(r.invoices.map((x) => x.status), ['未入金', '入金済']);
});

test('重複がなければ invoice_rows は付けない', () => {
  const r = reconcile([{ name: Y, amount: 55000 }], [ya('A', 55000)]);
  assert.equal('invoice_rows' in r.payments[0], false);
});

test('金額ちがいの入金が先にあっても、ぴったりの入金が請求に当たる（結果の順番は入力のまま）', () => {
  const r = reconcile([{ name: Y, amount: 10000 }, { name: Y, amount: 55000 }], [ya('A', 55000)]);
  assert.deepEqual(r.payments.map((x) => x.amount), [10000, 55000]);
  assert.deepEqual(r.payments.map((x) => x.result), ['該当なし', '入金済']);
  assert.equal(r.invoices[0].payment_id, 'P2');
});

test('入金額が0や空欄の行は、請求を取らず、消込の件数にも入れない', () => {
  const r = reconcile([{ name: Y, amount: 0 }, { name: Y, amount: '' }, { name: Y, amount: 55000 }], [ya('A', 55000)]);
  assert.deepEqual(r.payments.map((x) => x.result), ['対象外（入金額なし）', '対象外（入金額なし）', '入金済']);
  assert.equal(r.summary.matched, 1);
});

test('入金額が数字として読めない行は、確定せず要確認にする', () => {
  const r = reconcile([{ name: Y, amount: Number('五万') }], [ya('A', 55000)]);
  assert.equal(r.payments[0].needs_check, true);
  assert.equal(r.invoices[0].status, '未入金');
});
