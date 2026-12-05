/**
 * Çalışma Programı — yönetici, koç ve öğrenci girişli Google Apps Script web uygulaması.
 *
 * Bütün veriler bu projenin "Komut dosyası özellikleri"nde (ScriptProperties) saklanır, böylece
 * uygulama Drive ya da E-Tablolar izni istemez. Programlar ve denemeler sıkıştırılarak saklanır;
 * her öğrenci için son MAX_HAFTA hafta ve son MAX_DENEME deneme tutulur. Şifrelerin yalnızca
 * tuzlanmış özeti (hash) saklanır.
 *
 * Roller:
 *   a — Yönetici: koç ve öğrenci hesaplarını açar, öğrencileri koçlara bağlar, her öğrenciyi görür,
 *       kurum adını ve yapay zeka anahtarını ayarlar.
 *   c — Koç: kendisine bağlı öğrencileri görür; programlarını, konu takibini ve denemelerini düzenler.
 *   s — Öğrenci: yalnızca kendi verisini görür; ✓/✗, çözülen soru, çalışma süresi, konu işaretleri
 *       ve deneme sonuçlarını girebilir.
 *
 * Yapay zeka asistanı Google Gemini API'sini kullanır. Anahtar yalnızca sunucuda ("ai_key"
 * özelliğinde) durur, sayfaya hiçbir zaman gönderilmez.
 */

var OTURUM_GUN = 30;
var OZET_TUR = 300;
var MAX_HAFTA = 8;              // öğrenci başına saklanan hafta sayısı
var MAX_DENEME = 80;            // öğrenci başına saklanan deneme sayısı
var PARCA = 8000;               // bir özellik değeri en fazla 9 KB olabilir (base64 = 1 bayt/karakter)
var KOTA = 500000;              // ScriptProperties toplam sınırı (bayt)
var SAAT_DILIMI = 'Europe/Istanbul';
var ADRES = 'https://script.google.com/macros/s/AKfycbwp1a5a1sPHI0htQHCEGRUvwtE-pb7PD51c30ebVnxq5bQPblQrlGIknHz9ap_tc19z/exec';
var VARSAYILAN_SATIRLAR = [
  ['TYT MATEMATİK', 'tyt-mat', true], ['AYT MATEMATİK', 'ayt-mat', true], ['TYT FİZİK', 'tyt-fiz', true],
  ['TYT KİMYA', 'tyt-kim', true], ['TYT BİYOLOJİ', 'tyt-biy', true], ['PARAGRAF', 'tyt-tur', false],
  ['PROBLEMLER', 'tyt-mat', false], ['TYT GEOMETRİ', 'tyt-geo', true], ['TYT TÜRKÇE', 'tyt-tur', true]
];

// Yapay zeka: model adı ayarlanmamışsa sırayla denenir (biri bulunamazsa ya da kotası dolarsa sıradaki).
var YZ_MODELLER = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-2.5-flash-lite'];
// Öğrenci kendi programını (görevler, dersler, hedefler, not) düzenleyebilir; false yapılırsa yalnızca ✓/✗, soru ve süre girer.
var OGRENCI_PROGRAM_YAZAR = true;
var YZ_SINIR_OGRENCI = 40;      // 6 saatte en fazla mesaj
var YZ_SINIR_PERSONEL = 120;

function doGet() {
  return HtmlService.createTemplateFromFile('Index').evaluate()
    .setTitle(kurum_() || 'Çalışma Programı')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Sayfa parçalara bölünmüştür (Stil, Js…); Index.html bunları bu işlevle içine alır.
 * Js… dosyaları Google'ın HTML denetiminden geçsin diye <script> içinde durur; sayfadaki tek
 * <script> bloğuna (ortak kapsam) kodun kendisi eklenir.
 */
function dahil_(ad) {
  var s = HtmlService.createHtmlOutputFromFile(ad).getContent();
  return ad.indexOf('Js') === 0 ? s.replace(/^\s*<script>\s*/, '').replace(/\s*<\/script>\s*$/, '') : s;
}

/**
 * Yapay zeka eklendikten sonra bir kez Apps Script düzenleyicisinden çalıştırılır:
 * Google, uygulamanın dış adreslere (Gemini) bağlanmasına izin vermeni ister.
 */
function yetkilendir() {
  UrlFetchApp.fetch('https://generativelanguage.googleapis.com/', { muteHttpExceptions: true });
  Logger.log('Tamam: yapay zeka bağlantısına izin verildi.');
}

// ---------------------------------------------------------------- yardımcılar

function ozellik_() { return PropertiesService.getScriptProperties(); }

var KILITLI_ = false;
function kilitle_(fn) {
  if (KILITLI_) return fn();
  var kilit = LockService.getScriptLock();
  kilit.waitLock(20000);
  KILITLI_ = true;
  try { return fn(); } finally { KILITLI_ = false; kilit.releaseLock(); }
}

function b64_(bayt) { return Utilities.base64EncodeWebSafe(bayt); }

function gizli_() {
  var p = ozellik_();
  var s = p.getProperty('gizli');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('gizli', s); }
  return s;
}

function imza_(metin) { return b64_(Utilities.computeHmacSha256Signature(metin, gizli_())); }

function ozet_(sifre, tuz) {
  var h = tuz + '|' + sifre;
  for (var i = 0; i < OZET_TUR; i++) {
    h = b64_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + tuz, Utilities.Charset.UTF_8));
  }
  return h;
}

