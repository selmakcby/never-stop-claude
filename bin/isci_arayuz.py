"""isci arayüz sunucusu: kale sayfası, okuma ve yazma uç noktaları.

Yalnız 127.0.0.1'e bağlanır. Her istekte Host (ve varsa Origin) denetlenir; /api/ altındaki
her istek, sayfa yüklenirken üretilen oturum belirtecini ister. Yalnız standart kütüphane.
"""
import collections
import hmac
import http.server
import json
import mimetypes
import os
import re
import secrets
import subprocess
import sys
import threading
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path

import isci

KADEMELER = ("bedava", "ucuz", "guclu")
MODEL_DESENI = re.compile(r"[a-z0-9][a-z0-9._-]{0,63}/[A-Za-z0-9][A-Za-z0-9._:-]{0,95}")
ANAHTAR_DESENI = re.compile(r"sk-or-[A-Za-z0-9_\-]+|Bearer\s+\S+")
EN_FAZLA_GOVDE = 16_384
EN_FAZLA_GOREV = 4000
EN_FAZLA_MODEL = 5
EN_FAZLA_KLASOR = 200
TAVAN_SINIRI = 100.0
BELIRTEC_BASLIGI = "X-Isci-Belirtec"
YER_TUTUCU = b"__OTURUM_BELIRTECI__"
GUVENLIK_BASLIKLARI = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Security-Policy": ("default-src 'self'; script-src 'self'; "
                                "style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
                                "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"),
}


class IstekHatasi(Exception):
    """İstemciye kodu ve kısa açıklamasıyla dönen hata."""

    def __init__(self, kod, metin):
        super().__init__(metin)
        self.kod = kod


# ================= doğrulama (saf fonksiyonlar) =================

def host_gecerli(host, port):
    """DNS yeniden bağlama saldırısına karşı: yalnız 127.0.0.1:PORT ya da localhost:PORT."""
    return host in (f"127.0.0.1:{port}", f"localhost:{port}")


def origin_gecerli(origin, port, zorunlu):
    """Başka bir sitenin tarayıcı üzerinden attığı isteği reddeder."""
    if not origin:
        return not zorunlu
    return origin in (f"http://127.0.0.1:{port}", f"http://localhost:{port}")


class OturumBelirtecleri:
    """Sayfa her yüklendiğinde yeni bir rastgele belirteç üretir; son 20 tanesi geçerlidir."""

    def __init__(self, en_fazla=20):
        self._liste = collections.deque(maxlen=en_fazla)
        self._kilit = threading.Lock()

    def yeni(self):
        belirtec = secrets.token_urlsafe(32)
        with self._kilit:
            self._liste.append(belirtec)
        return belirtec

    def gecerli(self, gelen):
        if not isinstance(gelen, str) or not gelen:
            return False
        with self._kilit:
            adaylar = list(self._liste)
        return any(hmac.compare_digest(gelen.encode(), a.encode()) for a in adaylar)


def model_dogrula(model):
    if not isinstance(model, str) or not MODEL_DESENI.fullmatch(model):
        raise IstekHatasi(400, "Geçersiz model kimliği (ör. saglayici/model-adi:free).")
    return model


def gorev_dogrula(govde):
    """POST /api/ver gövdesini doğrular; (kademe, görev, klasör) döndürür."""
    kademe = govde.get("kademe")
    if kademe not in KADEMELER:
        raise IstekHatasi(400, "Bilinmeyen kademe.")
    gorev = govde.get("gorev")
    if not isinstance(gorev, str) or not gorev.strip():
        raise IstekHatasi(400, "Görev boş olamaz.")
    if len(gorev) > EN_FAZLA_GOREV:
        raise IstekHatasi(400, f"Görev en çok {EN_FAZLA_GOREV} karakter olabilir.")
    if "\x00" in gorev:
        raise IstekHatasi(400, "Görevde geçersiz karakter var.")
    klasor = govde.get("klasor")  # verilmezse kaynak klasör (bkz. Uygulama.klasor_coz)
    if klasor is not None and (not isinstance(klasor, str) or len(klasor) > EN_FAZLA_KLASOR):
        raise IstekHatasi(400, "Geçersiz klasör.")
    return kademe, gorev.strip(), klasor if klasor is None else klasor.strip()


