/* Ekranlar: ana panel, arama, yer kartı, rota, sürüş, yol sonu, ayarlar */
const kutucuk = (ad, sinif) => '<span class="simge ' + (sinif || '') + '">' + sim(ad) + '</span>';
/** Dönüş oku: kavşağın gerçek açısıyla çizilir. */
function okCiz(d, b) {
  const dis = ic => '<svg class="ok" viewBox="0 0 64 64" width="' + b + '" height="' + b + '" aria-hidden="true">' + ic + '</svg>';
  const uc = (x, y, a) => { const n = (o, u) => (x + Math.sin((a + o) * RAD) * u).toFixed(1) + ' ' + (y - Math.cos((a + o) * RAD) * u).toFixed(1); return '<path class="f" d="M' + n(0, 15) + 'L' + n(105, 14) + 'L' + n(-105, 14) + 'Z"/>'; };
  if (d.tur === 'varis') return sim('bitis', b * .8);
  if (d.tur === 'feribot') return sim('vapur', b * .8);
  if (d.tur === 'geri') return dis('<path d="M43 60V25a11 11 0 0 0-22 0v14"/>' + uc(21, 41, 180));
  if (d.tur === 'kavsak') {
    // Sağdan girilir, ada sola alınarak dönülür; çizgi girişten çıkışa saatin tersine ilerler.
    const a = Math.max(-150, Math.min(120, d.aci)), n = (t, r) => [32 + Math.sin(t * RAD) * r, 32 - Math.cos(t * RAD) * r], g = n(165, 12), p = n(a, 12), q = n(a, 19);
    return dis('<g stroke-width="6"><circle cx="32" cy="32" r="12" opacity=".3"/><path d="M' + g[0] + ' 62V' + g[1] + 'A12 12 0 ' + (165 - a > 180 ? 1 : 0) + ' 0 ' + p.join(' ') + 'L' + q.join(' ') + '"/></g>' + uc(q[0], q[1], a) + (d.no ? '<text x="32" y="36.5">' + d.no + '</text>' : ''));
  }
  let a = d.aci; if (Math.abs(a) < 18 && d.tur === 'don') a = 0; else if (d.tur !== 'don') a = a < 0 ? Math.min(a, -32) : Math.max(a, 32);
  if (!a) return dis('<path d="M32 60V22"/>' + uc(32, 21, 0));
  const keskin = Math.abs(a) > 105, u = keskin ? 25 : 19, ox = 32 - Math.sin(a * RAD) * (keskin ? 24 : 11), oy = keskin ? 14 : 36, x = ox + Math.sin(a * RAD) * u, y = oy - Math.cos(a * RAD) * u;
  return dis('<path d="M' + ox + ' 60V' + oy + 'L' + x + ' ' + y + '"/>' + uc(x, y, a));
}

let bildirimSayaci;
function bildir(s) {
  const b = $('#bildirim'); b.textContent = s; b.hidden = false;
  clearTimeout(bildirimSayaci); bildirimSayaci = setTimeout(() => { b.hidden = true; }, 4500);
}
const hataMetni = e => !navigator.onLine ? 'İnternet bağlantısı yok.' : e && e.message === 'yol yok' ? 'Bu iki nokta arasında yol bulunamadı.' : 'Servis şu an yanıt vermedi.';

/* --- Panel --- */
let IS = {}, sira = 0, surukle = null, kaydi = false;
document.addEventListener('click', e => {
  if (kaydi) { kaydi = false; e.preventDefault(); return; }
  const b = e.target.closest('[data-is]'); if (b && !b.disabled && IS[b.dataset.is]) IS[b.dataset.is](+b.dataset.n || 0, b);
});
/** ilk: her zaman görünen kısım; devam: yukarı çekince açılan; alt: altta sabit düğmeler. Dönen sayı, geç gelen yanıtın eski ekrana yazılmasını önler. */
function panel(o) {
  const p = $('#panel');
  p.className = (o.tam ? 'tam ' : '') + (o.sinif || '');
  p.innerHTML = (o.tam ? '' : '<div id="tut" data-is="tut"></div>') + '<div id="ic"><div id="ilk">' + o.ilk + '</div>' + (o.devam ? '<div id="devam">' + o.devam + '</div>' : '') + '</div>' + (o.alt ? '<div id="alt">' + o.alt + '</div>' : '');
  p.dataset.acik = o.acik ? 1 : '';
  IS = Object.assign({ ayarlar: () => ayarlar(), konum: konumDugmesi, uc: ucBoyut, trafik: trafikDugmesi, tut: () => acKapa(!p.dataset.acik) }, o.isler);
  olc(); return ++sira;
}
const boylar = () => {
  const tut = $('#tut') ? 22 : 0, alt = $('#alt') ? $('#alt').offsetHeight : 0, pay = parseFloat(getComputedStyle($('#panel')).paddingBottom), cok = innerHeight * (genisMi() ? .94 : .86);
  const dar = Math.min(innerHeight * .68, tut + $('#ilk').offsetHeight + alt + pay), devam = $('#devam');
  return { dar, genis: Math.min(cok, Math.max(dar, tut + $('#ilk').offsetHeight + (devam ? devam.offsetHeight : 0) + alt + pay)) };
};
function olc() {
  const p = $('#panel');
  if (p.classList.contains('tam')) { p.style.height = ''; return yerlestir(innerHeight); }
  const b = boylar(), h = p.dataset.acik ? b.genis : b.dar;
  p.style.height = h + 'px'; yerlestir(h);
}
function yerlestir(h) { document.documentElement.style.setProperty('--alt', (genisMi() ? 0 : Math.min(h, innerHeight * .68) + 8) + 'px'); }
function acKapa(ac) { const p = $('#panel'); p.dataset.acik = ac ? 1 : ''; if (!ac) $('#ic').scrollTop = 0; olc(); }
addEventListener('resize', () => olc());
new ResizeObserver(() => { if (!surukle) olc(); }).observe($('#panel'));
/* Panel parmakla çekilir: kapalıyken her yerinden, açıkken başlığından. */
$('#panel').addEventListener('pointerdown', e => {
  const p = $('#panel'); kaydi = false;
  if (p.classList.contains('tam') || e.target.closest('input,.kaydir')) return;
  if (p.dataset.acik && !e.target.closest('#tut,.bas')) return;
  surukle = { y: e.clientY, h: p.offsetHeight, son: e.clientY, t: e.timeStamp, hiz: 0, id: e.pointerId, b: boylar() };
});
addEventListener('pointermove', e => {
  const d = surukle; if (!d || e.pointerId !== d.id) return;
  const f = d.y - e.clientY;
  if (!d.basladi) { if (Math.abs(f) < 8 || d.b.genis - d.b.dar < 4) return; d.basladi = true; $('#panel').classList.add('elde'); }
  d.hiz = (d.son - e.clientY) / Math.max(1, e.timeStamp - d.t); d.son = e.clientY; d.t = e.timeStamp;
  $('#panel').style.height = Math.max(d.b.dar - 20, Math.min(d.b.genis, d.h + f)) + 'px';
});
['pointerup', 'pointercancel'].forEach(o => addEventListener(o, e => {
  const d = surukle; if (!d || e.pointerId !== d.id) return;
  surukle = null; $('#panel').classList.remove('elde');
  if (!d.basladi) return;
  kaydi = o === 'pointerup'; setTimeout(() => { kaydi = false; }, 60);
  acKapa(Math.abs(d.hiz) > .4 ? d.hiz > 0 : $('#panel').offsetHeight > (d.b.dar + d.b.genis) / 2);
}));

