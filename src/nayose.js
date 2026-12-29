// 日本語の名寄せ（振込名義・会社名・人名）と入金消込のコア。依存ゼロ。

const SMALL_KANA = {
  'ァ': 'ア', 'ィ': 'イ', 'ゥ': 'ウ', 'ェ': 'エ', 'ォ': 'オ',
  'ッ': 'ツ', 'ャ': 'ヤ', 'ュ': 'ユ', 'ョ': 'ヨ', 'ヮ': 'ワ',
  'ヵ': 'カ', 'ヶ': 'ケ', 'ヂ': 'ジ', 'ヅ': 'ズ', 'ヲ': 'オ',
};

// 全銀フォーマットの法人略語（カ）ヤマダ… / …（カ）
const BANK_ENTITY_ABBR = [
  'トクヒ', 'ケンポ', 'シヤキヨウ', 'ザイ', 'シヤ', 'ガク', 'フク', 'ギヨ', 'ノウ', 'キヨウ', 'セイキヨウ', 'ソ', 'イ', 'カ', 'ユ', 'ド', 'メ', 'シ', 'ベン', 'ゼイ', 'シホウ',
];

const ENTITY_WORDS = [
  '特定非営利活動法人', '一般社団法人', '一般財団法人', '公益社団法人', '公益財団法人', '医療法人社団', '医療法人財団',
  '社会福祉法人', '学校法人', '医療法人', '宗教法人', '弁護士法人', '税理士法人', '司法書士法人', '行政書士法人',
  '株式会社', '有限会社', '合同会社', '合名会社', '合資会社', 'NPO法人',
  '(株)', '(有)', '(同)', '(名)', '(資)', '(社)', '(財)', '(医)', '(福)', '(学)', '(特非)',
  'カブシキガイシヤ', 'カブシキカイシヤ', 'ユウゲンガイシヤ', 'ユウゲンカイシヤ', 'ゴウドウガイシヤ', 'ゴウドウカイシヤ',
  'CO.,LTD.', 'CO.,LTD', 'CO.LTD', 'INC.', 'INC', 'LTD.', 'LTD', 'LLC', 'K.K.',
];

const HONORIFICS = ['御中', '様', 'サマ', 'オンチユウ', '殿'];