def tavan_dogrula(tavan):
    if isinstance(tavan, bool) or not isinstance(tavan, (int, float)):
        raise IstekHatasi(400, "Günlük tavan sayı olmalı.")
    if not 0 < tavan <= TAVAN_SINIRI:  # NaN da burada düşer
        raise IstekHatasi(400, f"Günlük tavan 0 ile {TAVAN_SINIRI:g} $ arasında olmalı.")
    return round(float(tavan), 4)


def ayar_dogrula(govde, eski):
    """POST /api/ayar gövdesinden yeni ayarı üretir; eski biçim (tek model = metin) korunur."""
    tavan = tavan_dogrula(govde.get("gunluk_tavan_usd"))
    gelen = govde.get("kademeler")
    if not isinstance(gelen, dict) or any(ad not in KADEMELER for ad in gelen):
        raise IstekHatasi(400, "Bilinmeyen kademe.")
    yeni_kademeler = dict(eski.get("kademeler", {}))
    for ad, liste in gelen.items():
        if not isinstance(liste, list) or not 1 <= len(liste) <= EN_FAZLA_MODEL:
            raise IstekHatasi(400, f"Her kademede 1 ile {EN_FAZLA_MODEL} arası model olmalı.")
        modeller = [model_dogrula(m) for m in liste]
        tek_metin = isinstance(eski.get("kademeler", {}).get(ad), str) and len(modeller) == 1
        yeni_kademeler[ad] = modeller[0] if tek_metin else modeller
    return {**eski, "kademeler": yeni_kademeler, "gunluk_tavan_usd": tavan}


def kaynak_klasoru(ayar):
    """Panelden verilen işin varsayılan klasörü: ayardaki kaynak_klasor, yoksa src."""
    deger = ayar.get("kaynak_klasor")
    return deger.strip() if isinstance(deger, str) and deger.strip() else "src"


def gorev_karti(metin, klasor):
    """Panelden yazılan işi ustanın kullandığı dört satırlık görev kartına çevirir."""
    if metin.upper().startswith(("AMAÇ:", "AMAC:")):
        return metin
    yer = "proje" if klasor in (".", "./") else f"{klasor}/"
    return (f"AMAÇ: {metin}\n"
            "GİRDİ: dosya verilmedi; projeyi .isci/ORTAM.md'den tanı.\n"
            f"ÇIKTI: {yer} içinde yeni kod ve test dosyaları.\n"
            f"YAPMA: {yer} dışına yazma; var olan dosyaların üzerine yazma.")


def ver_komutu(isci_yolu, kademe, klasor, gorev):
    """Kabuk kullanmadan çalıştırılacak komut; '--' görevin seçenek sanılmasını engeller."""
    return [sys.executable, str(isci_yolu), "ver", "--kademe", kademe, "--klasor", klasor, "--", gorev]


def metni_temizle(metin, kok, sinir=300):
    """Hata ve not metninden anahtar benzeri dizileri ve mutlak yolları çıkarır."""
    temiz = ANAHTAR_DESENI.sub("[gizli]", str(metin or ""))
    for yol, yerine in ((str(Path(kok).resolve()), "."), (str(Path(kok)), "."), (str(Path.home()), "~")):
        temiz = temiz.replace(yol, yerine)
    return temiz[:sinir]


# ================= panel verisi (saf fonksiyonlar) =================

def is_karti(kayit):
    dosya_satir = kayit.get("dosya_satir") or {}
    return {"zaman": kayit.get("zaman", ""), "model": kayit.get("model", ""),
            "durum": kayit.get("durum", "tamam"), "sure_sn": kayit.get("sure_sn", 0),
            "maliyet_usd": kayit.get("maliyet_usd", 0), "satir": kayit.get("satir", 0),
            "kart": kayit.get("kart") or kayit.get("gorev", ""),
            "dosyalar": [{"yol": d, "satir": dosya_satir.get(d)} for d in kayit.get("dosyalar", [])]}


def oda_ozeti(kademe, ayar, kayitlar, bugun):
    """Bir çırak odasının panel verisi: modeller, bugünkü iş/harcama, son iş."""
    kendi = [k for k in kayitlar if k.get("kademe") == kademe]
    bugunku = [k for k in kendi if k.get("zaman", "").startswith(bugun)]
    return {"kademe": kademe,
            "modeller": isci.model_listesi(ayar.get("kademeler", {}).get(kademe)),
            "bugun_is": len(bugunku),
            "bugun_usd": round(sum(k.get("maliyet_usd", 0) for k in bugunku), 6),
            "son_is": is_karti(kendi[-1]) if kendi else None}


