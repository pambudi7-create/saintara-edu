/* mulai.js — dijalankan terakhir: menampilkan halaman dari simpanan, lalu menyegarkan diam-diam. */
'use strict';
(function () {
  $('#lewati').onclick = function () { var m = $('#isi'); if (m) m.focus(); };
  Sesi.baca(); Data.pulihkan();                       // data kunjungan terakhir langsung tampil, tanpa menunggu server
  Router.buka();
  Sesi.segarkan();
  var siap = API.siap();

  /* Setelah halaman pertama tampil: bangunkan server, lalu ambil isi menu yang paling mungkin dibuka */
  var idle = window.requestIdleCallback ? function (f) { requestIdleCallback(f, { timeout: 2500 }); } : function (f) { setTimeout(f, 900); };
  if (siap) idle(function () {
    var p = Sesi.me && Sesi.me.peran, d = p === 'siswa' ? [['kelas.saya', {}], ['riwayat.data', {}]] : p === 'guru' ? [['soal.list', {}], ['tryout.list', {}], ['kelas.list', {}]] : p === 'admin' ? [['tryout.list', {}], ['bayar.data', {}], ['produk.list', {}], ['tagihan.data', {}]] : [];
    if (d.length && Router.c && Router.c.id !== 'kerja') Data.lebihDulu(d);
    if (p && p !== 'siswa') { muatSkrip('js/staf.js?v=' + VERSI).catch(function () { }); }
  });

  addEventListener('offline', function () { if (!Router.c || Router.c.id !== 'kerja') toast('Koneksi terputus. Halaman yang pernah dibuka tetap bisa dilihat.', 'gagal'); });
  addEventListener('online', function () { if (!Router.c || Router.c.id !== 'kerja') toast('Tersambung lagi'); });

  /* Aplikasi terpasang (PWA). Pembaruan ditawarkan, tidak pernah memaksa saat siswa sedang mengerjakan tryout. */
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol) || window.DEMO) return;
  navigator.serviceWorker.register('./sw.js').then(function (reg) {
    var tawarkan = function (w) { if (!w || !navigator.serviceWorker.controller) return; if (Router.c && Router.c.id === 'kerja') { setTimeout(function () { tawarkan(w); }, 60000); return; } toast('Versi baru tersedia', '', { teks: 'Muat ulang', fn: function () { w.postMessage('pakai'); } }); };
    if (reg.waiting) tawarkan(reg.waiting);
    reg.addEventListener('updatefound', function () { var w = reg.installing; w.addEventListener('statechange', function () { if (w.state === 'installed') tawarkan(w); }); });
    setInterval(function () { reg.update().catch(function () { }); }, 36e5);
  }).catch(function () { });
  var ada = !!navigator.serviceWorker.controller, sudah = false; navigator.serviceWorker.addEventListener('controllerchange', function () { if (ada && !sudah) { sudah = true; location.reload(); } ada = true; });
})();