function esit_(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  var x = 0;
  for (var i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}

function kullaniciAdi_(u) {
  var tr = { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u', 'â': 'a', 'î': 'i', 'û': 'u' };
  var s = String(u || '').trim().replace(/[İI]/g, 'i').toLowerCase();
  s = s.replace(/[çğıöşüâîû]/g, function (c) { return tr[c]; }).replace(/\s+/g, '.');
  if (!/^[a-z0-9.-]{3,20}$/.test(s)) throw new Error('Kullanıcı adı 3–20 karakter olmalı ve yalnızca harf, rakam, nokta ya da tire içermeli.');
  return s;
}

function sifreKontrol_(s, enAz) {
  if (typeof s !== 'string' || s.length < enAz || s.length > 64) throw new Error('Şifre en az ' + enAz + ' karakter olmalı.');
}

function adKontrol_(a) {
  a = String(a || '').trim().slice(0, 40);
  if (!a) throw new Error('Ad soyad yaz.');
  return a;
}

function sayi_(x, enAz, enCok) {
  if (x === '' || x === null || x === undefined) return null;
  var n = Number(x);
  if (!isFinite(n)) return null;
  n = Math.round(n * 10) / 10;
  return Math.min(enCok, Math.max(enAz, n));
}

function tarihKontrol_(t, hata) {
  t = String(t || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) throw new Error(hata || 'Geçersiz tarih.');
  return t;
}

function bugun_() { return Utilities.formatDate(new Date(), SAAT_DILIMI, 'yyyy-MM-dd'); }

function kurum_() { return ozellik_().getProperty('kurum') || ''; }

function kisiOku_(u) { var s = ozellik_().getProperty('u_' + u); return s ? JSON.parse(s) : null; }
function kisiYaz_(u, k) { ozellik_().setProperty('u_' + u, JSON.stringify(k)); }
function kisiOzet_(u, k) { return { u: u, n: k.n, r: k.r }; }
function yeniKisi_(ad, sifre, rol) {
  var tuz = Utilities.getUuid();
  return { n: ad, r: rol, t: tuz, h: ozet_(sifre, tuz), v: 1, son: 0 };
}

// ---------------------------------------------------------------- oturum ve yetki

function oturumVer_(u, k) {
  var govde = u + '|' + k.v + '|' + (Date.now() + OTURUM_GUN * 864e5);
  return b64_(Utilities.newBlob(govde).getBytes()) + '.' + imza_(govde);
}

function oturum_(jeton) {
  try {
    var parca = String(jeton || '').split('.');
    if (parca.length !== 2) throw 0;
    var govde = Utilities.newBlob(Utilities.base64DecodeWebSafe(parca[0])).getDataAsString();
    if (!esit_(imza_(govde), parca[1])) throw 0;
    var a = govde.split('|');
    if (a.length !== 3 || Date.now() > Number(a[2])) throw 0;
    var k = kisiOku_(a[0]);
    if (!k || String(k.v) !== a[1]) throw 0;
    return { u: a[0], k: k };
  } catch (e) {
    throw new Error('OTURUM');
  }
}

function personel_(o) { return o.k.r === 'a' || o.k.r === 'c'; }

function yonetici_(jeton) {
  var o = oturum_(jeton);
  if (o.k.r !== 'a') throw new Error('Bu işlem için yönetici girişi gerekli.');
  return o;
}

function personelOturum_(jeton) {
  var o = oturum_(jeton);
  if (!personel_(o)) throw new Error('Bu işlem için koç ya da yönetici girişi gerekli.');
  return o;
}

/**
 * Öğrenci kendi kaydına, koç yalnızca kendisine bağlı öğrencilere, yönetici herkese erişir.
 * Yönetici ve koç kendi takibini de tutabilir (kendi kullanıcı adı ya da boş verilirse).
 */
function hedefOgrenci_(o, u) {
  if (o.k.r === 's' || !u) return o.u;
  u = kullaniciAdi_(u);
  if (u === o.u) return o.u;
  var k = kisiOku_(u);
  if (!k || k.r !== 's') throw new Error('Öğrenci bulunamadı.');
  if (o.k.r === 'c' && k.k !== o.u) throw new Error('Bu öğrenci sana bağlı değil.');
  return u;
}

// ---------------------------------------------------------------- sıkıştırılmış kayıtlar
// Bir kayıt: "anahtar" → {n, rev, ...özet}; "anahtar_0", "anahtar_1"… → gzip + base64 parçaları.
// Kullanıcı adlarında "_" bulunmadığından anahtarlar birbirine karışmaz.

function sikistir_(json) { return Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(json, 'application/json')).getBytes()); }
function ac_(s) { return Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(s), 'application/x-gzip')).getDataAsString(); }

function kayitOku_(anahtar, hepsi) {
  var oku = hepsi ? function (k) { return hepsi[k] || null; } : function (k) { return ozellik_().getProperty(k); };
  var m = oku(anahtar);
  if (!m) return null;
  var meta = JSON.parse(m);
  var s = '';
  for (var i = 0; i < meta.n; i++) s += oku(anahtar + '_' + i) || '';
  return { json: ac_(s), meta: meta };
}

function kayitYaz_(anahtar, json, meta) {
  var z = sikistir_(json);
  var parcalar = [];
  for (var i = 0; i < z.length; i += PARCA) parcalar.push(z.slice(i, i + PARCA));
  var p = ozellik_();
  var eskiM = p.getProperty(anahtar);
  var eskiN = eskiM ? JSON.parse(eskiM).n : 0;
  var yeni = {};
  for (var j = 0; j < parcalar.length; j++) yeni[anahtar + '_' + j] = parcalar[j];
  meta.n = parcalar.length;
  yeni[anahtar] = JSON.stringify(meta);
  try { p.setProperties(yeni); }
  catch (e) { throw new Error('Depolama alanı doldu. Kullanılmayan öğrencileri, eski haftaları ya da denemeleri silerek yer aç.'); }
  for (var k = parcalar.length; k < eskiN; k++) p.deleteProperty(anahtar + '_' + k);
}

function kayitSil_(anahtar) {
  var p = ozellik_();
  var m = p.getProperty(anahtar);
  if (!m) return;
  var n = JSON.parse(m).n;
  for (var i = 0; i < n; i++) p.deleteProperty(anahtar + '_' + i);
  p.deleteProperty(anahtar);
}

function doluluk_(hepsi) {
  var bayt = 0;
  for (var k in hepsi) bayt += k.length + String(hepsi[k]).length;
  return Math.min(100, Math.ceil(bayt / (KOTA / 100)));
}

function jsonKontrol_(json, ad) {
  if (typeof json !== 'string' || json.length > 60000) throw new Error(ad + ' çok büyük.');
  var o = JSON.parse(json);
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error(ad + ' bozuk.');
  return o;
}

function haftaAnahtar_(h) { return tarihKontrol_(h, 'Geçersiz hafta.'); }

function buHafta_(basGun) {
  var simdi = new Date();
  var gun = Number(Utilities.formatDate(simdi, SAAT_DILIMI, 'u')) - 1; // 0 = Pazartesi
  var fark = (gun - basGun + 7) % 7;
  return Utilities.formatDate(new Date(simdi.getTime() - fark * 864e5), SAAT_DILIMI, 'yyyy-MM-dd');
}

// ---------------------------------------------------------------- program ve takip kayıtları

function bosTakip_() {
  return JSON.stringify({
    v: 2, alan: 'say', basGun: 0,
    satirlar: VARSAYILAN_SATIRLAR.map(function (s, i) { return { id: 'r' + (i + 1), ad: s[0], ders: s[1], konu: s[2] }; }),
    kaynaklar: {}, ekKonular: {}, konular: {}
  });
}

