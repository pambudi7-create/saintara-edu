/* sw.js — menyimpan berkas tampilan supaya aplikasi terbuka cepat dan tetap terbuka tanpa internet.
   Data siswa, jawaban, dan panggilan ke server TIDAK pernah disimpan di sini.
   Naikkan VERSI setiap kali berkas tampilan berubah. */
const VERSI = '1.0.0';
const NAMA = 'saintara-' + VERSI;
const INTI = [
  './', './index.html', './manifest.json', './css/style.css?v=' + VERSI,
  './js/ikon.js?v=' + VERSI, './js/inti.js?v=' + VERSI, './js/siswa.js?v=' + VERSI, './js/kerja.js?v=' + VERSI, './js/mulai.js?v=' + VERSI,
  './font/inter.woff2', './font/poppins-latin-600-normal.woff2', './font/poppins-latin-700-normal.woff2',
  './img/logo.webp', './img/ikon.webp', './img/favicon.png',
  './pustaka/katex/katex.min.js', './pustaka/katex/katex.min.css', './pustaka/katex/fonts/KaTeX_Main-Regular.woff2', './pustaka/katex/fonts/KaTeX_Math-Italic.woff2'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(NAMA).then((c) => c.addAll(INTI.map((u) => new Request(u, { cache: 'reload' })))));
});
self.addEventListener('message', (e) => { if (e.data === 'pakai') self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('saintara-') && n !== NAMA).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});

/* Jaringan dulu, dengan cadangan simpanan. Dipakai untuk halaman utama dan config.js. */
function jaringanDulu(req, kunci) {
  return caches.open(NAMA).then((c) => {
    const jar = fetch(req).then((r) => { if (r.ok) c.put(kunci, r.clone()); return r; });
    const batas = new Promise((ok) => setTimeout(ok, 3500)).then(() => c.match(kunci)).then((r) => r || jar);
    return Promise.race([jar, batas]).catch(() => c.match(kunci)).then((r) => r || Response.error());
  });
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;                 // Apps Script, Google, Mayar: selalu langsung ke jaringan
  if (e.request.mode === 'navigate') return e.respondWith(jaringanDulu(e.request, './index.html'));
  if (/\/js\/config\.js$/.test(u.pathname)) return e.respondWith(jaringanDulu(e.request, './js/config.js'));
  e.respondWith(caches.open(NAMA).then((c) => c.match(e.request).then((ada) => {               // berkas tampilan: simpanan dulu, segarkan di latar
    const baru = fetch(e.request).then((r) => { if (r.ok && r.type === 'basic') c.put(e.request, r.clone()); return r; });
    if (ada) { baru.catch(() => {}); return ada; }
    return baru;
  })));
});
