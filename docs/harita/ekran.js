/* Ekranlar: ana panel, arama, yer, rota, navigasyon, ayarlar */
const $ = s => document.querySelector(s);
const SIMGE = {
  ara: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.500 15.500 5 5"/>', kapat: '<path d="m6 6 12 12M18 6 6 18"/>', geri: '<path d="m14.500 5-7 7 7 7"/>',
  ayar: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.700"/><circle cx="8" cy="17" r="2.700"/>',
  ev: '<path d="M4 11.500 12 5l8 6.500V19a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 19Z"/><path d="M10 20.500v-6h4v6"/>',
  is: '<rect x="3.500" y="8" width="17" height="11.500" rx="2.500"/><path d="M9 8V6a1.500 1.500 0 0 1 1.500-1.500h3A1.500 1.500 0 0 1 15 6v2M3.500 13h17"/>',
  yakit: '<path d="M5 20V6a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v14M3.500 20h12M7.500 9h4M14 12h2a1.500 1.500 0 0 1 1.500 1.500V16a1.500 1.500 0 0 0 3 0V9l-3-3"/>',
  park: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M10 16.500v-9h3a2.700 2.700 0 0 1 0 5.500h-3"/>', sarj: '<path d="M13 3 5.500 13.500H12L11 21l7.500-10.500H12Z"/>',
  kahve: '<path d="M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4ZM16 10.500h1.500a2.500 2.500 0 0 1 0 5H16M8.500 3.500V6M12.500 3.500V6"/>', yemek: '<path d="M7 3.500v17M4.500 3.500V8a2.500 2.500 0 0 0 5 0V3.500M17 20.500v-17c-2.500 1-3.500 4-3.500 7.500H17"/>',
  ilac: '<path d="M12 5v14M5 12h14"/>', saglik: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 8v8M15 8v8M9 12h6"/>', para: '<rect x="3" y="6.500" width="18" height="11" rx="2.500"/><circle cx="12" cy="12" r="2.300"/>',
  konum: '<path d="M20 4 4 11l7 2 2 7Z"/>', saat: '<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>', igne: '<path d="M12 21c-3-4.500-7-7.500-7-12a7 7 0 0 1 14 0c0 4.500-4 7.500-7 12Z"/><circle cx="12" cy="9" r="2.500"/>',
  yol: '<path d="M8 20 10 4M16 20 14 4M12 6v2M12 11v2M12 16v2"/>', oynat: '<path d="M8 5.500v13l10.500-6.500Z"/>', katman: '<path d="m12 4 8.500 4.500L12 13 3.500 8.500ZM4 13l8 4.500L20 13"/>',
  araba: '<path d="M4 16v-4l2-5.500A2 2 0 0 1 8 5h8a2 2 0 0 1 2 1.500l2 5.500v4M4 12h16M4 16h16v2.500h-2.500V16M4 16v2.500h2.500V16"/>', yaya: '<circle cx="13" cy="4.500" r="1.800"/><path d="m9 20.500 2.500-6L9.500 12l1-4.500 3 2 1.500 2.500h2.500M11.500 14.500l3 2 .5 4M10.500 7.500 7.500 10v2.500"/>',
  bisiklet: '<circle cx="6" cy="16" r="3.500"/><circle cx="18" cy="16" r="3.500"/><path d="M6 16 9.500 9h5l3.500 7M9.500 9l3 7H6M14.500 9l-.700-2.500H16M8 9h3"/>', sesli: '<path d="M4 10v4h3l4.500 4V6L7 10ZM15 9.500a4 4 0 0 1 0 5M17.500 7a7.500 7.500 0 0 1 0 10"/>',
  sessiz: '<path d="M4 10v4h3l4.500 4V6L7 10ZM15.500 10l4 4M19.500 10l-4 4"/>', trafik: '<rect x="8" y="3" width="8" height="18" rx="4"/><path d="M12 7.500h.010M12 12h.010M12 16.500h.010"/>'
};
const sim = (ad, b) => '<svg viewBox="0 0 24 24" width="' + (b || 22) + '" height="' + (b || 22) + '" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + SIMGE[ad] + '</svg>';
const kutucuk = (ad, ton) => '<span class="simge ' + (ton || '') + '">' + sim(ad) + '</span>';
function okCiz(aci, b) {
  if (aci == null) return '<svg viewBox="0 0 24 24" width="' + b + '" height="' + b + '" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linejoin="round" aria-hidden="true">' + SIMGE.igne + '</svg>';
  let yol, uc, a = aci;
  if (aci === 180) { yol = 'M34 56V24a10 10 0 0 0-20 0v14'; uc = [14, 42]; } else {
    const x = Math.sin(a * RAD), y = -Math.cos(a * RAD), ox = 32 - x * 8;
    uc = a ? [ox + x * 24, 34 + y * 24] : [32, 12];
    yol = a ? 'M' + ox + ' 56V34L' + uc.join(' ') : 'M32 56V12';
  }
  const kanat = [135, -135].map(d => [uc[0] + Math.sin((a + d) * RAD) * 14, uc[1] - Math.cos((a + d) * RAD) * 14]);
  return '<svg viewBox="0 0 64 64" width="' + b + '" height="' + b + '" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + yol + '"/><path d="M' + kanat[0].join(' ') + 'L' + uc.join(' ') + 'L' + kanat[1].join(' ') + '"/></svg>';
}

