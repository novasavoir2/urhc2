/* Sans connexion : l'application entière est gardée sur l'appareil.
   Pages et scripts : ceux de l'appareil s'affichent tout de suite, la version en ligne les remplace derrière.
   Images et polices : celles de l'appareil d'abord. */
const VERSION = 'urhc-2027-14';
const COQUE = ['./', 'index.html', 'tv.html', 'eglise.html', 'medias.html', 'fondation.html', 'soutenir.html', 'contact.html', 'actualites.html', 'bibliotheque.html', 'apropos.html', 'partenaires.html', 'compte.html', 'telechargements.html',
  'style.css', 'app.js', 'base.js', 'donnees.js', 'soutien.js', 'horsligne.js', 'gouts.js', 'lecteur.js', 'image.js', 'tele.js', 'envoi.js', 'catalogue.js', 'firebase.js', 'firebase-compte.js', 'firebase-5AZ7RTIJ.js', 'firebase-ZC36563D.js',
  'icones.svg', 'manifest.webmanifest', 'cinzel.woff2', 'montserrat.woff2', 'cinzel-ext.woff2', 'montserrat-ext.woff2', 'icone-192.png', 'icone-512.png', 'badge.png',
  'logo-urhc.webp', 'logo-focus.webp', 'fredy.webp', 'fondateur.webp', 'successeur.webp', 'comite.webp'];
const GARDER = [VERSION, 'images', 'media', 'vus-media'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.allSettled(COQUE.map(u => fetch(u, { cache: 'no-cache' }).then(r => r.ok ? c.put(u, r) : 0)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => !GARDER.includes(x)).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});

const propre = r => { const u = new URL(r.url); u.search = ''; if (u.pathname.endsWith('/')) u.pathname += 'index.html'; return u.href; };
async function toutDeSuite(e) {
  const r = e.request, c = await caches.open(VERSION), cle = propre(r), ancien = await c.match(cle);
  const neuf = fetch(r).then(x => { if (x.ok && x.status === 200 && !x.redirected) c.put(cle, x.clone()); return x; });
  /* L'administration travaille toujours avec la dernière version. */
  const page = ancien && e.clientId && await self.clients.get(e.clientId).catch(() => null);
  if (!ancien || page && /admin/.test(page.url)) return neuf.catch(x => { if (ancien) return ancien; throw x; });
  e.waitUntil(neuf.catch(() => {}));
  return ancien;
}
async function appareilDabord(r) {
  const c = await caches.open(VERSION), cle = propre(r), a = await c.match(cle);
  if (a) return a;
  const x = await fetch(r);
  if (x.status === 200) c.put(cle, x.clone());
  return x;
}
let sansCors = false;
async function vignette(r) {
  const c = await caches.open('images'), a = await caches.match(r.url);
  if (a) return a;
  if (!sansCors) try {
    const x = await fetch(r.url, { mode: 'cors', credentials: 'omit' });
    if (x.ok) {
      c.put(r.url, x.clone()).then(async () => { const k = await c.keys(); if (k.length > 500) for (const y of k.slice(0, 120)) await c.delete(y); }).catch(() => {});
      return x;
    }
  } catch { sansCors = navigator.onLine; }
  return fetch(r);
}

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || r.headers.has('range')) return;
  if (u.origin === location.origin) {
    if (/\.(mp3|mp4)$/.test(u.pathname) || /admin/.test(u.pathname)) return;
    return e.respondWith(/\.(png|jpe?g|webp|woff2|svg)$/i.test(u.pathname) ? appareilDabord(r) : toutDeSuite(e));
  }
  if (r.destination === 'image' && /(^|\.)(ytimg\.com|cloudinary\.com)$/.test(u.hostname)) e.respondWith(vignette(r));
});

/* Le message de la barre du téléphone ramène dans l'application déjà ouverte. */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(L => { const c = L.find(x => x.visibilityState === 'visible') || L[0], u = e.notification.data?.url || './'; c?.postMessage('agrandir'); return c ? c.focus().catch(() => self.clients.openWindow(u)) : self.clients.openWindow(u); }));
});
