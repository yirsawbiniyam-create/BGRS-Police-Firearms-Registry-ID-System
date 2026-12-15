/* BGRS Police Firearms Registry - Background Push & PWA Service Worker */
const CACHE_NAME = 'bgrs-police-pwa-v2';
const APP_SHELL_ASSETS = [
  '/',
  '/manifest.webmanifest',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_ASSETS).catch(() => {}))
      .finally(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Network-first for navigation/API, never caching API or Firestore calls
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/@')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.match('/'))
    );
    return;
  }

  if (
    url.pathname === '/manifest.webmanifest' ||
    url.pathname === '/icon.svg' ||
    url.pathname === '/pwa-192x192.png' ||
    url.pathname === '/pwa-512x512.png' ||
    url.pathname === '/pwa-maskable-512x512.png' ||
    url.pathname === '/apple-touch-icon.png'
  ) {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req))
    );
  }
});

// Background Web Push handler — fires even when the browser tab / app is completely closed!
self.addEventListener('push', (event) => {
  let payload = {
    title: 'የቤ/ጉ/ክ/ፖ/ኮ የጦር መሳሪያ ሲስተም',
    body: 'አዲስ ማሳወቂያ ደርሶዎታል፤ እባክዎ ይመልከቱ።',
    tag: 'bgrs-police-alert-' + Date.now(),
    targetView: 'dashboard',
    recordId: '',
    soundType: 'pending_approval',
    targetRole: '',
    url: '/',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      const txt = event.data.text();
      if (txt) payload.body = txt;
    }
  }

  const targetUrl =
    payload.url ||
    (payload.targetView
      ? `/?view=${encodeURIComponent(payload.targetView)}${payload.recordId ? `&recordId=${encodeURIComponent(payload.recordId)}` : ''}`
      : '/');

  const notificationOptions = {
    body: payload.body,
    icon: payload.icon || '/api/branding/police-logo',
    badge: '/pwa-192x192.png',
    tag: payload.tag || 'bgrs-police-alert',
    renotify: true,
    requireInteraction: true,
    silent: false,
    vibrate: [280, 120, 280, 120, 420],
    timestamp: Date.now(),
    data: {
      url: targetUrl,
      targetView: payload.targetView,
      recordId: payload.recordId,
      soundType: payload.soundType,
      targetRole: payload.targetRole,
      id: payload.id,
    },
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(payload.title, notificationOptions),
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((clientList) => {
          for (const client of clientList) {
            client.postMessage({
              type: 'PUSH_NOTIFICATION_RECEIVED',
              payload: { ...payload, url: targetUrl },
            });
          }
        }),
    ])
  );
});

// Notification click handler — opens or focuses the app straight onto the target screen
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const targetUrl = data.url || '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            client.postMessage({
              type: 'NOTIFICATION_CLICK',
              payload: data,
            });
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      })
  );
});
