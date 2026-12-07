'use strict';
// ================= ÖRNEK DURUMLAR (gerçek deney verisi; /api/durum yoksa kullanılır) =================
const BEDAVA_IS = { kademe: 'bedava', model: 'baidu/ernie-5.5-flash-preview:free', satir: 271, sure_sn: 37.5, maliyet_usd: 0, durum: 'tamam' };
const UCUZ_IS = { kademe: 'ucuz', model: 'deepseek/deepseek-v4.1-flash-1017', satir: 367, sure_sn: 151, maliyet_usd: 0.0076, durum: 'tamam' };
const ORNEK = {
  1: { adim: 1, aktif: null, isler: [BEDAVA_IS], harcanan_usd: 0, tavan_usd: 0.5, bedava: { kalan: 999, limit: 1000 }, toplam_satir: 271 },
  2: { adim: 2, aktif: { kademe: 'ucuz', model: 'deepseek/deepseek-v4.1-flash-1017', satir: 0, sure_sn: 0 }, isler: [BEDAVA_IS], harcanan_usd: 0, tavan_usd: 0.5, bedava: { kalan: 999, limit: 1000 }, toplam_satir: 271 },
  3: { adim: 3, aktif: { kademe: 'ucuz', model: 'deepseek/deepseek-v4.1-flash-1017', satir: 180, sure_sn: 74 }, isler: [BEDAVA_IS], harcanan_usd: 0, tavan_usd: 0.5, bedava: { kalan: 999, limit: 1000 }, toplam_satir: 271 },
  '3a': { adim: 3, aktif: { kademe: 'ucuz', model: 'deepseek/deepseek-v4.1-flash-1017', satir: 0, sure_sn: 36, dusunuyor: true }, isler: [BEDAVA_IS], harcanan_usd: 0, tavan_usd: 0.5, bedava: { kalan: 999, limit: 1000 }, toplam_satir: 271, hata: null },
  4: { adim: 4, aktif: null, isler: [BEDAVA_IS, UCUZ_IS], harcanan_usd: 0.0076, tavan_usd: 0.5, bedava: { kalan: 999, limit: 1000 }, toplam_satir: 638 }
};

// ================= sabitler =================
const SY = '#d4ff3a', TU = '#ff9a3c', BZ = '#9fe8ff', NOTR = '#c8c8c8', KR = 'rgba(232,238,220,';
const KADEME_RENK = { bedava: SY, ucuz: BZ, guclu: TU };
const KADEME_SIRA = ['bedava', 'ucuz', 'guclu'];
const ADIM_AD = { 0: 'BOŞTA', 1: 'PLAN', 2: 'GÖREV KARTI', 3: 'ÇIRAK YAZIYOR', 4: 'USTA DENETLİYOR' };
const TAM_BOY = 554;          // bu satır sayısı = tam kule boyu
const BUYUK_KULE_PX = 380, KUCUK_KULE_PX = 150;
const UX = 900, UY = 540, R = 140;
const YORUNGE = [[330, 2.75], [480, -.62], [640, 2.25], [560, -2.2]];
const TX = 1560, TY = 820;

