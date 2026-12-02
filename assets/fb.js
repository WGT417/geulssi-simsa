// Firebase 연결 (익명 로그인 + 위원 코드). 규칙은 파이어베이스_서버/database.rules.json
// raters/<uid> = {code, t}  → 코드가 codes/<code>에 있어야만 써짐 → 그 뒤에만 열쇠·판정을 읽을 수 있음
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js';
import { getDatabase, ref, get, set, update, push, remove, onValue, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-database.js';

const app = initializeApp(window.FIREBASE);
const auth = getAuth(app);
const db = getDatabase(app);
const userP = new Promise((res) => onAuthStateChanged(auth, (u) => { if (u) res(u); }));
signInAnonymously(auth).catch((e) => console.warn('auth', e.code));
const T = (p, ms = 15000) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
const val = (s) => s.val();

export const api = {
  kind: 'firebase',
  async uid() { return (await T(userP)).uid; },
  // 이 기기가 이미 위원으로 등록돼 있으면 {code, name, role}
  async whoami() {
    const u = await this.uid();
    const r = val(await T(get(ref(db, `raters/${u}`)))); if (!r || !r.code) return null;
    try { const c = val(await T(get(ref(db, `codes/${r.code}`)))); return c ? { code: r.code, name: c.name, role: c.role } : null; } catch { return null; }
  },
  async login(code) {
    const u = await this.uid();
    try { await T(set(ref(db, `raters/${u}`), { code, t: serverTimestamp() })); } catch (e) { return null; }
    return this.whoami();
  },
  async logout() { const u = await this.uid(); await T(remove(ref(db, `raters/${u}`))).catch(() => {}); },
  async contentKey() { return val(await T(get(ref(db, 'secret/contentKey')))); },
  on(path, cb) { return onValue(ref(db, path), (s) => cb(s.val()), (e) => console.warn('listen', path, e.code)); },
  async claim(f, pair) { const u = await this.uid(); return set(ref(db, `claims/${f}/${u}`), pair ? { a: pair.a, b: pair.b, t: serverTimestamp() } : null); },
  async vote(f, rec) { const u = await this.uid(); const r = push(ref(db, `votes/${f}`)); await T(set(r, { ...rec, u, t: serverTimestamp() })); return r.key; },
  async undo(f, key) { return T(update(ref(db, `votes/${f}/${key}`), { undo: true })); },
  async markDone(f, info) { return set(ref(db, `done/${f}`), { ...info, t: serverTimestamp() }).catch(() => {}); },
  async report(f, a, why) { const u = await this.uid(); return T(set(ref(db, `reports/${f}/${a}/${u}`), { why, t: serverTimestamp() })); },
  async presence(f, n) { const u = await this.uid(); return set(ref(db, `presence/${u}`), { f: f || '', n: n || 0, t: serverTimestamp() }).catch(() => {}); },
  // 교사
  async setDone(f, on) { return T(set(ref(db, `done/${f}`), on ? { by: 'admin', t: serverTimestamp() } : null)); },
  async clearReport(f, a) { return T(remove(ref(db, `reports/${f}/${a}`))); },
  async hide(f, a, on) { return T(set(ref(db, `hidden/${f}/${a}`), on ? { t: serverTimestamp() } : null)); },
  async setOpen(on) { return T(set(ref(db, 'ctrl/open'), !!on)); },
  now() { return Date.now(); },
};
