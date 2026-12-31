// Glycine Lab: funciona offline.
// Página: rede primeiro (pega atualizações), cache se não houver sinal.
// Bibliotecas externas (Firebase, fontes, Three.js): cache próprio 'gl-lib', que NÃO é apagado quando o app
// atualiza de versão. Sem isso, toda atualização deixava o app sem as bibliotecas até a próxima abertura com
// sinal, e offline ele abria sem conseguir ler os dados. Firestore cuida dos próprios dados offline.
const V = 'gl-v132';
const SHELL = ['./', './index.html', './config.js', './manifest.webmanifest', './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png'];
const LIB = [
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-compat.js'
];
const isLib = u => /^(www\.gstatic\.com|fonts\.gstatic\.com|fonts\.googleapis\.com|cdnjs\.cloudflare\.com)$/.test(u.hostname);
// guarda um por um: se um arquivo faltar, os outros continuam no cache (addAll cancelaria tudo)
const putAll = (cache, urls, opts) => Promise.allSettled(urls.map(u =>
  fetch(new Request(u, opts || { cache: 'reload' })).then(r => (r && (r.ok || r.type === 'opaque')) ? cache.put(u, r) : null).catch(() => null)));
self.addEventListener('install', e => {
  e.waitUntil(Promise.all([
    caches.open(V).then(c => putAll(c, SHELL)),
    caches.open('gl-lib').then(c => putAll(c, LIB, { mode: 'no-cors' }))
  ]).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== 'gl-tiles' && k !== 'gl-lib' && k !== 'gl-tiles-faz').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// o app pergunta se já dá para usar sem sinal
self.addEventListener('message', e => {
  if (!e.data || e.data.t !== 'offready') return;
  caches.open('gl-lib').then(c => Promise.all(LIB.map(u => c.match(u))).then(rs => {
    const faltam = LIB.filter((u, i) => !rs[i]).length;
    return caches.open(V).then(cv => cv.match('./index.html')).then(p => {
      e.source && e.source.postMessage({ t: 'offready', ok: !faltam && !!p, libs: LIB.length - faltam, total: LIB.length, pagina: !!p });
    });
  }));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (/open-meteo\.com|firestore\.googleapis|identitytoolkit|securetoken|googleapis\.com\/(identitytoolkit|v1)/.test(u.href)) return;
  // Imagem de satélite do mapa: guarda as últimas ~600 partes vistas (para abrir sem sinal no campo).
  if (/arcgisonline\.com/.test(u.hostname)){
    e.respondWith(caches.match(e.request.url).then(r0 => r0 || caches.open('gl-tiles').then(c => c.match(e.request).then(r => r || fetch(e.request).then(res => {
      if (res && (res.ok || res.type === 'opaque')){ c.put(e.request, res.clone()); c.keys().then(ks => { if (ks.length > 600) ks.slice(0, ks.length - 600).forEach(k => c.delete(k)); }); }
      return res; })))));
    return;
  }
  // Firebase, fontes e Three.js: cache primeiro, num cache que sobrevive às atualizações do app.
  if (isLib(u)){
    e.respondWith(caches.open('gl-lib').then(c => c.match(e.request).then(r => r || fetch(e.request).then(res => { if (res && (res.ok || res.type === 'opaque')) c.put(e.request, res.clone()); return res; }).catch(() => c.match(e.request.url)))));
    return;
  }
  const isPage = e.request.mode === 'navigate' || (u.origin === location.origin && /(\/|index\.html|config\.js)$/.test(u.pathname));
  if (isPage){
    e.respondWith(fetch(new Request(e.request.url, { cache: 'no-store', credentials: 'same-origin' })).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; })
      .catch(() => caches.match(e.request).then(r => r || caches.match(u.pathname.endsWith('config.js') ? './config.js' : './index.html'))));
    return;
  }
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { if (res && (res.ok || res.type === 'opaque')){ const c = res.clone(); caches.open(V).then(x => x.put(e.request, c)); } return res; })));
});