let bildirimSayaci;
function bildir(s) {
  const b = $('#bildirim'); b.textContent = s; b.hidden = false;
  clearTimeout(bildirimSayaci); bildirimSayaci = setTimeout(() => { b.hidden = true; }, 4500);
}
const hataYaz = e => bildir(!navigator.onLine ? 'İnternet bağlantısı yok.' : e && e.durum === 429 ? 'Bugünkü ücretsiz kullanım doldu, sonra yeniden dene.' : 'Sonuç alınamadı, yeniden dene.');

/* Tıklamalar tek yerden: data-is="ad" data-n="sıra" */
let IS = {};
document.addEventListener('click', e => { const b = e.target.closest('[data-is]'); if (b && IS[b.dataset.is]) IS[b.dataset.is](+b.dataset.n || 0, b); });
let sira = 0;
/** Paneli değiştirir; dönen sayı, geç gelen yanıtın eski ekrana yazılmasını önler. */
function panel(html, isler, tam) {
  const p = $('#panel');
  p.className = tam ? 'tam' : ''; p.innerHTML = html; p.scrollTop = 0;
  IS = Object.assign({ ayarlar: ayarlar, konum: () => { if (Konum.canli) git(Konum.k); else Konum.basla(true); }, katman: () => harita.easeTo({ pitch: harita.getPitch() > 10 ? 0 : 58, zoom: Math.max(harita.getZoom(), harita.getPitch() > 10 ? 0 : 15.5), duration: 600 }), trafik: trafikAc }, isler);
  olc();
  return ++sira;
}
function olc() {
  const h = $('#panel').classList.contains('tam') ? 0 : $('#panel').offsetHeight;
  $('#yan').style.bottom = h + 46 + 'px';
  document.documentElement.style.setProperty('--alt', h + 'px');
}
new ResizeObserver(olc).observe($('#panel'));
addEventListener('resize', olc);
const merkez = () => Konum.k || harita.getCenter().toArray();
const satir = (y, n, is, simge, ton) => '<button class="satir" data-is="' + is + '" data-n="' + n + '">' + kutucuk(simge, ton) + '<div><b class="kes">' + kac(y.ad) + '</b><div class="not kes">' + kac(y.adres) + '</div></div>' + (Konum.k ? '<span class="not">' + km(mesafe(Konum.k, y.k)) + '</span>' : '') + '</button>';

