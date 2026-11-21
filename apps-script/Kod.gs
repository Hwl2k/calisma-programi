/**
 * Haftalık Çalışma Programı — öğretmen ve öğrenci girişli Google Apps Script web uygulaması.
 *
 * Kullanıcılar "Komut dosyası özellikleri"nde (ScriptProperties) tutulur; şifrelerin yalnızca
 * tuzlanmış özeti (hash) saklanır. Haftalık programlar ve konu takibi, ilk kullanımda Drive'da
 * otomatik oluşturulan "Çalışma Programı – Veriler" adlı Google E-Tablo'da saklanır.
 *
 * Öğretmen (yönetici): öğrenci ekler, programları ve konu takibini düzenler.
 * Öğrenci: yalnızca kendi programını görür; ✓/✗ işaretini, çözdüğü soru sayısını,
 * çalıştığı süreyi ve konu takibindeki işaretleri değiştirebilir.
 */

var OTURUM_GUN = 30;
var OZET_TUR = 300;
var SAAT_DILIMI = 'Europe/Istanbul';
var SAYFA_HAFTA = 'Haftalar';
var SAYFA_TAKIP = 'Takip';
var BASLIK_HAFTA = ['Öğrenci', 'Hafta', 'Veri', 'Sürüm', 'Güncelleme', 'Soru', 'Yapılan', 'Planlanan'];
var BASLIK_TAKIP = ['Öğrenci', 'Veri', 'Sürüm', 'Güncelleme', 'Biten konu', 'Toplam konu'];
var VARSAYILAN_SATIRLAR = [
  ['TYT MATEMATİK', 'tyt-mat', true], ['AYT MATEMATİK', 'ayt-mat', true], ['TYT FİZİK', 'tyt-fiz', true],
  ['TYT KİMYA', 'tyt-kim', true], ['TYT BİYOLOJİ', 'tyt-biy', true], ['PARAGRAF', 'tyt-tur', false],
  ['PROBLEMLER', 'tyt-mat', false], ['TYT GEOMETRİ', 'tyt-geo', true], ['TYT TÜRKÇE', 'tyt-tur', true]
];

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Çalışma Programı')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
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

function kisiOku_(u) { var s = ozellik_().getProperty('u_' + u); return s ? JSON.parse(s) : null; }
function kisiYaz_(u, k) { ozellik_().setProperty('u_' + u, JSON.stringify(k)); }
function kisiOzet_(u, k) { return { u: u, n: k.n, r: k.r }; }
function yeniKisi_(ad, sifre, rol) {
  var tuz = Utilities.getUuid();
  return { n: ad, r: rol, t: tuz, h: ozet_(sifre, tuz), v: 1, son: 0 };
}

// ---------------------------------------------------------------- oturum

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

function yonetici_(jeton) {
  var o = oturum_(jeton);
  if (o.k.r !== 'a') throw new Error('Bu işlem için öğretmen girişi gerekli.');
  return o;
}

function hedefOgrenci_(o, u) {
  if (o.k.r !== 'a') return o.u;
  u = kullaniciAdi_(u);
  var k = kisiOku_(u);
  if (!k || k.r !== 's') throw new Error('Öğrenci bulunamadı.');
  return u;
}

// ---------------------------------------------------------------- e-tablo

function tablo_() {
  var p = ozellik_();
  var id = p.getProperty('tablo');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) { /* silinmiş olabilir: yeniden oluştur */ } }
  return kilitle_(function () {
    var id2 = p.getProperty('tablo');
    if (id2 && id2 !== id) { try { return SpreadsheetApp.openById(id2); } catch (e) {} }
    var ss = SpreadsheetApp.create('Çalışma Programı – Veriler');
    var h = ss.getSheets()[0];
    h.setName(SAYFA_HAFTA);
    basliklar_(h, BASLIK_HAFTA);
    basliklar_(ss.insertSheet(SAYFA_TAKIP), BASLIK_TAKIP);
    p.setProperty('tablo', ss.getId());
    // Eski sürümün saatlik programları artık kullanılmıyor.
    var hepsi = p.getProperties();
    for (var k in hepsi) if (k.indexOf('p_') === 0) p.deleteProperty(k);
    return ss;
  });
}

function basliklar_(sh, basliklar) {
  sh.getRange(1, 1, sh.getMaxRows(), basliklar.length).setNumberFormat('@');
  sh.getRange(1, 1, 1, basliklar.length).setValues([basliklar]).setFontWeight('bold');
  sh.setFrozenRows(1);
}

function sayfa_(ad) { return tablo_().getSheetByName(ad); }

function metin_(x) {
  if (Object.prototype.toString.call(x) === '[object Date]') return Utilities.formatDate(x, SAAT_DILIMI, 'yyyy-MM-dd');
  return String(x);
}

function satirBul_(sh, u, hafta) {
  var n = sh.getLastRow();
  if (n < 2) return 0;
  var v = sh.getRange(2, 1, n - 1, hafta == null ? 1 : 2).getValues();
  for (var i = 0; i < v.length; i++) {
    if (metin_(v[i][0]) === u && (hafta == null || metin_(v[i][1]) === hafta)) return i + 2;
  }
  return 0;
}

