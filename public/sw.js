/* RA-CBT School — Security-Scoped Offline Exam App-Shell Service Worker
 *
 * Architectural Guardrails:
 * 1. NEVER caches /api/*, /platform/*, /proctor/*, or /school/* authenticated responses.
 * 2. Caches static assets (/_next/static/*, fonts, icons) and explicitly pre-warmed
 *    student exam shell routes (/student, /exam/*, /offline) so prepared exams work
 *    reliably when internet connectivity drops completely.
 * 3. Examination payloads, question images, and student answer queues live in IndexedDB
 *    with SHA-256 checksums and server-signed leases—not in shared HTTP CacheStorage.
 */

const SHELL_CACHE = 'racbt-shell-v1';
const STATIC_CACHE = 'racbt-static-v1';
const CORE_SHELL_URLS = ['/', '/student', '/offline', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          CORE_SHELL_URLS.map((url) =>
            fetch(url, { credentials: 'same-origin' }).then((res) => {
              if (res.ok) return cache.put(url, res);
            })
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== SHELL_CACHE && k !== STATIC_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isNeverCachedRoute(pathname) {
  return (
    pathname.startsWith('/api/') ||
    pathname === '/platform' ||
    pathname.startsWith('/platform/') ||
    pathname === '/proctor' ||
    pathname.startsWith('/proctor/') ||
    pathname === '/school' ||
    pathname.startsWith('/school/')
  );
}

self.addEventListener('message', (event) => {
  const payload = event.data;
  if (!payload || payload.type !== 'PREWARM_EXAM_SHELL' || !Array.isArray(payload.urls)) {
    return;
  }

  event.waitUntil(
    Promise.all([caches.open(SHELL_CACHE), caches.open(STATIC_CACHE)]).then(
      async ([shellCache, staticCache]) => {
        for (const rawUrl of payload.urls) {
          try {
            const parsed = new URL(rawUrl, self.location.origin);
            if (parsed.origin !== self.location.origin || isNeverCachedRoute(parsed.pathname)) {
              continue;
            }
            const response = await fetch(parsed.href, { credentials: 'same-origin' });
            if (response.ok) {
              const htmlClone = response.clone();
              await shellCache.put(parsed.pathname + parsed.search, response);

              // Also pre-cache immutable Next.js static chunks referenced by the prewarmed page
              const contentType = htmlClone.headers.get('content-type') || '';
              if (contentType.includes('text/html')) {
                const htmlText = await htmlClone.text();
                const staticMatches = htmlText.match(/\/_next\/static\/[^"'\)\s]+/g) || [];
                const uniqueAssets = Array.from(new Set(staticMatches));
                await Promise.allSettled(
                  uniqueAssets.map(async (assetPath) => {
                    const existing = await staticCache.match(assetPath);
                    if (!existing) {
                      const assetRes = await fetch(assetPath, { credentials: 'same-origin' });
                      if (assetRes.ok) {
                        await staticCache.put(assetPath, assetRes);
                      }
                    }
                  })
                );
              }
            }
          } catch {
            // Ignore individual prewarm failures
          }
        }
      }
    )
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept cross-origin APIs or sensitive authenticated routes
  if (url.origin === self.location.origin && isNeverCachedRoute(url.pathname)) {
    return;
  }

  // Immutable Next.js static chunks & icons -> Cache First
  if (
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/'))
  ) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const networkRes = await fetch(request);
        if (networkRes.ok) {
          cache.put(request, networkRes.clone());
        }
        return networkRes;
      })
    );
    return;
  }

  // HTML page navigations & Next.js RSC student/exam shell transitions -> Network First with Offline Shell fallback
  const isNavigation =
    request.mode === 'navigate' ||
    (url.origin === self.location.origin &&
      (url.pathname === '/' ||
        url.pathname === '/student' ||
        url.pathname === '/offline' ||
        url.pathname.startsWith('/exam/')));

  if (isNavigation && url.origin === self.location.origin) {
    event.respondWith(
      fetch(request)
        .then(async (networkRes) => {
          if (networkRes.ok && request.mode === 'navigate') {
            const cache = await caches.open(SHELL_CACHE);
            cache.put(url.pathname, networkRes.clone());
          }
          return networkRes;
        })
        .catch(async () => {
          const cache = await caches.open(SHELL_CACHE);
          const exactMatch =
            (await cache.match(url.pathname + url.search)) ||
            (await cache.match(url.pathname));
          if (exactMatch) return exactMatch;

          if (request.mode === 'navigate') {
            const offlineFallback = await cache.match('/offline');
            if (offlineFallback) return offlineFallback;
          }
          return Response.error();
        })
    );
  }
});