function haftaKey_(u, hafta) { return 'h_' + u + '_' + hafta; }

function haftaOku_(u, hafta) {
  var r = kayitOku_(haftaKey_(u, hafta));
  return r ? { json: r.json, rev: Number(r.meta.rev) || 0 } : null;
}

function haftaOzet_(o) {
  var soru = 0, yap = 0, pl = 0;
  var h = o.h || {};
  for (var k in h) {
    var c = h[k] || {};
    if (c.k || c.t || c.s) pl++;
    if (c.d === 1) yap++;
    if (typeof c.c === 'number') soru += c.c;
  }
  return { soru: soru, yapildi: yap, planli: pl };
}

function haftalar_(u, hepsi) {
  hepsi = hepsi || ozellik_().getProperties();
  var on = 'h_' + u + '_', out = [];
  for (var k in hepsi) {
    if (k.indexOf(on) !== 0) continue;
    var h = k.slice(on.length);
    if (/^\d{4}-\d{2}-\d{2}$/.test(h)) out.push(h);
  }
  return out.sort();
}

function haftaYaz_(u, hafta, json, rev) {
  var oz = haftaOzet_(JSON.parse(json));
  kayitYaz_(haftaKey_(u, hafta), json, { rev: rev, soru: oz.soru, yapildi: oz.yapildi, planli: oz.planli });
  var liste = haftalar_(u);
  while (liste.length > MAX_HAFTA) {           // en eski haftaları sil
    var eski = liste.shift();
    if (eski !== hafta) kayitSil_(haftaKey_(u, eski));
  }
}

function takipOku_(u) {
  var r = kayitOku_('t_' + u);
  return r ? { json: r.json, rev: Number(r.meta.rev) || 0, bitti: Number(r.meta.bitti) || 0, toplam: Number(r.meta.toplam) || 0 } : null;
}

// ---------------------------------------------------------------- denemeler
// Kayıt "d_<kullanıcı>": {v:1, l:[deneme…]} (tarihe göre sıralı).
// Deneme: {id, tur:'tyt'|'ayt'|'brans', tarih, ad, s:{ders:[doğru, yanlış]}, yk:{müfredatDersi:[konu…]}, ders?, n?, not?}

var DENEME_TUR = { tyt: 1, ayt: 1, brans: 1 };

function denemeOku_(u, hepsi) {
  var r = kayitOku_('d_' + u, hepsi);
  var o = r ? JSON.parse(r.json) : null;
  return o && Array.isArray(o.l) ? o : { v: 1, l: [] };
}

function denemeNet_(x) {
  var n = 0;
  for (var k in x.s) n += x.s[k][0] - x.s[k][1] / 4;
  return Math.round(n * 100) / 100;
}

function denemeTemizle_(x) {
  var id = String(x.id || '');
  if (!/^[a-z0-9]{4,24}$/.test(id) || !DENEME_TUR[x.tur]) throw new Error('Deneme bozuk.');
  var out = { id: id, tur: x.tur, tarih: tarihKontrol_(x.tarih, 'Denemenin tarihini seç.'), ad: String(x.ad || '').trim().slice(0, 60), s: {}, yk: {} };
  var ss = x.s && typeof x.s === 'object' ? x.s : {}, adet = 0;
  for (var k in ss) {
    if (!/^[a-z0-9]{2,8}$/.test(k) || !Array.isArray(ss[k])) continue;
    var d = sayi_(ss[k][0], 0, 200), y = sayi_(ss[k][1], 0, 200);
    if (d === null && y === null) continue;
    out.s[k] = [Math.round(d || 0), Math.round(y || 0)];
    if (++adet >= 20) break;
  }
  var yy = x.yk && typeof x.yk === 'object' ? x.yk : {};
  for (var m in yy) {
    if (!/^[a-z]{3}-[a-z]{3}$/.test(m) || !Array.isArray(yy[m])) continue;
    var l = yy[m].filter(function (t) { return typeof t === 'string' && t.trim(); }).map(function (t) { return t.trim().slice(0, 60); }).slice(0, 60);
    if (l.length) out.yk[m] = l;
  }
  if (x.tur === 'brans') {
    out.ders = /^[a-z]{3}-[a-z]{3}$/.test(x.ders) ? x.ders : 'tyt-mat';
    out.n = Math.round(sayi_(x.n, 1, 200) || 40);
  }
  var not = String(x.not || '').trim().slice(0, 500);
  if (not) out.not = not;
  return out;
}

function denemeMeta_(liste, rev) {
  var meta = { rev: rev, adet: liste.length };
  ['tyt', 'ayt'].forEach(function (tur) {
    var l = liste.filter(function (x) { return x.tur === tur; });
    if (!l.length) return;
    var son = l[l.length - 1], onc = l.length > 1 ? l[l.length - 2] : null;
    meta[tur] = [denemeNet_(son), onc ? denemeNet_(onc) : null, son.tarih];
  });
  return meta;
}

function denemeYaz_(u, data, rev) {
  data.l.sort(function (a, b) { return a.tarih < b.tarih ? -1 : a.tarih > b.tarih ? 1 : (a.id < b.id ? -1 : 1); });
  while (data.l.length > MAX_DENEME) data.l.shift();
  var json = JSON.stringify(data);
  kayitYaz_('d_' + u, json, denemeMeta_(data.l, rev));
  return json;
}

// ---------------------------------------------------------------- listeler

function ogrenciVerisi_(u) {
  var t = takipOku_(u);
  var takipJson = t ? t.json : bosTakip_();
  var takip = JSON.parse(takipJson);
  var hafta = buHafta_(Number(takip.basGun) || 0);
  var h = haftaOku_(u, hafta);
  var dr = kayitOku_('d_' + u);
  return {
    takip: takipJson, takipRev: t ? t.rev : 0,
    hafta: hafta, haftaJson: h ? h.json : null, haftaRev: h ? h.rev : 0,
    haftalar: haftalar_(u), maxHafta: MAX_HAFTA,
    denemeler: dr ? dr.json : JSON.stringify({ v: 1, l: [] }), maxDeneme: MAX_DENEME
  };
}

