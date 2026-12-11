// Glycine Lab: funciona offline. Página: rede primeiro (pega atualizações), cache se não houver sinal.
// Arquivos estáticos, fontes e bibliotecas: cache primeiro. Firestore cuida dos próprios dados offline.
const V = 'gl-v59';
const SHELL = ['./', './index.html', './config.js', './manifest.webmanifest', './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== 'gl-tiles' && k !== 'gl-lib' && k !== 'gl-tiles-faz').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (/open-meteo\.com|firestore\.googleapis|identitytoolkit|securetoken|googleapis\.com\/(identitytoolkit|v1)/.test(u.href)) return;
  // Imagem de satélite do mapa: guarda as últimas ~600 partes vistas (para abrir sem sinal no campo).
  if (/arcgisonline\.com/.test(u.hostname)){
    // Primeiro procura nas fazendas baixadas para offline (gl-tiles-faz), depois no cache das últimas vistas.
    e.respondWith(caches.match(e.request.url).then(r0 => r0 || caches.open('gl-tiles').then(c => c.match(e.request).then(r => r || fetch(e.request).then(res => {
      if (res && (res.ok || res.type === 'opaque')){ c.put(e.request, res.clone()); c.keys().then(ks => { if (ks.length > 600) ks.slice(0, ks.length - 600).forEach(k => c.delete(k)); }); }
      return res; })))));
    return;
  }
  // Bibliotecas externas (ex.: Three.js do modelo 3D): cache próprio que sobrevive às atualizações do app.
  if (/cdnjs\.cloudflare\.com/.test(u.hostname)){
    e.respondWith(caches.open('gl-lib').then(c => c.match(e.request).then(r => r || fetch(e.request).then(res => { if (res && (res.ok || res.type === 'opaque')) c.put(e.request, res.clone()); return res; }))));
    return;
  }
  const isPage = e.request.mode === 'navigate' || (u.origin === location.origin && /(\/|index\.html|config\.js)$/.test(u.pathname));
  if (isPage){
    // sem cache HTTP do navegador: sempre pega a versão publicada quando há sinal
    e.respondWith(fetch(new Request(e.request.url, { cache: 'no-store', credentials: 'same-origin' })).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('./index.html'))));
    return;
  }
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { if (res && (res.ok || res.type === 'opaque')){ const c = res.clone(); caches.open(V).then(x => x.put(e.request, c)); } return res; })));
});
