'use strict';
// ================= ÖRNEK DURUMLAR (canli.html ile aynı; gerçek deney verisi) =================
const BEDAVA_IS = { kademe: 'bedava', model: 'baidu/ernie-5.5-flash-preview:free', satir: 271, sure_sn: 37.5, maliyet_usd: 0, durum: 'tamam' };
const UCUZ_IS = { kademe: 'ucuz', model: 'deepseek/deepseek-v4.1-flash-1017', satir: 367, sure_sn: 151, maliyet_usd: 0.0076, durum: 'tamam' };
const ORNEK = {
  1: { adim: 1, aktif: null, isler: [BEDAVA_IS], harcanan_usd: 0, tavan_usd: 0.5, bedava: { kalan: 999, limit: 1000 }, toplam_satir: 271, hata: null },
  2: { adim: 2, aktif: { kademe: 'ucuz', model: 'deepseek/deepseek-v4.1-flash-1017', satir: 0, sure_sn: 0, dusunuyor: false }, isler: [BEDAVA_IS], harcanan_usd: 0, tavan_usd: 0.5, bedava: { kalan: 999, limit: 1000 }, toplam_satir: 271, hata: null },
  '3a': { adim: 3, aktif: { kademe: 'ucuz', model: 'deepseek/deepseek-v4.1-flash-1017', satir: 0, sure_sn: 36, dusunuyor: true }, isler: [BEDAVA_IS], harcanan_usd: 0, tavan_usd: 0.5, bedava: { kalan: 999, limit: 1000 }, toplam_satir: 271, hata: null },
  3: { adim: 3, aktif: { kademe: 'ucuz', model: 'deepseek/deepseek-v4.1-flash-1017', satir: 180, sure_sn: 74, dusunuyor: false }, isler: [BEDAVA_IS], harcanan_usd: 0, tavan_usd: 0.5, bedava: { kalan: 999, limit: 1000 }, toplam_satir: 271, hata: null },
  4: { adim: 4, aktif: null, isler: [BEDAVA_IS, UCUZ_IS], harcanan_usd: 0.0076, tavan_usd: 0.5, bedava: { kalan: 999, limit: 1000 }, toplam_satir: 638, hata: null }
};

// ================= doğrulama ve biçim =================
const sayi = (v, yedek) => { const n = Number(v); return Number.isFinite(n) ? n : (yedek || 0); };
const anahtar = k => String(k || '').toLocaleLowerCase('tr-TR').replace(/ü/g, 'u').replace(/ç/g, 'c').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ö/g, 'o').trim();
const KADEME_AD = { bedava: 'BEDAVA', ucuz: 'UCUZ', guclu: 'GÜÇLÜ' };
const adOf = k => KADEME_AD[anahtar(k)] || String(k || '?').toLocaleUpperCase('tr-TR');
function usd(v) { v = sayi(v); if (v === 0) return '0'; const s = v.toFixed(4).replace(/0+$/, ''); const [a, b = ''] = s.split('.'); return a + ',' + (b.length < 2 ? b.padEnd(2, '0') : b); }
const sn = v => { v = sayi(v); return (Number.isInteger(v) ? String(v) : v.toFixed(1)).replace('.', ','); };
function temizle(d) {
  const aktif = d && d.aktif ? { kademe: String(d.aktif.kademe || '?'), model: String(d.aktif.model || ''), satir: Math.max(0, sayi(d.aktif.satir)), sure_sn: sayi(d.aktif.sure_sn), dusunuyor: d.aktif.dusunuyor === true } : null;
  const isler = Array.isArray(d && d.isler) ? d.isler.map(i => ({ kademe: String(i.kademe || '?'), model: String(i.model || ''), satir: Math.max(0, sayi(i.satir)), sure_sn: sayi(i.sure_sn), maliyet_usd: sayi(i.maliyet_usd), durum: String(i.durum || '') })) : [];
  const b = (d && d.bedava) || {};
  return { adim: Math.min(4, Math.max(0, Math.round(sayi(d && d.adim)))), aktif, isler,
    harcanan_usd: sayi(d && d.harcanan_usd), tavan_usd: sayi(d && d.tavan_usd, 0.5) || 0.5,
    bedava: { kalan: sayi(b.kalan), limit: sayi(b.limit, 1000) || 1000 }, toplam_satir: sayi(d && d.toplam_satir),
    hata: d && typeof d.hata === 'string' && d.hata.trim() ? d.hata.trim().slice(0, 160) : null };
}

// ================= palet ve temel çizim (mantıksal 320x180, 6x) =================
const cv = document.getElementById('c'), x = cv.getContext('2d'), yazi = document.getElementById('yazi');
const OL = '#0c0810', K = '#000000', W = '#fcfcfc';
const G1 = '#2c2c2c', G2 = '#6c6c6c', G3 = '#a8a8a8';
const GR0 = '#002400', GR1 = '#00501c', GR2 = '#0a7a30', GR3 = '#3aa85a', MOS = '#8ac830';
const O1 = '#881400', O2 = '#c84c0c', O3 = '#fca044', O4 = '#fce0a8';
const P1 = '#2c1888', P2 = '#6844fc', P3 = '#9878f8';
const R1 = '#7a0c00', B1 = '#0050a8', B2 = '#2878c0', B3 = '#78b8e8';
const NOTR = '#a0a0a0';
let tohum = 19;
const rnd = () => { tohum = (tohum * 16807) % 2147483647; return tohum / 2147483647; };
const nok = (a, b, c) => { x.fillStyle = c; x.fillRect(a, b, 1, 1); };
const kutu = (a, b, w, h, c) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