const merkez = () => Konum.k || harita.getCenter().toArray();
const satir = (o) => '<button class="satir" data-is="' + o.is + '" data-n="' + (o.n || 0) + '">' + kutucuk(o.simge) + '<span class="orta"><b>' + (o.html || kac(o.ad)) + '</b><small>' + kac(o.alt) + '</small></span>' + (o.sag ? '<span class="sag">' + o.sag + '</span>' : '') + '</button>';
const uzaklik = k => Konum.k ? km(mesafe(Konum.k, k)) : '';
const yerSatiri = (y, n, is, simge) => satir({ is, n, simge, ad: y.ad, alt: y.adres, sag: uzaklik(y.k) });
const baslik = (ad, is) => '<div class="bolum"><h2>' + ad + '</h2>' + (is ? '<button data-is="' + is + '">Temizle</button>' : '') + '</div>';
const carpi = '<button class="yuvar kucuk" data-is="kapat" aria-label="Kapat">' + sim('kapat', 18) + '</button>';

/* --- Harita üstündeki düğmeler --- */
function ust(geri) {
  $('#ust').innerHTML = geri ? '<button class="yuvar" data-is="kapat" aria-label="Geri">' + sim('geri') + '</button>'
    : '<button class="hap" data-is="trafik"><i class="' + (TT && AYAR.trafik ? 'yesil' : '') + '"></i>' + (!TT ? 'Canlı trafiği aç' : AYAR.trafik ? 'Canlı trafik' : 'Trafik kapalı') + '</button>';
}
function yan() { $('#yan').innerHTML = '<button class="yuvar" data-is="uc" aria-label="Üç boyut"><b>' + (harita.getPitch() > 10 ? '2D' : '3D') + '</b></button><button class="yuvar" data-is="konum" aria-label="Konumum">' + sim('konum') + '</button>'; }
function trafikDugmesi() { if (!TT) return ayarlar('trafik'); AYAR.trafik = !AYAR.trafik; yaz('ayar', AYAR); stilKur(); ust(); }
function ucBoyut() { const d = harita.getPitch() > 10; harita.easeTo({ pitch: d ? 0 : 58, zoom: d ? harita.getZoom() : Math.max(harita.getZoom(), 15.8), duration: 700 }); $('#yan b').textContent = d ? '3D' : '2D'; }
function konumDugmesi() { if (Konum.canli) git(Konum.k); else { yaz('izin', 1); Konum.basla(true); } }

harita.on('pitchend', () => { const b = $('#yan [data-is=uc] b'); if (b) b.textContent = harita.getPitch() > 10 ? '2D' : '3D'; });

/* --- Ana panel --- */
const YER = Object.assign({ ev: null, is: null, son: [], favori: [], araba: null }, oku('yer', {}));
const YOL = oku('yol', []);
const yerYaz = () => yaz('yer', YER);
let sureler = {};
const telefon = /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const buAy = () => { const b = new Date(); b.setDate(1); b.setHours(0, 0, 0, 0); return YOL.filter(y => y.bas >= +b); };
const gecen = y => (y.son - y.bas) / 1000;
function yolSatiri(y, n) { return satir({ is: 'yol', n, simge: 'hepsi', ad: y.ad, alt: new Date(y.bas).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }) + ' ' + saat(y.bas) + ' · ' + dk(gecen(y)), sag: km(y.yol) }); }
function ana() {
  H.toplu = null; H.rotalar = []; temizle('balonlar'); igne(null); rotaCiz(); ust(); yan(); $('#nisan').hidden = true;
  const kisa = (k, ad, simge) => satir({ is: k, simge, ad, alt: YER[k] ? (YER[k].adres ? YER[k].ad + ', ' + YER[k].adres : YER[k].ad) : 'Eklemek için dokun', sag: YER[k] ? '<span id="sure-' + k + '">' + (Konum.k ? '<i class="iskelet"></i>' : '') + '</span>' : sim('ekle', 18) });
  const ay = buAy(), izin = Konum.canli || (Konum.k && !Konum.kapali);
  const no = panel({
    ilk: '<div class="bas"><h1>' + (AYAR.hitap ? 'Nereye, ' + kac(AYAR.hitap) + '?' : 'Nereye gidiyorsun?') + '</h1><button class="duz" data-is="ayarlar" aria-label="Ayarlar">' + sim('ayar') + '</button></div><button class="ara" data-is="ara">' + sim('ara') + 'Yer ya da adres ara</button>' +
      (izin ? kisa('ev', 'Ev', 'ev') + kisa('is', 'İş', 'is') + satir({ is: 'araba', simge: 'park', ad: 'Arabam', alt: YER.araba ? YER.araba.ad : 'Park yerini kaydetmek için dokun', sag: YER.araba ? uzaklik(YER.araba.k) : '' })
        : '<div class="kart izin"><span class="orta"><b>' + (Konum.kapali ? 'Konum kapalı' : 'Nerede olduğunu gör') + '</b><small>Yalnızca harita ve yol tarifi için kullanılır.</small></span><button class="dugme" data-is="izin">' + (Konum.kapali ? 'Yeniden dene' : 'Devam') + '</button></div>') +
      (telefon && !navigator.standalone && !oku('kurulum', 0) ? '<div class="kart kur">' + sim('paylas') + '<span class="orta"><b>Walt’ı telefonuna ekle</b><small>Safari’de Paylaş’a dokun, Ana Ekrana Ekle’yi seç.</small></span><button class="duz" data-is="kurma" aria-label="Kapat">' + sim('kapat', 16) + '</button></div>' : ''),
    devam: baslik('Yakında') + '<div class="izgara">' + KATEGORI.map((k, n) => '<button data-is="kategori" data-n="' + n + '">' + kutucuk(k.simge, 'buyuk') + k.ad + '</button>').join('') + '</div>' +
      (YER.favori.length ? baslik('Favoriler') + YER.favori.map((y, n) => yerSatiri(y, n, 'favori', 'yildiz')).join('') : '') + (YER.son.length ? baslik('Son yerler', 'sonSil') + YER.son.slice(0, 8).map((y, n) => yerSatiri(y, n, 'son', 'saat')).join('') : '') +
      (YOL.length ? baslik('Yolculuklar', 'yolSil') + (ay.length ? '<div class="kart toplam"><span>Bu ay</span><b>' + km(ay.reduce((t, y) => t + y.yol, 0)) + ' · ' + dk(ay.reduce((t, y) => t + gecen(y), 0)) + '</b></div>' : '') + YOL.slice(0, 4).map(yolSatiri).join('') : ''),
    isler: {
      ara: () => ara(), ev: () => kisayol('ev'), is: () => kisayol('is'), kategori, favori: n => yer(YER.favori[n]), son: n => yer(YER.son[n]), yol: n => ozetEkrani(YOL[n]),
      araba: () => { if (YER.araba) rota(YER.araba, 'yaya'); else parkEt(); }, izin: () => { yaz('izin', 1); Konum.basla(true); }, kurma: () => { yaz('kurulum', 1); ana(); },
      sonSil: () => { YER.son = []; yerYaz(); ana(); }, yolSil: () => { YOL.length = 0; yaz('yol', YOL); ana(); }
    }
  });
  kisaSureler(no);
}
const kisayol = k => YER[k] ? rota(YER[k]) : ara(k);
async function parkEt() {
  if (!Konum.canli) return bildir('Önce konumunu aç.');
  const y = await Servis.burasi(Konum.k); YER.araba = y; yerYaz(); bildir('Arabanın yeri kaydedildi.'); if ($('.ara')) ana();
}
async function kisaSureler(no) {
  if (!Konum.k) return;
  for (const k of ['ev', 'is']) {
    if (!YER[k] || !$('#sure-' + k)) continue;
    if (mesafe(Konum.k, YER[k].k) < 150) { $('#sure-' + k).innerHTML = '<small>Buradasın</small>'; continue; }
    const eski = sureler[k];
    try {
      const s = eski && Date.now() - eski.an < 120000 ? eski : (sureler[k] = Object.assign(await Servis.sure(Konum.k, YER[k].k), { an: Date.now() }));
      if (no !== sira) return;
      $('#sure-' + k).innerHTML = (s.gecikme == null ? '' : '<i class="nokta3 ' + duzey(s) + '"></i>') + dk(s.sure);
    } catch (e) { if (no === sira) $('#sure-' + k).innerHTML = ''; }
  }
}
const duzey = r => r.gecikme < 60 || r.gecikme < r.sure * .1 ? 'yesil' : r.gecikme < r.sure * .3 ? 'turuncu' : 'kirmizi';
document.addEventListener('konum', () => { sureler = {}; if ($('.ara') && !$('#panel').dataset.acik) ana(); });