// ================= yardımcılar =================
const sayi = (v, yedek) => { const n = Number(v); return Number.isFinite(n) ? n : (yedek || 0); };
const anahtar = k => String(k || '').toLocaleLowerCase('tr-TR').replace(/ü/g, 'u').replace(/ç/g, 'c').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ö/g, 'o').trim();
const KADEME_AD = { bedava: 'BEDAVA', ucuz: 'UCUZ', guclu: 'GÜÇLÜ' };
const adlar = {};
const renkOf = k => KADEME_RENK[anahtar(k)] || NOTR;
const buyukHarf = k => KADEME_AD[anahtar(k)] || adlar[anahtar(k)] || String(k || '?').toLocaleUpperCase('tr-TR');
function usd(v) {
  v = sayi(v); if (v === 0) return '0';
  let s = v.toFixed(4).replace(/0+$/, ''); const [a, b = ''] = s.split('.');
  return a + ',' + (b.length < 2 ? b.padEnd(2, '0') : b);
}
const sn = v => { v = sayi(v); return (Number.isInteger(v) ? String(v) : v.toFixed(1)).replace('.', ','); };
function temizle(d) {
  const aktif = d && d.aktif ? { kademe: String(d.aktif.kademe || '?'), model: String(d.aktif.model || ''), satir: Math.max(0, sayi(d.aktif.satir)), sure_sn: sayi(d.aktif.sure_sn), dusunuyor: d.aktif.dusunuyor === true } : null;
  const isler = Array.isArray(d && d.isler) ? d.isler.map(i => ({ kademe: String(i.kademe || '?'), model: String(i.model || ''), satir: Math.max(0, sayi(i.satir)), sure_sn: sayi(i.sure_sn), maliyet_usd: sayi(i.maliyet_usd), durum: String(i.durum || '') })) : [];
  const adim = Math.min(4, Math.max(0, Math.round(sayi(d && d.adim))));
  const b = (d && d.bedava) || {};
  return { adim, aktif, isler, harcanan_usd: sayi(d && d.harcanan_usd), tavan_usd: sayi(d && d.tavan_usd, 0.5) || 0.5,
    bedava: { kalan: sayi(b.kalan), limit: sayi(b.limit, 1000) || 1000 }, toplam_satir: sayi(d && d.toplam_satir),
    hata: d && typeof d.hata === 'string' && d.hata.trim() ? d.hata.trim().slice(0, 160) : null };
}

// ================= çizim =================
const cv = document.getElementById('c'), x = cv.getContext('2d'), yazi = document.getElementById('yazi');
const cizgi = (pts, renk, kal, isik, kapali) => { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); if (kapali) x.closePath();
  x.strokeStyle = renk; x.lineWidth = kal; x.shadowColor = renk; x.shadowBlur = isik || 0; x.stroke(); x.shadowBlur = 0; };
const saydam = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const dondur = ([X, Y, Z], ay, ax) => { const c1 = Math.cos(ay), s1 = Math.sin(ay); [X, Z] = [X * c1 + Z * s1, -X * s1 + Z * c1]; const c2 = Math.cos(ax), s2 = Math.sin(ax); [Y, Z] = [Y * c2 - Z * s2, Y * s2 + Z * c2]; return [X, Y, Z]; };
const proj = (p, cx, cy, f) => { const k = f / (f + p[2]); return [cx + p[0] * k, cy - p[1] * k]; };
const TETRA = [[[0, 1.2, 0], [-1, -.6, -.7], [1, -.6, -.7], [0, -.6, 1.1]], [[0, 1], [0, 2], [0, 3], [1, 2], [2, 3], [3, 1]]];
const OKTA = [[[0, 1, 0], [0, -1, 0], [1.6, 0, 0], [-1.6, 0, 0], [0, 0, .8], [0, 0, -.8]], [[0, 2], [0, 3], [0, 4], [0, 5], [1, 2], [1, 3], [1, 4], [1, 5], [2, 4], [4, 3], [3, 5], [5, 2]]];
const KUP = (() => { const v = []; for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) v.push([a, b, c]); return [v, [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7], [0, 7], [1, 6]]]; })();
const SEKIL = [TETRA, OKTA, KUP, TETRA];
function govde(model, cx, cy, s, ay, ax, renk, kal, isik) { const [v, e] = model; const p = v.map(q => proj(dondur(q.map(z => z * s), ay, ax), cx, cy, 900)); e.forEach(([a, b]) => cizgi([p[a], p[b]], renk, kal, isik)); }