function satirYaz_(sh, satir, degerler) {
  if (!satir) {
    satir = sh.getLastRow() + 1;
    if (satir > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 100);
  }
  var r = sh.getRange(satir, 1, 1, degerler.length);
  r.setNumberFormat('@');
  r.setValues([degerler.map(function (x) { return String(x); })]);
  return satir;
}

function satirlariSil_(sh, u) {
  var n = sh.getLastRow();
  if (n < 2) return;
  var v = sh.getRange(2, 1, n - 1, 1).getValues();
  for (var i = v.length - 1; i >= 0; i--) if (metin_(v[i][0]) === u) sh.deleteRow(i + 2);
}

function jsonKontrol_(json, ad) {
  if (typeof json !== 'string' || json.length > 45000) throw new Error(ad + ' çok büyük.');
  var o = JSON.parse(json);
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error(ad + ' bozuk.');
  return o;
}

function haftaAnahtar_(h) {
  h = String(h || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(h)) throw new Error('Geçersiz hafta.');
  return h;
}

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

function haftaOku_(u, hafta) {
  var sh = sayfa_(SAYFA_HAFTA);
  var r = satirBul_(sh, u, hafta);
  if (!r) return null;
  var v = sh.getRange(r, 3, 1, 2).getValues()[0];
  return { satir: r, json: String(v[0]), rev: Number(v[1]) || 0 };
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

function haftaYaz_(u, hafta, json, rev, satir) {
  var oz = haftaOzet_(JSON.parse(json));
  satirYaz_(sayfa_(SAYFA_HAFTA), satir || 0, [u, hafta, json, rev, new Date().toISOString(), oz.soru, oz.yapildi, oz.planli]);
}

function haftalar_(u) {
  var sh = sayfa_(SAYFA_HAFTA);
  var n = sh.getLastRow();
  if (n < 2) return [];
  var v = sh.getRange(2, 1, n - 1, 2).getValues();
  var out = [];
  for (var i = 0; i < v.length; i++) if (metin_(v[i][0]) === u) out.push(metin_(v[i][1]));
  return out.sort();
}

function takipOku_(u) {
  var sh = sayfa_(SAYFA_TAKIP);
  var r = satirBul_(sh, u);
  if (!r) return null;
  var v = sh.getRange(r, 2, 1, 5).getValues()[0];
  return { satir: r, json: String(v[0]), rev: Number(v[1]) || 0, bitti: Number(v[3]) || 0, toplam: Number(v[4]) || 0 };
}

function ogrenciVerisi_(u) {
  var t = takipOku_(u);
  var takipJson = t ? t.json : bosTakip_();
  var takip = JSON.parse(takipJson);
  var hafta = buHafta_(Number(takip.basGun) || 0);
  var h = haftaOku_(u, hafta);
  return {
    takip: takipJson, takipRev: t ? t.rev : 0,
    hafta: hafta, haftaJson: h ? h.json : null, haftaRev: h ? h.rev : 0,
    haftalar: haftalar_(u)
  };
}

function ogrenciListesi_() {
  var hepsi = ozellik_().getProperties();
  var hs = sayfa_(SAYFA_HAFTA), ts = sayfa_(SAYFA_TAKIP);
  var son = {}, tk = {};
  var bugun = Utilities.formatDate(new Date(), SAAT_DILIMI, 'yyyy-MM-dd');
  var n = hs.getLastRow();
  if (n >= 2) {
    var a = hs.getRange(2, 1, n - 1, 2).getValues();
    var b = hs.getRange(2, 6, n - 1, 3).getValues();
    for (var i = 0; i < a.length; i++) {
      var u = metin_(a[i][0]), h = metin_(a[i][1]);
      if (h > bugun) continue; // ileriye hazırlanmış haftalar değil, içinde bulunulan hafta
      if (!son[u] || h > son[u].hafta) son[u] = { hafta: h, soru: Number(b[i][0]) || 0, yapildi: Number(b[i][1]) || 0, planli: Number(b[i][2]) || 0 };
    }
  }
  var m = ts.getLastRow();
  if (m >= 2) {
    var c = ts.getRange(2, 1, m - 1, 1).getValues();
    var d = ts.getRange(2, 5, m - 1, 2).getValues();
    for (var j = 0; j < c.length; j++) tk[metin_(c[j][0])] = { bitti: Number(d[j][0]) || 0, toplam: Number(d[j][1]) || 0 };
  }
  var liste = [];
  for (var key in hepsi) {
    if (key.indexOf('u_') !== 0) continue;
    var k = JSON.parse(hepsi[key]);
    if (k.r !== 's') continue;
    var uu = key.slice(2);
    liste.push({ u: uu, n: k.n, son: k.son || 0, hafta: son[uu] || null, konu: tk[uu] || null });
  }
  liste.sort(function (x, y) { return x.n.localeCompare(y.n, 'tr'); });
  return { ogrenciler: liste, tabloUrl: tablo_().getUrl() };
}

function oturumVerisi_(u, k, jeton) {
  var r = { kurulu: true, jeton: jeton, kisi: kisiOzet_(u, k) };
  if (k.r === 'a') {
    var l = ogrenciListesi_();
    r.ogrenciler = l.ogrenciler;
    r.tabloUrl = l.tabloUrl;
    r.adres = ScriptApp.getService().getUrl();
  } else {
    r.ogrenci = ogrenciVerisi_(u);
  }
  return r;
}

// ---------------------------------------------------------------- sayfanın çağırdığı işlevler

function baslat(jeton) {
  if (!ozellik_().getProperty('yonetici')) return { kurulu: false };
  if (!jeton) return { kurulu: true };
  var o;
  try { o = oturum_(jeton); } catch (e) { return { kurulu: true }; }
  return oturumVerisi_(o.u, o.k, jeton);
}

function kurulum(ad, kullanici, sifre) {
  ad = adKontrol_(ad);
  var u = kullaniciAdi_(kullanici);
  sifreKontrol_(sifre, 6);
  return kilitle_(function () {
    var p = ozellik_();
    if (p.getProperty('yonetici')) throw new Error('Öğretmen hesabı zaten var. Giriş yap.');
    var mevcut = kisiOku_(u);
    if (mevcut && mevcut.r === 's') throw new Error('Bu kullanıcı adı bir öğrenciye ait. Başka bir ad seç.');
    gizli_();
    tablo_();
    var k = yeniKisi_(ad, sifre, 'a');
    k.son = Date.now();
    kisiYaz_(u, k);
    p.setProperty('yonetici', u);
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

    if (o.k.r === 'a') {
      sonuc = gelen;
      sonuc.h = sonuc.h || {}; sonuc.sure = sonuc.sure || {};
      if (mevcut && Number(rev) !== rv) {
        // Bu arada öğrenci işaret koymuş: öğretmenin programını al, öğrencinin girdiklerini koru.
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
    haftaYaz_(u, hafta, yeni, rv + 1, mevcut ? mevcut.satir : 0);
    return { json: yeni, rev: rv + 1 };
  });
}

function haftaSil(jeton, u, hafta) {
  var o = yonetici_(jeton);
  u = hedefOgrenci_(o, u);
  hafta = haftaAnahtar_(hafta);
  return kilitle_(function () {
    var mevcut = haftaOku_(u, hafta);
    if (mevcut) sayfa_(SAYFA_HAFTA).deleteRow(mevcut.satir);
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
    if (o.k.r === 'a') {
      sonuc = gelen;
      if (mevcut && Number(rev) !== rv) sonuc.konular = eski.konular || {}; // öğrencinin işaretleri korunur
    } else {
      // Öğrenci: yalnızca konu işaretleri değişebilir.
      sonuc = eski;
      if (gelen.konular && typeof gelen.konular === 'object' && !Array.isArray(gelen.konular)) sonuc.konular = gelen.konular;
    }
    var yeni = JSON.stringify(sonuc);
    satirYaz_(sayfa_(SAYFA_TAKIP), mevcut ? mevcut.satir : 0, [u, yeni, rv + 1, new Date().toISOString(), bitti, toplam]);
    return { json: yeni, rev: rv + 1 };
  });
}

function ogrenciler(jeton) {
  yonetici_(jeton);
  return ogrenciListesi_();
}

function ogrenciEkle(jeton, ad, kullanici, sifre) {
  yonetici_(jeton);
  ad = adKontrol_(ad);
  var u = kullaniciAdi_(kullanici);
  sifreKontrol_(sifre, 4);
  return kilitle_(function () {
    if (kisiOku_(u)) throw new Error('Bu kullanıcı adı alınmış. Başka bir ad seç.');
    kisiYaz_(u, yeniKisi_(ad, sifre, 's'));
    var l = ogrenciListesi_();
    l.yeni = u;
    return l;
  });
}

function ogrenciSil(jeton, u) {
  yonetici_(jeton);
  u = kullaniciAdi_(u);
  return kilitle_(function () {
    var k = kisiOku_(u);
    if (!k || k.r !== 's') throw new Error('Öğrenci bulunamadı.');
    ozellik_().deleteProperty('u_' + u);
    satirlariSil_(sayfa_(SAYFA_HAFTA), u);
    satirlariSil_(sayfa_(SAYFA_TAKIP), u);
    return ogrenciListesi_();
  });
}

function sifreSifirla(jeton, u, yeni) {
  yonetici_(jeton);
  u = kullaniciAdi_(u);
  sifreKontrol_(yeni, 4);
  return kilitle_(function () {
    var k = kisiOku_(u);
    if (!k || k.r !== 's') throw new Error('Öğrenci bulunamadı.');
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
  sifreKontrol_(yeni, o.k.r === 'a' ? 6 : 4);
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