function yosunluTugla(tx, ty, h) {
  for (let py = 0; py < (h || 16); py++) for (let px = 0; px < 16; px++) {
    const kay = (Math.floor(py / 4) % 2) * 4; let c;
    if (py % 4 === 3 || (px + kay) % 8 === 7) c = K; else if (py % 4 === 0) c = GR1; else if (py % 4 === 2) c = GR0; else c = GR1;
    if ((px + kay) % 8 === 0 && py % 4 !== 3) c = GR2;
    if (c === GR1 && (px + py) % 2 === 0 && rnd() < .45) c = GR0;
    if (py % 4 === 0 && rnd() < .1) c = MOS;
    nok(tx + px, ty + py, c);
  }
}
function oymaTas(tx, ty, h) {
  const H = h || 16;
  for (let py = 0; py < H; py++) for (let px = 0; px < 16; px++) {
    let c = O2;
    if (py === 0) c = O4; else if (py === 1 || px === 0) c = O3; else if (py >= H - 2 || px === 15) c = O1;
    else { const d = Math.abs(px - 7.5) + Math.abs(py - (H - 1) / 2) * 16 / H; if (d >= 4.5 && d < 5.5) c = O1; else if (d < 1.5) c = O1; else if ((px + py) % 2 === 0 && rnd() < .15) c = O1; }
    nok(tx + px, ty + py, c);
  }
}
function griTas(tx, ty, h) {
  for (let py = 0; py < (h || 16); py++) for (let px = 0; px < 16; px++) {
    const kay = py < 8 ? 0 : 8; let c;
    if (py % 8 === 7 || (px + kay) % 16 === 15) c = K; else if (py % 8 === 0 || (px + kay) % 16 === 0) c = G3; else if (py % 8 === 6) c = G1;
    else c = (px + py) % 2 === 0 && rnd() < .3 ? G1 : G2;
    nok(tx + px, ty + py, c);
  }
}
const doldur = (fn, x0, y0, kolon, satir, h) => { for (let r = 0; r < satir; r++) for (let k = 0; k < kolon; k++) fn(x0 + k * 16, y0 + r * 16, h); };
function kemer(x0, y0, w, h, fn) { const r = w / 2; for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) { if (py >= r || Math.hypot(px + .5 - r, py + .5 - r) <= r) { const c = fn(px, py, w, h); if (c) nok(x0 + px, y0 + py, c); } } }
function pencere(x0, y0, w, h) {
  kemer(x0 - 1, y0 - 1, w + 2, h + 1, () => R1);
  kemer(x0, y0, w, h, (px, py) => (px === Math.floor(w / 2) || py === Math.floor(h * .55)) ? R1 : ((px + py) % 2 === 0 ? B1 : '#06204a'));
}
function parmaklik(x0, y0, w, h) { for (let px = 0; px < w; px++) for (let py = 0; py < h; py++) { const m = px % 4; if (m === 0) nok(x0 + px, y0 + py, P3); else if (m === 1) nok(x0 + px, y0 + py, P2); if (py % 8 === 3 && m > 1) nok(x0 + px, y0 + py, P1); } }
function zincir(x0, y0, uzun) { for (let i = 0; i < uzun; i += 4) { if ((i / 4) % 2 === 0) { kutu(x0, y0 + i, 3, 4, G3); kutu(x0 + 1, y0 + i + 1, 1, 2, K); } else kutu(x0 + 1, y0 + i, 1, 4, G2); } }
function mesale(x0, y0, faz) {
  kutu(x0, y0 + 6, 3, 2, G1); kutu(x0 + 1, y0 + 8, 1, 3, G2);
  const f = Math.floor(faz * 6) % 2;
  const alev = f ? [[1, 0, O4], [0, 1, O3], [1, 1, W], [2, 1, O3], [0, 2, O3], [1, 2, O4], [2, 2, O3], [1, 3, O3], [0, 4, O1], [1, 4, O2], [2, 4, O1]]
                 : [[1, 1, O4], [0, 2, O3], [1, 2, W], [2, 2, O3], [0, 3, O2], [1, 3, O3], [2, 3, O2], [0, 4, O1], [1, 4, O2], [2, 4, O1]];
  alev.forEach(([a, b, c]) => nok(x0 + a, y0 + b, c));
}
function plaka(x0, y0, w, h, isikli) { kutu(x0, y0, w, h, isikli ? '#3c1c04' : '#1c0c04'); kutu(x0, y0, w, 1, O1); kutu(x0, y0, 1, h, O1); kutu(x0, y0 + h - 1, w, 1, isikli ? W : O4); kutu(x0 + w - 1, y0, 1, h, O3); }
function tik(x0, y0) { [[4, 0], [3, 1], [4, 1], [0, 2], [2, 2], [3, 2], [0, 3], [1, 3], [2, 3], [1, 4]].forEach(([a, b]) => nok(x0 + a, y0 + b, GR3)); }