function trafikAc() {
  if (!TT) return ayarlar();
  AYAR.trafik = !AYAR.trafik; yaz('ayar', AYAR); trafikKatmani(); ustHaplar();
}
function ustHaplar() {
  $('#ust').innerHTML = '<div class="haplar"><button class="hap ' + (TT && AYAR.trafik ? 'acik' : '') + '" data-is="trafik" aria-pressed="' + !!(TT && AYAR.trafik) + '">' + sim('trafik', 19) + 'Trafik</button>' +
    KATEGORI.map((k, n) => '<button class="hap ' + (k.ton || '') + '" data-is="kategori" data-n="' + n + '">' + sim(k.simge, 19) + k.ad + '</button>').join('') + '</div>';
}
function yanDugmeler() {
  $('#yan').innerHTML = '<button class="yuvar" data-is="katman" aria-label="3B görünüm">' + sim('katman') + '</button><button class="yuvar mavi" data-is="konum" aria-label="Konumum">' + sim('konum') + '</button>';
}

/* --- Ana panel --- */
const YER = Object.assign({ ev: null, is: null, son: [] }, oku('yer', {}));
let sureler = {};
function ana() {
  igneler([]); H.rotalar = []; rotaCiz(); ustHaplar(); yanDugmeler();
  const kart = (ad, k, simge, ton) => '<button class="kart" data-is="' + k + '"><span class="ad">' + kutucuk(simge, ton) + '<b>' + ad + '</b></span><span id="sure-' + k + '"><span class="not">' + (YER[k] ? kac(YER[k].ad) : 'Ekle') + '</span></span></button>';
  const no = panel('<div class="arama"><button data-is="ara">' + sim('ara') + 'Nereye?</button><button class="kucuk" data-is="ayarlar" aria-label="Ayarlar">' + sim('ayar') + '</button></div>' +
    '<div class="iki">' + kart('Ev', 'ev', 'ev') + kart('İş', 'is', 'is', 'mavi') + '</div>' +
    (TT ? '' : '<button class="kutu" data-is="ayarlar">' + sim('trafik') + '<span><b>Canlı trafiği aç</b><br>Ücretsiz, bir dakika sürer</span></button>') +
    (YER.son.length ? '<h2>Son yerler</h2>' + YER.son.slice(0, 4).map((y, n) => satir(y, n, 'son', 'saat', 'gri')).join('') : ''),
    { ara: () => ara(), kategori: kategori, son: n => yer(YER.son[n]), ev: () => kisayol('ev'), is: () => kisayol('is') });
  kisaSureler(no);
}
const kisayol = k => YER[k] ? rota(YER[k]) : ara(y => { YER[k] = y; yaz('yer', YER); sureler = {}; ana(); }, k === 'ev' ? 'Ev adresin' : 'İş adresin');
async function kisaSureler(no) {
  if (!Konum.k) return;
  for (const k of ['ev', 'is']) {
    if (!YER[k]) continue;
    const eski = sureler[k];
    try {
      const s = eski && Date.now() - eski.an < 120000 ? eski : (sureler[k] = Object.assign(await Servis.sure(Konum.k, YER[k].k), { an: Date.now() }));
      if (no !== sira) return;
      $('#sure-' + k).innerHTML = '<span class="sure">' + dk(s.sure) + '</span><br>' + (s.gecikme >= 60 ? '<span class="not">trafik +' + dk(s.gecikme) + '</span>' : '<span class="not">' + (TT ? 'yol açık' : 'trafiksiz süre') + '</span>');
    } catch (e) { return; }
  }
}
document.addEventListener('konum', () => { sureler = {}; if ($('#sure-ev')) kisaSureler(sira); });

