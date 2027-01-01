/* Sürüş: konumu rotaya oturtur, kamerayı her karede götürür, konuşur, yoldan çıkınca yenisini bulur, yoldaki uyarıları izler. */
const Ses = {
  sakin: false,
  /** Telefondaki Türkçe seslerin en doğalı */
  sec() {
    const l = speechSynthesis.getVoices().filter(v => /^tr/i.test(v.lang)), puan = v => /premium/i.test(v.voiceURI + v.name) ? 3 : /enhanced|geliştirilmiş|gelişmiş|natural|google/i.test(v.voiceURI + v.name) ? 2 : 1;
    return l.sort((a, b) => puan(b) - puan(a))[0];
  },
  /** sakin: sırasını bekler ve yarıda kesilmez; karşılama ve öneri cümleleri içindir. */
  de(s, sakin) {
    if (!AYAR.ses || !s || !window.speechSynthesis) return;
    if (speechSynthesis.speaking && !sakin && !Ses.sakin) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(acik(s)), v = Ses.sec();
    u.lang = 'tr-TR'; if (v) u.voice = v;
    u.rate = sakin ? .96 : 1; u.pitch = sakin ? 1.03 : 1;
    u.onend = () => { Ses.sakin = false; };
    Ses.sakin = !!sakin; Ses.son = u.text; speechSynthesis.speak(u);
  },
  sus() { if (window.speechSynthesis) speechSynthesis.cancel(); Ses.sakin = false; }
};

/* Kullanıcının kendi işaretleri; yalnızca telefonda durur. */
const Isaretler = {
  omur: { kaza: 3, polis: 2, trafik: 1, kapali: 24, calisma: 168, radar: 1e6, tehlike: 3 },
  liste() { return oku('isaret', []).filter(u => Date.now() - u.an < Isaretler.omur[u.tur] * 3600000); },
  ekle(tur, k) { const u = { id: 'ben' + Date.now(), tur, k, an: Date.now(), benim: true }; yaz('isaret', Isaretler.liste().filter(x => x.tur !== tur || mesafe(x.k, k) > 60).concat(u)); return u; },
  sil(id) { yaz('isaret', Isaretler.liste().filter(u => u.id !== id)); }
};
const DOLAS = ['kaza', 'calisma', 'kapali', 'trafik', 'tehlike'];