// ================= SPRITE'LAR (24x32, özgün) =================
function sprite(grid, pal, x0, y0) { grid.forEach((r, j) => [...r].forEach((ch, i) => { let c = pal[ch]; if (Array.isArray(c)) c = c[(i + j) % 2]; if (c) nok(x0 + i, y0 + j, c); })); }
function titret(grid, orta, koyu, yeni) { return grid.map(r => [...r].map((ch, i) => (ch === orta && (r[i + 1] === koyu || r[i + 2] === koyu)) ? yeni : ch).join('')); }
const USTA = titret(titret([
  '..........kkkk..........', '........kkookkk.........', '.......kooOOOooodk......', '......kooOOOOOooodk.....',
  '......koOOkkkkkOoodk....', '.....kooOkSSSSskoodk....', '.....koOkSSkSSsskodk....', '.....koOkSSSSSsskodk....',
  '.....koOkGGGGggkodk.....', '.....kooOkGGGgkoodk.....', '....kooOOkkGgkkooodk....', '...koooOOOkWWWkoooddk...',
  '...kooOOOkWWWWwkooddk...', '..kooOOOOkWWWWwkoooddk..', '..kSoOOOOkBBBBBkooodSk..', '..kkooOOkWWWWWwkooddkk..',
  '...kooOOkWWWWWwkooddk...', '...kooOOkWWWwwwkooddk...', '..kooOOOkWWWWwwkoooddk..', '..kooOOOkWWWwwwkoooddk..',
  '..koOOOOkWWWWwwkoooddk..', '.kooOOOOkWWWwwwkooooddk.', '.kooOOOkWWWWwwwkooooddk.', '.koOOOOkkWWWwwkkooooddk.',
  'kooOOOOokkkkkkkooooodddk', 'kooOOOOooddkkddooooodddk', 'kooOOOoooddkkddoooooddkk', '.kkkkkkkkkkPPkkkkkkkkkk.',
  '........kPPk..kPPk......', '........kPPk..kPPk......', '.......kBBBk..kBBBk.....', '.......kkkkk..kkkkk.....'], 'o', 'd', 'x'), 'O', 'o', 'y');
const BEDAVA = titret(titret([
  '........................', '........................', '........................', '................kkkkk...',
  '...............kMMMmk...', '........kkkkk..kMMMmk...', '.......kUUUUuk.kMmmmk...', '......kUUWUUuukkkTkk....',
  '......kuuuuuuvvk.kTk....', '.....kvvvvvvvvvvkkTk....', '......kSSSSSSsk.kTk.....', '......kSkSSSSsk.kTk.....',
  '......kSSSSSssk.kTk.....', '......kSSsssssk.kTk.....', '.......kkSSSkk..kTk.....', '.....kkgGGkkGGgkSSk.....',
  '....kgGGGAAAAAGgsSk.....', '...kgGGGkAAAAAakkk......', '...kgGGkAAAAAAak........', '...kgGGkAAAAAAagk.......',
  '...ksSSkAAAAAAagk.......', '...kssskAAAAAaaggk......', '....kkkhAAAAAaahhk......', '.....khhAAAAaaahhk......',
  '.....khhhAAaaahhhk......', '.....khhhhhhhhhhhk......', '.....kPPPPk.kPPPPk......', '.....kPPPPk.kPPPPk......',
  '.....kPPPk...kPPPk......', '....kBBBBk...kBBBBk.....', '....kBBBBk...kBBBBk.....', '....kkkkkk...kkkkkk.....'], 'A', 'a', 'x'), 'g', 'h', 'y');
// UCUZ: katip çırak — kısa başlık, kulak arkasında tüy kalem, mürekkep lekeli önlük
const UCUZ = titret([
  '........................', '........................', '........kkkkkkk.........', '.......kBBBBBbbk........',
  '......kBBBBBBbbbk.......', '......kbbbbbbbbnkQ......', '......kkkkkkkkkkkQQ.....', '......kHHSSSSSSkQk......',
  '......kHSkSSSkSskQ......', '......kSSSSSSSSsk.......', '......kSSSssSSssk.......', '.......kSSSSSSsk........',
  '........kksssskk........', '.....kkkBBkkkkBBkkk.....', '....kBBBBWWWWWWBBBnk....', '...kBBBBkWWWWWWkBBnnk...',
  '...kBBBkWWnWWWWWkBnnk...', '...kBBBkWWWWWnWWkBnnk...', '...kSSkkWWWWWWWWkkSSk...', '...kSskWWnWWWwWkkSsk....',
  '....kkkWWWWWWwwWkkk.....', '.....kbWWWnWWwwWbk......', '.....kbWWWWWWwwWbk......', '.....kbbWWWWWwwbbk......',
  '.....kbbbbbbbbbbbk......', '.....knnnnnnnnnnnk......', '......kPPPk.kPPPk.......', '......kPPPk.kPPPk.......',
  '......kPPPk.kPPPk.......', '.....kTTTTk.kTTTTk......', '.....kTTTTk.kTTTTk......', '.....kkkkkk.kkkkkk......'], 'b', 'n', 'x');