def ayar_ozeti(ayar):
    return {"gunluk_tavan_usd": ayar.get("gunluk_tavan_usd"),
            "kademeler": {ad: isci.model_listesi(ayar.get("kademeler", {}).get(ad)) for ad in KADEMELER}}


def ayar_yaz(kok, ayar):
    """Ayar dosyasını mevcut biçimde (2 boşluk girinti) ve yarım kalmayacak şekilde yazar."""
    yol = kok / isci.AYAR_ADI
    gecici = yol.with_suffix(f".json.{os.getpid()}.gecici")
    gecici.write_text(json.dumps(ayar, ensure_ascii=False, indent=2))
    gecici.replace(yol)


# ================= arka plan işi =================

class IsYoneticisi:
    """Panelden verilen işi `ver` akışıyla arka planda koşturur; aynı anda tek iş."""

    def __init__(self, kok, isci_yolu):
        self.kok, self.isci_yolu = kok, isci_yolu
        self._kilit = threading.Lock()
        self._durum = {"calisiyor": False, "kademe": None, "sonuc": None, "hata": None}

    def durum(self):
        with self._kilit:
            return dict(self._durum)

    def baslat(self, kademe, gorev, klasor):
        with self._kilit:
            if self._durum["calisiyor"]:
                raise IstekHatasi(409, "Bir çırak şu an çalışıyor; bitince yeniden dene.")
            self._durum = {"calisiyor": True, "kademe": kademe, "sonuc": None, "hata": None}
        isci.adim_kaydet(self.kok, "kart", kademe, "panelden verildi")
        komut = ver_komutu(self.isci_yolu, kademe, klasor, gorev_karti(gorev, klasor))
        threading.Thread(target=self._kostur, args=(komut,), daemon=True).start()

    def _kostur(self, komut):
        yeni = {"sonuc": None, "hata": "İş beklenmedik biçimde durdu."}
        try:
            sonuc = subprocess.run(komut, cwd=self.kok, capture_output=True, text=True,
                                   timeout=isci.ZAMAN_ASIMI_SN * 3, check=False)
            yeni = self._sonucu_coz(sonuc.returncode, sonuc.stdout, sonuc.stderr)
            if yeni["hata"] is None:
                self._kapat()
        except (OSError, subprocess.SubprocessError) as hata:
            yeni = {"sonuc": None, "hata": metni_temizle(f"İş başlatılamadı: {hata}", self.kok)}
        finally:  # beklenmeyen istisnada da panel kilitli kalmaz
            with self._kilit:
                self._durum = {**self._durum, **yeni, "calisiyor": False}

    def _kapat(self):
        """Panelden verilen işte denetleyen usta yok: adımı boşa döndürür, günlüğe kapanış yazar.
        Başarısız işte `ver` zaten adımı hatasıyla kapatmıştır; ona dokunulmaz."""
        isci.durum_yaz(self.kok, isci.ADIMLAR["bitti"])
        isci.adim_kaydet(self.kok, "bitti", self._durum["kademe"], "panelden verilen iş kapandı (usta denetimi yok)")

    def _sonucu_coz(self, kod, cikti, hata_cikti):
        if kod != 0:
            satirlar = [s for s in hata_cikti.splitlines() if s.startswith("HATA:")]
            metin = satirlar[-1][5:].strip() if satirlar else "İş başarısız oldu."
            return {"sonuc": None, "hata": metni_temizle(metin, self.kok)}
        try:
            veri = json.loads(cikti)
        except ValueError:
            return {"sonuc": None, "hata": "Çırağın çıktısı okunamadı."}
        return {"hata": None, "sonuc": {"dosyalar": [str(d) for d in veri.get("yazilan_dosyalar", [])][:50],
                                        "isci_notu": metni_temizle(veri.get("isci_notu", ""), self.kok),
                                        "maliyet_usd": veri.get("maliyet_usd", 0),
                                        "sure_sn": veri.get("sure_sn", 0)}}


# ================= HTTP =================

