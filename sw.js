// 安裝到手機桌面用的 Service Worker。
// 一律先抓網路上的最新版，抓不到（離線）才用上次存下來的，所以更新網頁後不會卡在舊版。
const CACHE = 'prayer-wall-v1.24.1';
const ASSETS = ['./', './index.html', './i18n.js', './move.html', './manifest.webmanifest', './icons/icon-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(url => new Request(url, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // LINE 登入、後端等外部請求不經過這裡
  // 只快取靜態資源，不把含個人資料的查詢或 API 回應寫入快取。
  if (/\/(icons|img)\//.test(url.pathname) && !url.search) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      if (res.ok) e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, res.clone())));
      return res;
    })));
    return;
  }
  const navigation = e.request.mode === 'navigate';
  const home = new URL('./', self.registration.scope).pathname;
  const pageKey = url.pathname === home || url.pathname === home + 'index.html'
    ? new URL('./index.html', self.registration.scope).href
    : url.pathname === home + 'move' || url.pathname === home + 'move.html'
      ? new URL('./move.html', self.registration.scope).href : null;
  const staticAsset = !url.search && (ASSETS.some(asset => new URL(asset, self.registration.scope).pathname === url.pathname) || /\/(lib|guide)\//.test(url.pathname));
  if (navigation ? !pageKey : !staticAsset) return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) {
      const key = navigation ? pageKey : e.request;
      e.waitUntil(caches.open(CACHE).then(c => c.put(key, res.clone())));
    }
    return res;
  }).catch(async () => (await caches.match(navigation ? pageKey : e.request)) || Response.error()));
});

// 每日禱告提醒：後端送來的通知（內容已加密，只有這台裝置解得開）
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || '禱告的時候到了', {
    body: d.body || '', tag: d.tag || 'pw-daily', renotify: true,
    icon: new URL('./icons/icon-192.png', self.registration.scope).href,
    badge: new URL('./icons/icon-192.png', self.registration.scope).href,
    data: { url: new URL(d.url || './?tab=card', self.registration.scope).href },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const c = list.find(w => w.url.startsWith(self.registration.scope));
    if (c) return c.focus().then(w => (w && w.navigate ? w.navigate(url).catch(() => w) : w));
    return self.clients.openWindow(url);
  }));
});