function arkaPlan() {
  x.fillStyle = '#040705'; x.fillRect(0, 0, 1920, 1080);
  let t = 5; const rnd = () => { t = (t * 16807) % 2147483647; return t / 2147483647; };
  for (let i = 0; i < 900; i++) { x.fillStyle = KR + (rnd() * .6 + .1) + ')'; const s = rnd() < .08 ? 2 : 1; x.fillRect(rnd() * 1920, rnd() * 1080, s, s); }
  const PX = 1320, PY = 1240;
  for (let r = 60; r < 2600; r *= 1.22) { x.beginPath(); x.arc(PX, PY, r, 0, Math.PI * 2); x.strokeStyle = KR + '.2)'; x.lineWidth = 1.2; x.stroke(); }
  for (let a = 0; a < 24; a++) { const q = Math.PI + a / 24 * Math.PI; cizgi([[PX, PY], [PX + Math.cos(q) * 2600, PY + Math.sin(q) * 2600]], KR + '.1)', 1); }
}
function kure(parlak, faz) {
  const renk = parlak ? 'rgba(232,255,140,.95)' : 'rgba(212,255,58,.6)', kal = parlak ? 1.6 : 1.1, isik = parlak ? 14 : 4;
  const ay = .5 + faz * .15;
  for (let b = -75; b <= 75; b += 15) { const pts = []; for (let l = 0; l <= 360; l += 6) { const B = b * Math.PI / 180, L = l * Math.PI / 180; pts.push(proj(dondur([R * Math.cos(B) * Math.cos(L), R * Math.sin(B), R * Math.cos(B) * Math.sin(L)], ay, .35), UX, UY, 1600)); } cizgi(pts, renk, kal, isik); }
  for (let l = 0; l < 180; l += 15) { const pts = []; for (let b = 0; b <= 360; b += 6) { const B = b * Math.PI / 180, L = l * Math.PI / 180; pts.push(proj(dondur([R * Math.cos(B) * Math.cos(L), R * Math.sin(B), R * Math.cos(B) * Math.sin(L)], ay, .35), UX, UY, 1600)); } cizgi(pts, renk, kal, isik); }
  [[1.32, .2, 1.25, 3], [1.5, 1.1, .5, 2.5], [1.68, -.6, .9, 2]].forEach(([k, a1, a2, w]) => { const pts = []; for (let l = 0; l <= 360; l += 3) { const L = l * Math.PI / 180; pts.push(proj(dondur([R * k * Math.cos(L), 0, R * k * Math.sin(L)], a1, a2), UX, UY, 1600)); } cizgi(pts, parlak ? '#f0ff9a' : SY, w + (parlak ? 1 : 0), parlak ? 18 : 8); });
  cizgi([[UX, UY - R * 1.95], [UX, UY + R * 1.95]], SY, 2, 6);
  if (parlak) { x.beginPath(); x.arc(UX, UY, R * 2.05, 0, Math.PI * 2); x.strokeStyle = 'rgba(240,255,154,.35)'; x.lineWidth = 10; x.shadowColor = '#f0ff9a'; x.shadowBlur = 40; x.stroke(); x.shadowBlur = 0; }
}
const ROT = -.14, KY = .36;
const yorunge = (r, a) => { const xx = Math.cos(a) * r, yy = Math.sin(a) * r * KY; return [UX + xx * Math.cos(ROT) - yy * Math.sin(ROT), UY + xx * Math.sin(ROT) + yy * Math.cos(ROT)]; };
function kart(cx, cy, olcek) {
  const s = olcek || 1, k = [[-30, -18], [32, -28], [40, 20], [-22, 30]].map(([a, b]) => [cx + a * s, cy + b * s]);
  x.fillStyle = 'rgba(255,154,60,.18)'; x.beginPath(); k.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); x.fill();
  cizgi(k, TU, 2.5, 12, true);
  for (let i = 1; i < 5; i++) { const t = i / 5; cizgi([[k[0][0] + (k[3][0] - k[0][0]) * t + 6 * s, k[0][1] + (k[3][1] - k[0][1]) * t], [k[1][0] + (k[2][0] - k[1][0]) * t - 12 * s, k[1][1] + (k[2][1] - k[1][1]) * t]], TU, 1.2); }
}
function kol(hedef, uzat) {
  const omuz = [UX + R * .9, UY - R * .7];
  const seg = (a, b, w) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L * w, ny = dx / L * w;
    cizgi([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny]], KR + '.9)', 1.5, 4); cizgi([[a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny]], KR + '.9)', 1.5, 4);
    for (let t = 0; t <= 1; t += .08) { const m = [a[0] + dx * t, a[1] + dy * t]; cizgi([[m[0] + nx, m[1] + ny], [m[0] - nx, m[1] - ny]], KR + '.5)', 1); } };
  const dirsek = uzat ? [(omuz[0] + hedef[0]) / 2 + 20, Math.min(omuz[1], hedef[1]) - 150] : [omuz[0] + 50, omuz[1] - 80];
  const el = uzat ? [hedef[0] - 70, hedef[1] - 40] : [omuz[0] + 100, omuz[1] - 30];
  seg(omuz, dirsek, 14); seg(dirsek, el, 10);
  [omuz, dirsek].forEach(p => { x.beginPath(); x.arc(p[0], p[1], 20, 0, Math.PI * 2); x.strokeStyle = KR + '.9)'; x.lineWidth = 1.5; x.stroke(); x.beginPath(); x.arc(p[0], p[1], 8, 0, Math.PI * 2); x.stroke(); });
  cizgi([el, [el[0] + 22, el[1] + (uzat ? -14 : -6)]], KR + '.9)', 2); cizgi([el, [el[0] + 22, el[1] + (uzat ? 14 : 6)]], KR + '.9)', 2);
  return el;
}
function kule(bx, by, satir, renk, boyPx, genis, parlak, tamam) {
  const h = Math.max(4, Math.min(1.15, satir / TAM_BOY) * boyPx), w = genis, d = genis * .37, adim = parlak ? 18 : 12;
  for (let z = 0; z <= h; z += adim) { const ust = z + adim > h; cizgi([[bx - w, by - z], [bx, by - z + d], [bx + w, by - z], [bx, by - z - d]], ust && parlak ? '#ffffff' : renk, ust && parlak ? 2.5 : 1.2, parlak ? 6 : 0, true); }
  [[-w, 0], [0, d], [w, 0], [0, -d]].forEach(([a, b]) => cizgi([[bx + a, by + b], [bx + a, by + b - h]], renk, parlak ? 1.6 : 1, parlak ? 6 : 0));
  if (parlak) for (let z = 0; z < h - adim; z += adim) { cizgi([[bx - w, by - z], [bx, by - z - adim + d]], saydam(renk, .45), 1); cizgi([[bx + w, by - z], [bx, by - z - adim + d]], saydam(renk, .45), 1); }
  if (tamam) cizgi([[bx - w - 10, by - h - d - 12], [bx + w + 10, by - h - d - 12]], renk, 3, 10);
  return [bx, by - h];
}
function ped(bx, by, w, renk) { for (let i = -4; i <= 4; i++) cizgi([[bx + i * w / 4 - w, by + i * w / 8], [bx + i * w / 4 + w, by + i * w / 8 + w / 2]], renk, 1); }