/* --- Arama: amac = yer | ev | is | bas (başlangıç) --- */
function ara(amac = 'yer') {
  let liste = [], bekleyen, istek = 0;
  const secildi = y => {
    if (amac === 'ev' || amac === 'is') { YER[amac] = y; yerYaz(); sureler = {}; ana(); return bildir((amac === 'ev' ? 'Ev' : 'İş') + ' kaydedildi.'); }
    if (amac === 'bas') return rota(P.y, P.kip, y);
    yer(y);
  };
  const geri = () => amac === 'bas' ? rota(P.y, P.kip, P.bas) : ana(), bilinen = YER.favori.concat(YER.son).slice(0, 10);
  const acilis = () => { liste = bilinen; return (amac === 'bas' ? satir({ is: 'benden', simge: 'konum', ad: 'Konumum', alt: 'Bulunduğun yer' }) : '') + satir({ is: 'haritadan', simge: 'igne', ad: 'Haritadan seç', alt: 'Haritayı kaydırıp noktayı göster' }) + (amac === 'yer' ? '<div class="izgara ustten">' + KATEGORI.map((k, n) => '<button data-is="kategori" data-n="' + n + '">' + kutucuk(k.simge, 'buyuk') + k.ad + '</button>').join('') + '</div>' : '') + (bilinen.length ? baslik('Son yerler') + bilinen.map((y, n) => yerSatiri(y, n, 'sec', YER.favori.includes(y) ? 'yildiz' : 'saat')).join('') : ''); };
  $('#ust').innerHTML = '';
  panel({
    tam: true, ilk: '<div class="arabas"><label>' + sim('ara') + '<input id="q" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" placeholder="' + { yer: 'Yer ya da adres ara', ev: 'Ev adresin', is: 'İş adresin', bas: 'Nereden çıkıyorsun?' }[amac] + '"></label><button data-is="kapat">Vazgeç</button></div><div id="sonuc">' + acilis() + '</div>',
    isler: { kapat: geri, sec: n => secildi(liste[n]), kategori, benden: () => rota(P.y, P.kip, null), haritadan: () => haritadanSec(amac, secildi) }
  });
  const q = $('#q'); q.focus();
  q.addEventListener('keydown', e => { if (e.key === 'Enter') q.blur(); });
  q.addEventListener('input', () => {
    clearTimeout(bekleyen);
    const s = q.value.trim(), bu = ++istek;
    if (s.length < 2) { $('#sonuc').innerHTML = acilis(); return; }
    bekleyen = setTimeout(async () => {
      let h;
      try { liste = await Servis.ara(s, merkez()); if (bu !== istek || !$('#sonuc')) return; h = liste.length ? '' : '<p class="bos"><b>Sonuç yok</b><br>Yazımı kontrol et ya da ilçe ekle.</p>'; } catch (e) { if (bu !== istek || !$('#sonuc')) return; liste = []; h = '<p class="bos"><b>Arama yapılamadı</b><br>' + hataMetni(e) + '</p>'; }
      $('#sonuc').innerHTML = h || liste.map((y, n) => satir({ is: 'sec', n, simge: 'igne', html: vurgula(y.ad, s), alt: y.adres, sag: uzaklik(y.k) })).join('');
    }, 260);
  });
}
/** Yazılan kelimeler koyu, kalanı ince */
function vurgula(ad, s) {
  const d = t => t.toLocaleLowerCase('tr-TR'), k = d(s).split(/\s+/).filter(Boolean);
  return ad.split(/(\s+)/).map(p => { const u = k.filter(x => d(p).startsWith(x)).map(x => x.length).sort((a, b) => b - a)[0]; return u ? kac(p.slice(0, u)) + '<span>' + kac(p.slice(u)) + '</span>' : '<span>' + kac(p) + '</span>'; }).join('');
}
/** Haritayı kaydırıp ortadaki iğneyle nokta seçme */
function haritadanSec(amac, secildi) {
  let y = null, bekleyen;
  const bitir = is => () => { harita.off('moveend', bak); harita.off('movestart', basla); $('#nisan').hidden = true; is(); };
  const isler = { kapat: bitir(ana), tamam: () => { if (y) bitir(() => amac === 'yer' ? rota(y) : secildi(y))(); } };
  const basla = () => { $('#nisan').classList.add('kalk'); };
  const kur = () => { panel({ ilk: '<div class="bas"><div><h1 class="orta2">' + (y ? kac(y.ad) : 'Yer aranıyor…') + '</h1><p>' + (y ? kac(y.adres) : 'Haritayı kaydır') + '</p></div></div>', alt: '<button class="dugme ana" data-is="tamam" ' + (y ? '' : 'disabled') + '>' + { yer: 'Buraya git', ev: 'Evim burası', is: 'İşim burası', bas: 'Buradan çık' }[amac] + '</button>', isler }); };
  const bak = () => {
    $('#nisan').classList.remove('kalk'); clearTimeout(bekleyen);
    bekleyen = setTimeout(async () => { const k = harita.getCenter().toArray(), no = sira, b = await Servis.burasi(k); if (no === sira) { y = b; kur(); } }, 350);
  };
  ust(true); yan(); kur(); $('#nisan').hidden = false;
  const p = bosluk(200); harita.setPadding(p); $('#nisan').style.cssText = 'left:' + (p.left + (innerWidth - p.left) / 2) + 'px;top:' + (p.top + (innerHeight - p.top - p.bottom) / 2) + 'px';
  harita.on('moveend', bak); harita.on('movestart', basla); bak();
}
async function kategori(n) {
  const k = KATEGORI[n], m = $('.ara') || $('#q') ? merkez() : harita.getCenter().toArray(), bas = '<div class="bas">' + kutucuk(k.simge) + '<h1 class="orta2">' + k.ad + '</h1>' + carpi + '</div>';
  ust(); yan();
  const no = panel({ ilk: bas + '<div class="iskeletler"><i></i><i></i></div>', isler: { kapat: ana } });
  try {
    const l = (await Servis.yakinda(k, m)).sort((a, b) => mesafe(m, a.k) - mesafe(m, b.k));
    if (no !== sira) return;
    const s = l.map((y, i) => yerSatiri(y, i, 'sec', k.simge));
    panel({ ilk: bas + (l.length ? s.slice(0, 3).join('') : '<p class="bos"><b>Yakında bulunamadı</b><br>Haritayı kaydırıp yeniden dene.</p>'), devam: s.slice(3).join(''), isler: { kapat: ana, sec: i => yer(l[i]), tekrar: () => kategori(n) } });
    if (l.length) { sonucIgneleri(l, k.simge, yer); sigdir(l.slice(0, 8).map(y => y.k).concat([m])); }
  } catch (e) { if (no === sira) { ana(); bildir(hataMetni(e)); } }
}

