// 악필 심사 — 순위 계산과 짝 짓기 (브라우저와 Node 시험에서 같이 씀)
// 점수 θ: 클수록 더 악필. Bradley–Terry (MAP, 사전분포 N(0, 3²)), 비슷함 = 0.5승.

export const K_FRAC = 0.3;          // 하위 30%
export const PHASE1_MIN = 5;        // 1단계: 답안마다 최소 비교 수
export const TARGET = 500;          // 파일당 목표 판정 수 (비슷함 포함, 건너뛰기·되돌리기 제외)
export const MAX = 600;             // 안정되지 않아도 여기서 끝
export const STABLE_WINDOW = 100;   // 마지막 100판정 전후로 하위 30이 1개 이하 바뀌면 안정
export const REPEAT_P = 0.06;       // 다른 위원이 본 쌍 다시 보여 주기 (일치도)
// 단계 ph: 1 무작위 · 2 경계 집중 · 3 다시 보기 · 4 새 답안 따라잡기
// 답안 풀이 바뀌면(문항별 상위 100 갱신) 빠진 답안은 excluded로 넘김 → 순위 계산(fit)에는 남아 다른 답안의 기준점이 되고, 짝·하위 30에서는 빠짐

// votes: [{a, b, w}] (a, b = 익명 id, w = 'a' | 'b' | 't'); idx: id → 번호
export function fit(n, votes, idx, start) {
  const th = start ? start.slice() : new Array(n).fill(0);
  let H = new Array(n).fill(1 / 9);
  const J = [];
  for (const v of votes) {
    const i = idx.get(v.a), j = idx.get(v.b); if (i === undefined || j === undefined) continue;
    J.push([i, j, v.w === 'a' ? 1 : v.w === 'b' ? 0 : 0.5]);
  }
  for (let it = 0; it < 40; it++) {
    const g = th.map((t) => -t / 9); H = new Array(n).fill(1 / 9);
    for (const [i, j, s] of J) {
      const p = 1 / (1 + Math.exp(th[j] - th[i])); g[i] += s - p; g[j] -= s - p;
      const w = p * (1 - p); H[i] += w; H[j] += w;
    }
    let mx = 0; for (let i = 0; i < n; i++) { const d = g[i] / H[i]; th[i] += d; mx = Math.max(mx, Math.abs(d)); }
    if (mx < 1e-4) break;
  }
  return { th, se: H.map((h) => 1 / Math.sqrt(h)) };
}

export const Phi = (x) => 0.5 * (1 + erf(x / Math.SQRT2));
function erf(x) { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; }

// 하위(악필) K개 번호, 가장 악필부터
export function worst(th, active, K) { return active.slice().sort((a, b) => th[b] - th[a]).slice(0, K); }

const pk = (a, b) => (a < b ? a + '|' + b : b + '|' + a);

// 파일 상태 요약: 유효 판정, 답안별 비교 수, 쌍별 횟수
export function summarize(ids, votesAll, excluded) {
  const idx = new Map(ids.map((a, i) => [a, i]));
  const valid = votesAll.filter((v) => !v.undo && v.w !== 's' && idx.has(v.a) && idx.has(v.b));
  const cnt = new Array(ids.length).fill(0); const pairs = new Map();
  for (const v of valid) { cnt[idx.get(v.a)]++; cnt[idx.get(v.b)]++; const k = pk(v.a, v.b); pairs.set(k, (pairs.get(k) || 0) + 1); }
  const active = ids.map((_, i) => i).filter((i) => !excluded.has(ids[i]));
  const K = Math.round(active.length * K_FRAC);
  return { idx, valid, cnt, pairs, active, K };
}

