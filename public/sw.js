// FretForge Service Worker v1.0.0
// Provides offline support, caching, and installable PWA experience

const CACHE_NAME = 'fretforge-v1.0.0';
const OFFLINE_URL = '/offline.html';

// Assets to cache immediately on install
const STATIC_CACHE_URLS = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.json'
];

// Check if URL should be cached
function isCacheableUrl(url) {
  const urlObj = new URL(url, self.location.origin);
  
  // Cache Google Fonts
  if (urlObj.hostname.includes('fonts.googleapis.com') ||
      urlObj.hostname.includes('fonts.gstatic.com')) {
    return true;
  }
  
  // Cache static assets by extension
  const extensions = ['.js', '.css', '.json', '.png', '.jpg', '.svg', '.woff', '.woff2'];
  return extensions.some(ext => urlObj.pathname.endsWith(ext));
}

// Install event
self.addEventListener('install', event => {
  console.log('[SW] Installing...');
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(STATIC_CACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

// Activate event - clean old caches
self.addEventListener('activate', event => {
  console.log('[SW] Activating...');
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.filter(name => name !== CACHE_NAME)
          .map(name => caches.delete(name))
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch event
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  
  // Skip non-GET requests
  if (request.method !== 'GET') return;
  
  // HTML pages: Network first, fallback to cache, then offline page
  if (request.mode === 'navigate' || request.headers.get('accept')?.includes('text/html')) {
    event.respondWith(
      fetch(request)
        .then(response => {
          // Cache fresh response
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, clone));
          return response;
        })
        .catch(() => {
          return caches.match(request)
            .then(cached => cached || caches.match(OFFLINE_URL));
        })
    );
    return;
  }
  
  // Static assets: Cache first, update in background
  if (isCacheableUrl(url.href)) {
    event.respondWith(
      caches.match(request).then(cached => {
        if (cached) {
          // Update cache in background
          event.waitUntil(
            fetch(request).then(network => {
              if (network && network.status === 200) {
                caches.open(CACHE_NAME).then(cache => cache.put(request, network));
              }
            }).catch(() => {})
          );
          return cached;
        }
        return fetch(request).then(network => {
          if (network && network.status === 200) {
            caches.open(CACHE_NAME).then(cache => cache.put(request, network.clone()));
          }
          return network;
        });
      })
    );
    return;
  }
  
  // Default: network only
  event.respondWith(fetch(request).catch(() => {
    return new Response('Resource not available offline', { status: 503 });
  }));
});

// Message handler
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});