function toKatakana(s) {
  return s.replace(/[\u3041-\u3096]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
}

/** 表示用の正規化（NFKC・カタカナ統一・空白整理）。意味は落とさない。 */
export function normalizeDisplay(input) {
  if (input == null) return '';
  let s = String(input).normalize('NFKC');
  s = toKatakana(s);
  s = s.replace(/[\s\u3000]+/g, ' ').trim();
  return s.toUpperCase();
}

/**
 * 照合用のキー。法人格・敬称・記号・長音・小書き文字の差を落とす。
 * 戻り値 { key, entity, removed[] }
 */
export function nameKey(input) {
  let s = normalizeDisplay(input);
  const removed = [];
  let entity = null;

  // 銀行の法人略語: 先頭「カ)」、末尾「(カ」「(カ)」、中間「(カ)」
  const abbr = BANK_ENTITY_ABBR.join('|');
  const head = new RegExp(`^\\(?(${abbr})\\)\\s*`);
  const tail = new RegExp(`\\s*\\((${abbr})\\)?$`);
  const mid = new RegExp(`\\((${abbr})\\)`);
  for (const re of [head, tail, mid]) {
    const m = s.match(re);
    if (m) { entity = entity || m[1]; removed.push(m[0].trim()); s = s.replace(re, ' '); }
  }
  for (const w of ENTITY_WORDS) {
    const W = w.toUpperCase();
    // INC や LTD は単語として独立しているときだけ外す（PRINCE の中の INC を消さない）
    if (/^(INC|LTD|LLC|K\.K)/.test(W)) {
      const re = new RegExp('(?<![A-Z0-9])' + W.replace(/\./g, '\\.') + '(?![A-Z0-9])', 'g');
      if (re.test(s)) { entity = entity || w; removed.push(w); s = s.replace(re, ' '); }
    } else if (s.includes(W)) { entity = entity || w; removed.push(w); s = s.split(W).join(' '); }
  }
  for (const h of HONORIFICS) {
    if (s.endsWith(h)) { removed.push(h); s = s.slice(0, -h.length); }
  }
  s = s.replace(/[ァィゥェォッャュョヮヵヶヂヅヲ]/g, (c) => SMALL_KANA[c]);
  s = s.replace(/[\s・.,，、。\-‐−–—ー~〜()\[\]「」『』/\\'"＿_&＆]/g, '');
  return { key: s, entity, removed };
}

function bigrams(s) {
  const a = [...s];
  if (a.length < 2) return a.length ? [a[0]] : [];
  const out = [];
  for (let i = 0; i < a.length - 1; i++) out.push(a[i] + a[i + 1]);
  return out;
}

/** 0〜1 の類似度（bigram Dice＋包含ボーナス） */
export function similarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const A = bigrams(a), B = bigrams(b);
  const counts = new Map();
  for (const x of A) counts.set(x, (counts.get(x) || 0) + 1);
  let inter = 0;
  for (const x of B) { const c = counts.get(x); if (c) { inter++; counts.set(x, c - 1); } }
  let dice = (2 * inter) / (A.length + B.length);
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.length >= 3 && long.includes(short)) dice = Math.max(dice, 0.85 + 0.1 * (short.length / long.length));
  return Math.round(dice * 1000) / 1000;
}

function isKanaOnly(s) { return /^[\u30A0-\u30FFA-Z0-9]+$/.test(s); }

/**
 * query を candidates（{id, name, kana?}）と照合し、スコア順に返す。
 */
export function matchName(query, candidates, { limit = 5, threshold = 0 } = {}) {
  const q = nameKey(query);
  const results = [];
  for (const c of candidates || []) {
    const keys = [nameKey(c.name).key];
    if (c.kana) keys.push(nameKey(c.kana).key);
    let best = 0, via = 'name';
    keys.forEach((k, i) => { const sc = similarity(q.key, k); if (sc > best) { best = sc; via = i === 0 ? 'name' : 'kana'; } });
    results.push({ id: c.id ?? c.name, name: c.name, score: best, matched_on: via });
  }
  results.sort((x, y) => y.score - x.score);
  const out = results.filter((r) => r.score >= threshold).slice(0, limit);
  const hint = isKanaOnly(q.key) && (candidates || []).some((c) => !c.kana) && (out[0]?.score ?? 0) < 0.75
    ? 'カナの振込名義を漢字の名前と照合しています。候補にカナ（フリガナ）を渡すと精度が上がります。'
    : undefined;
  return { query_key: q.key, results: out, ...(hint ? { hint } : {}) };
}

const NOT_PAYMENT = '対象外（入金額なし）';
const FEE_CANDIDATES = [110, 165, 220, 275, 330, 385, 440, 495, 550, 605, 660, 770, 880, 990];

function combos(arr, k, start = 0, acc = [], out = []) {
  if (acc.length === k) { out.push([...acc]); return out; }
  for (let i = start; i < arr.length; i++) { acc.push(arr[i]); combos(arr, k, i + 1, acc, out); acc.pop(); }
  return out;
}

/** 同じ取引先かどうかの判定に使う名前（法人格は落とさない。株式会社と有限会社は別の会社として扱う） */
function customerOf(iv) { return normalizeDisplay(iv.name).replace(/\s/g, ''); }

/**
 * 当てた請求のほかに、同じくらい当てはまる別の会社（またはまとめ払いの別の組み合わせ）があれば、その候補名を返す。
 * scoredAll は、すでに消し込んだ請求も含めた全請求の照合結果（先に片方が消えても、残りを確定しないため）。
 */
function rivalsOf(decision, scoredAll, amount, maxFee, otherCombos) {
  const mine = decision.invoices.map(customerOf);
  const chosen = Math.min(...decision.invoices.map((iv) => iv.score));
  const isFee = decision.type.includes('手数料');
  const fits = (iv) => {
    const d = Number(iv.amount) - amount;
    return d === 0 || (isFee && d > 0 && d <= maxFee);
  };
  const names = scoredAll.filter((iv) => {
    if (mine.includes(customerOf(iv))) return false;
    if (iv.score > chosen) return true; // 名前がもっと近い会社が別にある
    // 名前が完全に一致しているときは、似ているだけの会社は候補にしない
    return fits(iv) && (chosen === 1 ? iv.score === 1 : iv.score >= chosen - 0.05);
  }).map((iv) => iv.name);
  if (new Set(mine).size > 1) names.push('別の会社の請求を合算しています');
  if (otherCombos) names.push('まとめ払いの別の組み合わせ');
  return [...new Set(names)];
}

/**
 * 入金消込。payments: {id?, name, amount, date?}[] / invoices: {id, name, kana?, amount}[]
 * 名寄せ＋金額で突き合わせ、手数料差引・まとめ払い・金額ちがいを判定する。
 */
export function reconcile(payments, invoices, { nameThreshold = 0.72, maxFee = 990 } = {}) {
  // 請求番号は重複や空欄がありうるので、内部では行の位置（0始まり）で1件ずつ区別する
  const all = (invoices || []).map((iv, i) => ({ ...iv, id: i })); // 候補の確認用（消し込んでも減らさない）
  const open = new Map(all.map((iv) => [iv.id, iv]));
  const idOf = (i) => String(invoices[i].id);
  const idCount = new Map();
  for (const iv of all) idCount.set(idOf(iv.id), (idCount.get(idOf(iv.id)) || 0) + 1);
  const invoiceStatus = new Map();
  const paymentResults = [];

  // 1回目は、名前が近く金額もぴったりの入金だけを当てる。残りは2回目で当てる。
  // （金額ちがいの入金が、あとの行にあるぴったりの入金より先に請求を取らないようにするため）
  const list = [...(payments || []).entries()];
  const queue = [...list.map((x) => [...x, true]), ...list.map((x) => [...x, false])];
  for (const [pi, p, exactOnly] of queue) {
    if (paymentResults[pi]) continue;
    const pid = p.id ?? `P${pi + 1}`;
    const amount = Number(p.amount);
    if (!(amount > 0)) {
      // 0円以下・空欄は出金などの行とみなす。数字として読めないものは、人が見る
      const unreadable = Number.isNaN(amount);
      paymentResults[pi] = { payment_id: pid, name: p.name, amount, result: unreadable ? '金額が読めない' : NOT_PAYMENT, invoice_ids: [], diff: null, needs_check: unreadable };
      continue;
    }
    const scored = matchName(p.name, [...open.values()], { limit: 50, threshold: nameThreshold }).results;
    // 同じ顧客（名前スコアが最上位±0.05）に属する未消込の請求
    const top = scored[0]?.score ?? 0;
    const pool = scored.filter((r) => r.score >= top - 0.05).map((r) => ({ ...open.get(r.id), score: r.score }));

    let decision = null;
    let otherCombos = false;
    const exact = pool.find((iv) => Number(iv.amount) === amount);
    if (exactOnly && !(exact && exact.score >= 0.9)) continue;
    if (exact) decision = { type: '入金済', invoices: [exact], diff: 0 };
    if (!decision) {
      const fee = pool.map((iv) => ({ iv, d: Number(iv.amount) - amount }))
        .filter((x) => x.d > 0 && x.d <= maxFee).sort((a, b) => a.d - b.d)[0];
      if (fee) decision = { type: FEE_CANDIDATES.includes(fee.d) ? '入金済（振込手数料の差引）' : '金額ちがい（少ない）', invoices: [fee.iv], diff: -fee.d };
    }
    if (!decision && pool.length >= 2) {
      for (const k of [2, 3]) {
        const hits = combos(pool.slice(0, 8), k).filter((cs) => cs.reduce((s, iv) => s + Number(iv.amount), 0) === amount);
        const hit = hits[0];
        if (hit) {
          // 金額の内訳が違う組み合わせがほかにもあれば、どれを払ったのか決められない
          const breakdown = (cs) => cs.map((iv) => Number(iv.amount)).sort((a, b) => a - b).join('+');
          otherCombos = hits.some((cs) => breakdown(cs) !== breakdown(hit));
          decision = { type: `入金済（${k}件まとめ払い）`, invoices: hit, diff: 0 };
          break;
        }
      }
    }
    if (!decision && pool.length) {
      const near = pool.map((iv) => ({ iv, d: amount - Number(iv.amount) })).sort((a, b) => Math.abs(a.d) - Math.abs(b.d))[0];
      decision = { type: near.d > 0 ? '金額ちがい（多い）' : '金額ちがい（少ない）', invoices: [near.iv], diff: near.d };
    }

    if (decision) {
      const scoredAll = matchName(p.name, all, { limit: all.length, threshold: nameThreshold }).results
        .map((r) => ({ ...all[r.id], score: r.score }));
      const rivals = rivalsOf(decision, scoredAll, amount, maxFee, otherCombos);
      const needsCheck = rivals.length > 0 || decision.type.startsWith('金額ちがい') || decision.type.includes('手数料') || decision.invoices.some((iv) => iv.score < 0.9);
      for (const iv of decision.invoices) {
        open.delete(iv.id);
        invoiceStatus.set(iv.id, { status: decision.type, payment_id: pid, name_score: iv.score, needs_check: needsCheck });
      }
      const ids = decision.invoices.map((iv) => idOf(iv.id));
      // 番号が重複しているときは、番号だけではどの行か分からないので、行の位置（1始まり）も返す
      const rows = ids.some((id) => idCount.get(id) > 1) ? { invoice_rows: decision.invoices.map((iv) => iv.id + 1) } : {};
      paymentResults[pi] = { payment_id: pid, name: p.name, amount, result: decision.type, invoice_ids: ids, ...rows, diff: decision.diff, needs_check: needsCheck, ...(rivals.length ? { rivals } : {}) };
    } else {
      const guess = matchName(p.name, invoices || [], { limit: 1 }).results[0];
      paymentResults[pi] = { payment_id: pid, name: p.name, amount, result: '該当なし', invoice_ids: [], diff: null, needs_check: true, closest: guess ? { id: guess.id, name: guess.name, score: guess.score } : null };
    }
  }

  const invoiceResults = (invoices || []).map((iv, i) => {
    const st = invoiceStatus.get(i);
    return { invoice_id: String(iv.id), name: iv.name, amount: Number(iv.amount), status: st ? st.status : '未入金', payment_id: st?.payment_id ?? null, needs_check: st?.needs_check ?? false };
  });
  const summary = {
    payments: paymentResults.length,
    matched: paymentResults.filter((r) => r.invoice_ids.length > 0).length,
    needs_check: paymentResults.filter((r) => r.needs_check).length,
    unpaid_invoices: invoiceResults.filter((r) => r.status === '未入金').length,
  };
  return { summary, payments: paymentResults, invoices: invoiceResults };
}