// ================= DOM yazı =================
function yaz(metin, css, sinif) { const d = document.createElement('div'); d.className = 't ' + (sinif || ''); d.style.cssText = css; d.textContent = metin; yazi.appendChild(d); return d; }

// ================= ana çizim =================
function ciz(D, faz) {
  yazi.replaceChildren();
  arkaPlan();
  const adim = D.adim, aktif = (adim === 2 || adim === 3) ? D.aktif : null;
  const sonIs = D.isler.length ? D.isler[D.isler.length - 1] : null;
  const denetlenen = adim === 4 ? sonIs : null;
  const dusun = !!(adim === 3 && aktif && aktif.dusunuyor);

  // birimler: bilinen kademeler + veride görülen diğerleri
  const kademeler = KADEME_SIRA.slice();
  [D.aktif, ...D.isler].forEach(i => { if (!i) return; const k = anahtar(i.kademe); adlar[k] = adlar[k] || String(i.kademe).toLocaleUpperCase('tr-TR'); if (!kademeler.includes(k)) kademeler.push(k); });
  const birim = {};
  kademeler.slice(0, YORUNGE.length).forEach((k, i) => { const [r, a] = YORUNGE[i]; birim[k] = { r, a: a + faz * (i === 1 ? .05 : .03), sekil: SEKIL[i], renk: renkOf(k), ad: k }; });

  // yörüngeler
  Object.values(birim).forEach(b => { const pts = []; for (let a = 0; a <= 360; a += 2) pts.push(yorunge(b.r, a * Math.PI / 180));
    const ak = aktif && anahtar(aktif.kademe) === b.ad; x.setLineDash(ak ? [] : [10, 8]); cizgi(pts, saydam(b.renk, ak ? .75 : .35), ak ? 2 : 1.3, ak ? 8 : 0); x.setLineDash([]); });

  kure(adim === 1 || adim === 4 || adim === 0, faz);

  // önceki işlerin küçük kuleleri (sahada kalır)
  const kucukler = D.isler.filter(i => i !== denetlenen).slice(-8);
  kucukler.forEach((is, k) => {
    const bx = 1260 - k * 74, by = 880, renk = saydam(renkOf(is.kademe), .55);
    ped(bx, by + 6, 30, saydam(renkOf(is.kademe), .18));
    const tp = kule(bx, by, is.satir, renk, KUCUK_KULE_PX, 24, false, true);
    yaz(String(is.satir), `left:${tp[0] - 30}px;top:${tp[1] - 40}px;width:60px;text-align:center;color:${renkOf(is.kademe)};font-size:18px;opacity:.8`, 'ek');
  });
  if (kucukler.length) yaz('BİTEN İŞLER', `left:${1260 - (kucukler.length - 1) * 74 - 40}px;top:902px;color:${KR}.6)`, 'ek');

  // büyük kule alanı
  ped(TX, TY + 44, 88, 'rgba(159,232,255,.22)');
  let tepe = null;
  if (adim === 3 && aktif && !dusun) tepe = kule(TX, TY, aktif.satir, renkOf(aktif.kademe), BUYUK_KULE_PX, 60, true, false);
  if (adim === 4 && denetlenen) tepe = kule(TX, TY, denetlenen.satir, saydam(renkOf(denetlenen.kademe), .85), BUYUK_KULE_PX, 60, false, true);
  if (!tepe) { x.setLineDash([6, 8]); cizgi([[TX - 60, TY], [TX, TY + 22], [TX + 60, TY], [TX, TY - 22]], 'rgba(159,232,255,.4)', 1.5, 0, true); x.setLineDash([]);
    yaz(dusun ? 'YAPI ALANI · HAZIR' : 'YAPI ALANI · BOŞ', `left:${TX - 90}px;top:${TY + 70}px;color:${dusun ? BZ : KR + '.5)'}`, 'ek'); }

  // birimleri çiz
  Object.values(birim).forEach(b => {
    const p = yorunge(b.r, b.a), ak = aktif && anahtar(aktif.kademe) === b.ad;
    if (ak) for (let i = 1; i < 9; i++) { const q = yorunge(b.r, b.a - i * .045); x.fillStyle = saydam(b.renk, .6 - i * .06); x.beginPath(); x.arc(q[0], q[1], 7 - i * .6, 0, Math.PI * 2); x.fill(); }
    govde(b.sekil, p[0], p[1], ak ? 46 : 32, .5 + faz * .3, .3, ak ? b.renk : saydam(b.renk, .45), ak ? 2.6 : 1.6, ak ? 18 : 0);
    if (ak && dusun) { const nb = (faz * 4) % 1; for (let k = 0; k < 4; k++) { const rr = 60 + ((k / 4 + nb) % 1) * 90; x.beginPath(); x.arc(p[0], p[1], rr, 0, Math.PI * 2); x.strokeStyle = saydam(b.renk, .85 - ((k / 4 + nb) % 1) * .7); x.lineWidth = 3; x.shadowColor = b.renk; x.shadowBlur = 16; x.stroke(); x.shadowBlur = 0; } }
    b.p = p;
  });

  // adım 2: kol uzanır, kart çırağa gider · adım 1/3/4: kol toplu
  if (adim === 2 && aktif && birim[anahtar(aktif.kademe)]) { const h = birim[anahtar(aktif.kademe)].p; const el = kol(h, true); kart(el[0] + 50, el[1] - 6, 1.1);
    x.setLineDash([4, 8]); cizgi([[el[0] + 50, el[1] + 20], [h[0], h[1] - 30]], TU, 2, 8); x.setLineDash([]); }
  else kol(null, false);
  if (adim === 1) { kart(UX + 70, UY - R * 1.95 - 20, 1); yaz('GÖREV KARTI YAZILIYOR', `left:${UX + 130}px;top:${UY - R * 1.95 - 34}px;color:${TU}`, 'ek'); }

  // adım 3: kod ışını + çırağın üstünde kart
  if (dusun && birim[anahtar(aktif.kademe)]) { const h = birim[anahtar(aktif.kademe)].p; kart(h[0] - 6, h[1] - 64, .6); }
  if (adim === 3 && aktif && tepe) { const h = birim[anahtar(aktif.kademe)].p, renk = renkOf(aktif.kademe);
    kart(h[0] - 6, h[1] - 64, .6);
    cizgi([[h[0] + 30, h[1] + 10], tepe], renk, 6, 30); cizgi([[h[0] + 30, h[1] + 10], tepe], '#ffffff', 2, 10);
    for (let i = 0; i < 9; i++) { const t = .15 + i * .09, m = [h[0] + 30 + (tepe[0] - h[0] - 30) * t, h[1] + 10 + (tepe[1] - h[1] - 10) * t]; x.fillStyle = '#fff'; x.fillRect(m[0] - 9, m[1] - 18 + (i % 3) * 4, 6 + (i * 7) % 14, 2); } }
  // adım 4: ustadan kuleye denetim tarama ışını
  if (adim === 4 && tepe) {
    const k = [UX + R * 1.1, UY - R * .2];
    x.fillStyle = 'rgba(240,255,154,.10)'; x.beginPath(); x.moveTo(...k); x.lineTo(TX - 90, tepe[1] - 30); x.lineTo(TX + 90, TY + 30); x.closePath(); x.fill();
    cizgi([k, [TX - 90, tepe[1] - 30]], '#f0ff9a', 1.5, 10); cizgi([k, [TX + 90, TY + 30]], '#f0ff9a', 1.5, 10);
    const ty = tepe[1] + (TY - tepe[1]) * .45; cizgi([[TX - 100, ty], [TX + 100, ty]], '#f0ff9a', 3, 18);
  }

  // ---- etiketler ----
  yaz('USTA · CLAUDE', `left:${UX - 610}px;top:${UY - 330}px;font-size:40px;color:${SY}`, 'hud');
  const ustaAlt = dusun ? 'ŞEK. 1 · ÇIRAK DÜŞÜNÜYOR, BEKLİYOR' : { 0: 'BOŞTA · YENİ İŞ BEKLİYOR', 1: 'ŞEK. 1 · PLANLIYOR · İŞİ BÖLÜYOR', 2: 'ŞEK. 1 · GÖREV KARTINI UZATIYOR', 3: 'ŞEK. 1 · ÇIRAĞI İZLİYOR', 4: 'ŞEK. 1 · DENETLİYOR' }[adim];
  yaz(ustaAlt, `left:${UX - 610}px;top:${UY - 282}px;color:${SY}`, 'ek');
  cizgi([[UX - 330, UY - 260], [UX - R * .7, UY - R * .6]], SY, 1.2);
  Object.values(birim).forEach(b => {
    const ak = aktif && anahtar(aktif.kademe) === b.ad;
    const biten = D.isler.filter(i => anahtar(i.kademe) === b.ad).reduce((t, i) => t + i.satir, 0);
    let durum = biten ? `BEKLİYOR · ${biten} SATIR` : 'BEKLİYOR';
    if (ak) durum = adim === 2 ? 'GÖREV KARTINI ALIYOR' : dusun ? `DÜŞÜNÜYOR · ${sn(aktif.sure_sn)} sn` : `YAZIYOR · ${aktif.satir} SATIR`;
    if (denetlenen && anahtar(denetlenen.kademe) === b.ad) durum = 'TESLİM ETTİ · DENETİMDE';
    const sol = b.p[0] < UX;
    yaz(buyukHarf(b.ad), `left:${sol ? b.p[0] - 250 : b.p[0] + 50}px;top:${b.p[1] - (ak ? 110 : 80)}px;font-size:${ak ? 44 : 26}px;color:${b.renk};opacity:${ak ? 1 : .75}`, 'hud');
    yaz(durum, `left:${sol ? b.p[0] - 250 : b.p[0] + 50}px;top:${b.p[1] - (ak ? 58 : 46)}px;color:${b.renk};opacity:${ak ? 1 : .75}`, 'ek');
  });
  if (tepe && adim === 3) { yaz(`${aktif.satir} SATIR`, `left:${TX + 80}px;top:${tepe[1] - 30}px;font-size:34px;color:${renkOf(aktif.kademe)}`, 'hud blink'); yaz('ŞEK. 3 · YÜKSELİYOR', `left:${TX + 80}px;top:${tepe[1] + 12}px;color:${renkOf(aktif.kademe)}`, 'ek'); }
  if (tepe && adim === 4) { yaz(`${denetlenen.satir} SATIR`, `left:${TX + 80}px;top:${tepe[1] - 30}px;font-size:34px;color:#f0ff9a`, 'hud'); yaz('TAMAM · DENETİMDE', `left:${TX + 80}px;top:${tepe[1] + 12}px;color:#f0ff9a`, 'ek'); }

  // ---- terminal günlüğü (veriden) ----
  const satirlar = [`adım ${adim}/4 ${dusun ? 'ÇIRAK DÜŞÜNÜYOR' : ADIM_AD[adim]}`];
  if (D.aktif) satirlar.push(`aktif ${buyukHarf(D.aktif.kademe)}`, `  ${D.aktif.model}`, `  ${D.aktif.satir} satır · ${sn(D.aktif.sure_sn)} sn`);
  satirlar.push('', 'biten işler:');
  D.isler.slice(-6).forEach(i => satirlar.push(`  ${buyukHarf(i.kademe).padEnd(7)} ${String(i.satir).padStart(4)}  ${sn(i.sure_sn).padStart(5)} sn  ${usd(i.maliyet_usd)} $`));
  satirlar.push('', `kese    ${usd(D.harcanan_usd)} / ${usd(D.tavan_usd)} $`, `bedava  ${D.bedava.kalan} / ${D.bedava.limit}`);
  const g = yaz(satirlar.join('\n'), `left:46px;top:300px;color:${TU};opacity:.6`, 'gunluk'); g.classList.remove('t');

  // ---- HUD ----
  const skor = D.toplam_satir + (aktif && adim === 3 ? aktif.satir : 0);
  yaz('SKOR', `left:46px;top:30px;font-size:24px;color:${SY}`, 'hud'); yaz(String(skor), `left:44px;top:58px;font-size:74px;color:${SY}`, 'hud'); yaz('SATIR', `left:48px;top:138px;color:${SY}`, 'ek');
  yaz('KREDİ', `left:420px;top:30px;font-size:24px;color:${TU}`, 'hud'); yaz(`${usd(D.harcanan_usd)} $`, `left:418px;top:58px;font-size:74px;color:${TU}`, 'hud'); yaz(`/ ${usd(D.tavan_usd)} $ GÜNLÜK TAVAN`, `left:422px;top:138px;color:${TU}`, 'ek');
  yaz('ENERJİ', `left:900px;top:30px;font-size:24px;color:${BZ}`, 'hud'); yaz(String(D.bedava.kalan), `left:898px;top:58px;font-size:74px;color:${BZ}`, 'hud'); yaz(`/ ${D.bedava.limit} BEDAVA İSTEK`, `left:902px;top:138px;color:${BZ}`, 'ek');
  const cubuk = (l, t, oran, renk) => { for (let i = 0; i < 50; i++) { x.fillStyle = i < Math.round(oran * 50) ? renk : 'rgba(232,238,220,.15)'; x.fillRect(l + i * 7, t, 4, 10); } };
  cubuk(422, 164, D.harcanan_usd / D.tavan_usd, TU); cubuk(902, 164, D.bedava.kalan / D.bedava.limit, BZ);
  yaz(`SEVİYE ${adim} / 4`, `right:46px;top:30px;font-size:24px;color:${SY};text-align:right`, 'hud');
  yaz(dusun ? 'ÇIRAK DÜŞÜNÜYOR' : ADIM_AD[adim], `right:44px;top:62px;font-size:50px;color:#fff6c8;text-align:right`, 'hud blink');
  const oyuncu = D.aktif ? `OYUNCU: ${buyukHarf(D.aktif.kademe)} · ${D.aktif.model}` : 'OYUNCU: USTA · CLAUDE';
  yaz(oyuncu, `right:48px;top:124px;color:${D.aktif ? renkOf(D.aktif.kademe) : SY};text-align:right`, 'ek');

  if (D.hata) { const h = yaz('HATA · ' + D.hata, `left:46px;top:184px;color:#ff4d4d;font-size:18px;max-width:1300px;overflow:hidden;text-overflow:ellipsis`, 'ek'); h.style.opacity = '1'; }

  // birim ikonları (alt sol)
  const ikonlar = Object.values(birim).slice(0, 3);
  if (aktif && !ikonlar.some(b => b.ad === anahtar(aktif.kademe)) && birim[anahtar(aktif.kademe)]) ikonlar[2] = birim[anahtar(aktif.kademe)];
  ikonlar.forEach((b, i) => {
    const ak = aktif && anahtar(aktif.kademe) === b.ad, cx = 70 + i * 250;
    govde(b.sekil, cx, 968, 18, .6, .3, ak ? b.renk : saydam(b.renk, .5), ak ? 2 : 1.4, ak ? 10 : 0);
    const biten = D.isler.filter(q => anahtar(q.kademe) === b.ad).reduce((t, q) => t + q.satir, 0);
    yaz(buyukHarf(b.ad), `left:${cx + 38}px;top:${ak ? 940 : 948}px;font-size:${ak ? 36 : 26}px;color:${b.renk};opacity:${ak ? 1 : .7}`, 'hud');
    yaz(ak ? (adim === 2 ? 'KART ALIYOR' : dusun ? `DÜŞÜNÜYOR · ${sn(aktif.sure_sn)} sn` : `YAZIYOR · ${aktif.satir}`) : `BEKLİYOR · ${biten}`, `left:${cx + 38}px;top:982px;color:${b.renk};opacity:${ak ? 1 : .7}`, 'ek');
  });

  // seviye haritası
  let sx = 880;
  for (let i = 1; i <= 4; i++) {
    const d = i < adim ? 'b' : i === adim ? 's' : 'k';
    const renk = d === 'b' ? SY : d === 's' ? '#fff6c8' : 'rgba(232,238,220,.4)';
    x.font = '900 20px Nokta'; x.fillStyle = renk; x.fillText(String(i), sx - (d === 's' ? 36 : 30) - 12, 997);
    x.beginPath(); x.arc(sx, 990, d === 's' ? 24 : 15, 0, Math.PI * 2); x.strokeStyle = renk; x.lineWidth = 2.5; x.shadowColor = renk; x.shadowBlur = d === 'k' ? 0 : 14; x.stroke(); x.shadowBlur = 0;
    if (d !== 'k') { x.fillStyle = renk; x.beginPath(); x.arc(sx, 990, d === 's' ? 13 : 7, 0, Math.PI * 2); x.fill(); }
    yaz(ADIM_AD[i], `left:${sx - 18}px;top:1024px;font-size:${d === 's' ? 21 : 18}px;color:${renk}`, 'hud' + (d === 's' ? ' blink' : ''));
    if (i < 4) { x.setLineDash(d === 'b' ? [] : [6, 6]); cizgi([[sx + 28, 990], [sx + 262 - 28, 990]], d === 'b' ? SY : 'rgba(232,238,220,.4)', 2); x.setLineDash([]); }
    sx += 262;
  }
}

// ================= veri akışı =================
const kareNo = (() => { const k = new URLSearchParams(location.search).get('kare'); return ORNEK[k] ? k : '3'; })();
const kareModu = new URLSearchParams(location.search).has('kare');
let durum = temizle(ORNEK[kareNo]), canli = false;
async function getir() {
  try { const r = await fetch('/api/durum', { cache: 'no-store', headers: { 'X-Isci-Belirtec': (document.querySelector('meta[name="isci-belirtec"]') || {}).content || '' } }); if (!r.ok) throw new Error(r.status); durum = temizle(await r.json()); canli = true; document.body.classList.add('canli'); }
  catch (e) { canli = false; }
}
function dongu() { ciz(durum, performance.now() / 4000); }
document.fonts.load('900 20px Nokta').then(() => document.fonts.load('20px MonoB')).then(async () => {
  if (kareModu) { ciz(durum, 0); return; }          // ekran görüntüsü için kararlı kare
  await getir();
  if (!canli) { ciz(durum, 0); return; }
  setInterval(getir, 1000);
  setInterval(dongu, 100);
});