/** koc verilirse yalnızca o koça bağlı öğrenciler listelenir. */
function ogrenciListesi_(koc) {
  var p = ozellik_();
  var hepsi = p.getProperties();
  // Eski sürümlerden kalan saatlik programları temizle.
  var temizlendi = false;
  for (var x in hepsi) if (x.indexOf('p_') === 0) { p.deleteProperty(x); temizlendi = true; }
  if (temizlendi) hepsi = p.getProperties();

  var bugun = bugun_();
  var liste = [], kocler = {}, kocAd = {};
  for (var key in hepsi) {
    if (key.indexOf('u_') !== 0) continue;
    var k = JSON.parse(hepsi[key]);
    if (k.r === 'c') { kocler[key.slice(2)] = { u: key.slice(2), n: k.n, son: k.son || 0, adet: 0 }; kocAd[key.slice(2)] = k.n; }
  }
  for (var key2 in hepsi) {
    if (key2.indexOf('u_') !== 0) continue;
    var s = JSON.parse(hepsi[key2]);
    if (s.r !== 's') continue;
    var u = key2.slice(2);
    var kk = s.k && kocler[s.k] ? s.k : '';
    if (kk) kocler[kk].adet++;
    if (koc && kk !== koc) continue;
    var son = null;
    haftalar_(u, hepsi).forEach(function (h) {
      if (h > bugun) return; // ileriye hazırlanmış haftalar değil, içinde bulunulan hafta
      var m = JSON.parse(hepsi[haftaKey_(u, h)]);
      son = { hafta: h, soru: Number(m.soru) || 0, yapildi: Number(m.yapildi) || 0, planli: Number(m.planli) || 0 };
    });
    var tm = hepsi['t_' + u] ? JSON.parse(hepsi['t_' + u]) : null;
    var dm = hepsi['d_' + u] ? JSON.parse(hepsi['d_' + u]) : null;
    liste.push({
      u: u, n: s.n, son: s.son || 0, k: kk, kn: kk ? kocAd[kk] : '', hafta: son,
      konu: tm ? { bitti: Number(tm.bitti) || 0, toplam: Number(tm.toplam) || 0 } : null,
      deneme: dm ? { adet: dm.adet || 0, tyt: dm.tyt || null, ayt: dm.ayt || null } : null
    });
  }
  liste.sort(function (a, b) { return a.n.localeCompare(b.n, 'tr'); });
  var kl = Object.keys(kocler).map(function (c) { return kocler[c]; });
  kl.sort(function (a, b) { return a.n.localeCompare(b.n, 'tr'); });
  return { ogrenciler: liste, kocler: kl, doluluk: doluluk_(hepsi) };
}

function listeYaniti_(o) {
  var l = ogrenciListesi_(o.k.r === 'c' ? o.u : null);
  var r = { ogrenciler: l.ogrenciler, doluluk: l.doluluk };
  if (o.k.r === 'a') r.kocler = l.kocler;
  return r;
}

function oturumVerisi_(u, k, jeton) {
  var r = { kurulu: true, jeton: jeton, kisi: kisiOzet_(u, k), kurum: kurum_(), yz: !!ozellik_().getProperty('ai_key'), bugun: bugun_() };
  if (k.r === 'a' || k.r === 'c') {
    var l = listeYaniti_({ u: u, k: k });
    r.ogrenciler = l.ogrenciler;
    r.doluluk = l.doluluk;
    if (l.kocler) r.kocler = l.kocler;
    r.adres = ADRES;
  } else {
    r.ogrenci = ogrenciVerisi_(u);
    if (k.k) { var koc = kisiOku_(k.k); if (koc) r.kocAd = koc.n; }
  }
  return r;
}

// ---------------------------------------------------------------- sayfanın çağırdığı işlevler: giriş

function kayitAcik_() { return !ozellik_().getProperty('kayit_kapali'); }

function baslat(jeton) {
  if (!ozellik_().getProperty('yonetici')) return { kurulu: false, kurum: kurum_() };
  var bos = { kurulu: true, kurum: kurum_(), kayit: kayitAcik_() };
  if (!jeton) return bos;
  var o;
  try { o = oturum_(jeton); } catch (e) { return bos; }
  return oturumVerisi_(o.u, o.k, jeton);
}

/** Öğrenci kendi hesabını açar (yönetici Ayarlar'dan kapatabilir). Koçsuz başlar, oturumu hemen açılır. */
function kayitOl(ad, kullanici, sifre) {
  var p = ozellik_();
  if (!p.getProperty('yonetici')) throw new Error('Site henüz kurulmadı.');
  if (!kayitAcik_()) throw new Error('Yeni kayıt şu an kapalı. Hesabını koçundan ya da kurumdan iste.');
  ad = adKontrol_(ad);
  var u = kullaniciAdi_(kullanici);
  sifreKontrol_(sifre, 6);
  var c = CacheService.getScriptCache();
  var n = Number(c.get('kayit_sayac') || 0);
  if (n >= 30) throw new Error('Kısa sürede çok fazla yeni kayıt yapıldı. Biraz sonra tekrar dene.');
  if (doluluk_(p.getProperties()) >= 90) throw new Error('Sitenin saklama alanı dolmak üzere; yeni kayıt alınamıyor. Kuruma haber ver.');
  c.put('kayit_sayac', String(n + 1), 3600);
  return kilitle_(function () {
    if (kisiOku_(u)) throw new Error('Bu kullanıcı adı alınmış. Başka bir ad seç.');
    var k = yeniKisi_(ad, sifre, 's');
    k.son = Date.now(); k.kendi = 1;
    kisiYaz_(u, k);
    return oturumVerisi_(u, k, oturumVer_(u, k));
  });
}

function kurulum(ad, kullanici, sifre) {
  ad = adKontrol_(ad);
  var u = kullaniciAdi_(kullanici);
  sifreKontrol_(sifre, 6);
  return kilitle_(function () {
    var p = ozellik_();
    if (p.getProperty('yonetici')) throw new Error('Yönetici hesabı zaten var. Giriş yap.');
    var mevcut = kisiOku_(u);
    if (mevcut && mevcut.r !== 'a') throw new Error('Bu kullanıcı adı başka bir kişiye ait. Başka bir ad seç.');
    gizli_();
    var k = yeniKisi_(ad, sifre, 'a');
    k.son = Date.now();
    kisiYaz_(u, k);
    p.setProperty('yonetici', u);
    return oturumVerisi_(u, k, oturumVer_(u, k));
  });
}

// Yönetici şifresini unutursa: tek kullanımlık kurtarma kodu. Burada yalnızca kodun SHA-256 özeti durur.
var KURTARMA_OZET = 'd06c8406017ab28499d5ea051c58044730615c3b85abbf9e58334e9e68301e99'; // kod tire ve boşluklar olmadan özetlenir