const GUCLU = titret(titret([
  '........................', '........................', '.......kkkkkkkkk........', '......kRRRRrrrrqk.......',
  '.....kRRRRrrrrrqqk......', '.....kMMCCMMMCCMMk......', '.....kmMCCMmMCCMmk......', '.....kSSSSSSSSSssk......',
  '.....kSSSkkkkSSssk......', '......kSSSSSSSssk.......', '.......kkssssskk........', '...kkkkRRRrrrrrqkkkk....',
  '..kRRRRRRRrrrrrqqqqqk...', '.kRRRRRRRRrrrrrrqqqqqk..', '.kRRRkRRRRrrrrrrqqkqqk..', '.kRRRkRRRRAAAAArqqkqqk..',
  '.kRRRkRRRAAAAAAaqqkqqk..', '.kRRRkRRRAAAAAAaqqkqqk..', '.kLLLkRRRAAAAAAaqqkLLk..', '.kLLLkrrrAAAAAAaqqkLLk..',
  '..kkkkrrrAAAAAAaqqkkk...', '.....krrrAAAAAaaqqk.....', '.....krrrAAAAAaaqqk.....', '.....kqqqqqqqqqqqqk.....',
  '.....kPPPPPPPPPPPPk.....', '.....kPPPPPkkPPPPPk.....', '.....kPPPPk..kPPPPk.....', '.....kPPPPk..kPPPPk.....',
  '.....kPPPPk..kPPPPk.....', '....kLLLLLk..kLLLLLk....', '....kLLLLLk..kLLLLLk....', '....kkkkkkk..kkkkkkk....'], 'r', 'q', 'x'), 'R', 'r', 'y');
const DERI = { S: '#fcd8a8', s: '#d87c50' };
const PAL = {
  usta: Object.assign({ k: OL, O: O3, o: '#e45c10', d: O1, G: W, g: G3, W: O4, w: '#c88c48', B: '#6b3a10', P: '#3c2c6c', x: ['#e45c10', O1], y: [O3, '#e45c10'] }, DERI),
  bedava: Object.assign({ U: '#c87c30', u: '#8a4c18', v: '#5a2c08', W: '#fcd8a8', k: OL, G: '#58d854', g: '#00a844', h: '#007828', M: G3, m: G2, T: '#8a5020', A: '#c8a070', a: '#8a6030', P: '#3c2c6c', B: '#6b3a10', x: ['#c8a070', '#8a6030'], y: ['#00a844', '#007828'] }, DERI),
  ucuz: Object.assign({ k: OL, B: '#3cbcfc', b: '#0078f8', n: '#003890', W: '#f0e0c0', w: '#b8a07c', H: '#6b3a10', Q: W, P: '#3c2c6c', T: '#6b3a10', x: ['#0078f8', '#003890'] }, DERI),
  guclu: Object.assign({ k: OL, R: '#fc7460', r: '#d82800', q: O1, M: G3, m: G2, C: '#3cbcfc', A: '#6b3a10', a: '#4a2408', L: '#8a5020', P: '#3c2c6c', x: ['#d82800', O1], y: ['#fc7460', '#d82800'] }, DERI)
};
// alet çizimleri
function sekil(x0, y0, satirlar, fn) { satirlar.forEach(([s, e], i) => { for (let c = s; c <= e; c++) { const u = satirlar[i - 1], a = satirlar[i + 1]; const kenar = c === s || c === e || !u || !a || c < u[0] || c > u[1] || c < a[0] || c > a[1]; nok(x0 + c, y0 + i, kenar ? OL : fn(i, c)); } }); }
function ors(x0, y0) { sekil(x0, y0, [[4, 21], [1, 21], [0, 21], [2, 20], [7, 15], [8, 14], [8, 14], [7, 15], [5, 17], [4, 18], [4, 18], [4, 18]], (i, c) => i <= 1 ? G3 : i <= 3 ? G2 : i >= 8 ? (c < 8 ? G2 : G1) : ((c + i) % 2 ? G2 : G1)); }
function kursu(x0, y0, isik) {
  const ah = ['#5a2c08', '#8a4c18', '#c87c30'];
  sekil(x0, y0, [[0, 19], [0, 19], [1, 18], [2, 17], [3, 16], [7, 12], [7, 12], [7, 12], [7, 12], [7, 12], [7, 12], [7, 12], [7, 12], [7, 12], [7, 12], [7, 12], [6, 13], [3, 16], [2, 17], [2, 17]], (i, c) => i < 5 ? (i === 1 ? ah[2] : ah[1]) : (c === 8 ? ah[2] : c >= 11 ? ah[0] : ah[1]));
  for (let c = 1; c <= 18; c++) { nok(x0 + c, y0 - 1, c === 9 || c === 10 ? O3 : (isik ? W : '#c8c0a8')); nok(x0 + c, y0 - 2, c === 9 || c === 10 ? O3 : (isik ? '#fcd8d8' : '#a8a090')); }
}
function kazan(x0, y0, yanik) {
  sekil(x0, y0, [[0, 23], [1, 22], [0, 23], [0, 23], [0, 23], [1, 22], [1, 22], [2, 21], [3, 20], [5, 18], [7, 16]], (i, c) => i === 1 ? G2 : (c < 5 ? G2 : c > 18 ? K : ((c + i) % 2 ? G1 : '#1c1c1c')));
  kutu(x0 + 6, y0 + 11, 2, 3, G1); kutu(x0 + 16, y0 + 11, 2, 3, G1);
  [[9, 12, yanik ? O3 : O1], [11, 12, yanik ? O4 : O2], [13, 12, O1], [10, 13, R1], [12, 13, O1]].forEach(([a, b, c]) => nok(x0 + a, y0 + b, c));
}
// parşömen yığını: yükseklik = satır (554 satır = tam boy)
const TAM_BOY = 554, YIGIN_MAX = 40;
function yigin(x0, taban, satir, parlak, vurgu) {
  const h = satir > 0 ? Math.max(2, Math.round(Math.min(1.2, satir / TAM_BOY) * YIGIN_MAX)) : 0;
  for (let i = 0; i < h; i++) {
    const y = taban - 1 - i, kay = (i * 7) % 3 - 1, ust = i === h - 1;
    kutu(x0 + kay, y, 12, 1, i % 2 ? (parlak ? '#f0e0c0' : '#a89878') : (parlak ? W : '#c8b898'));
    nok(x0 + kay - 1, y, OL); nok(x0 + kay + 12, y, OL);
    if (i % 4 === 3) kutu(x0 + kay + 2, y, 7, 1, parlak ? '#0078f8' : '#5a6a80');
    if (ust) kutu(x0 + kay - 1, y - 1, 14, 1, OL);
  }
  if (vurgu && h) { kutu(x0 - 3, taban - h - 4, 18, 1, '#fff6a0'); kutu(x0 - 3, taban - h - 4, 1, h + 4, '#fff6a0'); kutu(x0 + 14, taban - h - 4, 1, h + 4, '#fff6a0'); }
  return [x0 + 6, taban - h];
}
function zz(x0, y0, faz) {
  const d = Math.floor(faz * 3) % 3;
  ['kkkkk', '...k.', '..k..', '.k...', 'kkkkk'].forEach((r, j) => [...r].forEach((ch, i) => { if (ch === 'k') nok(x0 + i, y0 + j - d, G3); }));
  ['kkkk', '..k.', '.k..', 'kkkk'].forEach((r, j) => [...r].forEach((ch, i) => { if (ch === 'k') nok(x0 + 7 + i, y0 - 6 + j - d, G2); }));
}
function nokta3(x0, y0, faz) {
  kutu(x0, y0, 19, 9, W); kutu(x0 + 1, y0 - 1, 17, 1, W); kutu(x0 + 1, y0 + 9, 17, 1, W);
  [[x0 - 1, y0, 1, 9], [x0 + 19, y0, 1, 9]].forEach(([a, b, c, d]) => kutu(a, b, c, d, OL));
  kutu(x0 + 4, y0 + 10, 3, 2, W); nok(x0 + 3, y0 + 12, W);
  const n = Math.floor(faz * 4) % 4;
  for (let i = 0; i < 3; i++) kutu(x0 + 4 + i * 5, y0 + 4, 2, 2, i < (n || 3) ? OL : '#c0c0c0');
}
function kumSaati(x0, y0) {
  kutu(x0, y0, 7, 1, '#8a5020'); kutu(x0, y0 + 9, 7, 1, '#8a5020');
  [[1, 1, 5], [1, 2, 5], [2, 3, 3], [3, 4, 1], [3, 5, 1], [2, 6, 3], [1, 7, 5], [1, 8, 5]].forEach(([a, b, w]) => kutu(x0 + a, y0 + b, w, 1, B3));
  [[2, 2, 3], [3, 3, 1], [3, 7, 1], [2, 8, 3]].forEach(([a, b, w]) => kutu(x0 + a, y0 + b, w, 1, O3));
}

