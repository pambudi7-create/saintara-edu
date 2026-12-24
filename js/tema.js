/* tema.js — mode terang/gelap. Dimuat paling awal supaya layar tidak berkedip. Tanpa pilihan tersimpan, mengikuti setelan perangkat. */
(function () {
  var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null, KUNCI = 'saintara_tema';
  function baca() { try { return localStorage.getItem(KUNCI); } catch (e) { return null; } }
  function pakai(t) {
    document.documentElement.setAttribute('data-tema', t);
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', t === 'gelap' ? '#283746' : '#EDF2F6');
  }
  var sekarang = baca() || (mq && mq.matches ? 'gelap' : 'terang');
  pakai(sekarang);
  if (mq && mq.addEventListener) mq.addEventListener('change', function (e) { if (!baca()) pakai(sekarang = e.matches ? 'gelap' : 'terang'); });
  window.gantiTema = function () { pakai(sekarang = sekarang === 'gelap' ? 'terang' : 'gelap'); try { localStorage.setItem(KUNCI, sekarang); } catch (e) { } };
})();
