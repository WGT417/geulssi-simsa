// 글씨 심사 위원회 — 가벼운 서비스 워커
// 홈 화면 설치용. 앱 파일·답안 그림은 폰에 저장하지 않음 (항상 최신 파일을 받아 옴, 끝나면 폰에 남는 것 없음).
// 인터넷이 끊겼을 때 페이지를 열면 안내 화면만 보여 줌.
const OFFLINE = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>글씨 심사 위원회</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#eef0f5;
font-family:system-ui,-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#1f2430}.b{background:#fff;border-radius:20px;padding:28px 22px;
max-width:360px;text-align:center;word-break:keep-all}.t{display:inline-block;background:#1d2a4d;color:#f2b632;font-weight:800;padding:4px 12px;border-radius:999px;font-size:13px}
button{margin-top:14px;font:inherit;font-weight:700;background:#1d2a4d;color:#fff;border:0;border-radius:12px;padding:12px 20px}</style></head>
<body><div class="b"><span class="t">우겸T</span><h2>인터넷이 끊겼어요</h2><p>와이파이나 데이터를 켜고 다시 열어 주세요.</p>
<button onclick="location.reload()">다시 열기</button></div></body></html>`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return; // 그림·스크립트 등은 손대지 않음 (브라우저가 그대로 받아 옴)
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { 'content-type': 'text/html; charset=utf-8' } })));
});