// ================= YERLEŞİM =================
const HUD_H = 29;
const KAPI_X = [26, 76, 126, 176], KAPI_AD = ['PLAN', 'GÖREV KARTI', 'ÇIRAK YAZIYOR', 'USTA DENETLİYOR'];
const YER = {
  bedava: { px: 6, pk: 5, ust: 152, sx: 12, alet: 'ors', ax: 40, yx: 68 },
  ucuz: { px: 104, pk: 6, ust: 132, sx: 110, alet: 'kursu', ax: 136, yx: 166 },
  guclu: { px: 214, pk: 6, ust: 150, sx: 218, alet: 'kazan', ax: 246, yx: 282 }
};
const USTA_X = 222, USTA_Y = 50, FENER = [248, 54];
// tıklanabilir bölgeler (mantıksal 320x180 koordinat); 'ayar' = üst banttaki altın
const ODALAR = [
  { ad: 'usta', x0: 208, y0: 36, x1: 279, y1: 93 }, { ad: 'ucuz', x0: 102, y0: 97, x1: 204, y1: 150 },
  { ad: 'bedava', x0: 2, y0: 113, x1: 96, y1: 170 }, { ad: 'guclu', x0: 208, y0: 111, x1: 316, y1: 170 },
  { ad: 'ayar', x0: 0, y0: 14, x1: 150, y1: 28 }];
let secili = null;

// ================= DOM yazı =================
function yaz(metin, css, sinif) { const d = document.createElement('div'); d.className = sinif || 't'; d.style.cssText = css; d.textContent = metin; yazi.appendChild(d); return d; }