/* --- Yer kartı --- */
async function yer(y) {
  H.toplu = null; H.rotalar = []; temizle('balonlar'); rotaCiz(); ust(); yan();
  const sakli = () => YER.favori.findIndex(f => mesafe(f.k, y.k) < 20 && f.ad === y.ad), kayit = () => sim(sakli() < 0 ? 'yildizbos' : 'yildiz') + (sakli() < 0 ? 'Kaydet' : 'Kaydedildi');
  const no = panel({
    ilk: '<div class="bas">' + kutucuk('igne') + '<div><h1 class="orta2">' + kac(y.ad) + '</h1><p>' + kac(y.adres) + '</p></div>' + carpi + '</div>' + (Konum.k ? '<div class="sureli"><span id="y-sure"><i class="iskelet"></i></span><small>' + uzaklik(y.k) + '</small></div>' : ''),
    alt: '<button class="dugme ana" data-is="git">' + sim('ileri') + 'Yol tarifi</button><div class="ikili"><button class="dugme dik" data-is="sakla">' + kayit() + '</button><button class="dugme dik" data-is="paylas">' + sim('paylas') + 'Paylaş</button></div>',
    isler: {
      kapat: ana, git: () => rota(y), sakla: (n, b) => { const i = sakli(); if (i < 0) YER.favori.unshift(y); else YER.favori.splice(i, 1); yerYaz(); b.innerHTML = kayit(); },
      paylas: async () => { const url = 'https://www.openstreetmap.org/?mlat=' + y.k[1].toFixed(5) + '&mlon=' + y.k[0].toFixed(5) + '#map=17/' + y.k[1].toFixed(5) + '/' + y.k[0].toFixed(5); try { if (navigator.share) await navigator.share({ title: y.ad, url }); else { await navigator.clipboard.writeText(url); bildir('Bağlantı kopyalandı.'); } } catch (e) {} }
    }
  });
  igne(y, 'igne'); git(y.k, Math.max(harita.getZoom(), 15.5));
  if (Konum.k) try { const s = await Servis.sure(Konum.k, y.k); if (no === sira) $('#y-sure').innerHTML = dk(s.sure).replace(/(\d+) (\S+)/g, '$1<em>$2</em>'); } catch (e) { if (no === sira) $('#y-sure').innerHTML = ''; }
}

