/* Guarda o aplicativo no celular para funcionar sem internet.
   Com internet, pega sempre a versão mais nova. */
const CACHE = 'quitanda-1';
const ARQUIVOS = ['./', 'index.html', 'estilo.css', 'qr.js', 'pix.js', 'nota.js', 'app.js',
  'manifest.webmanifest', 'icone-192.png', 'icone-512.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS))));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) {
      const copia = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copia));
    }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