// ================= ana çizim =================
function ciz(D, faz) {
  tohum = 19; yazi.replaceChildren();
  kutu(0, 0, 320, 180, K);
  const adim = D.adim, aktif = D.aktif && (adim === 2 || adim === 3) ? D.aktif : null;
  const ak = aktif ? anahtar(aktif.kademe) : null;
  const dusun = !!(aktif && adim === 3 && aktif.dusunuyor);
  const sonIs = D.isler.length ? D.isler[D.isler.length - 1] : null;
  const denet = adim === 4 ? sonIs : null, dk = denet ? anahtar(denet.kademe) : null;

  // --- arka plan: tavan, galeri, kırık yan duvarlar ---
  doldur(griTas, 0, 30, 20, 1, 8);
  [[8, 38], [58, 38], [108, 38], [158, 38]].forEach(([a, b]) => doldur(yosunluTugla, a, b, 2, 2, 17));
  for (let i = 0; i < 5; i++) kutu(4 + i * 50, 38, 1, 34, G1);
  doldur(yosunluTugla, 0, 92, 1, 3); kutu(0, 92, 3, 6, K); kutu(0, 120, 5, 3, K);
  doldur(yosunluTugla, 304, 98, 1, 2); kutu(312, 98, 8, 5, K);
  // galeri çıkıntısı (turuncu oymalı)
  doldur(oymaTas, 0, 72, 13, 1, 10);
  // alt kemerler ve sütunlar
  [[0, 82, 98], [98, 82, 108]].forEach(([a, b, w]) => { for (let px = 0; px < w; px++) { const d = Math.min(px, w - 1 - px); const h = Math.max(0, 7 - Math.floor(Math.sqrt(d) * 1.2)); for (let py = 0; py < h + 2; py++) nok(a + px, b + py, py >= h ? G1 : (py === h - 1 ? G3 : G2)); } });
  doldur(griTas, 96, 82, 0.5, 1); kutu(96, 82, 8, 50, G2); for (let y = 82; y < 132; y += 8) kutu(96, y + 7, 8, 1, K); kutu(96, 82, 1, 50, G3);
  pencere(42, 92, 14, 22); pencere(272, 98, 12, 18);
  // zincirler
  zincir(52, 82, 10); zincir(100, 72 - 0, 0); zincir(206, 82, 20);
  // zemin şeridi (ince)
  doldur(yosunluTugla, 0, 172, 20, 1, 8);

  // --- usta balkonu ---
  pencere(290, 40, 18, 30);
  doldur(oymaTas, 210, 82, 7, 1, 10);
  plaka(222, 83, 76, 8, false);

  // --- iş akışı kapıları ---
  KAPI_X.forEach((cx, i) => {
    const no = i + 1, durum = no < adim ? 'bitti' : no === adim ? 'simdi' : 'kapali';
    const w = 20, h = 28, x0 = cx - w / 2, y0 = 42;
    kemer(x0 - 3, y0 - 3, w + 6, h + 3, (px, py, ww) => { const kenar = px < 2 || px >= ww - 2 || py < 2; return durum === 'simdi' ? (kenar ? O4 : O3) : (kenar ? G3 : G2); });
    kemer(x0, y0, w, h, (px, py) => {
      const t = BAYER[py % 4][px % 4] / 16, dd = py / h;
      if (durum === 'simdi') return dd < .35 ? (t < .6 ? W : O4) : dd < .7 ? (t < .5 ? O4 : O3) : (t < .5 ? O3 : O2);
      if (durum === 'bitti') return t < .3 ? O1 : K;
      return K;
    });
    if (durum === 'kapali') parmaklik(x0, y0 + 2, w, h - 2);
    if (durum === 'simdi' && no === 4) parmaklik(x0, y0 - 1, w, 3);    // açılmış parmaklık yukarıda
    plaka(cx - 23, 73, 46, 8, durum === 'simdi');
    if (durum === 'bitti') tik(cx - 22, 74);
    yaz(`${no} ${KAPI_AD[i]}`, `left:${(cx - 23) * 6}px;width:${46 * 6}px;top:${73 * 6 + 8}px;font-size:28px;color:${durum === 'simdi' ? '#fff6c8' : durum === 'bitti' ? '#8ad870' : '#8c8ca8'}`, 'plaka');
  });
  mesale(100, 40, faz); mesale(150, 40, faz + .3); mesale(202, 40, faz + .6);

  // --- ışık konisi (adım 3, yazarken ya da düşünürken aktif platforma) ---
  if (adim === 3 && ak && YER[ak]) {
    const y = YER[ak], cx = y.px + y.pk * 8, alt = y.ust;
    for (let yy = 82; yy < alt; yy++) { const t = (yy - 82) / (alt - 82), yar = 4 + t * (y.pk * 8 - 4);
      for (let xx = Math.floor(cx - yar); xx <= cx + yar; xx++) { const d = x.getImageData(xx, yy, 1, 1).data; if (d[0] + d[1] + d[2] < 30 && (xx + yy) % 2 === 0) nok(xx, yy, dusun ? '#101830' : '#3c2808'); } }
  }

  // --- platformlar, aletler, yığınlar, çıraklar ---
  Object.entries(YER).forEach(([k, y]) => {
    doldur(oymaTas, y.px, y.ust, y.pk, 1); kutu(y.px, y.ust - 1, y.pk * 16, 1, O4);
    const aktifMi = ak === k, uyur = !aktifMi && !(dk === k);
    // alet
    if (y.alet === 'ors') ors(y.ax, y.ust - 12);
    if (y.alet === 'kursu') kursu(y.ax, y.ust - 20, aktifMi && adim === 3 && !dusun);
    if (y.alet === 'kazan') kazan(y.ax, y.ust - 14, aktifMi && adim === 3 && !dusun);
    // biten işlerin yığını (o kademenin bugünkü toplamı) + aktif yığın
    const biten = D.isler.filter(i => anahtar(i.kademe) === k).reduce((t, i) => t + i.satir, 0);
    const yazan = aktifMi && adim === 3 && !dusun;
    let tepe = null;
    if (yazan) { if (biten) yigin(y.yx - 14, y.ust, biten, false); tepe = yigin(y.yx, y.ust, aktif.satir, true); }
    else if (biten) tepe = yigin(y.yx, y.ust, biten, dk === k, dk === k);
    y.tepe = tepe;
    // çırak
    const bob = aktifMi && adim === 3 && !dusun ? Math.floor(faz * 4) % 2 : 0;
    if (uyur) x.globalAlpha = .72;
    sprite(k === 'bedava' ? BEDAVA : k === 'ucuz' ? UCUZ : GUCLU, PAL[k], y.sx, y.ust - 32 - bob);
    x.globalAlpha = 1;
    if (uyur) zz(y.sx + 18, y.ust - 40, faz);
    // kıvılcım + yükselen kod satırları
    if (yazan) {
      const ax = y.ax + 10, ay = y.ust - 24, f = Math.floor(faz * 8);
      let t2 = 7 + f; const r2 = () => { t2 = (t2 * 16807) % 2147483647; return t2 / 2147483647; };
      for (let i = 0; i < 10; i++) nok(ax - 8 + Math.floor(r2() * 18), ay - Math.floor(r2() * 10), [W, O4, O3][i % 3]);
      for (let i = 0; i < 5; i++) kutu(ax - 6 + Math.floor(r2() * 10), ay - 12 - i * 4 - (f % 4), 2 + Math.floor(r2() * 5), 1, B3);
    }
    if (dusun && aktifMi) { nokta3(y.sx + 18, y.ust - 48, faz); kumSaati(y.ax + 22, y.ust - 32); }
    // platform tabelası
    plaka(y.px + 6, y.ust + 2, y.pk * 16 - 12, 13, aktifMi);
    let durum = biten ? `${biten} satır` : 'bugün iş yok';
    if (aktifMi) durum = adim === 2 ? 'kart geliyor' : dusun ? `düşünüyor · ${sn(aktif.sure_sn)} sn` : `yazıyor · ${aktif.satir} satır`;
    if (dk === k) durum = `denetimde · ${denet.satir} satır`;
    const renk = { bedava: '#58d854', ucuz: '#3cbcfc', guclu: '#fc7460' }[k];
    yaz(KADEME_AD[k], `left:${(y.px + 6) * 6}px;width:${(y.pk * 16 - 12) * 6}px;top:${(y.ust + 2) * 6 + 6}px;font-size:36px;color:${renk}`, 'plaka');
    yaz(durum, `left:${(y.px + 6) * 6}px;width:${(y.pk * 16 - 12) * 6}px;top:${(y.ust + 2) * 6 + 42}px;font-size:28px;color:${aktifMi || dk === k ? '#fff6c8' : '#e8d8c0'}`, 'plaka m');
  });

  // --- usta ---
  sprite(USTA, PAL.usta, USTA_X, USTA_Y);
  kutu(FENER[0], 56, 1, 26, '#6b3a10'); kutu(FENER[0] - 2, 51, 5, 6, OL); kutu(FENER[0] - 1, 52, 3, 4, adim === 4 ? W : O4);
  parmaklik(212, 74, 90, 8); kutu(210, 73, 94, 1, P3);
  yaz('USTA · CLAUDE', `left:${222 * 6}px;width:${76 * 6}px;top:${83 * 6 + 6}px;font-size:34px;color:#fca044`, 'plaka');
  if (adim === 1 || adim === 0) {          // usta görev kartı yazıyor
    kutu(256, 62, 16, 10, '#f0e0c0'); kutu(256, 62, 16, 1, OL); kutu(256, 71, 16, 1, OL); kutu(255, 62, 1, 10, OL); kutu(272, 62, 1, 10, OL);
    for (let i = 0; i < 4; i++) kutu(258, 64 + i * 2, 4 + (i * 5) % 9, 1, '#5a4a3a');
    kutu(270, 58, 1, 6, W); nok(271, 57, W);
  }
  // adım 2: görev kartı ustadan aktif çırağa süzülüyor (yolu kesik çizgi)
  if (adim === 2 && ak && YER[ak]) {
    const y = YER[ak], h = [y.sx + 20, y.ust - 38], b = [214, 88];
    const t = kareModu ? .5 : (faz * .25) % 1;
    for (let i = 0; i <= 40; i++) { const s = i / 40; if (i % 3 === 0) nok(Math.round(b[0] + (h[0] - b[0]) * s), Math.round(b[1] + (h[1] - b[1]) * s + Math.sin(s * Math.PI) * 12), O3); }
    const kx = Math.round(b[0] + (h[0] - b[0]) * t), ky = Math.round(b[1] + (h[1] - b[1]) * t + Math.sin(t * Math.PI) * 12);
    kutu(kx - 7, ky - 5, 15, 10, '#f0e0c0'); kutu(kx - 8, ky - 5, 1, 10, OL); kutu(kx + 8, ky - 5, 1, 10, OL); kutu(kx - 7, ky - 6, 15, 1, OL); kutu(kx - 7, ky + 5, 15, 1, OL);
    for (let i = 0; i < 3; i++) kutu(kx - 5, ky - 3 + i * 3, 8 + i, 1, O2);
    kutu(kx + 4, ky - 4, 3, 2, O1);
  }
  // adım 4: ustanın fenerinden denetlenen yığına ışık hüzmesi
  if (adim === 4 && dk && YER[dk] && YER[dk].tepe) {
    const tp = YER[dk].tepe, f = FENER;
    for (let i = 0; i <= 60; i++) { const s = i / 60, xx = Math.round(f[0] + (tp[0] - f[0]) * s), yy = Math.round(f[1] + (tp[1] - 4 - f[1]) * s); nok(xx, yy, '#fff6a0'); if (i % 2) nok(xx, yy + 1, '#a89040'); }
    for (let i = -6; i <= 6; i++) if (i % 2 === 0) nok(tp[0] + i, tp[1] - 3, '#fff6a0');
  }

  // seçili oda (panel açıkken) ince sarı çerçeveyle gösterilir
  const so = secili && ODALAR.find(o => o.ad === secili);
  if (so && so.ad !== 'ayar') { const r = [so.x0, so.y0, so.x1 - so.x0, so.y1 - so.y0]; kutu(r[0], r[1], r[2], 1, '#fff6a0'); kutu(r[0], r[1] + r[3], r[2] + 1, 1, '#fff6a0'); kutu(r[0], r[1], 1, r[3], '#fff6a0'); kutu(r[0] + r[2], r[1], 1, r[3], '#fff6a0'); }

  // ================= HUD (üst şerit) =================
  kutu(0, 0, 320, HUD_H, K); kutu(0, HUD_H - 1, 320, 1, W);
  const yazar = D.aktif && (adim === 2 || adim === 3);
  const skor = D.toplam_satir + (D.aktif ? D.aktif.satir : 0);
  const is = D.isler.length + (D.aktif && adim >= 2 && adim <= 3 ? 1 : 0);
  // usta ikonu
  kutu(4, 3, 18, 12, W); kutu(5, 4, 16, 10, K);
  x.save(); x.beginPath(); x.rect(5, 4, 16, 10); x.clip(); sprite(USTA, PAL.usta, 1, 1); x.restore();
  yaz('USTA', `left:144px;top:20px;font-size:52px`); yaz('CLAUDE', `left:264px;top:20px;font-size:52px;color:#fca044`);
  const cirakMetin = D.aktif ? `ÇIRAK: ${adOf(D.aktif.kademe)} (${D.aktif.model})` : 'ÇIRAK: —';
  yaz(cirakMetin, `left:500px;top:24px;width:850px;font-size:40px;color:${D.aktif ? ({ bedava: '#58d854', ucuz: '#3cbcfc', guclu: '#fc7460' }[anahtar(D.aktif.kademe)] || '#c8c8c8') : '#a0a0a0'}`, 't kisa');
  yaz('SKOR', `left:1380px;top:20px;font-size:48px`); yaz(String(skor), `left:1500px;top:14px;font-size:62px`, 't m');
  yaz('İŞ', `left:1700px;top:20px;font-size:48px`); yaz(String(is), `left:1770px;top:14px;font-size:62px`, 't m');
  // çubuklar kısaldı, sayılar büyüdü (640 px telefon küçültmesinde okunsun)
  const cubuk = (l, t, oran, renk) => { for (let i = 0; i < 20; i++) kutu(l + i * 2, t, 1, 5, i < Math.max(oran > 0 ? 1 : 0, Math.round(Math.min(1, oran) * 20)) ? renk : '#2c2c2c'); };
  yaz('ALTIN', `left:30px;top:100px;font-size:44px;color:#fca044`); cubuk(28, 17, D.harcanan_usd / D.tavan_usd, O3);
  yaz(`${usd(D.harcanan_usd)} $`, `left:428px;top:88px;font-size:60px`, 't m'); yaz(`/ ${usd(D.tavan_usd)} $`, `left:${428 + 14 + 30 * (usd(D.harcanan_usd).length + 2)}px;top:98px;font-size:46px;color:#d8d8d8`, 't m');
  yaz('ENERJİ', `left:900px;top:100px;font-size:44px;color:#58d854`); cubuk(172, 17, D.bedava.kalan / D.bedava.limit, '#58d854');
  yaz(`${D.bedava.kalan}`, `left:1290px;top:88px;font-size:60px`, 't m'); yaz(`/ ${D.bedava.limit} bedava istek`, `left:${1290 + 34 + 30 * String(D.bedava.kalan).length}px;top:98px;font-size:42px;color:#d8d8d8`, 't m');
  if (D.hata) yaz('HATA · ' + D.hata, `left:0;top:${HUD_H * 6}px;width:1920px;padding:6px 30px;font-size:30px;color:#ff5a4f;background:#000`, 't kisa m');
}