/* --- Rota --- */
const KIPLER = [['araba', 'Araba', 'araba'], ['toplu', 'Toplu taşıma', 'tren'], ['yaya', 'Yürüyüş', 'yaya'], ['bisiklet', 'Bisiklet', 'bisiklet']];
const P = { y: null, bas: null, kip: 'araba', sonuc: {}, no: 0 };
const kisaSure = s => s < 3570 ? dk(s) : Math.round(s / 3600) + ' sa';
async function rota(y, kip = 'araba', bas = null) {
  if (!Konum.k && !bas) { P.y = y; P.kip = kip; ara('bas'); return bildir('Nereden çıktığını seç ya da konumunu aç.'); }
  if (P.y !== y || P.bas !== bas || Date.now() - P.an > 120000 || (!bas && mesafe(P.nereden || [0, 0], Konum.k) > 60)) Object.assign(P, { y, bas, sonuc: {}, an: Date.now(), nereden: bas ? bas.k : Konum.k, no: P.no + 1 });
  P.kip = kip;
  if (y !== YER.araba) { YER.son = [y].concat(YER.son.filter(x => mesafe(x.k, y.k) > 30)).slice(0, 12); yerYaz(); }
  ust(true); yan(); igne(y); H.toplu = null; H.rotalar = []; temizle('balonlar'); rotaCiz();
  const is = P.no, no = rotaPaneli('<div class="iskeletler"><i></i><i></i></div>');
  sigdir([P.nereden, y.k], 420);
  try {
    if (!P.sonuc[kip]) { const v = kip === 'toplu' ? await Servis.toplu(P.nereden, y.k) : await Servis.rota(P.nereden, y.k, kip); if (is !== P.no) return; P.sonuc[kip] = v; }
    if (no !== sira) return;
    if (kip === 'toplu') topluGoster(P.sonuc.toplu); else rotaGoster(P.sonuc[kip]);
  } catch (e) { if (no === sira) { if (kip === 'toplu') topluGoster([], e); else rotaPaneli('<p class="bos"><b>Rota yok</b><br>' + hataMetni(e) + '</p><button class="dugme" data-is="yeniden">Yeniden dene</button>'); } }
  // Öbür kiplerin süreleri arkadan gelir.
  for (const k of ['araba', 'yaya', 'bisiklet']) {
    if (is !== P.no || Nav.r || P.sonuc[k] || (k !== 'araba' && mesafe(P.nereden, y.k) > (k === 'yaya' ? 25000 : 60000))) continue;
    try { const v = await Servis.rota(P.nereden, y.k, k); if (is === P.no) { P.sonuc[k] = v; const e = $('#kip-' + k); if (e) e.textContent = kisaSure(v[0].sure); } } catch (e) {}
  }
}
function rotaPaneli(icerik, o = {}) {
  return panel({
    ilk: '<div class="bas"><div><h1 class="orta2">' + kac(P.y.ad) + '</h1><button class="nereden" data-is="nereden">Başlangıç: ' + kac(P.bas ? P.bas.ad : 'Konumum') + sim('asagi', 13) + '</button></div></div><div class="kipler">' +
      KIPLER.map((k, n) => '<button data-is="kip" data-n="' + n + '" class="' + (k[0] === P.kip ? 'sec' : '') + '" aria-label="' + k[1] + '" aria-pressed="' + (k[0] === P.kip) + '">' + sim(k[2], 20) + '<span id="kip-' + k[0] + '">' + (k[0] !== 'toplu' && P.sonuc[k[0]] ? kisaSure(P.sonuc[k[0]][0].sure) : '') + '</span></button>').join('') + '</div><div id="secenek">' + icerik + '</div>',
    devam: o.devam, alt: o.alt, isler: Object.assign({ kapat: ana, nereden: () => ara('bas'), kip: n => rota(P.y, KIPLER[n][0], P.bas), yeniden: () => rota(P.y, P.kip, P.bas) }, o.isler)
  });
}
function rotaGoster(l) {
  H.rotalar = l; H.secili = 0;
  const cok = l.length > 1;
  const sec = n => { H.secili = n; rotaCiz(); balonlar(sec); document.querySelectorAll('.rota').forEach((b, i) => { b.classList.toggle('sec', i === n); b.setAttribute('aria-pressed', i === n); }); };
  const no = rotaPaneli(l.map((r, n) => '<button class="rota" data-is="sec" data-n="' + n + '"><span class="orta"><b>' + dk(r.sure) + '</b><small>' + (r.gecikme == null ? '' : '<i class="nokta3 ' + duzey(r) + '"></i>') + kac([r.gecikme == null ? '' : duzey(r) === 'yesil' ? 'Yol açık' : '+' + Math.round(r.gecikme / 60) + ' dk trafik', r.ucretli ? 'ücretli' : '', n === 0 && cok ? 'En hızlı' : r.ad].filter(Boolean).join(', ')) + '</small></span><span class="sag"><b>' + saat(Date.now() + r.sure * 1000) + '</b><small>' + km(r.uzunluk) + '</small></span></button>').join(''), {
    devam: TT && P.kip === 'araba' ? '<div id="cikis"></div>' : '',
    alt: P.bas ? '<button class="dugme ana" data-is="izle">' + sim('oynat') + 'Yolu izle</button>' : '<div class="yola"><div class="kaydir" id="kaydir" role="button" tabindex="0" aria-label="Yola çık"><span>Yola çıkmak için kaydır</span><i>' + sim('ileri', 24) + '</i></div><button class="dugme kare" data-is="izle" aria-label="Yolu izle">' + sim('oynat') + '</button></div>',
    isler: { sec, izle: () => surus(l[H.secili], P.y, true) }
  });
  if ($('#kaydir')) kaydirDugmesi($('#kaydir'), () => { if (!Konum.canli) { yaz('izin', 1); Konum.basla(false); return bildir('Canlı konum bekleniyor. İzin verip yeniden kaydır.'); } surus(l[H.secili], P.y, false); });
  sec(0); sigdir([].concat(...l.map(r => r.cizgi)));
  if (TT && P.kip === 'araba') cikisSaati(no);
}
function kaydirDugmesi(e, tamam) {
  const top = e.querySelector('i'); let bas = null, x = 0;
  const son = () => e.clientWidth - top.offsetWidth - 8, koy = (v, yumusak) => { x = v; top.style.transition = yumusak ? 'transform .25s' : 'none'; top.style.transform = 'translateX(' + v + 'px)'; e.querySelector('span').style.opacity = 1 - v / son(); };
  e.addEventListener('pointerdown', p => { p.stopPropagation(); bas = p.clientX; e.setPointerCapture(p.pointerId); });
  e.addEventListener('pointermove', p => { if (bas != null) koy(Math.max(0, Math.min(son(), p.clientX - bas))); });
  e.addEventListener('pointerup', () => { if (bas == null) return; bas = null; if (x > son() * .7) { koy(son(), true); tamam(); setTimeout(() => koy(0, true), 900); } else koy(0, true); });
  e.addEventListener('pointercancel', () => { bas = null; koy(0, true); });
  e.addEventListener('keydown', k => { if (k.key === 'Enter' || k.key === ' ') tamam(); });
}
/** Önümüzdeki dört saatte çıkış saatine göre süre */
async function cikisSaati(no) {
  const l = [], simdi = Math.ceil((Date.now() + 60000) / 1800000) * 1800000, a = P.nereden, b = P.y.k, su = H.rotalar[0].sure;
  try { for (let i = 0; i < 8; i++) { const t = new Date(simdi + i * 1800000); l.push({ t, s: (await Servis.sure(a, b, t)).sure }); if (no !== sira) return; await bekle(230); } } catch (e) { return; }
  if (no !== sira) return;
  const s = l.map(x => x.s), en = Math.min(...s), cok = Math.max(...s), iyi = s.indexOf(en);
  $('#cikis').innerHTML = '<h2>Ne zaman çıkmalı?</h2><p>' + (su - en >= 180 ? saat(l[iyi].t) + ' gibi çıkarsan ' + dk(su - en) + ' kazanırsın.' : 'Şimdi çıkmak iyi, beklemek pek kazandırmaz.') + '</p><div class="saatler">' + l.map((x, i) => '<div class="' + (i === iyi ? 'iyi' : '') + '">' + Math.round(x.s / 60) + '<i style="height:' + Math.round(68 * x.s / cok) + 'px"></i>' + saat(x.t) + '</div>').join('') + '</div>';
  olc();
}
const ARACADI = { otobus: 'Otobüs', tramvay: 'Tramvay', metro: 'Metro', tren: 'Tren', vapur: 'Vapur', yaya: 'Yürü' };
function topluGoster(l, hata) {
  const google = '<a class="dugme" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&travelmode=transit&origin=' + P.nereden[1] + ',' + P.nereden[0] + '&destination=' + P.y.k[1] + ',' + P.y.k[0] + '">Google Haritalar’da bak</a>';
  if (!l.length) { rotaPaneli('<p class="bos"><b>Sefer saati yok</b><br>' + (hata && !navigator.onLine ? hataMetni(hata) : 'Açık sefer verisinde bu yolculuk için sonuç çıkmadı.') + '</p>' + google); return; }
  const cip = p => p.tur === 'yaya' ? '<span class="yuru">' + sim('yaya', 16) + Math.max(1, Math.round((p.son - p.bas) / 60000)) + '</span>' : '<span class="hat" style="background:' + p.renk + ';color:' + (acikRenk(p.renk) ? '#111' : '#fff') + '">' + sim(p.tur, 15) + kac(p.hat) + '</span>';
  const ayrinti = p => '<ol class="duraklar">' + p.parca.map(x => '<li>' + cip(x) + '<span class="orta"><b>' + (x.tur === 'yaya' ? 'Yürü, ' + dk((x.son - x.bas) / 1000) : ARACADI[x.tur] + (x.yon ? ', ' + kac(x.yon) + ' yönü' : '')) + '</b><small>' + (x.tur === 'yaya' ? '' : kac(x.nereden) + ' → ' + kac(x.nereye) + ', ' + x.durak + ' durak') + '</small></span><small>' + saat(x.bas) + '</small></li>').join('') + '</ol>';
  const sec = n => { H.toplu = l[n]; rotaCiz(); document.querySelectorAll('.rota').forEach((b, i) => b.classList.toggle('sec', i === n)); $('#devam').innerHTML = ayrinti(l[n]) + google; olc(); };
  rotaPaneli(l.map((p, n) => '<button class="rota" data-is="sec" data-n="' + n + '"><span class="orta"><b>' + dk((p.son - p.bas) / 1000) + '</b><span class="hatlar">' + p.parca.map(cip).join('') + '</span></span><span class="sag"><b>' + saat(p.bas) + '</b><small>' + saat(p.son) + ' varış</small></span></button>').join(''), { devam: ' ', isler: { sec } });
  sec(0); sigdir([].concat(...l[0].parca.map(p => p.cizgi)));
}
const acikRenk = h => { const n = parseInt(h.slice(1), 16); return (n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11 > 165; };
harita.on('click', e => {
  if (Nav.r || !IS.sec || !harita.getLayer('diger') || H.rotalar.length < 2) return;
  const f = harita.queryRenderedFeatures([[e.point.x - 12, e.point.y - 12], [e.point.x + 12, e.point.y + 12]], { layers: ['diger'] })[0];
  if (f) IS.sec(f.properties.n);
});

/* --- Sürüş ekranı --- */
function surus(r, y, onizle) {
  P.no++; temizle('balonlar'); document.body.classList.add('surus');
  const d = {}, yazi = (s, v) => { const e = $(s); if (e && e.textContent !== v) e.textContent = v; };
  $('#ust').innerHTML = '<div class="tabela"><div id="t-ana"><span id="t-ok"></span><div><b id="t-uzak"></b><span id="t-yol"></span><small id="t-yon"></small></div></div><div id="t-sonra" hidden>Sonra<span></span></div></div><div id="hiz" hidden><b></b>km/sa</div>';
  const yanKur = () => { $('#yan').innerHTML = (r.kip === 'araba' ? '<button class="yuvar" data-is="bildir" aria-label="Yolda ne var?">' + sim('bildir') + '</button>' : '') + '<button class="yuvar" data-is="ortala" aria-label="Ortala">' + sim('ortala') + '</button>'; };
  const cik = () => { const o = Nav.ozet(); document.body.classList.remove('surus'); Nav.bitir(); if (o) { YOL.unshift(o); YOL.length = Math.min(YOL.length, 200); yaz('yol', YOL); if (o.vardi && r.kip === 'araba') { YER.araba = { ad: y.ad, adres: y.adres, k: Nav.olcu.k }; yerYaz(); } ust(); yan(); ozetEkrani(o); } else if (onizle) rota(y, r.kip, P.bas); else ana(); };
  const bar = () => '<div class="bar"><button class="duz" data-is="secenek" aria-label="Yolculuk ayarları">' + sim('ayar', 24) + '</button><div><p><b id="b-sure"></b><i>' + sim(r.kip, 17) + '</i><b id="b-km"></b></p><small id="b-varis"></small></div><button class="duz" data-is="adimlar" aria-label="Adımlar">' + sim('liste', 24) + '</button></div>';
  const isler = {
    secenek: () => sayfa === 'secenek' ? kapali() : secenekler(), adimlar: () => sayfa === 'adimlar' ? kapali() : adimlar(), bildir: () => sayfa === 'bildir' ? kapali() : bildirim(), ortala: () => { Nav.kamera === 'izle' ? Nav.hepsi() : Nav.ortala(); }, tut: () => kapali(),
    ses: () => { AYAR.ses = !AYAR.ses; yaz('ayar', AYAR); if (!AYAR.ses) Ses.sus(); secenekler(); }, hepsi: () => { kapali(); Nav.hepsi(); }, bitir: cik, tur: n => { Nav.isaretle(Object.keys(UYARI)[n]); kapali(); },
    kapat: () => Nav.reddet(), kabul: () => Nav.kabul(), yok: () => { const u = Nav.cagri.uyari; Isaretler.sil(u.id); Nav.uyariKur(); Nav.cagriKapat(); }, dolas: (n, b) => { b.textContent = 'Aranıyor…'; b.disabled = true; Nav.dolas(Nav.cagri.uyari); }
  };
  let sayfa = '';
  const ac = (ad, devam) => { sayfa = ad; Nav.mesgul = !!ad; if (ad && ad !== 'cagri') Nav.cagriKapat(); panel({ ilk: ad === 'cagri' ? devam : bar() + (devam || ''), isler, sinif: 'kisa' }); if (!ad) Nav.altBosluk = boylar().dar + 8; doldur(); };
  const kapali = () => ac('');
  const secenekler = () => ac('secenek', '<div class="liste"><button data-is="ses">' + sim(AYAR.ses ? 'sesli' : 'sessiz') + '<b>' + (AYAR.ses ? 'Sesli tarif açık' : 'Sesli tarif kapalı') + '</b></button><button data-is="hepsi">' + sim('hepsi') + '<b>Yolun tamamını göster</b></button></div><button class="dugme bitir" data-is="bitir">' + (onizle ? 'İzlemeyi bitir' : 'Yolculuğu bitir') + '</button>');
  const adimlar = () => ac('adimlar', '<div class="adimlar">' + Nav.r.adimlar.slice(Nav.adim).map(a => { const t = tabela(a); return '<div>' + okCiz(a, 30) + '<span class="orta"><b>' + kac(t[0]) + '</b><small>' + kac(a.yol ? [hareket(a), t[1]].filter(Boolean).join(', ') : t[1]) + '</small></span><small>' + km(a.at - Nav.gidilen) + '</small></div>'; }).join('') + '</div>');
  const bildirim = () => ac('bildir', '<h2>Yolda ne var?</h2><p>Dokun, yerini haritaya işaretle</p><div class="turler">' + Object.keys(UYARI).slice(0, 6).map((t, n) => '<button data-is="tur" data-n="' + n + '"><i class="' + UYARI[t][1] + '">' + sim(t, 30) + '</i>' + UYARI[t][0] + '</button>').join('') + '</div>');
  const bosalan = (ad, is, s) => '<button class="dugme ana bosalan" data-is="' + is + '" style="--sure:' + s + 's"><span>' + ad + '</span></button>';
  const cagriKarti = c => {
    if (c.oneri) { const n = c.oneri.r; return '<div class="cagri"><div class="ust"><span class="cip dolu">' + sim('araba', 18) + 'Daha hızlı yol</span><span class="cip">Yeni açıldı</span>' + carpi + '</div><strong>' + dk(c.oneri.kazanc) + ' kazan</strong><p>' + km(n.uzunluk) + (n.ucretli ? ', ücretli' : '') + '</p><hr><div class="ikiyol"><div><b>Şimdiki yol, ' + dk(Nav.kalanSure()) + '</b><small>' + kac(Nav.r.ad) + '</small></div><div><b>Yeni yol, ' + dk(n.sure) + '</b><small>' + kac(n.ad) + ', ' + saat(Date.now() + n.sure * 1000) + ' varış</small></div></div>' + bosalan('Bu yola geç', 'kabul', c.sure) + '</div>'; }
    const u = c.uyari, t = UYARI[u.tur], dolan = DOLAS.includes(u.tur), ek = [u.benim ? 'Bunu sen işaretledin' : u.ayrinti, u.gecikme >= 60 ? dk(u.gecikme) + ' gecikme' : ''].filter(x => x && x !== t[0]).join(', ') || (u.tur === 'radar' ? 'Hızını kontrol et' : 'Yolunun üstünde');
    return '<div class="cagri ' + t[1] + '"><div class="ust"><i class="' + t[1] + '">' + sim(u.tur, 28) + '</i><span class="orta"><b>' + t[0] + ', <span id="c-uzak"></span></b><small>' + kac(ek) + '</small></span>' + carpi + '</div><div class="ikili">' + (u.benim ? '<button class="dugme" data-is="yok">Artık yok</button>' : dolan ? '<button class="dugme" data-is="kapat">Devam et</button>' : '') + (dolan ? bosalan('Başka yol bul', 'dolas', c.sure) : bosalan('Tamam', 'kapat', c.sure)) + '</div></div>';
  };
  let sonOk = '', sonSonra = '';
  const doldur = () => {
    if (!d.adim) return;
    const u = kmIki(d.kala), t = tabela(d.adim), ok = JSON.stringify([d.adim.tur, d.adim.aci, d.adim.no]), s = d.sonra ? JSON.stringify([d.sonra.tur, d.sonra.aci]) : '';
    if (ok !== sonOk) { sonOk = ok; $('#t-ok').innerHTML = okCiz(d.adim, 62); }
    const uzak = $('#t-uzak'), um = d.bitti ? 'Vardın' : d.araniyor ? 'Yeni yol' : u[0] + ' ' + u[1]; if (uzak.textContent !== um) uzak.innerHTML = d.bitti || d.araniyor ? um : u[0] + ' <em>' + u[1] + '</em>';
    yazi('#t-yol', d.bitti ? y.ad : d.araniyor ? 'Aranıyor…' : t[0]); yazi('#t-yon', d.bitti || d.araniyor ? '' : t[1]);
    if (s !== sonSonra) { sonSonra = s; $('#t-sonra').hidden = !s; if (s) $('#t-sonra span').innerHTML = okCiz(d.sonra, 24); }
    $('#hiz').hidden = d.hiz == null; if (d.hiz != null) yazi('#hiz b', String(Math.round(d.hiz * 3.6)));
    yazi('#b-sure', dk(d.sure)); yazi('#b-km', km(d.kalan)); yazi('#b-varis', (r.kip === 'yaya' ? yuvar(d.kalan / .76, d.kalan < 760 ? 10 : 50).toLocaleString('tr-TR') + ' adım, ' : '') + saat(Date.now() + d.sure * 1000) + ' varış, ' + y.ad);
    if (Nav.cagri && Nav.cagri.uyari) yazi('#c-uzak', km(Nav.cagri.uyari.at - Nav.gidilen));
  };
  yanKur(); igne(y); Nav.r = null; Nav.altBosluk = 130;
  panel({ ilk: bar(), isler, sinif: 'kisa' }); Nav.altBosluk = boylar().dar + 8;
  Nav.basla(r, y, onizle, o => {
    if (o.bitis) return cik();
    if ('cagri' in o) { if (o.cagri) ac('cagri', cagriKarti(o.cagri)); else if (sayfa === 'cagri') kapali(); return; }
    Object.assign(d, o); doldur();
  });
}

/* --- Yol sonu --- */
function ozetEkrani(o) {
  const u = kmIki(o.yol), ay = buAy(), fark = o.vardi ? gecen(o) - o.plan : null, bugun = new Date(o.bas).toDateString() === new Date().toDateString();
  const kutu = (a, b) => '<div><small>' + a + '</small><b>' + b + '</b></div>';
  panel({
    ilk: '<div class="bas"><span class="simge dolu">' + sim(o.vardi ? 'tamam' : 'bitis') + '</span><div><h1 class="orta2">' + (o.vardi ? 'Vardın' : 'Yolculuk bitti') + '</h1><p>' + kac(o.ad) + ', ' + (bugun ? '' : new Date(o.bas).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }) + ' · ') + saat(o.bas) + ' – ' + saat(o.son) + '</p></div></div><div class="dev">' + u[0] + '<em>' + u[1] + '</em>' + (fark == null ? '' : '<span class="cip">' + (Math.abs(fark) < 60 ? 'Tam vaktinde' : dk(Math.abs(fark)) + (fark < 0 ? ' erken' : ' geç')) + '</span>') + '</div><div class="uclu">' +
      kutu('Süre', dk(gecen(o))) + kutu('Ortalama', Math.round(o.yol / Math.max(1, gecen(o)) * 3.6) + ' km/sa') + kutu('Durarak', o.durus < 30 ? '0' : dk(o.durus)) + '</div><div class="aylik"><span class="orta"><b>Bu ay</b><small>' + ay.length + ' yolculuk</small></span><b>' + km(ay.reduce((t, y) => t + y.yol, 0)) + '</b></div>' +
      (YER.araba && YER.araba.ad === o.ad ? '<div class="aylik">' + kutucuk('park') + '<span class="orta"><b>Arabanın yeri kaydedildi</b><small>Dönüşte seni oraya götürürüm</small></span></div>' : ''),
    alt: '<button class="dugme ana" data-is="kapat">Bitti</button>', isler: { kapat: ana }
  });
}

