const CACHE_NAME = 'pub-vault-offline-v1';

// 오프라인에서도 반드시 유지할 핵심 리소스 목록
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  'https://cdn.tailwindcss.com'
];

// 1. 설치 단계: 핵심 파일과 Tailwind CSS를 브라우저 캐시에 저장
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const url of ASSETS_TO_CACHE) {
        try {
          // 외부 CDN(Tailwind)은 no-cors 모드로 가져와 opaque 응답이라도 캐싱
          const request = url.startsWith('http')
            ? new Request(url, { mode: 'no-cors' })
            : new Request(url);
          const response = await fetch(request);
          await cache.put(url, response);
        } catch (err) {
          console.warn('캐싱 실패 (무시하고 계속 진행):', url, err);
        }
      }
    })
  );
  self.skipWaiting();
});

// 2. 활성화 단계: 이전 버전의 오래된 캐시 정리
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      )
    )
  );
  self.clients.claim();
});

// 3. 요청 가로채기: 온라인이면 최신 파일을 받아 캐시를 갱신하고, 오프라인이면 캐시에서 반환
self.addEventListener('fetch', (event) => {
  // Google API / OAuth 로그인 통신은 캐싱하지 않고 네트워크로 직접 전달
  if (
    event.request.url.includes('googleapis.com') ||
    event.request.url.includes('accounts.google.com')
  ) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        // 정상 응답이면 캐시 최신화
        if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return networkResponse;
      })
      .catch(() => {
        // 인터넷이 끊겼을 때 캐시된 파일 반환
        return caches.match(event.request, { ignoreSearch: true });
      })
  );
});