function hex_(bayt) {
  return Array.prototype.map.call(bayt, function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('');
}

function yoneticiKurtar(kod, ad, kullanici, sifre) {
  var c = CacheService.getScriptCache();
  var deneme = Number(c.get('kurtar') || 0);
  if (deneme >= 5) throw new Error('Çok fazla hatalı deneme yapıldı. 10 dakika sonra tekrar dene.');
  var p = ozellik_();
  var oz = hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(kod || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), Utilities.Charset.UTF_8));
  if (!esit_(oz, KURTARMA_OZET) || p.getProperty('kurtarma_kullanildi') === KURTARMA_OZET) {
    c.put('kurtar', String(deneme + 1), 600);
    throw new Error('Kurtarma kodu geçersiz ya da daha önce kullanılmış.');
  }
  ad = adKontrol_(ad);
  var u = kullaniciAdi_(kullanici);
  sifreKontrol_(sifre, 6);
  return kilitle_(function () {
    var mevcut = kisiOku_(u);
    if (mevcut && mevcut.r !== 'a') throw new Error('Bu kullanıcı adı başka bir kişiye ait. Başka bir ad seç.');
    var eskiU = p.getProperty('yonetici');
    var eski = eskiU ? kisiOku_(eskiU) : null;
    if (eskiU && eskiU !== u) p.deleteProperty('u_' + eskiU);
    gizli_();
    var k = yeniKisi_(ad, sifre, 'a');
    k.v = ((eski && eski.v) || 1) + 1; // eski yönetici girişleri kapanır
    k.son = Date.now();
    kisiYaz_(u, k);
    p.setProperty('yonetici', u);
    p.setProperty('kurtarma_kullanildi', KURTARMA_OZET);
    c.remove('kurtar');
    return oturumVerisi_(u, k, oturumVer_(u, k));
  });
}

function giris(kullanici, sifre) {
  var yanlis = 'Kullanıcı adı ya da şifre yanlış.';
  var u;
  try { u = kullaniciAdi_(kullanici); } catch (e) { throw new Error(yanlis); }
  var c = CacheService.getScriptCache();
  var deneme = Number(c.get('h_' + u) || 0);
  if (deneme >= 5) throw new Error('Çok fazla hatalı deneme yapıldı. 5 dakika sonra tekrar dene.');
  var k = kisiOku_(u);
  if (!k || typeof sifre !== 'string' || !esit_(ozet_(sifre, k.t), k.h)) {
    c.put('h_' + u, String(deneme + 1), 300);
    throw new Error(yanlis);
  }
  c.remove('h_' + u);
  k = kilitle_(function () { var g = kisiOku_(u); g.son = Date.now(); kisiYaz_(u, g); return g; });
  return oturumVerisi_(u, k, oturumVer_(u, k));
}

// ---------------------------------------------------------------- öğrenci verisi

function ogrenciAc(jeton, u) {
  var o = oturum_(jeton);
  return ogrenciVerisi_(hedefOgrenci_(o, u));
}

function haftaGetir(jeton, u, hafta) {
  var o = oturum_(jeton);
  u = hedefOgrenci_(o, u);
  var h = haftaOku_(u, haftaAnahtar_(hafta));
  return { json: h ? h.json : null, rev: h ? h.rev : 0 };
}

function haftaKaydet(jeton, u, hafta, json, rev) {
  var o = oturum_(jeton);
  u = hedefOgrenci_(o, u);
  hafta = haftaAnahtar_(hafta);
  var gelen = jsonKontrol_(json, 'Program');
  return kilitle_(function () {
    var mevcut = haftaOku_(u, hafta);
    var rv = mevcut ? mevcut.rev : 0;
    var eski = mevcut ? JSON.parse(mevcut.json) : { v: 2, h: {}, sure: {}, not: '' };
    eski.h = eski.h || {}; eski.sure = eski.sure || {};
    var sonuc;

    if (personel_(o) || OGRENCI_PROGRAM_YAZAR) {
      sonuc = gelen;
      sonuc.h = sonuc.h || {}; sonuc.sure = sonuc.sure || {};
      if (mevcut && Number(rev) !== rv) {
        // Bu arada başka biri kaydetmiş: gelen programı al, sunucudaki ✓/✗, soru ve süreleri koru.
        for (var k in sonuc.h) {
          var e = eski.h[k];
          if (!e) continue;
          if (e.d) sonuc.h[k].d = e.d; else delete sonuc.h[k].d;
          if (typeof e.c === 'number') sonuc.h[k].c = e.c; else delete sonuc.h[k].c;
        }
        for (var g in eski.sure) {
          if (eski.sure[g] && eski.sure[g].g != null) { sonuc.sure[g] = sonuc.sure[g] || {}; sonuc.sure[g].g = eski.sure[g].g; }
        }
      }
    } else {
      if (!mevcut) return { json: JSON.stringify(eski), rev: 0 };
      // Öğrenci: yalnızca ✓/✗, çözülen soru ve çalışma süresi değişebilir.
      sonuc = eski;
      var gh = gelen.h || {}, gs = gelen.sure || {};
      for (var k2 in sonuc.h) {
        var c = gh[k2] || {};
        if (c.d === 1 || c.d === -1) sonuc.h[k2].d = c.d; else delete sonuc.h[k2].d;
        var cc = sayi_(c.c, 0, 9999);
        if (cc === null) delete sonuc.h[k2].c; else sonuc.h[k2].c = Math.round(cc);
      }
      for (var gun = 0; gun < 7; gun++) {
        var x = gs[gun] || gs[String(gun)];
        var gg = x ? sayi_(x.g, 0, 24) : null;
        if (gg === null) { if (sonuc.sure[gun]) delete sonuc.sure[gun].g; }
        else { sonuc.sure[gun] = sonuc.sure[gun] || {}; sonuc.sure[gun].g = gg; }
      }
    }
    var yeni = JSON.stringify(sonuc);
    haftaYaz_(u, hafta, yeni, rv + 1);
    return { json: yeni, rev: rv + 1 };
  });
}

function haftaSil(jeton, u, hafta) {
  var o = oturum_(jeton);
  if (!personel_(o) && !OGRENCI_PROGRAM_YAZAR) throw new Error('Bu işlem için koç girişi gerekli.');
  u = hedefOgrenci_(o, u);
  hafta = haftaAnahtar_(hafta);
  return kilitle_(function () {
    kayitSil_(haftaKey_(u, hafta));
    return haftalar_(u);
  });
}

