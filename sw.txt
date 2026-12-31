// Guarda o app no celular para abrir mesmo sem internet,
// e dá a cada pet um endereço próprio (p/ID-DO-PET/), para ele virar um app de verdade na tela inicial.
const CACHE = 'pra-sempre-pet-v7';
const CACHE_PETS = 'pet-icones';
const FILES = ['./', './index.html', './style.css', './app.js', './desenho.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];
const BASE = new URL('./', self.registration.scope).pathname; // ex.: /pra-sempre-pet/

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k !== CACHE && k !== CACHE_PETS).map((k) => caches.delete(k)))
  ).then(() => self.clients.claim()));
});

// Busca na internet (para pegar versões novas); sem internet, usa a cópia guardada.
async function pegar(caminho) {
  try {
    const r = await fetch(caminho, { cache: 'no-cache' });
    if (r.ok && !r.redirected) {
      const copia = r.clone();
      caches.open(CACHE).then((c) => c.put(caminho, copia)).catch(() => {});
      return r;
    }
  } catch (_) { /* sem internet */ }
  return (await caches.match(caminho, { ignoreSearch: true })) || (await caches.match(BASE + 'index.html'));
}

// Endereço próprio do pet: BASE/p/ID/arquivo
async function respostaDoPet(url) {
  const resto = url.pathname.slice(BASE.length + 2).split('/'); // [ID, ...arquivo]
  const arquivo = resto.slice(1).join('/') || 'index.html';
  if (arquivo === 'manifest.webmanifest' || /^icone-\d+\.png$/.test(arquivo)) {
    const c = await caches.open(CACHE_PETS);
    const salvo = await c.match(url.origin + url.pathname);
    if (salvo) return salvo;
    return pegar(BASE + (arquivo === 'manifest.webmanifest' ? 'manifest.webmanifest' : 'icons/icon-512.png'));
  }
  return pegar(BASE + arquivo);
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith(BASE + 'p/')) { e.respondWith(respostaDoPet(url)); return; }
  e.respondWith(
    fetch(e.request).then((res) => {
      const copia = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copia)).catch(() => {});
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match(BASE + 'index.html')))
  );
});
