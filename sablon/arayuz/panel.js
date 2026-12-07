'use strict';
// ================= ETKİLEŞİM: oda panelleri, panelden iş verme, ayarlar =================
// index.html'deki ODALAR, secili, ham, durum, canli, BELIRTEC, KADEME_AD, KAPI_AD, usd, sn, getir kullanılır.
// Sunucudan ve modelden gelen her metin textContent ile basılır (innerHTML yok).
const PANEL = document.getElementById('panel');
const ADIM_AD = { plan: 'PLAN', kart: 'GÖREV KARTI', yaziyor: 'ÇIRAK YAZIYOR', denetim: 'USTA DENETLİYOR', bitti: 'BİTTİ', hata: 'HATA' };
const RENK = { bedava: '#58d854', ucuz: '#3cbcfc', guclu: '#fc7460' };
const KART_ETIKET = /^(AMAÇ|GİRDİ|ÇIKTI|YAPMA):\s*/;
const taslak = {};
let oncekiCalisiyor = false;

function el(etiket, sinif, metin) {
  const d = document.createElement(etiket);
  if (sinif) d.className = sinif;
  if (metin !== undefined && metin !== null) d.textContent = String(metin);
  return d;
}

async function api(yol, govde) {
  const secenek = { cache: 'no-store', headers: { 'X-Isci-Belirtec': BELIRTEC } };
  if (govde !== undefined) {
    secenek.method = 'POST';
    secenek.headers['Content-Type'] = 'application/json';
    secenek.body = JSON.stringify(govde);
  }
  const r = await fetch(yol, secenek);
  let j = null;
  try { j = await r.json(); } catch (e) { j = null; }
  if (!r.ok) throw new Error(j && typeof j.hata === 'string' ? j.hata.slice(0, 200) : 'sunucu ' + r.status);
  return j;
}

const saat = iso => { const t = new Date(iso); return isNaN(t) ? '--:--:--' : t.toLocaleTimeString('tr-TR', { hour12: false }); };
const metin = (v, sinir) => String(v === undefined || v === null ? '' : v).slice(0, sinir || 300);

function baslik(yazi, renk) {
  const b = el('div', 'p-bas'), t = el('span', '', yazi);
  t.style.color = renk;
  b.append(t, el('span', 'p-esc', 'ESC · kapat'));
  return b;
}
const bolum = ad => el('div', 'p-bolum', ad);

// ---------------- açma / kapama ----------------
function panelKapat() { secili = null; PANEL.hidden = true; PANEL.replaceChildren(); }

function panelAc(ad) {
  if (!ham || !ham.odalar) return;
  secili = ad;
  PANEL.hidden = false;
  if (ad === 'usta') ustaCiz({ adimlar: ham.usta });
  else if (ad === 'ayar') ayarCiz(ham.ayar || {});
  else cirakCiz(ham.odalar[ad] || {});
}

// ---------------- çırak odası ----------------
function cirakCiz(v) {
  if (secili !== v.kademe) return;
  const k = v.kademe;
  const parca = [baslik(`${KADEME_AD[k] || '?'} ÇIRAK`, RENK[k]), bolum('MODELLER · SIRAYLA')];
  (Array.isArray(v.modeller) ? v.modeller : []).slice(0, 5).forEach((m, i) => parca.push(el('div', 'p-model', `${i + 1}. ${metin(m, 120)}`)));
  parca.push(el('div', 'p-satir', `BUGÜN: ${sayi(v.bugun_is)} iş · ${usd(v.bugun_usd)} $`));
  parca.push(...isVerKutusu(k), ...sonIsParcasi(v.son_is));
  PANEL.replaceChildren(...parca);
  canliGuncelle();
}

function isVerKutusu(k) {
  const kutu = el('textarea', 'p-yazi');
  Object.assign(kutu, { maxLength: 4000, rows: 2, spellcheck: false, placeholder: 'görevi yaz…', value: taslak[k] || '' });
  kutu.id = 'p-gorev';
  kutu.addEventListener('input', () => { taslak[k] = kutu.value; });
  const dugme = el('button', 'p-dugme', 'İŞİ VER');
  dugme.id = 'p-ver';
  dugme.addEventListener('click', () => isVer(k, kutu, dugme));
  const canliSatir = el('div', 'p-canli', '');
  canliSatir.id = 'p-canli';
  const sira = el('div', 'p-sira');
  sira.append(dugme, canliSatir);
  return [bolum('YENİ İŞ VER'), kutu, sira];
}