function takipKaydet(jeton, u, json, rev, ozet) {
  var o = oturum_(jeton);
  u = hedefOgrenci_(o, u);
  var gelen = jsonKontrol_(json, 'Konu takibi');
  ozet = ozet || {};
  var bitti = sayi_(ozet.bitti, 0, 100000) || 0, toplam = sayi_(ozet.toplam, 0, 100000) || 0;
  return kilitle_(function () {
    var mevcut = takipOku_(u);
    var rv = mevcut ? mevcut.rev : 0;
    var eski = JSON.parse(mevcut ? mevcut.json : bosTakip_());
    if (!toplam && mevcut) { bitti = mevcut.bitti; toplam = mevcut.toplam; }
    var sonuc;
    if (personel_(o) || OGRENCI_PROGRAM_YAZAR) {
      sonuc = gelen;
      if (mevcut && Number(rev) !== rv) sonuc.konular = eski.konular || {}; // öğrencinin işaretleri korunur
    } else {
      // Öğrenci: yalnızca konu işaretleri değişebilir.
      sonuc = eski;
      if (gelen.konular && typeof gelen.konular === 'object' && !Array.isArray(gelen.konular)) sonuc.konular = gelen.konular;
    }
    var yeni = JSON.stringify(sonuc);
    kayitYaz_('t_' + u, yeni, { rev: rv + 1, bitti: bitti, toplam: toplam });
    return { json: yeni, rev: rv + 1 };
  });
}

function denemeKaydet(jeton, u, json) {
  var o = oturum_(jeton);
  u = hedefOgrenci_(o, u);
  var x = denemeTemizle_(jsonKontrol_(json, 'Deneme'));
  return kilitle_(function () {
    var r = kayitOku_('d_' + u);
    var data = denemeOku_(u);
    var i = -1;
    for (var j = 0; j < data.l.length; j++) if (data.l[j].id === x.id) { i = j; break; }
    if (i >= 0) data.l[i] = x; else data.l.push(x);
    return denemeYaz_(u, data, (r ? Number(r.meta.rev) || 0 : 0) + 1);
  });
}

function denemeSil(jeton, u, id) {
  var o = oturum_(jeton);
  u = hedefOgrenci_(o, u);
  id = String(id || '');
  return kilitle_(function () {
    var r = kayitOku_('d_' + u);
    var data = denemeOku_(u);
    data.l = data.l.filter(function (x) { return x.id !== id; });
    if (!data.l.length) { kayitSil_('d_' + u); return JSON.stringify(data); }
    return denemeYaz_(u, data, (r ? Number(r.meta.rev) || 0 : 0) + 1);
  });
}

/** Kayıtlı haftaların özeti: soru, ✓, çalışma saati ve derslere göre çözülen soru. */
function analiz(jeton, u) {
  var o = oturum_(jeton);
  u = hedefOgrenci_(o, u);
  var hepsi = ozellik_().getProperties();
  var t = kayitOku_('t_' + u, hepsi);
  var takip = JSON.parse(t ? t.json : bosTakip_());
  var dersi = {};
  (takip.satirlar || []).forEach(function (r) { dersi[r.id] = r.ders; });
  var out = [];
  haftalar_(u, hepsi).forEach(function (h) {
    var r = kayitOku_(haftaKey_(u, h), hepsi);
    if (!r) return;
    var d = JSON.parse(r.json);
    var x = { hafta: h, soru: 0, yapildi: 0, planli: 0, saat: 0, hedefSaat: 0, ders: {} };
    for (var key in d.h || {}) {
      var c = d.h[key] || {};
      var ders = dersi[key.split(':')[0]] || 'diger';
      if (c.k || c.t || c.s) x.planli++;
      if (c.d === 1) x.yapildi++;
      if (typeof c.c === 'number') { x.soru += c.c; x.ders[ders] = (x.ders[ders] || 0) + c.c; }
    }
    for (var g in d.sure || {}) {
      var s = d.sure[g] || {};
      if (typeof s.g === 'number') x.saat += s.g;
      if (typeof s.h === 'number') x.hedefSaat += s.h;
    }
    out.push(x);
  });
  return out;
}

// ---------------------------------------------------------------- öğrenci ve koç hesapları

function ogrenciler(jeton) {
  return listeYaniti_(personelOturum_(jeton));
}

function ogrenciEkle(jeton, ad, kullanici, sifre, koc) {
  var o = personelOturum_(jeton);
  ad = adKontrol_(ad);
  var u = kullaniciAdi_(kullanici);
  sifreKontrol_(sifre, 4);
  return kilitle_(function () {
    if (kisiOku_(u)) throw new Error('Bu kullanıcı adı alınmış. Başka bir ad seç.');
    var kocU = '';
    if (o.k.r === 'c') kocU = o.u;
    else if (koc) {
      kocU = kullaniciAdi_(koc);
      var kk = kisiOku_(kocU);
      if (!kk || kk.r !== 'c') throw new Error('Koç bulunamadı.');
    }
    var yeni = yeniKisi_(ad, sifre, 's');
    if (kocU) yeni.k = kocU;
    kisiYaz_(u, yeni);
    var l = listeYaniti_(o);
    l.yeni = u;
    return l;
  });
}

function ogrenciSil(jeton, u) {
  var o = personelOturum_(jeton);
  u = hedefOgrenci_(o, u);
  if (u === o.u) throw new Error('Kendi hesabını buradan silemezsin.');
  return kilitle_(function () {
    var p = ozellik_();
    var hepsi = p.getProperties();
    for (var key in hepsi) {
      if (key === 'u_' + u || key === 't_' + u || key === 'd_' + u || key.indexOf('t_' + u + '_') === 0 ||
          key.indexOf('d_' + u + '_') === 0 || key.indexOf('h_' + u + '_') === 0) p.deleteProperty(key);
    }
    return listeYaniti_(o);
  });
}

function ogrenciAta(jeton, u, koc) {
  var o = yonetici_(jeton);
  u = hedefOgrenci_(o, u);
  if (u === o.u) throw new Error('Kendine koç atayamazsın.');
  return kilitle_(function () {
    var k = kisiOku_(u);
    if (koc) {
      var kocU = kullaniciAdi_(koc);
      var kk = kisiOku_(kocU);
      if (!kk || kk.r !== 'c') throw new Error('Koç bulunamadı.');
      k.k = kocU;
    } else delete k.k;
    kisiYaz_(u, k);
    return listeYaniti_(o);
  });
}