// 끝났는지: 목표 수 + 최소 비교 + 안정 / 또는 MAX
export function status(ids, votesAll, excluded, opt = {}) {
  const target = opt.target || TARGET, max = opt.max || MAX;
  const S = summarize(ids, votesAll, excluded);
  const n = ids.length; const minCnt = S.active.length ? Math.min(...S.active.map((i) => S.cnt[i])) : 0;
  const phase = minCnt < PHASE1_MIN && S.valid.length < S.active.length * PHASE1_MIN / 2 + 60 ? 1 : 2;
  let stableDiff = null;
  if (S.valid.length >= STABLE_WINDOW + 50) {
    const sorted = S.valid.slice().sort((x, y) => (x.t || 0) - (y.t || 0));
    const A = fit(n, sorted, S.idx), B = fit(n, sorted.slice(0, sorted.length - STABLE_WINDOW), S.idx, A.th);
    const wa = new Set(worst(A.th, S.active, S.K)), wb = worst(B.th, S.active, S.K);
    stableDiff = wb.filter((i) => !wa.has(i)).length;
  }
  // 새로 들어온 답안까지 모두 최소 비교 수를 채워야 끝 (그 뒤 안정되거나 상한)
  const done = minCnt >= PHASE1_MIN && (S.valid.length >= max || (S.valid.length >= target && stableDiff !== null && stableDiff <= 1));
  return { valid: S.valid.length, minCnt, phase, stableDiff, done, K: S.K, active: S.active.length };
}

// 다음 쌍 고르기
// st = { ids, votes (모든 판정), excluded (Set 익명 id), me (uid), busy (다른 위원이 지금 보고 있는 [a,b] 목록), rnd }
export function nextPair(st) {
  const rnd = st.rnd || Math.random; const { ids } = st; const n = ids.length;
  const S = summarize(ids, st.votes, st.excluded);
  const mine = new Set(st.votes.filter((v) => v.u === st.me).map((v) => pk(v.a, v.b)));
  const busyCnt = new Array(n).fill(0); const busyPairs = new Set();
  for (const [a, b] of st.busy || []) { if (S.idx.has(a)) busyCnt[S.idx.get(a)]++; if (S.idx.has(b)) busyCnt[S.idx.get(b)]++; busyPairs.add(pk(a, b)); }
  const act = S.active; if (act.length < 2) return null;
  const ok = (i, j) => i !== j && !mine.has(pk(ids[i], ids[j])) && !busyPairs.has(pk(ids[i], ids[j]));
  const shuffle = (a) => { for (let k = a.length - 1; k > 0; k--) { const r = Math.floor(rnd() * (k + 1)); [a[k], a[r]] = [a[r], a[k]]; } return a; };
  const eff = (i) => S.cnt[i] + busyCnt[i];
  const minCnt = Math.min(...act.map((i) => S.cnt[i]));
  const phase1 = minCnt < PHASE1_MIN && S.valid.length < act.length * PHASE1_MIN / 2 + 60;

  if (phase1) {
    // 비교가 가장 적은 답안 + 역시 적은 답안 중 아직 안 붙은 상대
    const order = shuffle(act.slice()).sort((x, y) => eff(x) - eff(y));
    for (const i of order.slice(0, 10)) {
      const cands = shuffle(act.filter((j) => ok(i, j) && !S.pairs.has(pk(ids[i], ids[j])))).sort((x, y) => eff(x) - eff(y));
      if (cands.length) return { a: ids[i], b: ids[cands[0]], ph: 1 };
    }
  }

  // 따라잡기: 1단계가 끝난 뒤 새로 들어온 답안(비교 수 < 5)을 먼저 — 상대는 이미 자리 잡은 답안 중 무작위
  const lag = act.filter((i) => eff(i) < PHASE1_MIN);
  if (!phase1 && lag.length) {
    const lo = Math.min(...lag.map(eff)); const i = shuffle(lag.filter((x) => eff(x) === lo))[0];
    const cands = shuffle(act.filter((j) => ok(i, j) && S.cnt[j] >= PHASE1_MIN && !S.pairs.has(pk(ids[i], ids[j]))));
    if (cands.length) return { a: ids[i], b: ids[cands[0]], ph: 4 };
  }
  // 2단계: 경계(30위 언저리) 근처에서 아직 헷갈리는 답안
  const F = fit(n, S.valid, S.idx);
  // 다시 보기 쌍: 다른 위원이 한 번 판정한 쌍을 이 위원에게
  if (rnd() < (st.repeatP ?? REPEAT_P)) {
    const once = S.valid.filter((v) => v.u !== st.me && v.w !== 't' && S.pairs.get(pk(v.a, v.b)) === 1 && !mine.has(pk(v.a, v.b)) && !busyPairs.has(pk(v.a, v.b)) && !st.excluded.has(v.a) && !st.excluded.has(v.b));
    if (once.length) { const v = once[Math.floor(rnd() * once.length)]; return { a: v.a, b: v.b, ph: 3 }; }
  }
  const ord = act.slice().sort((x, y) => F.th[y] - F.th[x]);
  const K = S.K; const bnd = (F.th[ord[K - 1]] + F.th[ord[K]]) / 2;
  const unc = new Array(n).fill(0);
  for (const i of act) { const p = Phi((F.th[i] - bnd) / F.se[i]); unc[i] = Math.min(p, 1 - p); }
  const wts = act.map((i) => (unc[i] + 0.01) / (1 + busyCnt[i]));
  const tot = wts.reduce((x, y) => x + y, 0);
  for (let tries = 0; tries < 12; tries++) {
    let r = rnd() * tot, pick = act[act.length - 1];
    for (let k = 0; k < act.length; k++) { r -= wts[k]; if (r <= 0) { pick = act[k]; break; } }
    const i = pick;
    const near = act.filter((j) => ok(i, j)).sort((x, y) => {
      const sx = Math.abs(F.th[x] - F.th[i]) + 0.5 * (S.pairs.get(pk(ids[i], ids[x])) || 0);
      const sy = Math.abs(F.th[y] - F.th[i]) + 0.5 * (S.pairs.get(pk(ids[i], ids[y])) || 0);
      return sx - sy;
    }).slice(0, 4);
    if (near.length) return { a: ids[i], b: ids[near[Math.floor(rnd() * near.length)]], ph: 2 };
  }
  // 남은 쌍이 거의 없을 때: 아무 쌍
  for (let t = 0; t < 200; t++) { const i = act[Math.floor(rnd() * act.length)], j = act[Math.floor(rnd() * act.length)]; if (ok(i, j)) return { a: ids[i], b: ids[j], ph: 2 }; }
  return null;
}