def govde_coz(basliklar, okuyucu):
    """JSON gövdeyi sınırlı boyda okur; tür ve boy denetimi burada."""
    tur = (basliklar.get("Content-Type") or "").split(";")[0].strip().lower()
    if tur != "application/json":
        raise IstekHatasi(415, "Yalnız application/json kabul edilir.")
    try:
        boy = int(basliklar.get("Content-Length") or "-1")
    except ValueError:
        raise IstekHatasi(411, "Content-Length geçersiz.")
    if boy < 0:
        raise IstekHatasi(411, "Content-Length gerekli.")
    if boy > EN_FAZLA_GOVDE:
        raise IstekHatasi(413, "İstek gövdesi çok büyük.")
    try:
        veri = json.loads(okuyucu(boy).decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        raise IstekHatasi(400, "Gövde geçerli JSON değil.")
    if not isinstance(veri, dict):
        raise IstekHatasi(400, "Gövde bir JSON nesnesi olmalı.")
    return veri


class Uygulama:
    """Uç noktaların işi; HTTP katmanından bağımsız (testte doğrudan çağrılabilir)."""

    def __init__(self, kok, isci_yolu):
        self.kok = kok
        self.belirtecler = OturumBelirtecleri()
        self.isler = IsYoneticisi(kok, isci_yolu)

    def bugun(self):
        return datetime.now(timezone.utc).date().isoformat()

    def durum(self, _sorgu):
        """Kale + tüm panellerin verisi tek yanıtta (uzak bağlantıda panel anında açılsın)."""
        ayar, kayitlar, bugun = isci.ayari_oku(self.kok), isci.gunlugu_oku(self.kok), self.bugun()
        veri = isci.ozet_kur(isci.json_oku(self.kok / isci.DURUM_ADI, {}), kayitlar, ayar["gunluk_tavan_usd"],
                             isci.json_oku(self.kok / isci.BEDAVA_ADI, {"kalan": None, "limit": None}), bugun)
        veri["hata"] = metni_temizle(veri["hata"], self.kok) if veri.get("hata") else None
        return {**veri, "panel": self.isler.durum(), "ayar": ayar_ozeti(ayar),
                "odalar": {k: oda_ozeti(k, ayar, kayitlar, bugun) for k in KADEMELER},
                "usta": isci.adimlari_oku(self.kok)[-30:]}

    def oda(self, sorgu):
        kademe = (sorgu.get("kademe") or [""])[0]
        if kademe not in KADEMELER:
            raise IstekHatasi(400, "Bilinmeyen kademe.")
        return oda_ozeti(kademe, isci.ayari_oku(self.kok), isci.gunlugu_oku(self.kok), self.bugun())

    def usta(self, _sorgu):
        return {"adimlar": isci.adimlari_oku(self.kok)[-30:]}

    def ayar_getir(self, _sorgu):
        return ayar_ozeti(isci.ayari_oku(self.kok))

    def ayar_kaydet(self, govde):
        yeni = ayar_dogrula(govde, isci.ayari_oku(self.kok))
        ayar_yaz(self.kok, yeni)
        return ayar_ozeti(yeni)

    def klasor_coz(self, klasor):
        """Panel işinin klasörü: verilmezse kaynak klasör; proje kökü ve dışı kabul edilmez."""
        if klasor is None:
            klasor = kaynak_klasoru(isci.ayari_oku(self.kok))
        try:
            hedef = isci.guvenli_yol(self.kok, klasor)
        except isci.IsciHatasi:
            raise IstekHatasi(400, "Klasör proje dışına ya da korunan bir yere çıkıyor.")
        if hedef == Path(self.kok).resolve():
            raise IstekHatasi(400, "Panelden proje köküne iş verilemez; bir alt klasör seç.")
        return klasor

    def ver(self, govde):
        kademe, gorev, klasor = gorev_dogrula(govde)
        klasor = self.klasor_coz(klasor)
        self.isler.baslat(kademe, gorev, klasor)
        return {"basladi": True, "kademe": kademe}


class Isleyici(http.server.BaseHTTPRequestHandler):
    """HTTP katmanı; uygulama ve port, isleyici_kur ile alt sınıfa bağlanır."""
    server_version, sys_version = "isci", ""
    protocol_version = "HTTP/1.1"  # bağlantı yeniden kullanılır (uzak tünelde her istek yeni bağlantı açmasın)
    timeout = 15  # yarım bırakılan bağlantı iş parçacığını sonsuza dek tutmasın
    uygulama, port = None, None
    _yol = ""

    def _gonder(self, kod, govde, tur):
        self.send_response(kod)
        for ad, deger in {**GUVENLIK_BASLIKLARI, "Content-Type": tur, "Content-Length": str(len(govde))}.items():
            self.send_header(ad, deger)
        self.end_headers()
        self.wfile.write(govde)

    def _json(self, kod, veri):
        self._gonder(kod, json.dumps(veri, ensure_ascii=False).encode(), "application/json; charset=utf-8")

    def _kapi(self, yazma_mi):
        """Host, Origin ve (API için) belirteç denetimi; geçemezse IstekHatasi."""
        if not host_gecerli(self.headers.get("Host", ""), self.port):
            raise IstekHatasi(403, "Host reddedildi.")
        if not origin_gecerli(self.headers.get("Origin"), self.port, zorunlu=yazma_mi):
            raise IstekHatasi(403, "Origin reddedildi.")
        if self._yol.startswith("/api/") and not self.uygulama.belirtecler.gecerli(self.headers.get(BELIRTEC_BASLIGI)):
            raise IstekHatasi(403, "Oturum belirteci geçersiz; sayfayı yenile.")

    def _guvenli(self, is_fn):
        """İşi çalıştırır; her hatayı anahtar ve yol temizlenmiş kısa bir JSON'a çevirir."""
        try:
            if not self.path.startswith("/"):  # mutlak biçimli istek satırı (http://...) kabul edilmez
                raise IstekHatasi(400, "Geçersiz istek satırı.")
            self._yol = urllib.parse.urlsplit(self.path).path  # denetim ve yönlendirme aynı değeri kullanır
            is_fn()
        except IstekHatasi as h:
            self.close_connection = True  # gövde okunmamış olabilir; bağlantı yeniden kullanılmaz
            self._json(h.kod, {"tamam": False, "hata": str(h)})
        except (isci.IsciHatasi, OSError, ValueError) as h:
            self.close_connection = True
            self._json(500, {"tamam": False, "hata": metni_temizle(h, self.uygulama.kok)})

    def _okuma(self):
        self._kapi(False)
        okuma = {"/api/durum": self.uygulama.durum, "/api/oda": self.uygulama.oda,
                 "/api/usta": self.uygulama.usta, "/api/ayar": self.uygulama.ayar_getir}
        if self._yol in okuma:
            self._json(200, okuma[self._yol](urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)))
        else:
            self._statik(self._yol)

    def _statik(self, yol):
        dosya = isci.arayuz_dosyasi(self.uygulama.kok, yol)
        if dosya is None:
            raise IstekHatasi(404, "Bulunamadı.")
        govde = dosya.read_bytes()
        tur = mimetypes.guess_type(dosya.name)[0] or "application/octet-stream"
        if dosya.suffix == ".html":
            govde = govde.replace(YER_TUTUCU, self.uygulama.belirtecler.yeni().encode())
        self._gonder(200, govde, tur + ("; charset=utf-8" if tur.startswith("text/") else ""))

    def _yazma(self):
        self._kapi(True)
        yazma = {"/api/ver": self.uygulama.ver, "/api/ayar": self.uygulama.ayar_kaydet}
        islem = yazma.get(self._yol)
        if islem is None:
            raise IstekHatasi(404, "Bulunamadı.")
        govde = govde_coz(self.headers, self.rfile.read)
        self._json(200, {"tamam": True, "veri": islem(govde)})

    def do_GET(self):
        self._guvenli(self._okuma)

    def do_POST(self):
        self._guvenli(self._yazma)

    def log_message(self, *_):
        return


def isleyici_kur(uygulama, port):
    return type("BagliIsleyici", (Isleyici,), {"uygulama": uygulama, "port": port})


def sunucu_kur(kok, port, isci_yolu=None):
    """Sunucuyu kurar (başlatmaz). port 0 verilirse boş bir port seçilir."""
    uygulama = Uygulama(kok, isci_yolu or Path(isci.__file__).resolve())
    sunucu = http.server.ThreadingHTTPServer(("127.0.0.1", port), None)
    sunucu.RequestHandlerClass = isleyici_kur(uygulama, sunucu.server_address[1])
    sunucu.daemon_threads = True
    return sunucu, uygulama


def calistir(kok, port):
    sunucu, _ = sunucu_kur(kok, port)
    print(f"Arayüz açık: http://127.0.0.1:{port}  (kapatmak için Ctrl+C)")
    try:
        sunucu.serve_forever()
    except KeyboardInterrupt:
        print("kapandı")