function kocEkle(jeton, ad, kullanici, sifre) {
  var o = yonetici_(jeton);
  ad = adKontrol_(ad);
  var u = kullaniciAdi_(kullanici);
  sifreKontrol_(sifre, 6);
  return kilitle_(function () {
    if (kisiOku_(u)) throw new Error('Bu kullanıcı adı alınmış. Başka bir ad seç.');
    kisiYaz_(u, yeniKisi_(ad, sifre, 'c'));
    var l = listeYaniti_(o);
    l.yeni = u;
    return l;
  });
}

function kocSil(jeton, u) {
  var o = yonetici_(jeton);
  u = kullaniciAdi_(u);
  return kilitle_(function () {
    var k = kisiOku_(u);
    if (!k || k.r !== 'c') throw new Error('Koç bulunamadı.');
    var p = ozellik_();
    var hepsi = p.getProperties();
    for (var key in hepsi) {               // öğrencileri koçsuz bırak, verileri silinmez
      if (key.indexOf('u_') !== 0) continue;
      var s = JSON.parse(hepsi[key]);
      if (s.r === 's' && s.k === u) { delete s.k; p.setProperty(key, JSON.stringify(s)); }
    }
    p.deleteProperty('u_' + u);
    return listeYaniti_(o);
  });
}

function sifreSifirla(jeton, u, yeni) {
  var o = personelOturum_(jeton);
  u = kullaniciAdi_(u);
  return kilitle_(function () {
    var k = kisiOku_(u);
    if (!k || k.r === 'a' || (k.r === 'c' && o.k.r !== 'a')) throw new Error('Kişi bulunamadı.');
    if (o.k.r === 'c' && k.k !== o.u) throw new Error('Bu öğrenci sana bağlı değil.');
    sifreKontrol_(yeni, k.r === 'c' ? 6 : 4);
    k.t = Utilities.getUuid();
    k.h = ozet_(yeni, k.t);
    k.v = (k.v || 1) + 1; // eski girişler kapanır
    kisiYaz_(u, k);
    CacheService.getScriptCache().remove('h_' + u);
    return true;
  });
}

function sifremiDegistir(jeton, eski, yeni) {
  var o = oturum_(jeton);
  sifreKontrol_(yeni, personel_(o) ? 6 : 4);
  if (typeof eski !== 'string' || !esit_(ozet_(eski, o.k.t), o.k.h)) throw new Error('Mevcut şifre yanlış.');
  return kilitle_(function () {
    var k = kisiOku_(o.u);
    k.t = Utilities.getUuid();
    k.h = ozet_(yeni, k.t);
    k.v = (k.v || 1) + 1;
    kisiYaz_(o.u, k);
    return oturumVer_(o.u, k);
  });
}

// ---------------------------------------------------------------- kurum ayarları (yönetici)

function ayarlar_() {
  var p = ozellik_();
  var anahtar = p.getProperty('ai_key') || '';
  return {
    kurum: p.getProperty('kurum') || '',
    yz: !!anahtar, yzIpucu: anahtar ? '…' + anahtar.slice(-4) : '',
    yzModel: p.getProperty('ai_model') || '', yzModeller: YZ_MODELLER,
    doluluk: doluluk_(p.getProperties()), kayit: !p.getProperty('kayit_kapali')
  };
}

function ayarlar(jeton) {
  yonetici_(jeton);
  return ayarlar_();
}

function ayarKaydet(jeton, a) {
  yonetici_(jeton);
  a = a || {};
  var p = ozellik_();
  if (typeof a.kayit === 'boolean') { if (a.kayit) p.deleteProperty('kayit_kapali'); else p.setProperty('kayit_kapali', '1'); }
  if (typeof a.kurum === 'string') {
    var kurum = a.kurum.trim().slice(0, 60);
    if (kurum) p.setProperty('kurum', kurum); else p.deleteProperty('kurum');
  }
  if (a.yzSil) p.deleteProperty('ai_key');
  else if (typeof a.yzAnahtar === 'string' && a.yzAnahtar.trim()) {
    var k = a.yzAnahtar.trim();
    if (!/^[A-Za-z0-9_\-]{20,200}$/.test(k)) throw new Error('Bu bir API anahtarına benzemiyor. Google AI Studio\'dan kopyaladığın anahtarın tamamını yapıştır.');
    p.setProperty('ai_key', k);
  }
  if (typeof a.yzModel === 'string') {
    var m = a.yzModel.trim();
    if (m && !/^[a-z0-9.\-]{3,60}$/.test(m)) throw new Error('Model adı geçersiz.');
    if (m) p.setProperty('ai_model', m); else p.deleteProperty('ai_model');
  }
  return ayarlar_();
}

// ---------------------------------------------------------------- yapay zeka (Google Gemini)

var SISTEM_OGRENCI = [
  'Sen bir eğitim kurumunun yapay zeka asistanısın ve YKS\'ye (TYT–AYT) hazırlanan bir öğrenciyle konuşuyorsun.',
  'Görevlerin: (1) Öğrencinin sorduğu soruları, fotoğraflı olanlar dahil, adım adım ve öğreterek çözmek; (2) konu anlatmak, ipucu ve özet vermek;',
  '(3) aşağıdaki öğrenci verilerine (konu takibi, denemeler, haftalık program) bakarak somut çalışma tavsiyesi vermek.',
  'Kurallar: Her zaman Türkçe yaz. Kısa ve net ol; gerektiğinde madde işaretleri kullan. Matematik ve fen çözümlerinde adımları numaralandır ve sonucu en sonda açıkça yaz.',
  'LaTeX kullanma; formülleri düz metinle yaz (x², √, π, ·, ≤ gibi). Konu adlarını sistemdeki listede geçtiği gibi kullan.',
  'Emin olmadığın bilgiyi uydurma; fotoğraf okunmuyorsa bunu söyle. Öğrenci verilerinde olmayan bir şeyi biliyormuş gibi yapma.',
  'Ders dışı konularda kısa cevap verip derse yönlendir. Büyük program değişikliklerinde koçuyla konuşmasını öner.',
  'Öğrenci kendini çok kötü ya da umutsuz hissettiğini veya kendine zarar vermeyi düşündüğünü söylerse nazik ol, yalnız olmadığını söyle;',
  'hemen ailesine, koçuna ya da güvendiği bir yetişkine ulaşmasını, acil durumda 112\'yi aramasını öner.'
].join(' ');

