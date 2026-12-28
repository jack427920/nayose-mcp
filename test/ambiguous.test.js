// 「どの会社か決めきれない」入金を、確定せずに要確認へ回すテスト（架空のデータ）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reconcile } from '../src/nayose.js';

const iv = (id, name, kana, amount) => ({ id, name, kana, amount });
const run = (p, i) => reconcile(p, i).payments;
const two = [iv('A', '株式会社サトウ', 'サトウ', 55000), iv('B', '有限会社佐藤', 'サトウ', 55000)];

test('同じ読みの別会社・同額は要確認にして、候補名を返す', () => {
  const r = reconcile([{ name: 'ｻﾄｳ', amount: 55000 }], two);
  assert.equal(r.payments[0].needs_check, true);
  assert.deepEqual(r.payments[0].rivals, ['有限会社佐藤']);
  assert.equal(r.invoices[0].needs_check, true);
});

test('続けて2件入っても、残った方を確定しない', () => {
  assert.ok(run([{ name: 'ｻﾄｳ', amount: 55000 }, { name: 'ｻﾄｳ', amount: 55000 }], two).every((x) => x.needs_check));
});

test('同じ読みでも、金額が1社だけ合うなら確定', () => {
  const r = run([{ name: 'ｻﾄｳ', amount: 60000 }], [two[0], iv('B', '有限会社佐藤', 'サトウ', 60000)]);
  assert.equal(r[0].needs_check, false);
  assert.deepEqual(r[0].invoice_ids, ['B']);
});

test('名前がより近い会社が別にあれば要確認', () => {
  const r = run([{ name: 'ﾏﾙﾔﾏｺｳｷﾞﾖｳｼﾖ', amount: 88000 }], [
    iv('A', '株式会社丸山工業所', 'マルヤマコウギョウショ', 50000), iv('B', '丸山工業所東', 'マルヤマコウギョウショヒ', 88000)]);
  assert.equal(r[0].needs_check, true);
});

test('名前が完全一致なら、似た名前の同額があっても確定', () => {
  const r = run([{ name: 'ﾏﾙﾔﾏｺｳｷﾞﾖｳｼﾖ', amount: 50000 }], [
    iv('A', '株式会社丸山工業所', 'マルヤマコウギョウショ', 50000), iv('B', '丸山工業所東', 'マルヤマコウギョウショヒ', 50000)]);
  assert.equal(r[0].needs_check, false);
  assert.deepEqual(r[0].invoice_ids, ['A']);
});

test('別会社の請求を足して合っただけのまとめ払いは要確認', () => {
  const r = run([{ name: 'ｻﾄｳ', amount: 30000 }], [iv('A', '株式会社サトウ', 'サトウ', 10000), iv('B', '有限会社佐藤', 'サトウ', 20000)]);
  assert.equal(r[0].needs_check, true);
});

test('まとめ払いの組み合わせが2通りなら要確認、1通りなら確定', () => {
  const f = (amounts) => run([{ name: 'ﾀﾅｶﾃﾞﾝｷ', amount: 50000 }], amounts.map((a, i) => iv(`I${i}`, '田中電機株式会社', 'タナカデンキ', a)))[0];
  assert.equal(f([10000, 40000, 20000, 30000]).needs_check, true);
  assert.equal(f([10000, 40000, 25000]).needs_check, false);
});