/* --- Arama --- */
function ara(sec, ipucu) {
  sec = sec || yer;
  let liste = [], bekle, istek = 0;
  $('#ust').innerHTML = '';
  panel('<div class="arama">' + sim('ara') + '<input id="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="' + (ipucu || 'Yer ya da adres ara') + '"><button class="kucuk" data-is="kapat" aria-label="Kapat">' + sim('kapat') + '</button></div><div id="sonuc"><h2>Yakında</h2><div class="izgara">' +
    KATEGORI.map((k, n) => '<button data-is="kategori" data-n="' + n + '">' + kutucuk(k.simge, k.ton) + k.ad + '</button>').join('') + '</div></div>',
    { kapat: ana, sec: n => sec(liste[n]), kategori: kategori }, true);
  const q = $('#q'); q.focus();
  q.addEventListener('input', () => {
    clearTimeout(bekle);
    const s = q.value.trim(), bu = ++istek;
    if (s.length < 2) return;
    bekle = setTimeout(async () => {
      try {
        const l = await Servis.ara(s, merkez());
        if (bu !== istek || !$('#sonuc')) return;
        liste = l;
        $('#sonuc').innerHTML = l.length ? l.map((y, n) => satir(y, n, 'sec', 'igne')).join('') : '<p class="not" style="padding:20px 4px">Sonuç yok. Başka bir ad dene.</p>';
      } catch (e) { if (bu === istek) hataYaz(e); }
    }, 280);
  });
}
async function kategori(n) {
  const k = KATEGORI[n], m = $('#panel').classList.contains('tam') ? merkez() : harita.getCenter().toArray();
  ustHaplar();
  const bas = '<div class="bas">' + kutucuk(k.simge, k.ton) + '<div><h1>' + k.ad + '</h1></div><button class="kucuk" data-is="kapat" aria-label="Kapat">' + sim('kapat') + '</button></div>';
  const no = panel(bas + '<p class="not">Aranıyor…</p>', { kapat: ana, kategori: kategori });
  try {
    const l = await Servis.yakinda(k, m);
    if (no !== sira) return;
    panel(bas + (l.length ? l.map((y, i) => satir(y, i, 'sec', k.simge, k.ton)).join('') : '<p class="not">Yakında bulunamadı. Haritayı kaydırıp yeniden dene.</p>'), { kapat: ana, kategori: kategori, sec: i => yer(l[i]) });
    $('#panel').style.maxHeight = '42%'; setTimeout(() => { if (l.length) sigdir(l.map(y => y.k)); $('#panel').style.maxHeight = ''; }, 0);
    igneler(l, yer);
  } catch (e) { if (no === sira) { ana(); hataYaz(e); } }
}

/* --- Yer kartı --- */
function yer(y) {
  H.rotalar = []; rotaCiz(); ustHaplar(); yanDugmeler();
  const kaydet = k => () => { YER[k] = y; yaz('yer', YER); sureler = {}; bildir((k === 'ev' ? 'Ev' : 'İş') + ' kaydedildi.'); };
  panel('<div class="bas">' + kutucuk('igne') + '<div><h1>' + kac(y.ad) + '</h1><div class="not">' + kac(y.adres) + '</div></div><button class="kucuk" data-is="kapat" aria-label="Kapat">' + sim('kapat') + '</button></div>' +
    '<button class="dugme" style="width:100%" data-is="git">' + sim('yol') + 'Yol tarifi</button><div class="dizi az"><button class="dugme yumusak" data-is="ev">' + sim('ev', 19) + 'Ev yap</button><button class="dugme yumusak" data-is="is">' + sim('is', 19) + 'İş yap</button><button class="dugme yumusak" data-is="ben">Buradayım</button></div>',
    { kapat: ana, kategori: kategori, git: () => rota(y), ev: kaydet('ev'), is: kaydet('is'), ben: () => { Konum.elle(y.k); bildir('Başlangıç noktan burası oldu.'); ana(); } });
  igneler([y]); git(y.k);
}