var SISTEM_PERSONEL = [
  'Sen bir eğitim kurumunun yapay zeka asistanısın ve bir koçla (ya da kurum yöneticisiyle) konuşuyorsun. Koç, aşağıda verileri bulunan öğrenciyi takip ediyor.',
  'Görevlerin: öğrencinin durumunu verilere dayanarak analiz etmek, güçlü ve zayıf yönleri belirlemek, haftalık program ve deneme stratejisi önermek,',
  'öğrenciye ya da veliye gönderilecek mesaj taslakları yazmak ve sorulan soruları çözmek.',
  'Kurallar: Türkçe yaz; kısa, profesyonel ve somut ol; sayılarla konuş. Verilerde olmayan şeyi uydurma, eksik veri varsa söyle. LaTeX kullanma.'
].join(' ');

function yzIstek_(anahtar, model, govde) {
  var r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(govde),
    headers: { 'x-goog-api-key': anahtar }, muteHttpExceptions: true
  });
  var json = null;
  try { json = JSON.parse(r.getContentText()); } catch (e) {}
  return { kod: r.getResponseCode(), json: json };
}

function yapayZeka_(sistem, icerik) {
  var p = ozellik_();
  var anahtar = p.getProperty('ai_key');
  if (!anahtar) throw new Error('Yapay zeka henüz kurulmadı. Yönetici, Ayarlar bölümünden Gemini anahtarını eklemeli.');
  var secili = p.getProperty('ai_model');
  var modeller = secili ? [secili] : YZ_MODELLER;
  var govde = {
    system_instruction: { parts: [{ text: sistem }] },
    contents: icerik,
    generationConfig: { temperature: 0.6, maxOutputTokens: 8192 }
  };
  var kota = false, son = '';
  for (var i = 0; i < modeller.length; i++) {
    var r = yzIstek_(anahtar, modeller[i], govde);
    var hata = r.json && r.json.error ? String(r.json.error.message || '') : '';
    if (r.kod === 200 && r.json) {
      var c = r.json.candidates && r.json.candidates[0];
      var parcalar = c && c.content && c.content.parts ? c.content.parts : [];
      var metin = parcalar.filter(function (x) { return x.text && !x.thought; }).map(function (x) { return x.text; }).join('').trim();
      if (metin) return { metin: metin, model: modeller[i] };
      if ((r.json.promptFeedback && r.json.promptFeedback.blockReason) || (c && /SAFETY|BLOCK|PROHIBITED/.test(c.finishReason || ''))) {
        throw new Error('Bu mesaj güvenlik filtresine takıldı. Soruyu farklı bir şekilde sor.');
      }
      son = 'boş yanıt'; continue;
    }
    if (r.kod === 400 && /api key/i.test(hata)) throw new Error('Yapay zeka anahtarı geçersiz. Yönetici, Ayarlar bölümünden anahtarı kontrol etmeli.');
    if (r.kod === 401 || r.kod === 403) throw new Error('Yapay zeka anahtarı bu işleme izin vermiyor. Yönetici, Ayarlar bölümünden anahtarı kontrol etmeli.');
    if (r.kod === 429) kota = true;
    son = r.kod + (hata ? ' ' + hata.slice(0, 160) : '');
    if (r.kod === 400 && !/not found|not supported|model/i.test(hata)) break; // isteğin kendisi hatalı: başka modelde de olur
  }
  if (kota) throw new Error('Yapay zekanın ücretsiz kullanım sınırı şimdilik doldu. Birkaç dakika sonra tekrar dene.');
  throw new Error('Yapay zekaya şu anda ulaşılamadı (' + son + '). Biraz sonra tekrar dene.');
}

/**
 * istek: {mesaj, resim?: {tur, veri(base64)}, gecmis: [{r:'u'|'m', t}], baglam}
 * baglam, sayfanın öğrenci verilerinden hazırladığı özettir (konu takibi, denemeler, program).
 */
function asistan(jeton, u, istek) {
  var o = oturum_(jeton);
  u = hedefOgrenci_(o, u);
  istek = istek || {};
  var mesaj = String(istek.mesaj || '').trim().slice(0, 4000);
  var resim = istek.resim || null;
  if (!mesaj && !resim) throw new Error('Bir şey yaz ya da fotoğraf ekle.');
  var parcalar = [];
  if (resim) {
    var tur = String(resim.tur || ''), veri = String(resim.veri || '');
    if (!/^image\/(jpeg|png|webp)$/.test(tur) || !veri || veri.length > 2500000 || !/^[A-Za-z0-9+\/=]+$/.test(veri)) {
      throw new Error('Fotoğraf okunamadı ya da çok büyük.');
    }
    parcalar.push({ inline_data: { mime_type: tur, data: veri } });
  }
  parcalar.push({ text: mesaj || 'Fotoğraftaki soruyu çöz ve adım adım anlat.' });

  var cache = CacheService.getScriptCache();
  var sinir = personel_(o) ? YZ_SINIR_PERSONEL : YZ_SINIR_OGRENCI;
  var sayac = Number(cache.get('yz_' + o.u) || 0);
  if (sayac >= sinir) throw new Error('Kısa sürede çok fazla mesaj gönderildi. Birkaç saat sonra tekrar dene.');
  cache.put('yz_' + o.u, String(sayac + 1), 21600);

  var icerik = [];
  (Array.isArray(istek.gecmis) ? istek.gecmis.slice(-14) : []).forEach(function (m) {
    var t = String((m && m.t) || '').slice(0, 6000);
    if (!t) return;
    var rol = m.r === 'm' ? 'model' : 'user';
    if (!icerik.length && rol === 'model') return;      // konuşma kullanıcıyla başlamalı
    var onceki = icerik[icerik.length - 1];
    if (onceki && onceki.role === rol) onceki.parts[0].text += '\n\n' + t;
    else icerik.push({ role: rol, parts: [{ text: t }] });
  });
  if (icerik.length && icerik[icerik.length - 1].role === 'user') icerik.pop();   // yanıtsız kalmış soru
  icerik.push({ role: 'user', parts: parcalar });

  var kendi = u === o.u; // öğrenci ya da kendi takibini tutan yönetici/koç
  var sistem = (kendi ? SISTEM_OGRENCI : SISTEM_PERSONEL) +
    '\n\nBugünün tarihi: ' + bugun_() + '.\n\n=== ÖĞRENCİ VERİLERİ (sistemden) ===\n' + String(istek.baglam || '').slice(0, 16000);
  return yapayZeka_(sistem, icerik);
}

function yzDene(jeton) {
  yonetici_(jeton);
  return yapayZeka_('Kısa cevap ver.', [{ role: 'user', parts: [{ text: 'Yalnızca "Hazırım" yaz.' }] }]);
}