// 일치도: 위원별 / 답안별로 최종 순서와 같은 쪽을 고른 비율, 다시 본 쌍의 일치 비율
export function agreement(ids, votesAll, excluded) {
  const S = summarize(ids, votesAll, excluded); const F = fit(ids.length, S.valid, S.idx);
  const byU = {}, byA = {};
  for (const v of S.valid) {
    if (v.w === 't') continue;
    const i = S.idx.get(v.a), j = S.idx.get(v.b); const modelA = F.th[i] >= F.th[j];
    const agree = (v.w === 'a') === modelA ? 1 : 0;
    (byU[v.u] = byU[v.u] || [0, 0]); byU[v.u][0] += agree; byU[v.u][1]++;
    for (const x of [v.a, v.b]) { (byA[x] = byA[x] || [0, 0]); byA[x][0] += agree; byA[x][1]++; }
  }
  const grp = new Map(); for (const v of S.valid) { if (v.w === 't') continue; const k = pk(v.a, v.b); const win = v.w === 'a' ? v.a : v.b; (grp.get(k) || grp.set(k, []).get(k)).push({ u: v.u, win }); }
  let rs = 0, rn = 0; for (const g of grp.values()) for (let x = 0; x < g.length; x++) for (let y = x + 1; y < g.length; y++) if (g[x].u !== g[y].u) { rn++; rs += g[x].win === g[y].win ? 1 : 0; }
  return { fit: F, idx: S.idx, byU, byA, repeat: { same: rs, n: rn } };
}