/* --- Rota --- */
async function rota(y, kip) {
  kip = kip || 'araba';
  YER.son = [y].concat(YER.son.filter(x => mesafe(x.k, y.k) > 30)).slice(0, 8); yaz('yer', YER);
  if (!Konum.k) { yer(y); return bildir('Önce konumunu aç ya da haritada bulunduğun yere basılı tut.'); }
  $('#ust').innerHTML = ''; yanDugmeler(); igneler([y]);
  const bas = '<div class="bas">' + kutucuk('igne') + '<div><h1 class="kes">' + kac(y.ad) + '</h1><div class="not">' + (Konum.canli ? 'Konumundan' : 'Seçtiğin noktadan') + '</div></div><button class="kucuk" data-is="kapat" aria-label="Kapat">' + sim('kapat') + '</button></div><div class="kipler">' +
    [['araba', 'Araba'], ['yaya', 'Yürüyüş'], ['bisiklet', 'Bisiklet']].map((k, n) => '<button data-is="kip" data-n="' + n + '" class="' + (k[0] === kip ? 'sec' : '') + '">' + sim(k[0], 19) + k[1] + '</button>').join('') + '</div>';
  const isler = { kapat: ana, kip: n => rota(y, ['araba', 'yaya', 'bisiklet'][n]) };
  const no = panel(bas + '<p class="not">Yollar karşılaştırılıyor…</p>', isler);
  let l;
  try { l = await Servis.rota(Konum.k, y.k, kip); } catch (e) { if (no === sira) { yer(y); hataYaz(e); } return; }
  if (no !== sira) return;
  l.sort((a, b) => a.sure - b.sure);
  H.rotalar = l; H.s = 0; H.oynadi = false;
  const trafik = r => !r.trafikli ? '' : r.gecikme >= 60 ? '<span class="etiket ' + (r.gecikme > r.sure * .25 ? 'agir' : 'orta') + '">trafik +' + dk(r.gecikme) + '</span>' : '<span class="etiket bos">yol açık</span>';
  const sec = n => {
    H.secili = n; rotaCiz();
    document.querySelectorAll('.rota').forEach((b, i) => { b.classList.toggle('sec', i === n); b.setAttribute('aria-pressed', i === n); });
  };
  const basla = onizle => navigasyon(l[H.secili], y, kip, onizle);
  const no2 = panel(bas + l.map((r, n) => '<button class="rota" data-is="sec" data-n="' + n + '"><div><span class="sure">' + dk(r.sure) + '</span> ' + (n === 0 && l.length > 1 ? '<span class="etiket">En hızlı</span>' : '') + '<div class="not">' + km(r.uzunluk) + ' · ' + saat(Date.now() + r.sure * 1000) + ' varış</div></div>' + trafik(r) + '</button>').join('') +
    '<div class="dizi"><button class="dugme yumusak" style="flex:none" data-is="onizle" aria-label="Önizle">' + sim('oynat') + '</button><button class="dugme" data-is="basla">' + sim('konum') + 'Başla</button></div><div id="cikis"></div>',
    Object.assign(isler, { sec: sec, onizle: () => basla(true), basla: () => { if (!Konum.canli) bildir('Canlı konum yok; rota önizlemesi açıldı.'); basla(!Konum.canli); } }));
  sec(0); sigdir([].concat.apply([], l.map(r => r.cizgi)));
  if (TT && kip === 'araba') cikisSaati(y, no2);
}
/** Önümüzdeki dört saatte çıkış saatine göre süre */
async function cikisSaati(y, no) {
  const l = [], simdi = Math.ceil((Date.now() + 60000) / 1800000) * 1800000;
  try {
    for (let i = 0; i < 8; i++) {
      const t = new Date(simdi + i * 1800000);
      l.push({ t: t, s: (await Servis.sure(Konum.k, y.k, t)).sure });
      if (no !== sira) return;
      await new Promise(r => setTimeout(r, 230));
    }
  } catch (e) { return; }
  if (no !== sira) return;
  const en = Math.min.apply(0, l.map(x => x.s)), cok = Math.max.apply(0, l.map(x => x.s)), iyi = l.findIndex(x => x.s === en), kazanc = H.rotalar[0].sure - en;
  $('#cikis').innerHTML = '<h2>Ne zaman çıkmalı?</h2><p class="not" style="margin:0 2px">' + (kazanc >= 180 ? saat(l[iyi].t) + ' gibi çıkarsan ' + dk(kazanc) + ' kazanırsın.' : 'Şimdi çıkmak iyi; beklemek pek kazandırmaz.') + '</p><div class="saatler">' +
    l.map((x, i) => '<div class="' + (i === iyi ? 'iyi' : '') + '">' + Math.round(x.s / 60) + '<i style="height:' + Math.round(68 * x.s / cok) + 'px"></i>' + saat(x.t) + '</div>').join('') + '</div><p class="not" style="margin:6px 2px 0">Dakika olarak tahmini yol süresi</p>';
  if (!H.oynadi) sigdir([].concat.apply([], H.rotalar.map(r => r.cizgi)));
}
harita.on('click', e => {
  if (Nav.r) return;
  const f = harita.getLayer('diger') && harita.queryRenderedFeatures([[e.point.x - 10, e.point.y - 10], [e.point.x + 10, e.point.y + 10]], { layers: ['diger'] })[0];
  if (f && IS.sec) IS.sec(f.properties.n);
});

