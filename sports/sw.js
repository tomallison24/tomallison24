// Offline shell for the Sports app. Everything same-origin loads network-first
// so a new deploy (and fresh scores and headlines) show up on the next open; the
// cache is only the fallback when offline. Crests and story images come from ESPN
// and the publishers and are left to the browser's own cache.
const CACHE = 'sports-v2';
const SHELL = ['./', 'index.html', 'app.js', 'sport-catalog.json', 'leagues.json', 'manifest.webmanifest?v=1', 'icon.svg?v=1', 'icon-glass.svg?v=1', 'icon-layers.svg?v=1', 'icon-grid.svg?v=1', 'icon-material.svg?v=1', 'icon-180.png?v=1', 'icon-512.png?v=1', 'icon-glass-180.png?v=1', 'icon-glass-512.png?v=1', '../home/slide.js', '../home/settings.js', '../home/account.js', '../home/sheet.js', '../home/welcome.js', '../home/design.js', '../home/sky.js', '../home/redact.js', '../home/ipsy.js', 'ipsy-tools.js', '../home/names.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('sports-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // never /…/api/: account answers (who you are, the family) aren't kept on the phone
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  // The page adds ?t= to the data URL to dodge HTTP caches; store it under
  // one key so the offline copy is always the latest.
  const key = /\/data\/(news|scores)\.json$/.test(url.pathname) ? url.pathname : e.request;
  // no-cache: always check with the server (GitHub Pages lets browsers reuse
  // files for 10 minutes), so an update shows on the next open, not later.
  e.respondWith(
    // A page load goes as itself (fetch(e.request)), so a redirect - Cloudflare Access
    // asking to sign in again - reaches the browser instead of failing to the old copy.
    (e.request.mode === 'navigate' ? fetch(e.request) : fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }))
      .then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)); }
        return res;
      })
      // Offline with no copy: a page load gets the app's page; anything else (a script, a JSON file,
      // an image) fails as it would with no worker, rather than coming back as HTML.
      .catch(() => caches.match(key).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});
