// 글씨 심사 위원회 — 화면
import * as C from './core.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');
const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const useMock = local && (new URLSearchParams(location.search).has('mock') || !window.FIREBASE);
let api;
const st = {
  me: null, who: null, man: null, key: null, ctrl: { open: true }, done: {}, reports: {}, hidden: {}, votes: {}, claims: {},
  cur: null, pair: null, shownAt: 0, last: null, busy: false, cache: new Map(), off: [], fileOff: [], preview: false, lastPres: 0,
};
const cntKey = () => 'akpil-count-' + st.me;
const myCount = () => (st.preview ? st.demoCount || 0 : +(localStorage.getItem(cntKey()) || 0));
const addCount = (d) => localStorage.setItem(cntKey(), Math.max(0, myCount() + d));

function toast(msg, cls = '', ms = 2200) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const t = document.createElement('div'); t.className = 'toast ' + cls; t.textContent = msg; document.body.append(t);
  setTimeout(() => t.remove(), ms);
}
function modal(html) {
  const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="box">${html}</div>`; document.body.append(m);
  m.addEventListener('click', (e) => { if (e.target === m) m.remove(); }); return m;
}
// ───────── 홈 화면 설치 (PWA)
const ua = navigator.userAgent;
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const inApp = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\//i.test(ua);
const iosSafari = isIOS && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|KAKAOTALK/i.test(ua);
const touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; drawInstall(); });
window.addEventListener('appinstalled', () => { installEvt = null; drawInstall(); toast('홈 화면에 설치했어요. 이제 아이콘으로 들어오면 돼요', 'gold', 3500); });
function installHint(mode) {
  if (standalone) return '';
  if (installEvt) return '<button class="inst">📲 홈 화면에 설치</button>';
  if (mode === 'button' || !touch) return '';
  if (inApp) return '<p class="small">홈 화면에 설치하려면 오른쪽 위 메뉴에서 <b>다른 브라우저로 열기</b>를 누르세요.</p>';
  if (iosSafari) return '<p class="small">홈 화면에 설치: 아래쪽 <b>공유</b> 버튼 → <b>홈 화면에 추가</b>. 설치한 앱에서는 코드를 한 번 더 넣어요.</p>';
  if (isIOS) return '<p class="small">아이폰은 <b>Safari</b>로 열어야 홈 화면에 설치할 수 있어요.</p>';
  return '<p class="small">브라우저 메뉴(⋮)에서 <b>홈 화면에 추가</b>(또는 앱 설치)를 누르면 앱처럼 쓸 수 있어요.</p>';
}
function drawInstall() {
  document.querySelectorAll('.install').forEach((el) => {
    el.innerHTML = installHint(el.dataset.mode);
    const b = el.querySelector('.inst'); if (b) b.onclick = async () => { const e = installEvt; if (!e) return; e.prompt(); try { await e.userChoice; } catch {} installEvt = null; drawInstall(); };
  });
}

const loading = () => { app.innerHTML = '<div class="center"><div class="spinner"></div></div>'; };

// ───────── 시작 · 로그인
async function boot() {
  // 이미 열린 창에서 개인 링크(#c=코드)를 열면 브라우저가 페이지를 다시 읽지 않으므로 직접 다시 읽음
  window.addEventListener('hashchange', () => { if (/c=[A-Za-z0-9]+/.test(location.hash)) location.reload(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  loading();
  try { api = (await import(useMock ? './mock.js' : './fb.js')).api; } catch (e) { return fatal('연결 모듈을 불러오지 못했어요. 새로고침해 주세요.'); }
  try { st.me = await api.uid(); } catch { return fatal('서버에 연결하지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.'); }
  const m = location.hash.match(/c=([A-Za-z0-9]+)/); const hashCode = m ? m[1].toUpperCase() : '';
  if (m) history.replaceState(null, '', location.pathname + location.search);
  let who = await api.whoami().catch(() => null);
  if (who && hashCode && who.code !== hashCode) who = null;
  if (!who) return loginScreen(hashCode);
  enter(who);
}
function fatal(msg) { app.innerHTML = `<div class="center"><div class="hero"><span class="woogyeom">우겸T</span><h1>잠깐!</h1><p class="lead">${esc(msg)}</p><button class="primary big" onclick="location.reload()">새로고침</button></div></div>`; }

function loginScreen(code) {
  app.innerHTML = `<div class="center"><div class="hero">
    <span class="woogyeom">우겸T</span>
    <h1>글씨 심사 위원회</h1>
    <p class="lead">두 답안을 보고 더 알아보기 힘든 글씨를 골라 주세요.<br>위원 여러분의 판정이 모여 순위가 만들어져요.</p>
    <input type="text" id="code" maxlength="10" placeholder="위원 코드 8자리" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(code)}">
    <p class="small" style="margin:6px 0 0">${code ? '개인 링크의 코드가 들어가 있어요.' : '선생님이 준 개인 링크로 들어오면 코드가 저절로 들어가요.'}</p>
    <div class="pledge">위원 약속
      <label><input type="checkbox" class="pl"> 답안은 누구 것인지 모르게 나와요. 짐작이 가도 말하거나 적지 않을게요.</label>
      <label><input type="checkbox" class="pl"> 화면을 찍거나 저장하지 않고, 코드를 다른 사람에게 주지 않을게요.</label>
    </div>
    <button class="primary big" id="go">입장하기</button>
    <p class="err" id="err"></p>
    <div class="install"></div>
  </div></div>`;
  drawInstall();
  const go = async () => {
    const c = $('#code').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!c) return ($('#err').textContent = '선생님께 받은 위원 코드를 넣어 주세요.');
    if ([...document.querySelectorAll('.pl')].some((x) => !x.checked)) return ($('#err').textContent = '위원 약속 두 가지에 체크해 주세요.');
    $('#go').disabled = true; $('#err').textContent = '';
    const who = await api.login(c).catch(() => null);
    $('#go').disabled = false;
    if (!who) return ($('#err').textContent = '코드가 맞지 않아요. 선생님께 받은 코드를 다시 확인해 주세요.');
    enter(who);
  };
  $('#go').onclick = go; $('#code').onkeydown = (e) => { if (e.key === 'Enter') go(); };
}

async function enter(who) {
  st.who = who; loading();
  try {
    st.man = await (await fetch('data/manifest.json', { cache: 'no-cache' })).json();
    const k = await api.contentKey(); if (!k) throw new Error('nokey');
    st.key = await crypto.subtle.importKey('raw', Uint8Array.from(atob(k.trim()), (c) => c.charCodeAt(0)), 'AES-GCM', false, ['decrypt']);
  } catch (e) { console.warn(e); return fatal('자료를 불러오지 못했어요. 새로고침해 주세요.'); }
  if (who.role === 'admin') return adminScreen();
  if (who.role === 'demo') { st.preview = true; st.demo = true; st.demoCount = 0; }
  startJudging();
}

// ───────── 그림 (암호 풀기)
function img(f, a) {
  const k = f + '/' + a; if (st.cache.has(k)) return st.cache.get(k);
  const p = (async () => {
    const r = await fetch(`img/${f}/${a}.bin`); if (!r.ok) throw new Error('img ' + r.status);
    const buf = await r.arrayBuffer();
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, st.key, buf.slice(12));
    return URL.createObjectURL(new Blob([pt], { type: 'image/jpeg' }));
  })();
  p.catch(() => st.cache.delete(k));
  st.cache.set(k, p);
  if (st.cache.size > 40) { const [k0, p0] = st.cache.entries().next().value; st.cache.delete(k0); p0.then((u) => setTimeout(() => URL.revokeObjectURL(u), 60000)).catch(() => {}); }
  return p;
}
const fileOf = (f) => st.man.files.find((x) => x.id === f);
// 빠진 답안(문항별 상위 100에서 밀려남, manifest out:1)은 짝·하위 30에서 빠지고 순위 계산에는 기준점으로 남음
const outIds = (f) => (st.man.files.find((x) => x.id === f)?.ans || []).filter((x) => x.out).map((x) => x.a);
const excluded = (f) => new Set([...Object.keys(st.reports[f] || {}), ...Object.keys(st.hidden[f] || {}), ...outIds(f)]);
const fileMax = (f) => st.man.files.find((x) => x.id === f)?.max || C.MAX;
// 답안 풀이 바뀌면 DB ctrl/ver 를 올림 → 열려 있는 화면은 새 파일을 받아 다시 시작
async function checkVer(v) {
  const want = v && v.ver ? +v.ver : 0; const have = (st.man && st.man.ver) || 1;
  if (!want || want <= have) return;
  const k = 'akpil-reload-' + want; const n = +(sessionStorage.getItem(k) || 0); if (n >= 2) return; sessionStorage.setItem(k, n + 1);
  try { await Promise.all(['./', 'index.html', 'assets/app.js', 'assets/core.js', 'assets/fb.js', 'assets/style.css', 'assets/config.js', 'data/manifest.json'].map((u) => fetch(u, { cache: 'reload' }))); } catch {}
  location.reload();
}
const votesOf = (f) => Object.entries(st.votes[f] || {}).map(([k, v]) => ({ k, ...v }));

// ───────── 판정
function startJudging() {
  st.off.forEach((u) => u && u()); st.off = [];
  let first = true;
  const onChange = () => { if (!first) route(); };
  st.off.push(api.on('ctrl', (v) => { st.ctrl = v || { open: true }; checkVer(v); onChange(); }));
  st.off.push(api.on('done', (v) => { st.done = v || {}; onChange(); }));
  st.off.push(api.on('reports', (v) => { st.reports = v || {}; if (st.pair && excluded(st.pair.f).has(st.pair.a) + excluded(st.pair.f).has(st.pair.b)) newPair(); }));
  st.off.push(api.on('hidden', (v) => { st.hidden = v || {}; }));
  setTimeout(() => { first = false; route(); }, 400);
  document.onkeydown = (e) => {
    if (!st.pair || document.querySelector('.modal, .zoombox')) return;
    const k = e.key;
    if (k === '1' || k === 'ArrowLeft' || k === 'ArrowUp') choose('a');
    else if (k === '2' || k === 'ArrowRight' || k === 'ArrowDown') choose('b');
    else if (k === '3' || k === ' ') { e.preventDefault(); choose('t'); }
    else if (k === '0') choose('s');
    else if (k === 'Backspace') undo();
  };
}

function route() {
  if (st.ctrl && st.ctrl.open === false && !st.demo) { st.pair = null; return closedScreen(); }
  const next = st.man.files.find((f) => !st.done[f.id]);
  if (!next) { st.pair = null; if (st.cur) api.claim(st.cur, null); return finalScreen(); }
  if (next.id !== st.cur) {
    const prev = st.cur; st.cur = next.id; st.pair = null;
    if (prev) { api.claim(prev, null); toast(`${fileOf(prev).label} 끝! 다음 문항으로 넘어가요`, 'gold', 2600); }
    st.fileOff.forEach((u) => u && u()); st.fileOff = [];
    let ready = 0; const go = () => { if (++ready === 2) { judgeScreen(); newPair(); } };
    st.fileOff.push(api.on(`votes/${next.id}`, (v) => { st.votes[next.id] = v || {}; if (ready < 2) go(); else updateHead(); }));
    st.fileOff.push(api.on(`claims/${next.id}`, (v) => { st.claims[next.id] = v || {}; if (ready < 2) go(); }));
  } else if (!document.querySelector('.judge')) { judgeScreen(); newPair(); }
}

function closedScreen() {
  app.innerHTML = `<div class="center"><div class="hero"><span class="woogyeom">우겸T</span><h1>지금은 쉬는 시간</h1>
  <p class="lead">선생님이 심사를 열면 바로 이어서 할 수 있어요.</p><div class="stat"><div><b>${myCount()}</b><span>내 판정</span></div></div><div class="install"></div></div></div>`;
  drawInstall();
}
function finalScreen() {
  app.innerHTML = `<div class="center"><div class="hero"><span class="woogyeom">우겸T</span><div class="badge">🏅</div><h1>심사 완료!</h1>
  <p class="lead">${st.man.files.length}개 문항 심사가 모두 끝났어요.<br>꼼꼼하게 봐 줘서 고마워요, ${esc(st.who.name)} 위원님.</p>
  <div class="stat"><div><b>${myCount()}</b><span>내 판정</span></div><div><b>${st.man.files.length}</b><span>끝낸 문항</span></div></div>
  <p class="small">이 창은 닫아도 돼요.</p></div></div>`;
}

function judgeScreen() {
  app.innerHTML = `<div class="judge">
    ${st.demo ? '<div class="demo">시연 모드 · 판정이 저장되지 않아요</div>' : ''}
    <div class="jhead">
      <div class="row"><span class="file" id="hfile"></span><span id="hno"></span><span class="me" id="hme"></span></div>
      <div class="bar"><i id="hbar" style="width:0"></i></div>
      <div class="row" style="margin-top:4px;opacity:.85"><span id="hsub"></span><span>${esc(st.who.name)}${st.preview && !st.demo ? ' · 미리보기(저장 안 함)' : ''}</span></div>
    </div>
    <div class="q">어느 쪽 글씨가 더 알아보기 힘든가요?</div>
    <div class="pair">
      <div class="card loading" id="ca"><div class="cap"><span class="tag">A</span><button class="zoom" data-z="a">크게 보기</button></div><div class="scroll"><img alt="답안 A" id="ia"></div></div>
      <div class="card loading" id="cb"><div class="cap"><span class="tag">B</span><button class="zoom" data-z="b">크게 보기</button></div><div class="scroll"><img alt="답안 B" id="ib"></div></div>
    </div>
    <div class="btns"><button class="pick" data-w="a">A가 더 악필</button><button class="pick" data-w="b">B가 더 악필</button></div>
    <div class="btns2"><button data-w="t">비슷함</button><button data-w="s">건너뛰기</button><button id="undo">되돌리기</button></div>
    <div class="foot"><button class="link" id="help">판정 기준</button>·<button class="link danger" id="rep">이름·학번이 보여요</button>${st.preview && !st.demo ? '·<button class="link" id="back">교사 화면</button>' : ''}<span class="install" data-mode="button"></span></div>
  </div>`;
  app.querySelectorAll('[data-w]').forEach((b) => (b.onclick = () => choose(b.dataset.w)));
  $('#undo').onclick = undo; $('#help').onclick = help; $('#rep').onclick = reportDialog;
  if ($('#back')) $('#back').onclick = () => { st.preview = false; st.fileOff.forEach((u) => u && u()); st.off.forEach((u) => u && u()); st.cur = null; adminScreen(); };
  app.querySelectorAll('[data-z]').forEach((b) => (b.onclick = () => zoom(b.dataset.z)));
  app.querySelectorAll('.card img').forEach((im) => (im.onclick = () => zoom(im.id === 'ia' ? 'a' : 'b')));
  window.onresize = fitImages;
  drawInstall();
  updateHead();
  if (st.demo ? !st.demoHelp : !localStorage.getItem('akpil-help-seen')) { if (st.demo) st.demoHelp = true; else localStorage.setItem('akpil-help-seen', '1'); help(); }
}

function updateHead() {
  if (!$('#hfile') || !st.cur) return;
  const f = fileOf(st.cur); const idx = st.man.files.indexOf(f);
  const s = C.summarize(f.ans.map((x) => x.a), votesOf(st.cur), excluded(st.cur));
  const n = s.valid.length;
  $('#hfile').textContent = f.label + ' 문항'; $('#hno').textContent = `${idx + 1} / ${st.man.files.length}`;
  $('#hme').textContent = `내 판정 ${myCount()}`;
  $('#hbar').style.width = Math.min(100, (n / C.TARGET) * 100) + '%';
  $('#hsub').textContent = n < C.TARGET ? `이 문항 위원 전체 ${n} / ${C.TARGET}` : `이 문항 ${n}판정 · 순위가 안정되면 끝나요`;
}

function busyPairs(f) {
  const now = api.now();
  return Object.entries(st.claims[f] || {}).filter(([u, c]) => u !== st.me && c && c.a && now - (c.t || 0) < 120000).map(([, c]) => [c.a, c.b]);
}

async function newPair(force) {
  const f = st.cur; if (!f) return;
  const F = fileOf(f); const ids = F.ans.map((x) => x.a);
  let p = force || C.nextPair({ ids, votes: votesOf(f), excluded: excluded(f), me: st.me, busy: busyPairs(f) });
  if (!p) { st.pair = null; toast('이 문항에서 더 볼 쌍이 없어요. 잠시 기다려 주세요'); return; }
  if (!force && Math.random() < 0.5) p = { ...p, a: p.b, b: p.a };
  st.pair = { f, ...p };
  if (!st.preview) api.claim(f, st.pair);
  showPair();
}

async function showPair() {
  const p = st.pair; const F = fileOf(p.f);
  const A = F.ans.find((x) => x.a === p.a), B = F.ans.find((x) => x.a === p.b);
  for (const [id, x] of [['a', A], ['b', B]]) { const c = $('#c' + id); c.classList.add('loading'); c.classList.remove('picked'); const im = $('#i' + id); im.removeAttribute('src'); im.style.width = '0'; im.dataset.w = x.w; }
  app.querySelectorAll('.pick').forEach((b) => b.classList.add('wait'));
  st.shownAt = Infinity;
  try {
    const [ua, ub] = await Promise.all([img(p.f, p.a), img(p.f, p.b)]);
    if (st.pair !== p) return;
    $('#ia').src = ua; $('#ib').src = ub;
    await Promise.all([$('#ia').decode().catch(() => {}), $('#ib').decode().catch(() => {})]);
    if (st.pair !== p) return;
    $('#ca').classList.remove('loading'); $('#cb').classList.remove('loading');
    $('#ca .scroll').scrollTop = 0; $('#cb .scroll').scrollTop = 0;
    fitImages(); st.shownAt = Date.now();
    setTimeout(() => { if (st.pair === p) app.querySelectorAll('.pick').forEach((b) => b.classList.remove('wait')); }, 350);
  } catch (e) { console.warn(e); toast('그림을 불러오지 못했어요. 다른 쌍을 보여 줄게요'); setTimeout(() => newPair(), 800); return; }
  prefetch();
}
// 두 답안을 같은 배율로 (카드 폭에 더 넓은 답안을 맞춤)
function fitImages() {
  const ia = $('#ia'), ib = $('#ib'); if (!ia || !ib || !st.pair) return;
  const cw = Math.min($('#ca .scroll').clientWidth, $('#cb .scroll').clientWidth) - 8;
  const wa = +ia.dataset.w, wb = +ib.dataset.w; const s = Math.min(1.2, cw / Math.max(wa, wb));
  ia.style.width = Math.round(wa * s) + 'px'; ib.style.width = Math.round(wb * s) + 'px';
}
function prefetch() {
  const f = st.cur; const F = fileOf(f); if (!F) return;
  const busy = busyPairs(f); if (st.pair) busy.push([st.pair.a, st.pair.b]);
  const p = C.nextPair({ ids: F.ans.map((x) => x.a), votes: votesOf(f), excluded: excluded(f), me: st.me, busy });
  if (p) { img(f, p.a).catch(() => {}); img(f, p.b).catch(() => {}); }
}

async function choose(w) {
  const p = st.pair; if (!p || st.busy) return;
  if (st.shownAt === Infinity) return;
  const ms = Date.now() - st.shownAt;
  if (ms < 350 && w !== 's') return; // 그림이 뜨자마자 눌린 것(두 번 누름 등)은 무시
  st.busy = true;
  if (w === 'a' || w === 'b') $('#c' + w).classList.add('picked');
  try {
    if (!st.preview) {
      const key = await api.vote(p.f, { a: p.a, b: p.b, w, ph: p.ph, ms: Math.min(ms, 600000) });
      st.last = { f: p.f, key, pair: p, w, t: Date.now() };
      if (w !== 's') { addCount(1); const c = myCount(); if (c % 50 === 0) toast(`판정 ${c}개 돌파! 고마워요`, 'gold'); }
      if (Date.now() - st.lastPres > 20000) { st.lastPres = Date.now(); api.presence(p.f, myCount()); }
      checkDone(p.f);
    } else { st.last = { f: p.f, key: null, pair: p, w, t: Date.now() }; if (w !== 's') st.demoCount = (st.demoCount || 0) + 1; }
  } catch (e) { st.busy = false; $('#c' + w)?.classList.remove('picked'); return toast('저장이 안 됐어요. 인터넷을 확인하고 다시 눌러 주세요'); }
  st.busy = false;
  updateHead();
  if (st.cur === p.f) newPair();
}
let doneCheckN = 0;
function checkDone(f) {
  const F = fileOf(f); const ids = F.ans.map((x) => x.a); const vs = votesOf(f);
  const n = vs.filter((v) => !v.undo && v.w !== 's').length; if (n < C.TARGET) return;
  if (++doneCheckN % 4 && n < C.MAX) return;
  const s = C.status(ids, vs, excluded(f), { max: fileMax(f) });
  if (s.done) api.markDone(f, { n: s.valid, diff: s.stableDiff ?? -1 });
}
async function undo() {
  const L = st.last; if (!L || Date.now() - L.t > 9 * 60000) return toast('되돌릴 판정이 없어요');
  if (L.f !== st.cur) return toast('지난 문항의 판정은 되돌릴 수 없어요');
  st.last = null;
  try { if (L.key) await api.undo(L.f, L.key); } catch { return toast('되돌리지 못했어요'); }
  if (L.w !== 's') { if (L.key) addCount(-1); else if (st.preview) st.demoCount = Math.max(0, (st.demoCount || 0) - 1); }
  toast('방금 판정을 지웠어요. 다시 골라 주세요');
  updateHead(); newPair({ a: L.pair.a, b: L.pair.b, ph: L.pair.ph });
}
function help() {
  const m = modal(`<h2>판정 기준</h2>
    <p>오래 읽지 말고, <b>딱 봤을 때 더 알아보기 힘든 글씨</b>를 바로 고르면 돼요.</p>
    <ul><li>글자 모양을 알아보기 어렵다</li><li>획이 뭉개지거나 날려 썼다</li><li>글자 크기·간격이 들쭉날쭉하다</li><li>줄을 벗어나 삐뚤빼뚤하다</li></ul>
    <p><b>보지 않는 것</b>: 내용이 맞는지, 맞춤법, 글의 길이, 연필 진하기. 글씨가 얼마나 읽기 힘든지만 봐요.</p>
    <p>둘이 거의 같으면 <b>비슷함</b>, 그림이 잘 안 보이거나 판단이 어려우면 <b>건너뛰기</b>. 잘못 눌렀으면 <b>되돌리기</b>.</p>
    <p>답안 안에 이름이나 학번이 보이면 <b>이름·학번이 보여요</b>를 눌러 주세요. 바로 숨겨져요.</p>
    <p class="small">PC: 1 = A, 2 = B, 3 = 비슷함, 0 = 건너뛰기, ← → 도 돼요.</p>
    <div class="row"><button class="primary">알겠어요</button></div>`);
  $('button', m).onclick = () => m.remove();
}
function reportDialog() {
  const p = st.pair; if (!p) return;
  const m = modal(`<h2>이름·학번이 보이는 답안</h2><p>어느 답안에서 보이나요? 신고하면 선생님이 확인할 때까지 그 답안은 아무에게도 나오지 않아요.</p>
    <div class="row"><button data-r="a">A</button><button data-r="b">B</button><button data-r="">취소</button></div>`);
  m.querySelectorAll('[data-r]').forEach((b) => (b.onclick = async () => {
    m.remove(); if (!b.dataset.r) return;
    const id = b.dataset.r === 'a' ? p.a : p.b;
    if (!st.preview) { try { await api.report(p.f, id, 'name'); } catch { return toast('신고가 저장되지 않았어요. 다시 눌러 주세요'); } }
    toast(st.demo ? '시연이라 신고는 저장되지 않아요' : '신고했어요. 고마워요'); newPair();
  }));
}
async function zoom(side) {
  const p = st.pair; if (!p) return;
  const u = await img(p.f, side === 'a' ? p.a : p.b);
  const z = document.createElement('div'); z.className = 'zoombox'; z.innerHTML = `<button class="close">닫기</button><img src="${u}" alt="크게 보기">`;
  document.body.append(z); $('.close', z).onclick = () => z.remove();
}

// ───────── 교사 화면
function adminScreen() {
  st.off.forEach((u) => u && u()); st.off = []; document.onkeydown = null; window.onresize = null;
  const D = { votes: {}, raters: {}, codes: {}, presence: {}, reports: {}, hidden: {}, done: {}, ctrl: { open: true } };
  let timer = null; const later = () => { clearTimeout(timer); timer = setTimeout(draw, 700); };
  for (const k of Object.keys(D)) st.off.push(api.on(k, (v) => { D[k] = v || (k === 'ctrl' ? { open: true } : {}); if (k === 'ctrl') checkVer(v); later(); }));
  app.innerHTML = `<div class="admin"><h1><span class="woogyeom">우겸T</span> 글씨 심사 위원회 · 교사 화면</h1><div id="adm"><div class="spinner"></div></div></div>`;
  const nameOf = (u) => { const r = D.raters[u]; const c = r && D.codes[r.code]; return c ? c.name : r ? '(지운 코드)' : '?'; };
  const imgsDone = new Map();
  function draw() {
    const now = api.now(); const files = st.man.files;
    const rows = files.map((f) => {
      const ids = f.ans.map((x) => x.a); const ex = new Set([...Object.keys(D.reports[f.id] || {}), ...Object.keys(D.hidden[f.id] || {}), ...outIds(f.id)]);
      const vs = Object.entries(D.votes[f.id] || {}).map(([k, v]) => ({ k, ...v }));
      const s = vs.length ? C.status(ids, vs, ex, { max: f.max || C.MAX }) : { valid: 0, minCnt: 0, phase: 1, stableDiff: null, done: false };
      return { f, ids, ex, vs, s, done: !!D.done[f.id] };
    });
    const cur = rows.find((r) => !r.done);
    const total = rows.reduce((x, r) => x + r.s.valid, 0);
    const active = Object.values(D.presence).filter((p) => now - (p.t || 0) < 120000).length;
    const nRep = Object.values(D.reports).reduce((x, f) => x + Object.keys(f || {}).length, 0);
    // 위원별
    const U = {};
    for (const r of rows) {
      if (!r.vs.length) continue;
      const ag = r.s.valid >= 30 ? C.agreement(r.ids, r.vs, r.ex) : { byU: {} };
      for (const v of r.vs) {
        const nm = nameOf(v.u); const x = (U[nm] = U[nm] || { n: 0, skip: 0, undo: 0, ms: [], ag: [0, 0], last: 0, first: 0, dec: 0 });
        if (v.undo) { x.undo++; continue; } if (v.w === 's') x.skip++; else x.n++; if (v.w === 'a' || v.w === 'b') { x.dec++; if (v.w === 'a') x.first++; } if (v.ms) x.ms.push(v.ms); x.last = Math.max(x.last, v.t || 0);
      }
      for (const [u, a] of Object.entries(ag.byU)) { const nm = nameOf(u); if (U[nm]) { U[nm].ag[0] += a[0]; U[nm].ag[1] += a[1]; } }
    }
    const med = (a) => { if (!a.length) return '-'; const b = a.slice().sort((x, y) => x - y); return (b[Math.floor(b.length / 2)] / 1000).toFixed(1) + '초'; };
    const ago = (t) => { if (!t) return '-'; const m = Math.round((now - t) / 60000); return m < 1 ? '방금' : m < 60 ? m + '분 전' : Math.round(m / 60) + '시간 전'; };
    const reps = [];
    for (const [f, as] of Object.entries(D.reports)) for (const [a, by] of Object.entries(as || {})) reps.push({ f, a, by: Object.entries(by || {}).map(([u, x]) => ({ n: nameOf(u), t: x.t })) });
    const hid = []; for (const [f, as] of Object.entries(D.hidden)) for (const a of Object.keys(as || {})) hid.push({ f, a });
    $('#adm').innerHTML = `
      <div class="tools" style="margin-bottom:10px">
        <span class="pill ${D.ctrl.open === false ? 'off' : 'on'}">${D.ctrl.open === false ? '심사 닫힘' : '심사 열림'}</span>
        <button id="tog">${D.ctrl.open === false ? '심사 열기' : '심사 닫기 (쉬는 시간)'}</button>
        <button id="csv">판정 원자료 CSV 내려받기</button>
        <button id="pv">학생 화면 미리보기</button>
      </div>
      <div class="metrics">
        <div><span>위원 전체 판정</span><b>${total.toLocaleString()}</b><span>목표 약 ${(files.length * C.TARGET).toLocaleString()}~${(files.length * C.MAX).toLocaleString()}</span></div>
        <div><span>끝난 문항</span><b>${rows.filter((r) => r.done).length} / ${files.length}</b><span>${cur ? '지금 ' + cur.f.label : '모두 끝'}</span></div>
        <div><span>지금 접속 (2분 안)</span><b>${active}명</b></div>
        <div><span>이름 신고</span><b style="color:${nRep ? 'var(--red)' : 'inherit'}">${nRep}</b></div>
      </div>
      ${reps.length ? `<h2>이름·학번 신고 (확인 필요)</h2><div class="reports">${reps.map((r) => `<div class="r"><b>${esc(fileOf(r.f).label)}</b> · 답안 ${esc(r.a)} · 신고: ${r.by.map((b) => esc(b.n) + ' ' + ago(b.t)).join(', ')}
        <img data-img="${r.f}/${r.a}" alt="신고된 답안"><div class="tools"><button data-ok="${r.f}/${r.a}">문제 없음 (다시 쓰기)</button><button data-hide="${r.f}/${r.a}">계속 숨기기</button></div></div>`).join('')}</div>` : ''}
      <h2>위원</h2>
      <table class="t"><tr><th>위원</th><th>판정</th><th>건너뜀</th><th>되돌림</th><th>중간 판정 시간</th><th>A(위) 고른 비율</th><th>일치도</th><th>마지막</th></tr>
        ${Object.entries(U).sort((a, b) => b[1].n - a[1].n).map(([nm, x]) => `<tr><td>${esc(nm)}</td><td>${x.n}</td><td>${x.skip}</td><td>${x.undo}</td><td>${med(x.ms)}</td><td>${x.dec ? Math.round((100 * x.first) / x.dec) + '%' : '-'}</td><td>${x.ag[1] ? Math.round((100 * x.ag[0]) / x.ag[1]) + '%' : '-'}</td><td>${ago(x.last)}</td></tr>`).join('') || '<tr><td colspan="8" class="small">아직 판정이 없어요</td></tr>'}
      </table>
      <p class="small">첫인상으로 고르기 때문에 판정 시간은 1~2초로 짧아도 괜찮아요. 대충 누르는지는 이렇게 봐요: <b>A(위) 고른 비율</b>이 80% 넘거나 20% 아래면 한쪽만 누르는 것(A·B 자리는 무작위라 보통 50% 안팎), <b>일치도</b>(그 위원이 고른 쪽이 위원 전체 순위와 같은 비율)가 다른 위원보다 많이 낮으면(예: 65% 아래) 살펴보세요.</p>
      <h2>문항별 진행</h2>
      <table class="t"><tr><th>문항</th><th>판정</th><th>진행</th><th>상태</th><th></th></tr>
        ${rows.map((r) => `<tr class="${cur && r === cur ? 'cur' : ''}"><td>${esc(r.f.label)}</td><td>${r.s.valid}</td>
          <td><div class="mini"><i class="${r.done ? 'ok' : ''}" style="width:${Math.min(100, (r.s.valid / C.TARGET) * 100)}%"></i></div></td>
          <td>${r.done ? '<span class="pill on">끝</span>' : r.s.valid === 0 ? '<span class="small">대기</span>' : r.s.phase === 1 ? `1단계 (최소 비교 ${r.s.minCnt}/${C.PHASE1_MIN})` : `2단계${r.s.stableDiff != null ? ' · 최근 100판정에 하위 30 바뀜 ' + r.s.stableDiff + '개' : ''}`}${r.ex.size ? ` · 숨김 ${r.ex.size}` : ''}</td>
          <td>${r.done ? `<button data-reopen="${r.f.id}">다시 열기</button>` : r.s.valid ? `<button data-finish="${r.f.id}">여기서 끝내기</button>` : ''}</td></tr>`).join('')}
      </table>
      ${hid.length ? `<h2>숨긴 답안</h2><div class="tools">${hid.map((h) => `<button data-unhide="${h.f}/${h.a}">${esc(fileOf(h.f).label)} ${esc(h.a)} 다시 보이기</button>`).join('')}</div>` : ''}
      <p class="small" style="margin-top:20px">화면은 실시간으로 바뀌어요. 하위 30% PDF와 목록은 선생님 PC에서 내보내기 스크립트로 만들어요.</p>`;
    $('#tog').onclick = () => api.setOpen(D.ctrl.open === false);
    $('#csv').onclick = () => downloadCsv(D, nameOf);
    $('#pv').onclick = () => { st.preview = true; st.off.forEach((u) => u && u()); st.off = []; st.cur = null; startJudging(); };
    app.querySelectorAll('[data-finish]').forEach((b) => (b.onclick = () => { if (confirm('이 문항을 지금 판정 수로 끝낼까요?')) api.setDone(b.dataset.finish, true); }));
    app.querySelectorAll('[data-reopen]').forEach((b) => (b.onclick = () => { if (confirm('이 문항을 다시 열까요? 위원들이 이 문항으로 돌아가요.')) api.setDone(b.dataset.reopen, false); }));
    app.querySelectorAll('[data-ok]').forEach((b) => (b.onclick = () => { const [f, a] = b.dataset.ok.split('/'); api.clearReport(f, a); }));
    app.querySelectorAll('[data-hide]').forEach((b) => (b.onclick = async () => { const [f, a] = b.dataset.hide.split('/'); await api.hide(f, a, true); api.clearReport(f, a); }));
    app.querySelectorAll('[data-unhide]').forEach((b) => (b.onclick = () => { const [f, a] = b.dataset.unhide.split('/'); api.hide(f, a, false); }));
    app.querySelectorAll('[data-img]').forEach(async (im) => { const [f, a] = im.dataset.img.split('/'); try { im.src = await img(f, a); } catch {} });
  }
}
function downloadCsv(D, nameOf) {
  const lines = [['file', 'item', 'vote_id', 'time', 'rater', 'uid', 'a_shown_first', 'b_shown_second', 'choice', 'phase(1 random 2 boundary 3 repeat 4 catch-up)', 'ms', 'undone'].join(',')];
  for (const f of st.man.files) for (const [k, v] of Object.entries(D.votes[f.id] || {})) {
    lines.push([f.id, f.label, k, v.t ? new Date(v.t).toISOString() : '', nameOf(v.u), v.u, v.a, v.b, v.w, v.ph, v.ms || '', v.undo ? 1 : 0].map((x) => `"${String(x).replace(/"/g, '""')}"`).join(','));
  }
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `악필 판정 원자료 ${new Date().toISOString().slice(0, 10)}.csv`; a.click();
}

boot();