/* --- Navigasyon ekranı --- */
function navigasyon(r, y, kip, onizle) {
  const dur = () => { Nav.bitir(); ana(); };
  const sesDugme = () => { $('#yan').innerHTML = '<button class="yuvar" data-is="ses" aria-label="Ses" aria-pressed="' + AYAR.ses + '">' + sim(AYAR.ses ? 'sesli' : 'sessiz') + '</button><button class="yuvar mavi" data-is="konum" aria-label="Yolu ortala">' + sim('konum') + '</button>'; };
  $('#ust').innerHTML = '<div class="tabela"><span id="n-ok"></span><div><b id="n-kala"></b><span id="n-metin"></span></div></div>';
  panel('<div class="yol"><div><div class="sure" id="n-sure"></div><div class="not" id="n-varis"></div></div><button class="dugme bitir" data-is="bitir">Bitir</button></div>',
    { bitir: dur, konum: () => { Nav.bagli = true; }, ses: () => { AYAR.ses = !AYAR.ses; yaz('ayar', AYAR); if (!AYAR.ses && window.speechSynthesis) speechSynthesis.cancel(); sesDugme(); } });
  sesDugme();
  let sonAci;
  const yazi = (id, s) => { const e = $(id); if (e && e.textContent !== s) e.textContent = s; };
  Nav.basla(r, y, kip, onizle, d => {
    if (d.bitti) {
      Nav.dur(); Nav.konus('Varış noktasına ulaştınız');
      $('#ust').innerHTML = '';
      panel('<div class="bas">' + kutucuk('igne') + '<div><h1>Vardın</h1><div class="not kes">' + kac(y.ad) + '</div></div></div><button class="dugme" style="width:100%" data-is="bitir">Tamam</button>', { bitir: dur });
      return;
    }
    if (sonAci !== d.adim.aci) { sonAci = d.adim.aci; $('#n-ok').innerHTML = okCiz(sonAci, 58); }
    yazi('#n-kala', km(d.kala)); yazi('#n-metin', d.adim.metin);
    yazi('#n-sure', dk(d.sure)); yazi('#n-varis', km(d.kalan) + ' · ' + saat(Date.now() + d.sure * 1000) + ' varış' + (onizle ? ' · önizleme' : ''));
  });
}
harita.on('dragstart', () => { Nav.bagli = false; H.oynadi = true; });

