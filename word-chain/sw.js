/* 친구들이랑 끝말잇기 — 서비스 워커
   - 앱 껍데기(index.html, 아이콘, 매니페스트)는 미리 저장
   - 화면 이동은 네트워크 우선: 새 버전이 있으면 바로 받고, 오프라인이면 저장본으로 실행
   - 배경음악은 처음 한 번 재생할 때 저장
   - 외부 도메인(PeerJS CDN·사전 API 등)은 건드리지 않는다 */
const VERSION = 'wordchain-v7';
const CORE_CACHE = `${VERSION}-core`;
const RUNTIME_CACHE = `${VERSION}-runtime`;
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
];
const OFFLINE_FALLBACK_ASSETS = ['./bgm.mp3'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CORE_CACHE);
    await cache.addAll(CORE_ASSETS);
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

function isSameOriginWordChain(url) {
  return url.origin === self.location.origin && url.pathname.startsWith('/word-chain/');
}

/* 화면 이동: 네트워크 우선, 실패하면 저장된 index.html */
async function handleNavigation(request) {
  try {
    const fresh = await fetch(request);
    const cache = await caches.open(CORE_CACHE);
    cache.put('./index.html', fresh.clone());
    return fresh;
  } catch (e) {
    const cache = await caches.open(CORE_CACHE);
    const cached = (await cache.match('./index.html')) || (await cache.match('./'));
    if (cached) return cached;
    return new Response(
      '<!doctype html><meta charset="utf-8"><title>오프라인</title>' +
      '<body style="font-family:sans-serif;background:#FFF9EE;color:#2D2A26;text-align:center;padding:48px 24px">' +
      '<h1>잠시 오프라인이에요</h1><p>인터넷에 연결한 뒤 다시 열어 주세요.</p></body>',
      { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }
}

/* 그 밖의 같은 출처 파일: 저장본 먼저 주고, 뒤에서 새 버전으로 갱신 */
async function handleAsset(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);
  const network = fetch(request).then((response) => {
    if (response && response.ok) cache.put(request, response.clone());
    return response;
  }).catch(() => null);
  return cached || (await network) || Response.error();
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  let url;
  try { url = new URL(request.url); } catch (e) { return; }
  if (!isSameOriginWordChain(url)) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }
  event.respondWith(handleAsset(request));
});