const Nav = {
  r: null,
  basla(r, hedef, onizle, ekran) {
    Object.assign(Nav, {
      hedef, onizle, ekran, kip: r.kip, kamera: 'izle', son: null, araniyor: false, cagri: null, sessizlik: 0, bulunan: [], soylenmis: {}, olcu: null, yukseklik: 700, bitti: false,
      kayit: { bas: Date.now(), yol: 0, durus: 0, enHiz: 0, plan: r.sure, son: null }, ucus: Nav.durus(), no: (Nav.no || 0) + 1
    });
    Nav.rotaKur(r); Nav.yon = yon(nokta(r, 0), nokta(r, 20)); Konum.nokta();
    const arac = r.kip === 'araba' ? AYAR.arac : 'ok';
    Nav.arac = isaret('<i>' + aracCiz(arac, 70) + '</i>', 'arac', nokta(r, 0), { rotationAlignment: 'map', pitchAlignment: 'map', ad: 'Konumun' });
    Nav.cadde = isaret('', 'cadde', nokta(r, 0), { anchor: 'top', offset: [0, 46] });
    Ses.de((AYAR.hitap ? AYAR.hitap + ', yolumuz ' : 'Yolumuz ') + sozluUzaklik(r.boy) + ', yaklaşık ' + sozluSure(r.sure) + ' sürecek. İyi yolculuklar.', true);
    Nav.uyanik(); Nav.yayin();
    Nav.kare = requestAnimationFrame(Nav.ciz);
    if (r.kip === 'araba') { Nav.yolaBak(); Nav.zaman1 = setInterval(Nav.yolaBak, 300000); }
    if (onizle) { Nav.sanal = { s: 0, v: 0 }; Nav.zaman2 = setInterval(Nav.sanalAdim, 200); } else {
      Konum.dinle = Nav.olc; if (Konum.son && Date.now() / 1000 - Konum.son.t < 5) Nav.olc(Konum.son);
      if (TT && r.kip === 'araba') Nav.zaman2 = setInterval(Nav.trafigeBak, 120000);
    }
  },
  rotaKur(r) {
    Object.assign(Nav, { r, s: 0, v: 0, gidilen: 0, adim: 0, hiz: null, tempo: r.sure / Math.max(1, r.boy), soylenen: {}, disBas: null, disSay: 0, tersBas: null, disari: false, kirpilan: -1e9, sabit: null });
    H.rotalar = [r]; H.secili = 0; temizle('balonlar'); rotaKirp(r, 0); igne(Nav.hedef); Nav.adimBul(0); Nav.uyariKur();
  },
  async uyanik() { try { Nav.kilit = await navigator.wakeLock.request('screen'); } catch (e) {} },

  /* --- Ölçümler --- */
  olc(o) {
    if (!Nav.r || Nav.bitti || o.hata > 100) return;
    const r = Nav.r, gecen = Nav.olcu ? Math.max(0, o.t - Nav.olcu.t) : 0, hiz = o.hiz == null ? null : o.hiz;
    Nav.olcu = o; Nav.hiz = hiz; Nav.kaydet(o);
    // Önce beklenen aralıkta aranır; paralel yol ya da kavşak ilerlemeyi sıçratmaz.
    const pay = (r.kip === 'araba' ? 32 : 24) + Math.min(o.hata, 60), menzil = Math.max(150, (hiz == null ? 15 : hiz) * Math.max(gecen, 1) * 2.5 + o.hata);
    let e = oturt(r, o.k, Nav.gidilen - 60, Nav.gidilen + menzil);
    if (e.uzak > pay) { const f = oturt(r, o.k, Nav.gidilen); if (f.uzak < e.uzak * .5) e = f; }
    if (e.uzak > pay) { if (Nav.disBas == null) Nav.disBas = o.t; Nav.disSay++; if (Nav.disSay >= 3 && o.t - Nav.disBas >= 3) return Nav.cikti(); } else { Nav.disBas = null; Nav.disSay = 0; }
    // Yolun üstünde ama ters yöne gidiliyor olabilir.
    if (o.yon != null && hiz > 3 && Math.abs(aciFarki(yon(nokta(r, e.s - 5), nokta(r, e.s + 5)), o.yon)) > 125) { if (Nav.tersBas == null) Nav.tersBas = o.t; if (o.t - Nav.tersBas >= 6) return Nav.cikti(); } else Nav.tersBas = null;
    if (Nav.disBas != null) return Nav.yayin();
    Nav.disari = false;
    // GPS titremesi ilerlemeyi geri götürmesin.
    if (e.s > Nav.gidilen || e.s < Nav.gidilen - 15) Nav.gidilen = e.s;
    if (!Nav.sabit) Nav.s = Nav.gidilen;
    Nav.sabit = { s: Nav.gidilen, v: Math.max(0, hiz || 0), t: performance.now() / 1000 };
    Nav.adimBul(Nav.gidilen);
    const kalan = r.boy - Nav.gidilen, yakin = r.kip === 'yaya' ? 12 : 25;
    if (kalan < yakin || (kalan < yakin * 2.5 && (hiz || 0) < .8)) return Nav.vardi();
    Nav.anons(Math.max(0, hiz || 0)); Nav.uyariBak(Math.max(0, hiz || 0)); Nav.yayin();
  },
  kaydet(o) {
    const k = Nav.kayit, e = k.son;
    if (o.hata > 50) return;
    k.son = o; if (o.hiz != null && o.hata <= 25) k.enHiz = Math.max(k.enHiz, o.hiz);
    if (!e || o.t <= e.t) return;
    const g = o.t - e.t;
    k.yol += g <= 5 && o.hiz != null && e.hiz != null ? (o.hiz + e.hiz) / 2 * g : mesafe(e.k, o.k);
    if (g <= 60 && o.hiz != null && o.hiz < 1) k.durus += g;
  },
  adimBul(s) { const a = Nav.r.adimlar; while (Nav.adim < a.length - 1 && a[Nav.adim].at <= s + 4) Nav.adim++; },
  kala() { const a = Nav.r.adimlar[Nav.adim]; return Math.max(0, (a ? a.at : Nav.r.boy) - Nav.gidilen); },
  /** Hıza göre konuşma uzaklıkları: 110 km/sa'te 600 m, 30 km/sa'te 130 m önceden hazırlatır. */
  anons(hiz) {
    const r = Nav.r, a = r.adimlar[Nav.adim], kala = Nav.kala(), v = Math.max(hiz, 8);
    if (!a || Nav.araniyor) return;
    const [erken, hazir, simdi] = r.kip === 'araba' ? [Math.min(2000, Math.max(700, v * 65)), Math.min(700, Math.max(130, v * 18)), Math.min(150, v * 3.5 + 12)] : r.kip === 'yaya' ? [0, 40, 12] : [0, 90, 25];
    const asama = kala <= simdi ? 3 : kala <= hazir ? 2 : kala <= erken ? 1 : 0;
    if (!asama || (Nav.soylenen[Nav.adim] || 0) >= asama) return;
    // Hız birden artınca aynı uzaklık ikinci kez okunmasın.
    if (asama === 2 && Nav.sonAnons && Nav.sonAnons[0] === a && kala > Nav.sonAnons[1] * .55) return;
    Nav.soylenen[Nav.adim] = asama;
    if (a.tur === 'varis' && asama === 3) return;
    if (asama === 1 && kala < hazir * 1.6) return;
    Nav.sonAnons = [a, kala];
    const sonra = r.adimlar[Nav.adim + 1], pesi = asama === 3 && sonra && sonra.at - a.at < 150 && sonra.tur !== 'varis';
    const s = a.tur === 'varis' ? 'hedefinize varacaksınız' : cumle(a);
    Ses.de((asama === 3 ? s : sozluUzaklik(kala) + ' sonra, ' + kucukBas(s)) + (pesi ? ', ardından ' + kucukBas(cumle(sonra)) : ''));
  },
  vardi() {
    Nav.bitti = true; Nav.gidilen = Nav.r.boy; Nav.cagriKapat();
    Ses.de((AYAR.hitap ? AYAR.hitap + ', vardınız.' : 'Vardınız.') + ' Hedefiniz burada.'); Nav.yayin();
    const no = Nav.no; setTimeout(() => { if (Nav.r && Nav.no === no) Nav.ekran({ bitis: true }); }, 3000);
  },
  ozet() {
    const k = Nav.kayit;
    return Nav.onizle || k.yol < 300 ? null : { ad: Nav.hedef.ad, bas: k.bas, son: Date.now(), yol: k.yol, durus: Math.min(k.durus, (Date.now() - k.bas) / 1000), enHiz: k.enHiz, plan: k.plan, vardi: Nav.bitti };
  },

  /* --- Yeni rota --- */
  async cikti() {
    Nav.disari = true;
    if (Nav.araniyor) return;
    Nav.araniyor = true; Nav.cagriKapat(); Ses.de('Yeni yol buluyorum'); Nav.yayin();
    const no = Nav.no; let ara = 2000;
    // Bağlantı yoksa pes etmez; sürücü rotaya kendisi dönerse aramayı bırakır.
    while (Nav.r && Nav.no === no) {
      try { const l = await Servis.rota(Nav.olcu.k, Nav.hedef.k, Nav.kip, { tek: true }); if (Nav.r && Nav.no === no) { Nav.araniyor = false; Nav.degistir(l[0]); } return; } catch (e) {}
      if (!Nav.r || Nav.no !== no) return;
      if (!Nav.disari) break;
      await bekle(ara); ara = Math.min(ara * 1.6, 15000);
    }
    if (Nav.no === no) { Nav.araniyor = false; Nav.yayin(); }
  },
  degistir(r) { Nav.cagriKapat(); Nav.rotaKur(r); if (Nav.onizle) Nav.sanal = { s: 0, v: Nav.sanal.v }; else if (Nav.olcu) Nav.olc(Nav.olcu); if (Nav.kamera === 'hepsi') Nav.hepsi(); Nav.yayin(); },

  /* --- Uyarılar ve çağrılar --- */
  async yolaBak() { const no = Nav.no, l = await Servis.uyarilar(Nav.r, Nav.gidilen); if (Nav.r && Nav.no === no) { Nav.bulunan = l; Nav.uyariKur(); } },
  /** Yalnızca yolumuzun üstündekiler: 35 metreden uzak olanlar başka yoldadır. */
  uyariKur() {
    Nav.uyarilar = Nav.bulunan.concat(Isaretler.liste()).map(u => { const o = oturt(Nav.r, u.k); return o.uzak < 35 ? Object.assign({}, u, { at: o.s }) : null; }).filter(Boolean).sort((a, b) => a.at - b.at);
    uyariIgneleri(Nav.uyarilar);
  },
  uyariBak(hiz) {
    if (Nav.cagri) { const u = Nav.cagri.uyari; if (u && u.at < Nav.gidilen) Nav.cagriKapat(); return; }
    if (Nav.araniyor || Nav.kip !== 'araba' || Nav.mesgul) return;
    const menzil = Math.min(1500, Math.max(300, hiz * 32)), u = Nav.uyarilar.find(x => x.at > Nav.gidilen + 20 && x.at - Nav.gidilen < menzil && !Nav.soylenmis[x.id]);
    if (!u) return;
    Nav.soylenmis[u.id] = true; Nav.cagriAc({ uyari: u, sure: DOLAS.includes(u.tur) ? 15 : 9 });
    Ses.de(sozluUzaklik(u.at - Nav.gidilen) + ' ileride ' + { kaza: 'kaza', polis: 'polis', radar: 'radar', calisma: 'yol çalışması', kapali: 'kapalı yol', trafik: 'yoğun trafik', tehlike: 'tehlike' }[u.tur] + ' var.');
  },
  isaretle(tur) { const u = Isaretler.ekle(tur, Nav.olcu ? Nav.olcu.k : nokta(Nav.r, Nav.gidilen)); Nav.soylenmis[u.id] = true; Nav.uyariKur(); Ses.de('Tamam, haritaya işaretledim.', true); },
  cagriAc(c) { clearTimeout(Nav.cagriSonu); Nav.cagri = c; Nav.cagriSonu = setTimeout(Nav.cagriKapat, c.sure * 1000); if (navigator.vibrate) navigator.vibrate(60); Nav.ekran({ cagri: c }); },
  cagriKapat() { clearTimeout(Nav.cagriSonu); if (!Nav.cagri) return; Nav.cagri = null; Nav.ekran({ cagri: null }); },
  /** Kapatılan öneri on dakika yinelenmez. */
  reddet() { if (Nav.cagri && Nav.cagri.oneri) Nav.sessizlik = Date.now() + 600000; Nav.cagriKapat(); },
  kabul() { const o = Nav.cagri && Nav.cagri.oneri; if (!o) return; Ses.de('Daha hızlı yola geçtik', true); Nav.degistir(o.r); },
  async dolas(u) {
    clearTimeout(Nav.cagriSonu);
    const no = Nav.no; let l = [];
    try { l = await Servis.rota(Nav.olcu ? Nav.olcu.k : nokta(Nav.r, Nav.gidilen), Nav.hedef.k, Nav.kip); } catch (e) {}
    if (!Nav.r || Nav.no !== no || Nav.bitti) return;
    const r = l.find(x => oturt(x, u.k).uzak > 60);
    if (r) { Ses.de('Başka yol buldum, oradan gidiyoruz.', true); Nav.degistir(r); } else { Nav.cagriKapat(); Ses.de('Daha iyi bir yol yok, bu yoldan devam.'); }
  },
  /** İki dakikada bir güncel süre; belirgin biçimde hızlı bir yol açılmışsa önerir. */
  async trafigeBak() {
    if (Nav.araniyor || Nav.bitti || !Nav.olcu) return;
    const r = Nav.r; let l;
    try { l = await ttRotalar(Nav.olcu.k, Nav.hedef.k, true); } catch (e) { return; }
    if (Nav.r !== r || Nav.araniyor || Nav.bitti || !l.length) return;
    const ortak = l.map(x => { let n = 0; for (let i = 0; i <= 40; i++) if (oturt(x, nokta(r, Nav.gidilen + (r.boy - Nav.gidilen) * i / 40)).uzak < 30) n++; return n / 41; });
    const ayni = ortak.indexOf(Math.max(...ortak));
    if (ortak[ayni] > .9) { Nav.tempo = l[ayni].sure / Math.max(1, r.boy - Nav.gidilen); Nav.yayin(); }
    const en = l.reduce((a, b) => b.sure < a.sure ? b : a), kalan = Nav.kalanSure(), kazanc = kalan - en.sure;
    if (ortak[l.indexOf(en)] < .85 && kazanc >= Math.max(180, kalan * .1) && !Nav.cagri && !Nav.mesgul && Nav.sessizlik < Date.now()) Nav.oner(en, kazanc);
  },
  oner(r, kazanc) { Ses.de('Daha hızlı bir yol açıldı. ' + sozluSure(kazanc) + ' kazandırıyor.', true); Nav.cagriAc({ oneri: { r, kazanc }, sure: 24 }); },

  /* --- Ekrana giden bilgi --- */
  kalanSure() { return Nav.bitti ? 0 : Nav.tempo * (Nav.r.boy - Nav.gidilen); },
  yayin() {
    const r = Nav.r, a = r.adimlar[Nav.adim] || { tur: 'varis', aci: 0 }, kala = Nav.kala(), sonra = kala < 600 && r.adimlar[Nav.adim + 1];
    const cadde = Nav.disari || Nav.araniyor || Nav.kamera !== 'izle' ? '' : Nav.adim ? r.adimlar[Nav.adim - 1].yol : r.ilkYol, e = Nav.cadde.getElement();
    if (e.textContent !== (cadde || '')) e.textContent = cadde || ''; e.hidden = !cadde;
    Nav.ekran({ adim: a, sonra: sonra && sonra.at - a.at < 260 && sonra.tur !== 'varis' ? sonra : null, kala, kalan: Math.max(0, r.boy - Nav.gidilen), sure: Nav.kalanSure(), hiz: Nav.hiz, araniyor: Nav.araniyor, bitti: Nav.bitti });
  },

  /* --- Kare: yalnızca araç ve kamera taşınır --- */
  ciz(ms) {
    if (!Nav.r) return;
    Nav.kare = requestAnimationFrame(Nav.ciz);
    const t = performance.now() / 1000, dt = Math.min(.1, Math.max(0, t - (Nav.son || t))), r = Nav.r, f = Nav.sabit;
    Nav.son = t;
    let k, hedefYon;
    if (f) {
      // GPS saniyede bir ölçer, ekran 60 kare çizer: aradaki boşluğu hız doldurur. Ölçüm gecikirse en çok 2 saniye ileri gidilir.
      const yas = Math.max(0, t - f.t), hata = f.s + f.v * Math.min(yas, 2) - Nav.s;
      if (Math.abs(hata) > 120) { Nav.s += hata; Nav.v = f.v; } else { Nav.v += (Math.max(0, (yas < 2 ? f.v : 0) + hata * 1.4) - Nav.v) * (1 - Math.exp(-dt / .28)); Nav.s = Math.min(r.boy, Nav.s + Nav.v * dt); }
    }
    if ((Nav.disari || Nav.araniyor) && Nav.olcu) {
      const h = Nav.olcu.k, o = mesafe(Nav.yer, h) > 150 ? 1 : 1 - Math.exp(-dt / .4);
      k = [Nav.yer[0] + (h[0] - Nav.yer[0]) * o, Nav.yer[1] + (h[1] - Nav.yer[1]) * o]; hedefYon = Nav.olcu.yon == null ? Nav.yon : Nav.olcu.yon;
    } else { k = nokta(r, Nav.s); const o = Math.max(18, Nav.v * 1.3); hedefYon = Nav.s + 2 < r.boy ? yon(nokta(r, Nav.s), nokta(r, Nav.s + o)) : Nav.yon; }
    Nav.yer = k; Nav.yon = (Nav.yon + aciFarki(Nav.yon, hedefYon) * (1 - Math.exp(-dt / .45)) + 360) % 360;
    Nav.arac.setLngLat(k).setRotation(Nav.yon); Nav.cadde.setLngLat(k);
    // Hızlanınca kamera açılır, dönüşe yaklaşınca kavşağı gösterecek kadar iner.
    const seyir = r.kip === 'araba' ? Math.min(1500, 480 + Nav.v * 30) : 420, kala = Nav.kala(), yakin = Math.max(0, Math.min(1, (kala - 60) / 260));
    Nav.yukseklik += ((kala < 320 ? Math.min(430, seyir) + (seyir - Math.min(430, seyir)) * yakin : seyir) - Nav.yukseklik) * (1 - Math.exp(-dt / 1.6));
    if (Nav.kamera === 'izle') {
      const h = harita.getContainer().clientHeight, alt = Nav.altBosluk || 130;
      let d = { center: k, zoom: Math.log2(1.5 * h * 78271.5 * Math.cos(k[1] * RAD) / Nav.yukseklik), bearing: Nav.yon, pitch: r.kip === 'araba' ? 56 : 30, padding: { top: Math.max(0, h * .62 - alt * .5), bottom: alt, left: 0, right: 0 } };
      if (Nav.ucus) {
        const u = Nav.ucus; u.t = u.t || t;
        const x = Math.min(1, (t - u.t) / 1.1), e = x * x * x * (x * (x * 6 - 15) + 10), ar = (a, b) => a + (b - a) * e;
        d = { center: [ar(u.center[0], d.center[0]), ar(u.center[1], d.center[1])], zoom: ar(u.zoom, d.zoom), pitch: ar(u.pitch, d.pitch), bearing: u.bearing + aciFarki(u.bearing, d.bearing) * e, padding: { top: ar(u.padding.top, d.padding.top), bottom: ar(u.padding.bottom, d.padding.bottom), left: 0, right: 0 } };
        if (x >= 1) Nav.ucus = null;
      }
      harita.jumpTo(d);
    }
    if (!Nav.disari && Math.abs(Nav.s - Nav.kirpilan) > 4) { Nav.kirpilan = Nav.s; rotaKirp(r, Nav.s); }
  },
  durus: () => ({ center: harita.getCenter().toArray(), zoom: harita.getZoom(), pitch: harita.getPitch(), bearing: harita.getBearing(), padding: harita.getPadding() }),
  ortala() { harita.stop(); Nav.ucus = Nav.durus(); Nav.kamera = 'izle'; Nav.yayin(); },
  hepsi() { Nav.kamera = 'hepsi'; sigdir(Array.from({ length: 61 }, (_, i) => nokta(Nav.r, Nav.gidilen + (Nav.r.boy - Nav.gidilen) * i / 60)), Nav.altBosluk); Nav.yayin(); },

  /** Yola çıkmadan izleme: gerçek sürüşle aynı yoldan geçer, yalnızca ölçümler hesaplanır. */
  sanalAdim() {
    const r = Nav.r, o = Nav.sanal; if (!r || Nav.bitti) return;
    const a = r.adimlar.find(x => x.at > o.s), ort = Math.max(r.kip === 'yaya' ? 1.4 : 4, r.boy / r.sure * 1.25), don = a && a.tur !== 'kal' && a.at - o.s < 60 ? Math.min(ort, 8) : ort;
    o.v += Math.max(-.8, Math.min(.5, don - o.v)); o.s = Math.min(r.boy, o.s + o.v * .2);
    Nav.olc({ k: nokta(r, o.s), t: performance.now() / 1000, hata: 5, hiz: o.v, yon: null });
  },
  bitir() {
    cancelAnimationFrame(Nav.kare); clearInterval(Nav.zaman1); clearInterval(Nav.zaman2); clearTimeout(Nav.cagriSonu);
    Nav.r = null; Nav.cagri = null; Konum.dinle = null; Nav.arac.remove(); Nav.cadde.remove(); uyariIgneleri([]);
    if (Nav.kilit) { Nav.kilit.release(); Nav.kilit = null; }
    H.rotalar = []; rotaCiz(); igne(null); Konum.nokta();
    harita.easeTo({ pitch: 0, bearing: 0, zoom: 15, center: Nav.yer, padding: bosluk(360), duration: 700 });
  }
};
window.Nav = Nav;
['dragstart', 'zoomstart', 'rotatestart', 'pitchstart'].forEach(o => harita.on(o, e => { if (Nav.r && e.originalEvent && Nav.kamera !== 'serbest') { Nav.kamera = 'serbest'; Nav.ucus = null; Nav.yayin(); } }));
document.addEventListener('visibilitychange', () => { if (!document.hidden && Nav.r) Nav.uyanik(); });