function kartSatiri(satir) {
  const d = el('div', 'p-kart'), m = satir.match(KART_ETIKET);
  if (m) d.append(el('b', '', m[1] + ': '), document.createTextNode(satir.slice(m[0].length)));
  if (m && m[1] !== 'AMAÇ') d.classList.add('tek');  // amaç iki satır, diğerleri tek satır
  else d.textContent = satir;
  return d;
}

function sonIsParcasi(s) {
  if (!s) return [bolum('SON İŞ'), el('div', 'p-bos', 'bu çırak henüz iş yapmadı')];
  const durumAd = s.durum === 'tamam' ? 'TAMAM' : 'BAŞARISIZ';
  const parca = [bolum(`SON İŞ · ${saat(s.zaman)}`),
    el('div', 'p-satir', `${durumAd} · ${sn(s.sure_sn)} sn · ${usd(s.maliyet_usd)} $ · ${sayi(s.satir)} satır`)];
  metin(s.kart, 4400).split('\n').filter(x => x.trim()).slice(0, 4).forEach(x => parca.push(kartSatiri(x)));
  const dosyalar = Array.isArray(s.dosyalar) ? s.dosyalar : [];
  parca.push(bolum('YAZDIĞI DOSYALAR'));
  if (!dosyalar.length) parca.push(el('div', 'p-bos', 'dosya yok'));
  dosyalar.slice(0, 5).forEach(d => {
    const satir = el('div', 'p-dosya');
    satir.append(el('span', '', metin(d.yol, 120)), el('span', '', d.satir === null || d.satir === undefined ? '' : `${sayi(d.satir)} satır`));
    parca.push(satir);
  });
  return parca;
}

async function isVer(k, kutu, dugme) {
  const gorev = kutu.value.trim();
  if (!gorev) { kutu.focus(); return; }
  dugme.disabled = true;
  canliYaz('GÖNDERİLİYOR…', '');
  try {
    await api('/api/ver', { kademe: k, gorev });  // klasör: sunucu kaynak klasörü seçer
    kutu.disabled = true;
    oncekiCalisiyor = true;
    getir();
  } catch (e) {
    canliYaz('HATA · ' + e.message, 'kirmizi');
    dugme.disabled = false;
  }
}

function canliYaz(yazi, renk) {
  const d = document.getElementById('p-canli');
  if (!d) return;
  d.textContent = yazi;
  d.className = 'p-canli' + (renk ? ' ' + renk : '');
}

// panelden verilen işin anlık durumu (her saniye /api/durum ile gelir)
function canliGuncelle() {
  const p = (ham && ham.panel) || {}, a = ham && ham.aktif;
  const dugme = document.getElementById('p-ver'), kutu = document.getElementById('p-gorev');
  if (dugme) dugme.disabled = p.calisiyor === true;
  if (kutu) kutu.disabled = p.calisiyor === true;
  if (p.kademe !== secili) { canliYaz('', ''); return; }
  if (p.calisiyor) {
    if (!a) canliYaz('ÇIRAK BAŞLIYOR…', '');
    else canliYaz(a.dusunuyor ? `DÜŞÜNÜYOR · ${sn(a.sure_sn)} sn` : `YAZIYOR · ${sayi(a.satir)} satır · ${sn(a.sure_sn)} sn`, '');
  } else if (p.hata) canliYaz('HATA · ' + metin(p.hata, 200), 'kirmizi');
  else if (p.sonuc) canliYaz(`BİTTİ · ${usd(p.sonuc.maliyet_usd)} $ · ${sn(p.sonuc.sure_sn)} sn`, 'yesil');
}

// index.html'deki getir() her saniye çağırır
// panel verisi /api/durum yanıtında gelir (tek istek); çırak paneli yalnız iş bitince yeniden çizilir
let sonUsta = '';
function panelDurum() {
  const calisiyor = !!(ham && ham.panel && ham.panel.calisiyor);
  if (oncekiCalisiyor && !calisiyor) {
    const k = ham.panel.kademe;
    taslak[k] = '';
    if (secili === k && ham.odalar) cirakCiz(ham.odalar[k]);
  }
  oncekiCalisiyor = calisiyor;
  if (secili && secili !== 'usta' && secili !== 'ayar') canliGuncelle();
  const ustaMetni = JSON.stringify(ham.usta || []) + durum.adim;
  if (secili === 'usta' && ustaMetni !== sonUsta) { sonUsta = ustaMetni; ustaCiz({ adimlar: ham.usta }); }
}