// ================= veri akışı (canli.html ile aynı) =================
const parametre = new URLSearchParams(location.search);
const kareModu = parametre.has('kare');
const kareNo = ORNEK[parametre.get('kare')] ? parametre.get('kare') : '3';
let durum = temizle(ORNEK[kareNo]), canli = false, ham = null;
const BELIRTEC = (document.querySelector('meta[name="isci-belirtec"]') || {}).content || '';
async function getir() {
  try {
    const r = await fetch('/api/durum', { cache: 'no-store', headers: { 'X-Isci-Belirtec': BELIRTEC } });
    if (!r.ok) throw new Error(r.status);
    ham = await r.json(); durum = temizle(ham); canli = true;
    if (typeof panelDurum === 'function') panelDurum(ham);
  } catch (e) { canli = false; }
}
document.fonts.load('20px Govde').then(() => document.fonts.load('20px Sayi')).then(async () => {
  if (kareModu) { ciz(durum, 0); return; }
  await getir();
  const sunucudan = BELIRTEC && BELIRTEC !== '__OTURUM_' + 'BELIRTECI__';  // sunucu belirteci yerleştirdiyse canlıdır
  if (!canli && !sunucudan) { ciz(durum, 0); return; }
  setInterval(getir, 1000);
  setInterval(() => ciz(durum, performance.now() / 1000), 125);
});
