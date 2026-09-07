//
// RANDS VIBE PASS - SERVICE WORKER
// Repo: mziwonkekabuyaphi/mzonke (GitHub Pages)
// FIX: removed /mzonke base path – works on root deployments (Vercel)
//

const CACHE_NAME = 'rands-wallet-v1.1.1';

// —————————–
// SHELL CACHE (minimal, reliable)
// —————————–
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/login.html',
  '/manifest.json',
  '/assets/css/index.css',
  '/assets/js/index.js',
  '/assets/icons/icon-192x192.png',
  '/assets/icons/icon-512x512.png'
];

// —————————–
// INSTALL EVENT
// —————————–
self.addEventListener('install', event => {
  console.log('[SW] Installing v' + CACHE_NAME);
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return Promise.allSettled(
        PRECACHE_URLS.map(url =>
          cache.add(url).catch(err => {
            console.warn('[SW] Failed to cache:', url, err);
          })
        )
      );
    }).then(() => {
      console.log('[SW] Install complete, skipping waiting');
      return self.skipWaiting();
    })
  );
});

// —————————–
// ACTIVATE EVENT (clean old caches)
// —————————–
self.addEventListener('activate', event => {
  console.log('[SW] Activating…');
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.map(key => {
          if (key !== CACHE_NAME) {
            console.log('[SW] Deleting old cache:', key);
            return caches.delete(key);
          }
        })
      )
    ).then(() => self.clients.claim())
  );
});

// —————————–
// FETCH STRATEGY: Stale-While-Revalidate
// —————————–
self.addEventListener('fetch', event => {
  // Only handle GET requests
  if (event.request.method !== 'GET') return;

  // Only handle same-origin requests
  if (!event.request.url.startsWith(self.location.origin)) return;

  // Skip non-http(s) schemes
  if (!event.request.url.startsWith('http')) return;

  const url = new URL(event.request.url);

  // API calls (e.g. /api/passport/status) are dynamic account data, not
  // app-shell assets — never intercept or cache these. Let them go straight
  // to the network so account status is always current.
  if (url.pathname.startsWith('/api/')) return;

  // Images change rarely and a stale one for a few minutes is harmless, so
  // these alone keep the old stale-while-revalidate behaviour: fast, and
  // self-healing in the background.
  const isImage = /\.(png|jpg|jpeg|svg|webp|ico)$/.test(url.pathname);
  if (isImage) {
    event.respondWith(
      caches.open(CACHE_NAME).then(cache =>
        cache.match(event.request).then(cached => {
          const fetchPromise = fetch(event.request)
            .then(networkRes => {
              if (networkRes && networkRes.status === 200) {
                cache.put(event.request, networkRes.clone());
              }
              return networkRes;
            })
            .catch(() => null);
          return cached || fetchPromise;
        })
      )
    );
    return;
  }

  // Everything else — HTML, JS, CSS — is app code. Go network-first so a
  // fresh deploy reaches every open tab on its very next request instead of
  // requiring two loads (one to silently revalidate, one to actually see
  // it) or a manual CACHE_NAME bump. The cache here exists purely as an
  // offline fallback, refreshed on every successful network response.
  event.respondWith(
    fetch(event.request)
      .then(networkRes => {
        if (networkRes && networkRes.status === 200) {
          const resClone = networkRes.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, resClone));
        }
        return networkRes;
      })
      .catch(() =>
        caches.open(CACHE_NAME).then(cache =>
          cache.match(event.request).then(cached => cached || cache.match('/index.html'))
        )
      )
  );
});

// —————————–
// PUSH NOTIFICATIONS
// —————————–
self.addEventListener('push', event => {
  const data = event.data ? event.data.json() : {};
  const options = {
    body: data.body || 'New update from Rands',
    icon: '/assets/icons/icon-192x192.png',
    badge: '/assets/icons/icon-192x192.png',
    vibrate: [200, 100, 200],
    data: { url: data.url || '/home.html' }
  };

  event.waitUntil(
    self.registration.showNotification(data.title || 'Rands Vibe Pass', options)
  );
});

// —————————–
// NOTIFICATION CLICK
// —————————–
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = event.notification.data?.url || '/home.html';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clientList => {
      for (const client of clientList) {
        if (client.url === url && 'focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow(url);
    })
  );
});

// —————————–
// MANUAL UPDATE CONTROL
// —————————–
self.addEventListener('message', event => {
  if (event.data === 'skipWaiting') {
    self.skipWaiting();
  }
});

// —————————–
// BACKGROUND SYNC (future use)
// —————————–
self.addEventListener('sync', event => {
  console.log('[SW] Sync:', event.tag);
});