const CACHE_NAME = 'core-planner-static-v1';

const PRECACHE_URLS = [
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon.svg',
];

const API_ONLY_PREFIXES = ['/api/', '/auth/', '/me', '/health'];

const STATIC_ASSET_PREFIXES = ['/assets/', '/icons/'];

function isApiOnlyPath(pathname) {
  return API_ONLY_PREFIXES.some(
    (prefix) =>
      pathname === prefix ||
      pathname.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`)
  );
}

function isCacheableStaticAsset(pathname) {
  if (pathname === '/manifest.webmanifest') {
    return true;
  }
  return STATIC_ASSET_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Never intercept non-GET requests (POST, PUT, PATCH, DELETE, etc.)
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);

  // Never intercept cross-origin requests (e.g. API on another host/port)
  if (url.origin !== self.location.origin) {
    return;
  }

  // Never intercept authenticated or JSON API requests
  if (request.headers.has('authorization')) {
    return;
  }
  const acceptHeader = request.headers.get('accept') || '';
  if (acceptHeader.includes('application/json')) {
    return;
  }
  if (isApiOnlyPath(url.pathname)) {
    return;
  }

  // HTML navigations: network-first so new deploys load immediately
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put('/', copy));
          }
          return response;
        })
        .catch(() =>
          caches
            .match('/')
            .then((cached) => cached || new Response('Offline', { status: 503 }))
        )
    );
    return;
  }

  // Only cache versioned static assets and public icons/manifest
  if (!isCacheableStaticAsset(url.pathname)) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        return cached;
      }
      return fetch(request).then((response) => {
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
