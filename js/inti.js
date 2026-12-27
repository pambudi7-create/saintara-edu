/* inti.js — mesin aplikasi: panggilan API, cache data, sesi, navigasi, dialog, dan alat bantu tampilan.
   Halaman tidak pernah memanggil fetch langsung; selalu lewat muat() di halaman, atau T() untuk menyimpan. */
'use strict';
var VERSI = '1.5.0';

/* ================= alat bantu ================= */
var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
function h(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function jeda(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
function debounce(fn, ms) { var t; return function () { var a = arguments; clearTimeout(t); t = setTimeout(function () { fn.apply(null, a); }, ms); }; }
function rp(n) { return 'Rp ' + String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function ribu(n) { return String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
var BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
var HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
function wib(t) { return new Date(new Date(t).getTime() + 252e5); }                                   // dibaca dengan getUTC*
function tgl(t, jam, pendek) { if (!t) return '-'; var d = wib(t), z = function (n) { return ('0' + n).slice(-2); }; return d.getUTCDate() + ' ' + (pendek ? BULAN[d.getUTCMonth()].slice(0, 3) : BULAN[d.getUTCMonth()]) + ' ' + d.getUTCFullYear() + (jam ? ', ' + z(d.getUTCHours()) + '.' + z(d.getUTCMinutes()) + ' WIB' : ''); }
function hariTgl(t) { return HARI[wib(t).getUTCDay()] + ', ' + tgl(t, true, true); }
function keInputWaktu(t) { return t ? wib(t).toISOString().slice(0, 16) : ''; }
function dariInputWaktu(v) { return v ? new Date(v + ':00+07:00').toISOString() : ''; }
function sisaWaktu(ms) { var m = Math.floor(ms / 6e4); return m < 1 ? 'sebentar lagi' : m < 60 ? m + ' menit lagi' : m < 1440 ? Math.floor(m / 60) + ' jam lagi' : Math.floor(m / 1440) + ' hari lagi'; }
function inisial(n) { return String(n || '?').split(/\s+/).slice(0, 2).map(function (x) { return x.charAt(0); }).join('').toUpperCase(); }
function samar(nama) { return String(nama || 'Siswa').trim().split(/\s+/).slice(0, 4).map(function (k) { return k.charAt(0).toUpperCase() + new Array(Math.max(2, Math.min(k.length, 7))).join('*'); }).join(' '); }
function simpanLokal(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
function bacaLokal(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
function hargaKini(p) { var promo = p.harga_promo > 0 && (!p.promo_sampai || new Date(p.promo_sampai).getTime() > Date.now()); return { kini: promo ? p.harga_promo : p.harga, asli: promo ? p.harga : 0, sampai: promo ? p.promo_sampai : '' }; }
function hashData(d) { var s = JSON.stringify(d) || '', x = 5381; for (var i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return x; }
var _muatan = {};
function muatSkrip(src) { return _muatan[src] = _muatan[src] || new Promise(function (ok, gagal) { var s = document.createElement('script'); s.async = false; s.src = src; s.onload = ok; s.onerror = function () { delete _muatan[src]; s.remove(); gagal(new Error('Berkas pendukung gagal dimuat. Cek koneksi.')); }; document.head.appendChild(s); }); }
function muatGaya(href) { if (_muatan[href]) return; _muatan[href] = 1; var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l); }

/* ================= API ================= */
function ApiError(code, message, fields) { this.code = code || 'SERVER'; this.message = message || 'Terjadi kesalahan.'; this.fields = fields || null; }
ApiError.prototype = Object.create(Error.prototype);
var AKSI_TULIS = /\.(simpan|mulai|kirim|bukti|putuskan|impor|pindah|aktifkan|cabut|terbit|batal|lunasi|verifikasi|sinkron|interaksi|blast|blastHenti)$/;
var AKSI_ULANG = { 'to.kirim': 1, 'to.simpan': 1, 'to.mulai': 1 };                                        // aman diulang: server mengenali kiriman yang sama
var Muat = { n: 0, mulai: function () { if (!this.n++) $('#muat').classList.add('jalan'); }, selesai: function () { if (this.n && !--this.n) $('#muat').classList.remove('jalan'); } };
var API = {
  url: function () { return (window.SAINTARA || {}).GAS_URL || ''; },
  siap: function () { return !!window.DEMO || /^https:\/\/script\.google\.com\/.+\/exec$/.test(this.url()) || /^http:\/\/localhost/.test(this.url()); },
  panggil: function (action, payload, o) {
    o = o || {}; var req = { action: action, token: Sesi.token, payload: Object.assign({}, payload) }, tok = Sesi.token;
    if (o.sesudah && o.sesudah.length) req.payload._sesudah = o.sesudah.slice(0, 6);
    if (!o.diam) Muat.mulai();
    return this._kirim(req, o, 0).then(function (res) {
      if (!o.diam) Muat.selesai();
      if (res.tokenBaru && tok === Sesi.token) Sesi.gantiToken(res.tokenBaru);
      if (res.nq > 0) kurasNotif();
      if (!res.ok) { var er = res.error || {}; if (er.code === 'AUTH_REQUIRED' && tok && tok === Sesi.token) Sesi.berakhir(); throw new ApiError(er.code, er.message, er.fields); }
      return res;
    }, function (e) { if (!o.diam) Muat.selesai(); throw e instanceof ApiError ? e : new ApiError('JARINGAN', 'Tidak dapat terhubung ke server.'); });
  },
  _kirim: function (req, o, coba) {
    var self = this, tulis = AKSI_TULIS.test(req.action) || /^(auth\.(google|darurat|keluarSemua)|berkas\.|atur\.(rahasia|segarkan))/.test(req.action), ulang = !tulis || AKSI_ULANG[req.action];
    if (window.DEMO) return window.DEMO.kirim(req);
    if (!this.siap()) return Promise.reject(new ApiError('BELUM_SIAP', 'Alamat server belum diisi di js/config.js.'));
    var ctrl = new AbortController(), batas = setTimeout(function () { ctrl.abort(); }, o.batasMs || (/unggah|impor/.test(req.action) ? 120000 : 45000));
    return fetch(this.url(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(req), redirect: 'follow', signal: ctrl.signal })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(function (t) { clearTimeout(batas); try { return JSON.parse(t); } catch (e) { throw new Error('bukan JSON'); } })
      .then(function (res) {
        if (!res.ok && res.error && res.error.code === 'SERVER_BUSY' && coba < 3) return jeda(500 * (coba + 1) + Math.random() * 700).then(function () { return self._kirim(req, o, coba + 1); });
        return res;
      }, function () {
        clearTimeout(batas);
        if (ulang && coba < 2 && navigator.onLine !== false) return jeda(600 * (coba + 1)).then(function () { return self._kirim(req, o, coba + 1); });
        throw new ApiError('JARINGAN', tulis && !AKSI_ULANG[req.action] ? 'Koneksi terputus sebelum ada balasan. Cek dulu datanya sebelum mencoba lagi.' : 'Tidak dapat terhubung ke server. Cek koneksi internetmu.');
      });
  }
};
var kurasNotif = debounce(function () { if (Sesi.token) API.panggil('notif.kuras', {}, { diam: true }).catch(function () { }); }, 800);

/* ================= data: tampil dari cache dulu, segarkan di belakang layar ================= */
var Data = {
  c: {}, jalan: {}, masa: 0, antre: null, SEGAR: 30000,
  kunci: function (a, p) { return a + '|' + JSON.stringify(p || {}); },
  /* e.tulis = data lama dari sebelum ada penyimpanan: tidak boleh ditampilkan lagi */
  ada: function (a, p) { var e = this.c[this.kunci(a, p)]; return e && !e.tulis ? e : null; },
  ambil: function (a, p, o) {
    o = o || {}; var k = this.kunci(a, p), e = this.c[k];
    if (e && !e.tulis && !o.paksa) { if (e.basi || Date.now() - e.t > this.SEGAR) this._jaringan(a, p, k, true); return Promise.resolve(e.d); }
    return this._jaringan(a, o.paksa ? Object.assign({ _fresh: true }, p) : p, k, false);
  },
  _jaringan: function (a, p, k, latar) {
    var self = this, masa = this.masa; if (this.jalan[k] && this.jalan[k].masa === masa) return this.jalan[k].pr;
    var pr = new Promise(function (ok, gagal) { if (!self.antre) { self.antre = []; setTimeout(function () { self._kirimAntre(); }, 0); } self.antre.push({ a: a, p: p || {}, ok: ok, gagal: gagal, diam: latar }); }).then(function (d) {
      if (self.jalan[k] && self.jalan[k].pr === pr) delete self.jalan[k];
      if (masa !== self.masa) { if (latar) return d; return self.ambil(a, p); }                          // ada penyimpanan di tengah jalan: ambil yang terbaru
      var lama = self.c[k], x = hashData(d); self.c[k] = { d: d, t: Date.now(), h: x }; self.simpanSesi();
      if (latar && lama && lama.h !== x) Router.segarkanDiam(k); return d;
    }, function (e) { if (self.jalan[k] && self.jalan[k].pr === pr) delete self.jalan[k]; if (latar) return null; throw e; });
    this.jalan[k] = { pr: pr, masa: masa }; return pr;
  },
  _kirimAntre: function () {                                                                           // semua pembacaan pada saat yang sama → satu permintaan
    var q = this.antre; this.antre = null;
    while (q && q.length) (function (paket) {
      if (paket.length === 1) { var j = paket[0]; API.panggil(j.a, j.p, { diam: j.diam }).then(function (r) { j.ok(r.data); }, j.gagal); return; }
      API.panggil('batch', { calls: paket.map(function (j) { return { action: j.a, payload: j.p }; }) }, { diam: paket.every(function (j) { return j.diam; }) }).then(function (r) {
        paket.forEach(function (j, i) { var x = r.data[i] || {}; if (x.ok) return j.ok(x.data); var e = x.error || {}; if (e.code === 'AUTH_REQUIRED' && Sesi.token) Sesi.berakhir(); j.gagal(new ApiError(e.code, e.message, e.fields)); });
      }, function (e) { paket.forEach(function (j) { j.gagal(e); }); });
    })(q.splice(0, 10));
  },
  isi: function (a, p, d) { this.c[this.kunci(a, p)] = { d: d, t: Date.now(), h: hashData(d) }; },
  setelahTulis: function (minta, hasil) {
    this.masa++; var self = this; Object.keys(this.c).forEach(function (k) { self.c[k].tulis = true; });
    (hasil || []).forEach(function (r, i) { if (r && r.ok && minta[i]) { self.isi(minta[i][0], minta[i][1], r.data); if (minta[i][0] === 'auth.boot') Sesi.terapkan(r.data); } }); this.simpanSesi();
  },
  hapus: function () { this.c = {}; this.jalan = {}; this.masa++; try { sessionStorage.removeItem('se_data'); } catch (e) { } },
  lebihDulu: function (daftar, segera) {
    var self = this, f = function () { (daftar || []).forEach(function (x) { var k = self.kunci(x[0], x[1]); if (!self.ada(x[0], x[1]) && !self.jalan[k]) self._jaringan(x[0], x[1], k, true); }); };
    if (segera) f(); else (window.requestIdleCallback || function (g) { setTimeout(g, 700); })(f, { timeout: 2000 });
  },
  simpanSesi: debounce(function () {
    var o = {}, c = Data.c; Object.keys(c).filter(function (k) { return !c[k].tulis; }).sort(function (a, b) { return c[b].t - c[a].t; }).slice(0, 25).forEach(function (k) { o[k] = c[k]; });
    try { sessionStorage.setItem('se_data', JSON.stringify({ uid: Sesi.uid(), c: o })); } catch (e) { }
    if (!Sesi.token) { var b = Data.ada('beranda.data', {}); if (b) simpanLokal('se_umum', b.d); }           // katalog publik saja yang boleh menetap
  }, 800),
  pulihkan: function () {
    try { var o = JSON.parse(sessionStorage.getItem('se_data')); if (o && o.uid === Sesi.uid()) Object.keys(o.c).forEach(function (k) { o.c[k].basi = true; Data.c[k] = o.c[k]; }); } catch (e) { }
    if (!Sesi.token && !this.ada('beranda.data', {})) { var u = bacaLokal('se_umum'); if (u) { this.isi('beranda.data', {}, u); this.c[this.kunci('beranda.data', {})].basi = true; } }
  }
};
/* Menyimpan + mengambil data terbaru halaman ini dalam satu perjalanan */
function T(aksi, payload, o) {
  o = o || {}; var minta = o.sesudah || (o.diam ? [] : Router.kebutuhan());
  if (Sesi.me && Sesi.me.peran === 'admin' && !o.sesudah && minta.length < 6) minta = minta.concat([['auth.boot', {}]]);
  return API.panggil(aksi, payload, { sesudah: minta, diam: o.diam, batasMs: o.batasMs }).then(function (r) { if (!o.tanpaSegar) { Data.setelahTulis(minta, r.sesudah); if (!o.diam && !o.tetap) Router.gambarUlang(); } return r.data; }, function (e) { if (e.code === 'JARINGAN') Data.setelahTulis([], []); throw e; });
}

/* ================= sesi ================= */
var Sesi = {
  token: '', me: null, setelan: { NAMA_APP: 'SAINTARA EDU' }, lencana: {},
  uid: function () { return this.me ? this.me.id : 'umum'; },
  baca: function () { var s = bacaLokal('se_sesi'); if (s && s.token && s.boot) { this.token = s.token; this.terapkan(s.boot, true); } },
  simpan: function () { if (this.token) simpanLokal('se_sesi', { token: this.token, boot: { me: this.me, setelan: this.setelan, lencana: this.lencana } }); },
  gantiToken: function (t) { this.token = t; this.simpan(); },
  terapkan: function (b, awal) { this.me = b.me; this.setelan = b.setelan; this.lencana = b.lencana || {}; if (!awal) { this.simpan(); Router.gambarNavigasi(); } },
  segarkan: function () { if (!this.token) return; var t = this.token; API.panggil('auth.boot', {}, { diam: true }).then(function (r) { if (t === Sesi.token && hashData(r.data) !== hashData({ me: Sesi.me, setelan: Sesi.setelan, lencana: Sesi.lencana })) Sesi.terapkan(r.data); }).catch(function () { }); },
  masuk: function (aksi, payload) {
    var minta = [['auth.boot', {}], ['beranda.data', {}]], ke = Sesi.tujuan;
    return API.panggil(aksi, payload, { sesudah: minta }).then(function (r) {
      Data.hapus(); Sesi.token = r.data.token; Sesi.me = r.data.me; Data.setelahTulis(minta, r.sesudah); Sesi.simpan(); Sesi.tujuan = '';
      Router.ke(!Sesi.me.lengkap ? 'lengkapi' : Sesi.me.peran === 'siswa' ? ke || '' : 'ringkasan', true); return r.data;
    });
  },
  hapus: function () { this.token = ''; this.me = null; this.lencana = {}; simpanLokal('se_sesi', null); Data.hapus(); Router.st = {}; },
  berakhir: function () { if (!this.token) return; this.tujuan = location.hash.replace(/^#\/?/, ''); this.hapus(); toast('Sesi berakhir. Silakan masuk lagi.', 'gagal'); Router.ke('masuk', true); },
  keluar: function () { this.hapus(); this.tujuan = ''; Data.pulihkan(); Router.ke('', true); toast('Kamu sudah keluar'); }
};

/* ================= navigasi ================= */
var Hal = {};
function hal(id, def) { def.id = id; Hal[id] = def; }
var Router = {
  st: {}, seq: 0, c: null, rangka: '',
  ke: function (r, ganti) { var u = '#/' + r; if (location.hash === u) return this.buka(); if (ganti) { history.replaceState(null, '', u); this.buka(); } else location.hash = u; },
  urai: function () { var s = location.hash.replace(/^#\/?/, '').split('?'), b = s[0].split('/'), q = {}; (s[1] || '').split('&').forEach(function (x) { if (!x) return; x = x.split('='); q[x[0]] = decodeURIComponent(x[1] || ''); }); return { id: b[0] || 'beranda', arg: b[1] ? decodeURIComponent(b[1]) : '', q: q }; },
  kebutuhan: function () { var c = this.c; return c && c.def.muat ? c.def.muat(c.arg, c.q) : []; },
  buka: function () {
    var r = this.urai(), me = Sesi.me, def = Hal[r.id];
    if (r.id === 'beranda' && me && me.peran !== 'siswa') { r.id = 'ringkasan'; def = Hal.ringkasan; }
    if (!def && /^(ringkasan|soal|soal-edit|tryout-kelola|tryout-edit|kelas-kelola|nilai|produk-kelola|bayar|tagihan|rekap|akun|crm|atur)$/.test(r.id) && !window.STAF_SIAP) {   // kode admin & guru dimuat hanya bila dibutuhkan
      if (!me) { Sesi.tujuan = location.hash.replace(/^#\/?/, ''); return this.ke('masuk', true); }
      if (me.peran === 'siswa') return this.ke('', true);
      var self = this; Muat.mulai(); return Promise.all([muatSkrip('js/staf.js?v=' + VERSI), muatSkrip('js/staf-jual.js?v=' + VERSI)]).then(function () { window.STAF_SIAP = 1; Muat.selesai(); self.buka(); }, function (e) { Muat.selesai(); toast(e.message, 'gagal'); });
    }
    if (!def) def = Hal.tiada;
    if (def.untuk && !me) { Sesi.tujuan = location.hash.replace(/^#\/?/, ''); return this.ke('masuk', true); }
    if (me && !me.lengkap && def.untuk && def.id !== 'lengkapi') return this.ke('lengkapi', true);
    if (def.untuk && def.untuk.indexOf(me.peran) < 0) return this.ke('', true);
    var c = { id: def.id, def: def, arg: r.arg, q: r.q, seq: ++this.seq, st: this.st[def.id + r.arg] = this.st[def.id + r.arg] || {} }, lama = this.c, s = this;
    c.basi = function () { return c.seq !== s.seq; }; c.isi = function (sel, html) { var e = $(sel, c.el); if (e) { e.innerHTML = html; rumus(e); } return e; }; c.ulang = function () { s.lukis(c, true); };
    if (lama && lama.def.lepas) lama.def.lepas(lama);
    if (lama) lama.gulir = scrollY; tutupDialog(true); this.c = c;
    document.title = (typeof def.judul === 'function' ? 'SAINTARA EDU' : def.judul ? def.judul + ' · SAINTARA EDU' : 'SAINTARA EDU');
    this.pasangRangka(def); this.gambarNavigasi();
    var butuh = this.kebutuhan(), siap = butuh.map(function (x) { return Data.ada(x[0], x[1]); });
    if (siap.every(Boolean)) { c.d = siap.map(function (e) { return e.d; }); this.lukis(c); butuh.forEach(function (x) { Data.ambil(x[0], x[1]); }); scrollTo(0, 0); return; }
    var kosong = setTimeout(function () { if (!c.basi()) { s.wadah(c).innerHTML = kerangkaMuat(def); s.ukur(); scrollTo(0, 0); } }, 90);
    Promise.all(butuh.map(function (x) { return Data.ambil(x[0], x[1]); })).then(function (d) { clearTimeout(kosong); if (c.basi()) return; c.d = d; s.lukis(c); scrollTo(0, 0); }, function (e) { clearTimeout(kosong); if (c.basi()) return; if (e.code === 'PROFIL') return s.ke('lengkapi', true); s.wadah(c).innerHTML = halGalat(e); s.ukur(); });
  },
  pasangRangka: function (def) { var jenis = def.rangka || (Sesi.me && Sesi.me.peran !== 'siswa' && !def.umum ? 'staf' : 'siswa'); if (this.rangka !== jenis) { this.rangka = jenis; $('#app').innerHTML = Rangka[jenis] ? Rangka[jenis]() : '<main id="isi" tabindex="-1"></main>'; } },
  gambarNavigasi: function () { if (Rangka[this.rangka + 'Nav'] && this.c) Rangka[this.rangka + 'Nav'](this.c); this.ukur(); },
  wadah: function (c) { var m = $('#isi'); c.el = document.createElement('div'); c.el.className = 'hal' + (c.def.sempit ? ' sempit' : ''); m.replaceChildren(c.el); return c.el; },
  lukis: function (c, diam) {
    var baru = document.createElement('div'); baru.className = 'hal' + (c.def.sempit ? ' sempit' : '') + (diam ? '' : ' masuk');
    try { baru.innerHTML = c.def.gambar(c.d, c); } catch (e) { console.error(e); baru.innerHTML = halGalat(new ApiError('TAMPIL', 'Halaman ini gagal ditampilkan. Muat ulang aplikasi.')); }
    c.el = baru; $('#isi').replaceChildren(baru); rumus(baru); if (c.def.siap) c.def.siap(c, c.d); this.ukur(); Daftar.pasangSemua(c);
  },
  gambarUlang: function () { var c = this.c, s = this; if (!c) return; Promise.all(this.kebutuhan().map(function (x) { return Data.ambil(x[0], x[1]); })).then(function (d) { if (c.basi()) return; c.d = d; if (c.def.tahan && c.def.tahan(c)) return; s.lukis(c, true); }, function () { }); },
  segarkanDiam: debounce(function () { var c = Router.c; if (!c || !c.d || !c.def.muat || c.def.diam === false) return; if (document.querySelector('dialog[open]') || (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))) return; var d = Router.kebutuhan().map(function (x) { return Data.ada(x[0], x[1]); }); if (d.every(Boolean)) { d = d.map(function (e) { return e.d; }); if (hashData(d) !== hashData(c.d)) { c.d = d; Router.lukis(c, true); } } }, 120),
  ukur: function () { var b = $('.bawah'); document.documentElement.style.setProperty('--tumpuk', (b ? b.offsetHeight : 0) + 'px'); }
};
function kerangkaMuat(def) {
  var sk = function (t, l) { return '<div class="sk" style="height:' + t + 'px;width:' + (l || '100%') + '"></div>'; };
  if (def.kerangka === 'tabel') return '<div class="tumpukan" aria-busy="true"><span class="sembunyi-baca">Memuat…</span>' + sk(34, '220px') + '<div class="kartu tumpukan">' + sk(46) + sk(38) + sk(38) + sk(38) + sk(38) + '</div></div>';
  return '<div class="tumpukan" aria-busy="true"><span class="sembunyi-baca">Memuat…</span>' + sk(150) + '<div class="kisi">' + [1, 2, 3].map(function () { return '<div class="kartu tumpukan rapat">' + sk(120) + sk(18, '80%') + sk(16, '50%') + sk(44) + '</div>'; }).join('') + '</div></div>';
}
function halGalat(e) { return '<div class="kartu kosong"><span class="ikon-kotak merah">' + ikon(e.code === 'JARINGAN' ? 'wifi-off' : 'triangle-alert', 'b') + '</span><h2>' + (e.code === 'JARINGAN' ? 'Koneksi terputus' : e.code === 'BELUM_SIAP' ? 'Aplikasi belum tersambung' : 'Belum bisa ditampilkan') + '</h2><p>' + h(e.message) + '</p><div class="baris"><button class="t" data-a="cobaLagi">' + ikon('refresh-cw') + 'Coba lagi</button><a class="t garis" href="#/">Ke beranda</a></div></div>'; }
function kosong(ik, judul, teks, tombol) { return '<div class="kosong"><span class="ikon-kotak">' + ikon(ik, 'b') + '</span><h3>' + judul + '</h3><p>' + teks + '</p>' + (tombol || '') + '</div>'; }

/* ================= dialog, toast, tombol ================= */
var _dlg = [];
function dialog(o) {
  var d = document.createElement('dialog'), isi = '<div class="isi">' + (o.isi || '') + '</div>' + (o.kaki ? '<footer>' + o.kaki + '</footer>' : ''); d.className = 'dlg ' + (o.kelas || '');
  d.setAttribute('aria-label', o.judul || 'Dialog'); d.innerHTML = '<header><h2>' + (o.judul || '') + '</h2><button class="tutup" type="button" data-a="tutup" aria-label="Tutup">' + ikon('x') + '</button></header>' + isi;
  if (o.kirim) { var f = document.createElement('form'); f.noValidate = true; f.style.display = 'contents'; while (d.firstChild) f.appendChild(d.firstChild); d.appendChild(f); }
  d.aksi = o.aksi || {}; d.kirim = o.kirim; d.o = o; document.body.appendChild(d);
  d.tutup = function () { if (!d.isConnected) return; if (d.open) d.close(); d.remove(); _dlg = _dlg.filter(function (x) { return x !== d; }); if (o.saatTutup) o.saatTutup(); };
  d.addEventListener('cancel', function (e) { e.preventDefault(); if (!o.kunci && !(d.kotor && !confirmKotor(d))) d.tutup(); });
  d.addEventListener('pointerdown', function (e) { d.luar = e.target === d; }); d.addEventListener('click', function (e) { if (e.target === d && d.luar && !o.kunci && !o.kirim) d.tutup(); });
  if (o.kunci) $('.tutup', d).remove();
  _dlg.push(d); d.showModal(); rumus(d); var fok = $('[autofocus]', d); if (fok) fok.focus(); if (o.siap) o.siap(d); return d;
}
function confirmKotor() { return true; }
function tutupDialog(semua) { if (semua) _dlg.slice().forEach(function (d) { d.tutup(); }); else if (_dlg.length) _dlg[_dlg.length - 1].tutup(); }
function yakin(o) {                                                                                       // o: {judul, isi, tombol, bahaya, alasan, lakukan(alasan) → Promise}
  return dialog({ judul: o.judul, isi: '<p>' + o.isi + '</p>' + (o.alasan ? F.teks('alasan', o.alasan, '', { wajib: 1 }) : ''), kaki: '<button type="button" class="t garis" data-a="tutup">Batal</button><button class="t ' + (o.bahaya ? 'bahaya' : '') + '">' + o.tombol + '</button>', kirim: function (v, d) { return o.lakukan(v.alasan).then(function (r) { d.tutup(); if (o.sukses) toast(o.sukses); return r; }); } });
}
var _tt;
function toast(pesan, jenis, aksi) {
  var t = $('#toast'); t.innerHTML = '<div class="' + (jenis || '') + '">' + ikon(jenis === 'gagal' ? 'circle-alert' : 'circle-check') + '<span>' + h(pesan) + '</span>' + (aksi ? '<button type="button">' + h(aksi.teks) + '</button>' : '') + '</div>';
  if (aksi) $('button', t).onclick = function () { t.hidePopover && t.hidePopover(); aksi.fn(); };
  try { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); } catch (e) { t.hidden = false; } clearTimeout(_tt); _tt = setTimeout(function () { try { t.hidePopover(); } catch (e) { t.hidden = true; } }, aksi ? 9000 : jenis === 'gagal' ? 5500 : 2800);
}
/* Tombol langsung menandakan sibuk; galat dari server ditempel di isian yang salah */
function sibuk(btn, pr) { if (btn) { btn.classList.add('sibuk'); btn.setAttribute('aria-busy', 'true'); } var lepas = function () { if (btn) { btn.classList.remove('sibuk'); btn.removeAttribute('aria-busy'); } }; return pr.then(function (r) { lepas(); return r; }, function (e) { lepas(); throw e; }); }
function tampilGalat(e, wadah) {
  if (!(e instanceof ApiError)) console.error(e); $$('.k.galat', wadah || document).forEach(function (k) { k.classList.remove('galat'); }); $$('.k .salah', wadah || document).forEach(function (s) { s.remove(); }); var pertama;
  if (e.fields && wadah) Object.keys(e.fields).forEach(function (n) { var k = $('[data-k="' + n + '"]', wadah); if (!k) return; k.classList.add('galat'); k.insertAdjacentHTML('beforeend', '<span class="salah" role="alert">' + ikon('circle-alert', 'k') + h(e.fields[n]) + '</span>'); pertama = pertama || k; });
  if (pertama) { pertama.scrollIntoView({ block: 'center', behavior: 'smooth' }); var i = $('input,select,textarea', pertama); if (i) i.focus({ preventScroll: true }); } if (!pertama || Object.keys(e.fields).length > 1) toast(e.message || 'Terjadi kesalahan.', 'gagal');
}
function lakukan(btn, pr, wadah) { return sibuk(btn, pr).catch(function (e) { if (e.code !== 'AUTH_REQUIRED') tampilGalat(e, wadah); }); }

/* ================= isian formulir ================= */
var _fid = 0;
var F = {
  bungkus: function (n, label, isi, o, id) { return '<div class="k" data-k="' + n + '">' + (label ? '<label for="' + id + '">' + label + (o.wajib ? ' <span style="color:var(--bahaya)" aria-hidden="true">*</span>' : '') + '</label>' : '') + isi + (o.bantu ? '<span class="bantu">' + o.bantu + '</span>' : '') + '</div>'; },
  teks: function (n, label, v, o) { o = o || {}; var id = 'f' + ++_fid; return F.bungkus(n, label, '<input class="in" id="' + id + '" name="' + n + '" type="' + (o.tipe || 'text') + '" value="' + h(v == null ? '' : v) + '"' + (o.ph ? ' placeholder="' + h(o.ph) + '"' : '') + (o.mode ? ' inputmode="' + o.mode + '"' : '') + (o.maks ? ' maxlength="' + o.maks + '"' : '') + ' autocomplete="' + (o.auto || 'off') + '"' + (o.attr || '') + '>', o, id); },
  area: function (n, label, v, o) { o = o || {}; var id = 'f' + ++_fid; return F.bungkus(n, label, (o.alat || '') + '<textarea class="in" id="' + id + '" name="' + n + '" rows="' + (o.baris || 4) + '"' + (o.ph ? ' placeholder="' + h(o.ph) + '"' : '') + '>' + h(v) + '</textarea>', o, id); },
  pilih: function (n, label, opsi, v, o) { o = o || {}; var id = 'f' + ++_fid; return F.bungkus(n, label, '<select class="in" id="' + id + '" name="' + n + '"' + (o.attr || '') + '>' + opsi.map(function (x) { return x.grup ? '<optgroup label="' + h(x.grup) + '">' + x.isi.map(op).join('') + '</optgroup>' : op(x); }).join('') + '</select>', o, id); function op(x) { return '<option value="' + h(x[0]) + '"' + (String(x[0]) === String(v == null ? '' : v) ? ' selected' : '') + '>' + h(x[1]) + '</option>'; } },
  cek: function (n, label, v, o) { o = o || {}; return '<div class="k" data-k="' + n + '"><label class="cek"><input type="checkbox" name="' + n + '"' + (v ? ' checked' : '') + '><span style="font-weight:400">' + label + '</span></label></div>'; },
  saklar: function (n, label, v, bantu, attr) { return '<div class="baris tetap antara" data-k="' + n + '"><span class="isi-sisa"><span class="tebal">' + label + '</span>' + (bantu ? '<br><span class="kecil redup">' + bantu + '</span>' : '') + '</span><span class="saklar"><input type="checkbox" role="switch" name="' + n + '" aria-label="' + h(label) + '"' + (v ? ' checked' : '') + (attr || '') + '><i></i></span></div>'; }
};
function bacaForm(w) { var o = {}; $$('input[name],select[name],textarea[name]', w).forEach(function (e) { if (e.type === 'checkbox') o[e.name] = e.checked; else if (e.type === 'radio') { if (e.checked) o[e.name] = e.value; else if (!(e.name in o)) o[e.name] = ''; } else o[e.name] = e.value; }); return o; }
/* Isian dengan saran saat mengetik. ambil() → [{v, t, s}] */
function kombo(w, o) {
  var inp = $('input', w), ul = document.createElement('ul'), pilih = -1, hasil = []; ul.hidden = true; ul.setAttribute('role', 'listbox'); ul.id = 'kb' + ++_fid; w.appendChild(ul); inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-expanded', 'false'); inp.setAttribute('aria-controls', ul.id); inp.autocomplete = 'off';
  function buka() { var c = inp.value.trim().toLowerCase(), semua = o.ambil(); if (w.dataset.terpilih === inp.value) c = ''; hasil = semua.filter(function (x) { return c.split(/\s+/).every(function (k) { return (x.t + ' ' + (x.s || '')).toLowerCase().indexOf(k) >= 0; }); }).slice(0, 60); ul.innerHTML = hasil.map(function (x, i) { return '<li role="option" data-i="' + i + '" aria-selected="' + (i === pilih) + '">' + h(x.t) + (x.s ? '<small>' + h(x.s) + '</small>' : '') + '</li>'; }).join('') || '<li class="redup" role="presentation">' + (o.kosong || 'Tidak ditemukan') + '</li>'; ul.hidden = false; inp.setAttribute('aria-expanded', 'true'); }
  function tutup() { ul.hidden = true; inp.setAttribute('aria-expanded', 'false'); pilih = -1; }
  function ambil(i) { var x = hasil[i]; if (!x) return; inp.value = x.t; w.dataset.terpilih = x.t; tutup(); o.pilih(x); }
  inp.addEventListener('input', function () { pilih = -1; w.dataset.terpilih = ''; o.pilih(null); buka(); }); inp.addEventListener('focus', buka); inp.addEventListener('click', function () { if (ul.hidden) buka(); }); inp.addEventListener('blur', function () { setTimeout(tutup, 150); });
  inp.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (ul.hidden) buka(); pilih = Math.max(0, Math.min(hasil.length - 1, pilih + (e.key === 'ArrowDown' ? 1 : -1))); $$('li', ul).forEach(function (l, i) { l.setAttribute('aria-selected', i === pilih); if (i === pilih) l.scrollIntoView({ block: 'nearest' }); }); } else if (e.key === 'Enter' && !ul.hidden) { e.preventDefault(); ambil(Math.max(0, pilih)); } else if (e.key === 'Escape' && !ul.hidden) { e.stopPropagation(); e.preventDefault(); tutup(); } });
  ul.addEventListener('pointerdown', function (e) { e.preventDefault(); }); ul.addEventListener('click', function (e) { var l = e.target.closest('li[data-i]'); if (l) ambil(+l.dataset.i); });
  return { buka: buka, kosongkan: function () { inp.value = ''; w.dataset.terpilih = ''; } };
}
/* Memilih & mengunggah berkas. Gambar dikecilkan dulu di perangkat supaya cepat terkirim. */
function unduhBerkas(nama, blob) { if (window.DEMO) return window.DEMO.unduh(nama, blob); var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000); }
function kecilkan(file, sisi) { return new Promise(function (ok, gagal) { var u = URL.createObjectURL(file), im = new Image(); im.onload = function () { var s = Math.min(1, sisi / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/webp', .86).indexOf('data:image/webp') === 0 ? c.toDataURL('image/webp', .86) : c.toDataURL('image/jpeg', .88)); }; im.onerror = function () { gagal(new ApiError('VALIDATION', 'Gambar tidak bisa dibuka. Pakai PNG, JPG, atau WebP.')); }; im.src = u; }); }
function unggah(file, guna) {
  var pdf = guna === 'pdf', baca; if (pdf && file.type !== 'application/pdf') return Promise.reject(new ApiError('VALIDATION', 'Pilih berkas PDF.')); if (pdf && file.size > 10e6) return Promise.reject(new ApiError('VALIDATION', 'PDF maksimal 10 MB.'));
  baca = pdf ? new Promise(function (ok) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.readAsDataURL(file); }) : kecilkan(file, guna === 'bukti' ? 1400 : 1200);
  return baca.then(function (d) { return API.panggil('berkas.unggah', { guna: guna, data: d, nama: file.name }); }).then(function (r) { return r.data; });
}

/* ================= teks soal: rumus $...$, **tebal**, gambar ![](https://...) ================= */
function rich(t) {
  return h(t).replace(/!\[([^\]]*)\]\((https:\/\/[^\s)]+|data:image\/[^\s)]+)\)/g, '<img src="$2" alt="$1" loading="lazy">').replace(/\$\$([^$]+)\$\$/g, '<span class="tex" data-blok="1">$1</span>').replace(/\$([^$\n]+)\$/g, '<span class="tex">$1</span>').replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
}
function siapkanRumus() { muatGaya('pustaka/katex/katex.min.css'); return muatSkrip('pustaka/katex/katex.min.js'); }
function rumus(w) {
  var t = $$('.tex:not([data-ok])', w); if (!t.length) return; var kerja = function () { t.forEach(function (e) { e.dataset.ok = 1; var s = e.textContent; try { window.katex.render(s, e, { throwOnError: false, displayMode: !!e.dataset.blok }); } catch (x) { e.textContent = s; } }); };
  if (window.katex) kerja(); else siapkanRumus().then(kerja, function () { });
}
function stimulus(src) { return src ? '<div class="stimulus"><img src="' + h(src) + '" alt="Gambar soal"><button type="button" class="t garis kecil" data-a="perbesar" data-src="' + h(src) + '">' + ikon('zoom-in') + 'Perbesar</button></div>' : ''; }

/* ================= grafik kecil (SVG) ================= */
function cincin(n, maks, uk, warna, isi, kelas) { var r = uk / 2 - uk * .06, k = 2 * Math.PI * r, p = Math.max(0, Math.min(1, maks ? n / maks : 0)); return '<div class="cincin ' + (kelas || '') + '"><svg width="' + uk + '" height="' + uk + '" viewBox="0 0 ' + uk + ' ' + uk + '" aria-hidden="true"><circle cx="' + uk / 2 + '" cy="' + uk / 2 + '" r="' + r + '" fill="none" style="stroke:var(--ring-track)" stroke-width="' + uk * .1 + '"/>' + (p ? '<circle cx="' + uk / 2 + '" cy="' + uk / 2 + '" r="' + r + '" fill="none" stroke="' + warna + '" stroke-width="' + uk * .1 + '" stroke-linecap="round" stroke-dasharray="' + k * p + ' ' + k + '"/>' : '') + '</svg><div>' + isi + '</div></div>'; }
function grafikGaris(d) {                                                                                // [{l, n, tip}] nilai 0–100
  var W = 320, H = 170, x = function (i) { return d.length === 1 ? W / 2 : 26 + i * (W - 52) / (d.length - 1); }, y = function (n) { return 138 - n / 100 * 104; }, ttk = d.map(function (p, i) { return x(i) + ' ' + y(p.n); });
  return '<svg class="grafik" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + h(d.map(function (p) { return p.l + ': ' + p.n; }).join(', ')) + '"><path d="M14 138H306M14 86H306M14 34H306" style="stroke:var(--ring-track)"/>' + (d.length > 1 ? '<path d="M' + x(0) + ' 138L' + ttk.join('L') + 'L' + x(d.length - 1) + ' 138Z" fill="var(--aksen)" opacity=".12"/><path d="M' + ttk.join('L') + '" fill="none" stroke="var(--aksen)" stroke-width="2" stroke-linejoin="round"/>' : '') + d.map(function (p, i) { var tampil = d.length <= 6 || i === d.length - 1 || i === 0; return '<g data-tip="' + h(p.tip || p.l + ': ' + p.n) + '"><circle cx="' + x(i) + '" cy="' + y(p.n) + '" r="16" fill="transparent"/><circle cx="' + x(i) + '" cy="' + y(p.n) + '" r="5" fill="var(--aksen)" stroke="var(--muka)" stroke-width="2"/></g>' + (tampil ? '<text class="n" x="' + x(i) + '" y="' + (y(p.n) - 12) + '" text-anchor="middle">' + p.n + '</text><text x="' + x(i) + '" y="158" text-anchor="middle">' + h(p.l) + '</text>' : ''); }).join('') + '</svg>';
}
function grafikBatang(d, o) {                                                                            // [{l, n, tip}]
  o = o || {}; var W = o.w || 640, H = o.h || 210, m = Math.max.apply(null, d.map(function (p) { return p.n; }).concat([1])), lb = (W - 20) / d.length, bw = Math.min(44, lb - Math.max(2, lb * .3)), top = d.reduce(function (a, p, i) { return p.n > d[a].n ? i : a; }, 0), semua = d.length <= 8;
  return '<svg class="grafik" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + h(d.map(function (p) { return p.l + ': ' + (p.t || p.n); }).join(', ')) + '"><path d="M10 ' + (H - 30) + 'H' + (W - 10) + '" stroke="var(--garis-isian)"/>' + d.map(function (p, i) { var t = Math.max(p.n ? 3 : 0, p.n / m * (H - 62)), px = 10 + i * lb + (lb - bw) / 2, py = H - 30 - t, r = Math.min(4, t); return '<g data-tip="' + h(p.tip || p.l + ': ' + (p.t || p.n)) + '"><rect x="' + (10 + i * lb) + '" y="0" width="' + lb + '" height="' + (H - 30) + '" fill="transparent"/>' + (t ? '<path d="M' + px + ' ' + (H - 30) + 'v' + -(t - r) + 'q0 ' + -r + ' ' + r + ' ' + -r + 'h' + (bw - 2 * r) + 'q' + r + ' 0 ' + r + ' ' + r + 'v' + (t - r) + 'z" fill="var(--aksen)"/>' : '') + '</g>' + (p.n && (semua || i === top || i === d.length - 1) ? '<text class="n" x="' + (px + bw / 2) + '" y="' + (py - 7) + '" text-anchor="middle">' + (p.t || p.n) + '</text>' : '') + (semua || i % 2 === (d.length - 1) % 2 ? '<text x="' + (px + bw / 2) + '" y="' + (H - 11) + '" text-anchor="middle">' + h(p.l) + '</text>' : ''); }).join('') + '</svg>';
}
(function () {                                                                                             // keterangan melayang untuk [data-tip]
  var b; function tampil(e) { var t = e.target.closest && e.target.closest('[data-tip]'); if (!t) { if (b) b.hidden = true; return; } if (!b) { b = document.createElement('div'); b.style.cssText = 'position:fixed;z-index:95;background:var(--gelap);color:#fff;font:500 13px var(--isi);padding:7px 11px;border-radius:10px;pointer-events:none;max-width:240px'; document.body.appendChild(b); } b.hidden = false; b.textContent = t.dataset.tip; var r = t.getBoundingClientRect(), w = b.offsetWidth; b.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; b.style.top = Math.max(8, (e.clientY || r.top) - b.offsetHeight - 14) + 'px'; }
  document.addEventListener('pointermove', tampil, { passive: true }); document.addEventListener('pointerdown', tampil, { passive: true });
})();

/* ================= daftar dengan pencarian, saringan, dan halaman ================= */
var Daftar = {
  def: {}, buat: function (c, o) {                                                                       // o: {id, data, cari(r), saring:[{k,l,opsi,f}], kolom:[{j,f,a}], per, kosong, pilih}
    this.def[o.id] = o; o.c = c; var st = o.st = c.st['d_' + o.id] = c.st['d_' + o.id] || { cari: '', s: {}, hal: 1, pilih: {} };
    return '<div data-daftar="' + o.id + '">' + (o.cari || o.saring ? '<div class="saring">' + (o.cari ? '<div class="cari">' + ikon('search') + '<input class="in" type="search" data-dc placeholder="' + h(o.ph || 'Cari…') + '" aria-label="' + h(o.ph || 'Cari') + '" value="' + h(st.cari) + '"></div>' : '') + (o.saring || []).map(function (s) { return '<select class="in" data-ds="' + s.k + '" aria-label="' + h(s.l) + '"><option value="">' + h(s.l) + '</option>' + s.opsi.map(function (x) { return '<option value="' + h(x[0]) + '"' + (st.s[s.k] === String(x[0]) ? ' selected' : '') + '>' + h(x[1]) + '</option>'; }).join('') + '</select>'; }).join('') + '</div>' : '') + '<div data-di></div></div>';
  },
  baris: function (o) { var q = o.st.cari.trim().toLowerCase().split(/\s+/).filter(Boolean); return o.data.filter(function (r) { if (q.length) { var t = o.cari(r).toLowerCase(); if (!q.every(function (k) { return t.indexOf(k) >= 0; })) return false; } return (o.saring || []).every(function (s) { var v = o.st.s[s.k]; return !v || s.f(r, v); }); }); },
  isi: function (id) {
    var o = this.def[id], w = $('[data-daftar="' + id + '"] [data-di]'); if (!o || !w) return; var rows = this.baris(o), per = o.per || 20, hal = Math.max(1, Math.ceil(rows.length / per)), st = o.st; if (st.hal > hal) st.hal = hal; var potong = rows.slice((st.hal - 1) * per, st.hal * per);
    if (!rows.length) { w.innerHTML = o.data.length ? kosong('search', 'Tidak ada yang cocok', 'Ubah kata kunci atau saringannya.') : o.kosong || kosong('list', 'Belum ada data', ''); if (o.setelah) o.setelah(rows); return; }
    w.innerHTML = (o.kartu ? '<div class="' + (o.kelasKartu || 'tumpukan rapat') + '">' + potong.map(o.kartu).join('') + '</div>' : '<div class="bungkus-tabel"><table class="tabel susun"><thead><tr>' + (o.pilih ? '<th><input type="checkbox" data-dsemua aria-label="Pilih semua hasil"' + (rows.filter(o.pilih).length && rows.filter(o.pilih).every(function (r) { return st.pilih[r.id]; }) ? ' checked' : '') + '></th>' : '') + o.kolom.map(function (k) { return '<th' + (k.a ? ' class="' + k.a + '"' : '') + '>' + k.j + '</th>'; }).join('') + '</tr></thead><tbody>' + potong.map(function (r) { return '<tr>' + (o.pilih ? '<td data-l="Pilih">' + (o.pilih(r) ? '<input type="checkbox" data-dp="' + r.id + '" aria-label="Pilih baris"' + (st.pilih[r.id] ? ' checked' : '') + '>' : '') + '</td>' : '') + o.kolom.map(function (k, i) { return '<td data-l="' + (i || k.j === '' ? (k.a === 'aksi' ? '' : k.j) : '') + '"' + (k.a ? ' class="' + k.a + '"' : '') + '>' + (k.a ? k.f(r) : '<div>' + k.f(r) + '</div>') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>') +
      '<div class="halaman"><span>' + (rows.length > per ? ((st.hal - 1) * per + 1) + '–' + Math.min(rows.length, st.hal * per) + ' dari ' : '') + ribu(rows.length) + ' ' + (o.satuan || 'data') + '</span>' + (hal > 1 ? '<span class="baris rapat"><button type="button" class="t garis kecil ikon" data-dh="-1" aria-label="Halaman sebelumnya"' + (st.hal < 2 ? ' disabled' : '') + '>' + ikon('chevron-left') + '</button><span>' + st.hal + ' / ' + hal + '</span><button type="button" class="t garis kecil ikon" data-dh="1" aria-label="Halaman berikutnya"' + (st.hal >= hal ? ' disabled' : '') + '>' + ikon('chevron-right') + '</button></span>' : '') + '</div>';
    rumus(w); if (o.setelah) o.setelah(rows);
  },
  pasangSemua: function (c) { var self = this; $$('[data-daftar]', c.el).forEach(function (e) { self.isi(e.dataset.daftar); }); }
};
document.addEventListener('input', function (e) { var g = e.target.closest('.k.galat'); if (g) { g.classList.remove('galat'); $$('.salah', g).forEach(function (x) { x.remove(); }); } var w = e.target.closest('[data-daftar]'); if (!w || !e.target.matches('[data-dc]')) return; var o = Daftar.def[w.dataset.daftar]; o.st.cari = e.target.value; o.st.hal = 1; Daftar.isi(o.id); });
document.addEventListener('change', function (e) {
  var w = e.target.closest('[data-daftar]'); if (!w) return; var o = Daftar.def[w.dataset.daftar], t = e.target;
  if (t.dataset.ds) { o.st.s[t.dataset.ds] = t.value; o.st.hal = 1; Daftar.isi(o.id); } else if (t.dataset.dp) { if (t.checked) o.st.pilih[t.dataset.dp] = 1; else delete o.st.pilih[t.dataset.dp]; if (o.setelah) o.setelah(Daftar.baris(o)); } else if (t.matches('[data-dsemua]')) { Daftar.baris(o).filter(o.pilih).forEach(function (r) { if (t.checked) o.st.pilih[r.id] = 1; else delete o.st.pilih[r.id]; }); Daftar.isi(o.id); }
});

/* ================= klik & kirim formulir (satu pendengar untuk seluruh aplikasi) ================= */
var Umum = {
  tema: function () { gantiTema(); }, tutup: function (el) { var d = el.closest('dialog'); if (d) d.tutup(); }, cobaLagi: function () { Router.buka(); }, keluar: function () { yakin({ judul: 'Keluar dari akun?', isi: 'Kamu bisa masuk lagi kapan saja dengan Gmail yang sama.', tombol: 'Keluar', lakukan: function () { Sesi.keluar(); return Promise.resolve(); } }); },
  perbesar: function (el) { dialog({ judul: h(el.dataset.judul || 'Gambar soal'), kelas: 'gambar', isi: '<img src="' + h(el.dataset.src) + '" alt="' + h(el.dataset.judul || 'Gambar soal') + ', diperbesar">', siap: function (d) { var im = $('img', d); im.onclick = function () { im.classList.toggle('besar'); }; } }); },
  salin: function (el) { var t = el.dataset.teks; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast('Tersalin'); }, function () { dialog({ judul: 'Salin teks ini', isi: '<textarea class="in" readonly rows="4">' + h(t) + '</textarea>', siap: function (d) { $('textarea', d).select(); } }); }); }
};
document.addEventListener('click', function (e) {
  var dh = e.target.closest('[data-dh]'); if (dh) { var o = Daftar.def[dh.closest('[data-daftar]').dataset.daftar]; o.st.hal += +dh.dataset.dh; Daftar.isi(o.id); dh.closest && $('[data-daftar="' + o.id + '"]').scrollIntoView({ block: 'start' }); return; }
  var el = e.target.closest('[data-a]'); if (!el || el.disabled || el.classList.contains('sibuk')) return; var n = el.dataset.a, d = el.closest('dialog'), c = Router.c, fn = (d && d.aksi[n]) || (c && c.def.aksi && c.def.aksi[n]) || Umum[n];
  if (fn) { if (el.tagName !== 'A' && el.type !== 'checkbox' && el.type !== 'radio') e.preventDefault(); fn.call(c && c.def, el, d || c, e); }
});
document.addEventListener('submit', function (e) {
  e.preventDefault(); var f = e.target, d = f.closest('dialog'), c = Router.c, btn = e.submitter && e.submitter.classList.contains('t') ? e.submitter : $('footer .t:not([type=button]),.t[type=submit]', d || f), fn = d ? d.kirim : c.def.aksi[f.dataset.kirim]; if (!fn || (btn && btn.classList.contains('sibuk'))) return;
  var pr = fn.call(c && c.def, bacaForm(f), d || c, e.submitter); if (pr && pr.then) lakukan(btn, pr, f);
});
/* ambil data lebih dulu saat kursor/jari mendekati menu */
var _niat = {};
['pointerover', 'touchstart', 'focusin'].forEach(function (ev) { document.addEventListener(ev, function (e) { var a = e.target.closest && e.target.closest('a[href^="#/"]'); if (!a) return; var u = a.getAttribute('href'); if (Date.now() - (_niat[u] || 0) < 20000) return; _niat[u] = Date.now(); var s = u.slice(2).split('?')[0].split('/'), d = Hal[s[0] || 'beranda']; if (d && d.muat && !(d.untuk && (!Sesi.me || d.untuk.indexOf(Sesi.me.peran) < 0))) Data.lebihDulu(d.muat(s[1] ? decodeURIComponent(s[1]) : '', {}), true); }, { passive: true }); });
addEventListener('hashchange', function () { Router.buka(); }); addEventListener('resize', debounce(function () { Router.ukur(); }, 100));
addEventListener('online', function () { document.body.classList.remove('luring'); if (Router.c && $('.kosong [data-a=cobaLagi]')) Router.buka(); });
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && Router.c && Router.c.def.diam !== false) Router.kebutuhan().forEach(function (x) { if (Data.ada(x[0], x[1])) Data.ambil(x[0], x[1]); }); });