/* --- Ayarlar --- */
function ayarlar(nereye) {
  $('#ust').innerHTML = '';
  const temalar = [['oto', 'Gece siyah'], ['koyu', 'Siyah'], ['acik', 'Beyaz']], sakla = () => yaz('ayar', AYAR), y = $('#panel.ayar #ic') ? $('#ic').scrollTop : 0;
  const ac = (k, ad, simge) => '<button data-is="ac" data-k="' + k + '" role="switch" aria-checked="' + !!AYAR[k] + '">' + sim(simge) + '<b>' + ad + '</b><i></i></button>';
  panel({
    tam: true, sinif: 'ayar', ilk: '<div class="ayarbas"><b>Senin Walt’ın</b><button data-is="kapat">Bitti</button></div>' + baslik('Haritadaki aracın') + '<div class="araclar">' + Object.keys(ARACLAR).map((a, n) => '<button data-is="arac" data-n="' + n + '" aria-pressed="' + (AYAR.arac === a) + '" aria-label="' + ['Beyaz araba', 'Kırmızı araba', 'Mavi araba', 'Koyu araba', 'Ok'][n] + '">' + aracCiz(a, 66) + '</button>').join('') + '</div>' +
      baslik('Rota rengi') + '<div class="renkler">' + RENKLER.map((r, n) => '<button data-is="renk" data-n="' + n + '" aria-pressed="' + (AYAR.renk === n) + '" aria-label="' + r[0] + '"><i style="' + (r[1] ? 'background:' + r[1] : '') + '"></i></button>').join('') + '</div>' + baslik('Tema') + '<div class="kipler">' + temalar.map((t, n) => '<button data-is="tema" data-n="' + n + '" class="' + (AYAR.tema === t[0] ? 'sec' : '') + '">' + t[1] + '</button>').join('') + '</div>' +
      baslik('Sana nasıl sesleneyim?') + '<input class="alan" id="hitap" maxlength="20" autocomplete="off" placeholder="Kaptan" value="' + kac(AYAR.hitap) + '">' + '<div id="trafik">' + baslik('Canlı trafik') + '<div class="kart anahtar">' + (TT ? '<p>Açık. Trafik, kaza ve kapalı yollar TomTom’dan gelir.</p><button class="dugme" data-is="sil">Anahtarı kaldır</button>'
        : '<p>Trafik, kaza ve kapalı yollar, kendi ücretsiz anahtarınla TomTom’dan gelir. Sitelerinden bir anahtar al, buraya yapıştır, tamam.</p><a href="https://developer.tomtom.com/user/register" target="_blank" rel="noopener">Ücretsiz anahtar al</a><div><input class="alan" id="anahtar" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Anahtarı yapıştır"><button class="dugme ana" data-is="bagla">Bağla</button></div>') + '</div></div>' +
      baslik('Sürüş') + '<div class="kart liste">' + ac('ses', 'Sesli tarif', 'sesli') + '<button data-is="dinle">' + sim('oynat') + '<b>Sesi dinle</b></button>' + ac('ucretsiz', 'Ücretli yollardan kaçın', 'kart') + ac('otoyolsuz', 'Otoyollardan kaçın', 'hepsi') + '</div><p class="dip">Daha doğal bir ses için iPhone’un Ayarlar’ında “Sesler”i ara, Türkçe için Geliştirilmiş olanı indir.</p>' +
      baslik('Gizlilik ve güvenlik') + '<p class="dip">Ev, İş, park yeri, yolculuklar ve işaretlerin yalnızca bu telefonda durur. Aradığın yer ve rota noktaları, sonuç bulmak için açık harita servislerine' + (TT ? ' ve TomTom’a' : '') + ' gönderilir.</p><p class="dip">Walt yol göstermeye yardım eder, sürüş kararını sen verirsin. Trafik işaretleri ve yol her zaman önce gelir. Telefonu hareket halindeyken kullanma.</p><p class="dip">Harita verisi: OpenStreetMap katkıcıları, OpenMapTiles, OpenFreeMap. Arama: Photon. Yollar: OSRM / FOSSGIS. Toplu taşıma: Transitous.</p>',
    isler: {
      kapat: ana, arac: n => { AYAR.arac = Object.keys(ARACLAR)[n]; sakla(); ayarlar(); }, renk: n => { AYAR.renk = n; sakla(); stilKur(); ayarlar(); }, tema: n => { AYAR.tema = temalar[n][0]; sakla(); stilKur(); ayarlar(); },
      ac: (n, b) => { const k = b.dataset.k; AYAR[k] = !AYAR[k]; sakla(); sureler = {}; P.an = 0; if (k === 'ses' && !AYAR.ses) Ses.sus(); b.setAttribute('aria-checked', AYAR[k]); }, dinle: () => { const s = AYAR.ses; AYAR.ses = true; Ses.de('300 metre sonra, sağa dönün.'); AYAR.ses = s; }, bagla: anahtarKaydet,
      sil: () => { TT = ''; try { localStorage.removeItem('enlem-anahtar'); } catch (e) {} stilKur(); sureler = {}; P.an = 0; ayarlar(); }
    }
  });
  $('#hitap').addEventListener('input', e => { AYAR.hitap = e.target.value.trim(); sakla(); });
  $('#ic').scrollTop = nereye === 'trafik' ? $('#trafik').offsetTop - 70 : y;
}
async function anahtarKaydet(n, b) {
  const a = $('#anahtar').value.trim(); if (!a) return;
  b.disabled = true; b.textContent = 'Deneniyor…';
  try { await getir(ttRota(ISTANBUL, [29.01, 41.06]), { key: a, routeRepresentation: 'summaryOnly' }); } catch (e) { b.disabled = false; b.textContent = 'Bağla'; return bildir(e.durum ? 'TomTom bu anahtarı kabul etmedi. Yeni alınan anahtar birkaç dakika sonra çalışır.' : 'TomTom’a ulaşılamadı.'); }
  try { localStorage.setItem('enlem-anahtar', a); } catch (e) {}
  TT = a; AYAR.trafik = true; yaz('ayar', AYAR); P.an = 0; sureler = {}; stilKur(); ana(); bildir('Canlı trafik açıldı.');
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (AYAR.tema === 'oto') stilKur(); });

/* --- Haritaya basılı tutma --- */
let basili;
const birak = () => clearTimeout(basili);
const isaretle = async k => { if (Nav.r || !$('#nisan').hidden || $('#panel').classList.contains('tam')) return; const no = sira, y = await Servis.burasi(k); if (no === sira && !Nav.r) yer(y); };
harita.on('touchstart', e => { birak(); if (e.points.length === 1) basili = setTimeout(() => isaretle(e.lngLat.toArray()), 550); });
['touchend', 'touchmove', 'touchcancel', 'movestart'].forEach(o => harita.on(o, birak));
harita.on('contextmenu', e => { if (!('ontouchstart' in window)) isaretle(e.lngLat.toArray()); });
harita.on('moveend', () => { if (!Nav.r) yaz('son', harita.getCenter().toArray()); });

ana(); Konum.nokta();
harita.setPadding(bosluk()); if (Konum.k) harita.jumpTo({ center: Konum.k });
if (oku('izin', 0) || Konum.k) Konum.basla(true);