/* --- Ayarlar --- */
function ayarlar() {
  $('#ust').innerHTML = '';
  const temalar = [['oto', 'Otomatik'], ['acik', 'Beyaz'], ['koyu', 'Siyah']];
  panel('<div class="bas"><div><h1>Ayarlar</h1></div><button class="kucuk" data-is="kapat" aria-label="Kapat">' + sim('kapat') + '</button></div><h2>Görünüm</h2><div class="kipler">' +
    temalar.map((t, n) => '<button data-is="tema" data-n="' + n + '" class="' + (AYAR.tema === t[0] ? 'sec' : '') + '">' + t[1] + '</button>').join('') + '</div><h2>Canlı trafik</h2>' +
    (TT ? '<p class="not">Açık. Veriler TomTom’dan gelir ve iki dakikada bir yenilenir.</p><button class="dugme yumusak" data-is="sil">Anahtarı kaldır</button>' :
      '<ol><li><a href="https://developer.tomtom.com/user/register" target="_blank" rel="noopener">TomTom’da ücretsiz hesap aç</a> (kart istemez).</li><li>Hesabındaki <b>API Keys</b> bölümünden anahtarı kopyala.</li><li>Buraya yapıştır.</li></ol><input class="alan" id="anahtar" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Anahtar"><button class="dugme" style="width:100%;margin-top:12px" data-is="kaydet">Trafiği aç</button>') +
    '<h2>Bilgi</h2><p class="not">Ev, İş ve son yerler yalnızca bu telefonda durur. Arama metni ve rota noktaları ' + (TT ? 'TomTom’a' : 'OpenStreetMap servislerine') + ' gönderilir. Trafik işaretleri her zaman uygulamadan önce gelir.</p>',
    { kapat: ana, tema: n => { AYAR.tema = temalar[n][0]; yaz('ayar', AYAR); temaUygula(); ayarlar(); }, kaydet: anahtarKaydet, sil: () => { TT = ''; try { localStorage.removeItem('enlem-anahtar'); } catch (e) {} trafikKatmani(); sureler = {}; ayarlar(); } }, true);
}
async function anahtarKaydet(n, b) {
  const a = $('#anahtar').value.trim();
  if (!a) return;
  b.disabled = true; b.textContent = 'Deneniyor…';
  const geri = s => { b.disabled = false; b.textContent = 'Trafiği aç'; bildir(s); };
  try { await getir(TTK + '/search/2/search/istanbul.json', { key: a, limit: 1 }); } catch (e) { return geri(e.durum ? 'TomTom bu anahtarı kabul etmedi.' : 'TomTom’a ulaşılamadı.'); }
  try { localStorage.setItem('enlem-anahtar', a); } catch (e) {}
  TT = a; AYAR.trafik = true; trafikKatmani(); sureler = {}; ana(); bildir('Canlı trafik açıldı.');
}
function temaUygula() {
  const t = koyuMu() ? 'koyu' : 'acik';
  if (document.documentElement.dataset.tema === t) return;
  document.documentElement.dataset.tema = t; harita.setStyle(stilAdresi(), { diff: false });
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', temaUygula);

/* --- Haritaya basılı tutma --- */
let basili;
const birak = () => clearTimeout(basili);
const isaretle = async k => { if (Nav.r) return; const no = sira, y = await Servis.burasi(k); if (no === sira && !Nav.r) yer(y); };
harita.on('touchstart', e => { birak(); if (e.points.length === 1) basili = setTimeout(() => isaretle(e.lngLat.toArray()), 550); });
['touchend', 'touchmove', 'touchcancel', 'movestart'].forEach(o => harita.on(o, birak));
harita.on('contextmenu', e => { if (!('ontouchstart' in window)) isaretle(e.lngLat.toArray()); });
harita.on('moveend', () => { if (!Nav.r) yaz('son', harita.getCenter().toArray()); });

ana(); Konum.nokta(); Konum.basla(!oku('konum', null));