// ---------------- usta balkonu ----------------
function ustaCiz(v) {
  if (secili !== 'usta') return;
  const a = durum.adim, parca = [baslik('USTA · CLAUDE', '#fca044'), bolum('ŞU AN'),
    el('div', 'p-satir', a ? `${a} ${KAPI_AD[a - 1]}` : 'boşta, yeni iş bekliyor'), bolum('ADIM GÜNLÜĞÜ')];
  const adimlar = Array.isArray(v && v.adimlar) ? v.adimlar.slice(-9) : [];
  if (!adimlar.length) parca.push(el('div', 'p-bos', 'henüz adım yok'));
  adimlar.forEach(s => {
    const satir = el('div', 'p-adim'), ad = el('span', 'ad', ADIM_AD[s.adim] || metin(s.adim, 20));
    if (s.adim === 'hata') ad.style.color = '#ff5a4f';
    const ek = [s.kademe ? (KADEME_AD[s.kademe] || metin(s.kademe, 20)) : '', metin(s.ayrinti, 120)].filter(Boolean).join(' · ');
    satir.append(el('span', 'p-saat', saat(s.zaman)), ad, el('span', 'ek', ek));
    parca.push(satir);
  });
  PANEL.replaceChildren(...parca);
}

// ---------------- ayarlar (altına tıklayınca) ----------------
function ayarCiz(v) {
  if (secili !== 'ayar') return;
  const tavan = el('input', 'p-giris');
  Object.assign(tavan, { value: usd(v.gunluk_tavan_usd), maxLength: 8, inputMode: 'decimal', spellcheck: false, id: 'p-tavan' });
  const sira = el('div', 'p-sira');
  sira.append(tavan, el('span', 'p-satir', '$ · dolunca çırak durur'));
  const parca = [baslik('AYARLAR', '#fca044'), bolum('GÜNLÜK TAVAN'), sira];
  const kutular = {};
  ['bedava', 'ucuz', 'guclu'].forEach(k => {
    const liste = (v.kademeler && Array.isArray(v.kademeler[k])) ? v.kademeler[k] : [];
    const kutu = el('textarea', 'p-yazi p-model');
    Object.assign(kutu, { rows: Math.max(1, Math.min(3, liste.length)), spellcheck: false, value: liste.join('\n'), id: 'p-model-' + k });
    kutular[k] = kutu;
    parca.push(bolum(`${KADEME_AD[k]} · MODELLER (SATIR SATIR, SIRAYLA)`), kutu);
  });
  const dugme = el('button', 'p-dugme', 'KAYDET'), alt = el('div', 'p-sira'), canliSatir = el('div', 'p-canli', '');
  dugme.id = 'p-kaydet'; canliSatir.id = 'p-canli';
  dugme.addEventListener('click', () => ayarKaydet(tavan, kutular, dugme));
  alt.append(dugme, canliSatir);
  parca.push(alt);
  PANEL.replaceChildren(...parca);
}

async function ayarKaydet(tavan, kutular, dugme) {
  const deger = Number(tavan.value.replace(',', '.').trim());
  const kademeler = {};
  Object.entries(kutular).forEach(([k, kutu]) => { kademeler[k] = kutu.value.split('\n').map(x => x.trim()).filter(Boolean); });
  dugme.disabled = true;
  try {
    const j = await api('/api/ayar', { gunluk_tavan_usd: deger, kademeler });
    canliYaz('KAYDEDİLDİ', 'yesil');
    tavan.value = usd(j.veri.gunluk_tavan_usd);
    getir();
  } catch (e) {
    canliYaz('HATA · ' + e.message, 'kirmizi');
  }
  dugme.disabled = false;
}

// ---------------- fare ve klavye ----------------
const odaBul = e => { const lx = e.clientX / 6, ly = e.clientY / 6; return ODALAR.find(o => lx >= o.x0 && lx <= o.x1 && ly >= o.y0 && ly <= o.y1) || null; };
document.addEventListener('click', e => {
  if (!ham || PANEL.contains(e.target)) return;  // tek bir yoklama düşse de tıklama çalışsın
  const oda = odaBul(e);
  if (oda && oda.ad !== secili) panelAc(oda.ad);
  else if (!oda && secili) panelKapat();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && secili) panelKapat(); });
document.addEventListener('mousemove', e => { if (!PANEL.contains(e.target)) document.body.style.cursor = ham && odaBul(e) ? 'pointer' : ''; });
