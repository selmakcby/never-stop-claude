"""isci_arayuz güvenlik ve uç nokta testleri. Çalıştır: python3 -m unittest discover test"""
import http.client
import json
import os
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "bin"))
import isci  # noqa: E402
import isci_arayuz as ia  # noqa: E402

SAHTE_ANAHTAR = "sk-or-v1-" + "ab12" * 16
AYAR = {"kademeler": {"bedava": ["a/b:free", "openrouter/free"], "ucuz": "deepseek/x-1"}, "gunluk_tavan_usd": 0.5}


def proje_kur(d):
    kok = Path(d).resolve()
    (kok / ".isci/arayuz").mkdir(parents=True)
    (kok / ".isci/arayuz/index.html").write_text('<meta name="b" content="__OTURUM_BELIRTECI__">')
    (kok / ".isci/ayar.json").write_text(json.dumps(AYAR, indent=2))
    return kok


class DogrulamaTesti(unittest.TestCase):
    def test_host_yalniz_yerel(self):
        self.assertTrue(ia.host_gecerli("127.0.0.1:8790", 8790))
        self.assertTrue(ia.host_gecerli("localhost:8790", 8790))
        for kotu in ("kotu.site:8790", "127.0.0.1:8791", "127.0.0.1", "", "127.0.0.1:8790.kotu.site"):
            self.assertFalse(ia.host_gecerli(kotu, 8790), kotu)

    def test_origin(self):
        self.assertTrue(ia.origin_gecerli("http://127.0.0.1:8790", 8790, True))
        self.assertFalse(ia.origin_gecerli(None, 8790, True))
        self.assertTrue(ia.origin_gecerli(None, 8790, False))
        for kotu in ("https://kotu.site", "null", "http://127.0.0.1:9999", "http://127.0.0.1:8790.kotu.site"):
            self.assertFalse(ia.origin_gecerli(kotu, 8790, False), kotu)

    def test_belirtec_rastgele_ve_sinirli(self):
        b = ia.OturumBelirtecleri(en_fazla=2)
        t1, t2 = b.yeni(), b.yeni()
        self.assertNotEqual(t1, t2)
        self.assertGreaterEqual(len(t1), 40)
        self.assertTrue(b.gecerli(t1) and b.gecerli(t2))
        for kotu in ("", None, t1[:-1], t1 + "x", 5):
            self.assertFalse(b.gecerli(kotu))
        b.yeni()
        self.assertFalse(b.gecerli(t1))  # en eski düşer

    def test_gorev_dogrulama(self):
        self.assertEqual(ia.gorev_dogrula({"kademe": "ucuz", "gorev": " iş ", "klasor": "src"}), ("ucuz", "iş", "src"))
        self.assertIsNone(ia.gorev_dogrula({"kademe": "ucuz", "gorev": "x" * 4000})[2])  # klasör yoksa kaynak klasör seçilir
        kotuler = [{"kademe": "pahali", "gorev": "x"}, {"kademe": "__proto__", "gorev": "x"},
                   {"kademe": "ucuz", "gorev": ""}, {"kademe": "ucuz", "gorev": 5},
                   {"kademe": "ucuz", "gorev": "x" * 4001}, {"kademe": "ucuz", "gorev": "a\x00b"},
                   {"kademe": "ucuz", "gorev": "x", "klasor": ["src"]}, {"kademe": "ucuz", "gorev": "x", "klasor": "a" * 201}]
        for govde in kotuler:
            with self.assertRaises(ia.IstekHatasi):
                ia.gorev_dogrula(govde)

    def test_model_deseni(self):
        for iyi in ("deepseek/deepseek-v4.1-flash-1017", "baidu/ernie-5.5-flash-preview:free", "openrouter/free"):
            self.assertEqual(ia.model_dogrula(iyi), iyi)
        for kotu in ("", "deepseek", "../etc/passwd", "a/b c", "a/<script>", "a/b\n", "/a/b", "a/" + "x" * 200, "A/b", 7, None):
            with self.assertRaises(ia.IstekHatasi):
                ia.model_dogrula(kotu)

    def test_ayar_bicimi_korunur_ve_girdi_degismez(self):
        eski = json.loads(json.dumps({**AYAR, "en_fazla_cikti_token": 9000}))
        yeni = ia.ayar_dogrula({"gunluk_tavan_usd": 0.3, "kademeler": {"ucuz": ["deepseek/y-2"], "bedava": ["c/d:free"]}}, eski)
        self.assertEqual(yeni["kademeler"], {"bedava": ["c/d:free"], "ucuz": "deepseek/y-2"})
        self.assertEqual((yeni["gunluk_tavan_usd"], yeni["en_fazla_cikti_token"]), (0.3, 9000))
        self.assertEqual(eski["kademeler"]["ucuz"], "deepseek/x-1")
        iki = ia.ayar_dogrula({"gunluk_tavan_usd": 1, "kademeler": {"ucuz": ["a/b", "c/d"]}}, eski)
        self.assertEqual(iki["kademeler"]["ucuz"], ["a/b", "c/d"])

    def test_ayar_retleri(self):
        kotuler = [{"gunluk_tavan_usd": -1, "kademeler": {}}, {"gunluk_tavan_usd": 0, "kademeler": {}},
                   {"gunluk_tavan_usd": True, "kademeler": {}}, {"gunluk_tavan_usd": "0.3", "kademeler": {}},
                   {"gunluk_tavan_usd": float("nan"), "kademeler": {}}, {"gunluk_tavan_usd": 101, "kademeler": {}},
                   {"gunluk_tavan_usd": 0.3, "kademeler": {"pahali": ["a/b"]}},
                   {"gunluk_tavan_usd": 0.3, "kademeler": {"ucuz": []}},
                   {"gunluk_tavan_usd": 0.3, "kademeler": {"ucuz": "a/b"}},
                   {"gunluk_tavan_usd": 0.3, "kademeler": {"ucuz": ["a/b"] * 6}},
                   {"gunluk_tavan_usd": 0.3, "kademeler": {"ucuz": ["kotu model"]}},
                   {"gunluk_tavan_usd": 0.3}]
        for govde in kotuler:
            with self.assertRaises(ia.IstekHatasi, msg=str(govde)):
                ia.ayar_dogrula(govde, AYAR)

    def test_ver_komutu_kabuksuz_ve_secenek_enjeksiyonu_yok(self):
        komut = ia.ver_komutu("/x/isci.py", "ucuz", "src", "--kademe guclu")
        self.assertEqual(komut[-2:], ["--", "--kademe guclu"])
        self.assertEqual(komut[2:7], ["ver", "--kademe", "ucuz", "--klasor", "src"])

    def test_gorev_karti(self):
        kart = ia.gorev_karti("arama fonksiyonu", "src")
        self.assertEqual([s.split(":")[0] for s in kart.splitlines()], ["AMAÇ", "GİRDİ", "ÇIKTI", "YAPMA"])
        self.assertEqual(ia.gorev_karti("AMAÇ: x\nYAPMA: y", "src"), "AMAÇ: x\nYAPMA: y")

    def test_metin_temizleme_anahtar_ve_yol_gizler(self):
        kok = Path(tempfile.mkdtemp())
        metin = f"hata {SAHTE_ANAHTAR} Bearer xyz {kok.resolve()}/src/a.py {Path.home()}/.config"
        temiz = ia.metni_temizle(metin, kok)
        for gizli in (SAHTE_ANAHTAR, "xyz", str(kok.resolve()), str(Path.home())):
            self.assertNotIn(gizli, temiz)
        self.assertIn("./src/a.py", temiz)

    def test_klasor_kacisi_guvenli_yoldan_gecer(self):
        with tempfile.TemporaryDirectory() as d:
            uyg = ia.Uygulama(proje_kur(d), Path("/yok/isci.py"))
            for kotu in ("..", "../disari", "/etc", "~", ".isci", ".git/hooks", "src/../../x"):
                with self.assertRaises(ia.IstekHatasi, msg=kotu):
                    uyg.ver({"kademe": "ucuz", "gorev": "x", "klasor": kotu})
            self.assertFalse(uyg.isler.durum()["calisiyor"])


class PanelVerisiTesti(unittest.TestCase):
    def test_oda_ozeti_bugun_ve_son_is(self):
        kayitlar = [
            {"zaman": "2026-12-06T10:00:00+00:00", "kademe": "ucuz", "model": "m", "maliyet_usd": 0.5, "dosyalar": [], "gorev": "eski"},
            {"zaman": "2026-12-07T10:00:00+00:00", "kademe": "bedava", "model": "b", "maliyet_usd": 0, "dosyalar": []},
            {"zaman": "2026-12-07T11:00:00+00:00", "kademe": "ucuz", "model": "m2", "maliyet_usd": 0.002, "satir": 40,
             "dosyalar": ["src/a.py", "test/t.py"], "dosya_satir": {"src/a.py": 30, "test/t.py": 10},
             "gorev": "kısa", "kart": "AMAÇ: uzun kart", "sure_sn": 12, "durum": "tamam"}]
        o = ia.oda_ozeti("ucuz", AYAR, kayitlar, "2026-12-07")
        self.assertEqual((o["modeller"], o["bugun_is"], o["bugun_usd"]), (["deepseek/x-1"], 1, 0.002))
        self.assertEqual(o["son_is"]["kart"], "AMAÇ: uzun kart")
        self.assertEqual(o["son_is"]["dosyalar"], [{"yol": "src/a.py", "satir": 30}, {"yol": "test/t.py", "satir": 10}])
        self.assertIsNone(ia.oda_ozeti("guclu", AYAR, kayitlar, "2026-12-07")["son_is"])
        self.assertEqual(ia.oda_ozeti("ucuz", AYAR, kayitlar[:1], "2026-12-07")["son_is"]["kart"], "eski")

    def test_adim_gunlugu(self):
        with tempfile.TemporaryDirectory() as d:
            kok = Path(d)
            isci.adim_kaydet(kok, "plan")
            isci.adim_kaydet(kok, "kart", "ucuz", "panelden verildi")
            with (kok / isci.ADIM_GUNLUGU_ADI).open("a") as f:
                f.write("{bozuk\n")
            adimlar = isci.adimlari_oku(kok)
            self.assertEqual([(a["adim"], a["kademe"]) for a in adimlar], [("plan", None), ("kart", "ucuz")])


class SunucuTesti(unittest.TestCase):
    """Gerçek sunucuyu boş bir portta açıp HTTP üzerinden dener."""

    def setUp(self):
        self._d = tempfile.TemporaryDirectory()
        self.kok = proje_kur(self._d.name)
        self.sahte = Path(self._d.name) / "sahte_isci.py"
        self.sahte.write_text(
            "import sys, os, time\ntime.sleep(0.2)\n"
            "print('HATA: OpenRouter 401: ' + os.environ.get('OPENROUTER_API_KEY', '') + ' ' + os.getcwd(), file=sys.stderr)\n"
            "sys.exit(1)\n")
        os.environ["OPENROUTER_API_KEY"] = SAHTE_ANAHTAR
        self.sunucu, self.uyg = ia.sunucu_kur(self.kok, 0, isci_yolu=self.sahte)
        self.port = self.sunucu.server_address[1]
        threading.Thread(target=self.sunucu.serve_forever, daemon=True).start()

    def tearDown(self):
        self.sunucu.shutdown()
        self.sunucu.server_close()
        os.environ.pop("OPENROUTER_API_KEY", None)
        self._d.cleanup()

    def istek(self, yontem, yol, govde=None, basliklar=None):
        b = {"Host": f"127.0.0.1:{self.port}", **(basliklar or {})}
        baglanti = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        baglanti.putrequest(yontem, yol, skip_host=True)
        veri = govde if isinstance(govde, bytes) else (json.dumps(govde).encode() if govde is not None else b"")
        for ad, deger in {**b, "Content-Length": str(len(veri))}.items():
            baglanti.putheader(ad, deger)
        baglanti.endheaders(veri)
        cevap = baglanti.getresponse()
        icerik = cevap.read().decode()
        baglanti.close()
        return cevap.status, icerik, cevap

    def belirtec(self):
        durum, sayfa, cevap = self.istek("GET", "/")
        self.assertEqual(durum, 200)
        self.assertEqual(cevap.getheader("X-Frame-Options"), "DENY")
        self.assertNotIn("__OTURUM_BELIRTECI__", sayfa)
        return sayfa.split('content="')[1].split('"')[0]

    def yaz(self, yol, govde, belirtec, **ek):
        b = {"Origin": f"http://127.0.0.1:{self.port}", "Content-Type": "application/json", ia.BELIRTEC_BASLIGI: belirtec, **ek}
        return self.istek("POST", yol, govde, b)

    def test_sayfa_her_yuklemede_yeni_belirtec(self):
        self.assertNotEqual(self.belirtec(), self.belirtec())

    def test_api_belirtecsiz_ve_yanlis_hostla_reddedilir(self):
        t = self.belirtec()
        self.assertEqual(self.istek("GET", "/api/durum")[0], 403)
        self.assertEqual(self.istek("GET", "/api/durum", basliklar={ia.BELIRTEC_BASLIGI: "yanlis"})[0], 403)
        self.assertEqual(self.istek("GET", "/api/durum", basliklar={ia.BELIRTEC_BASLIGI: t})[0], 200)
        self.assertEqual(self.istek("GET", "/", basliklar={"Host": "kotu.site"})[0], 403)
        self.assertEqual(self.istek("GET", "/api/durum", basliklar={ia.BELIRTEC_BASLIGI: t, "Host": "kotu.site"})[0], 403)

    def test_yazma_origin_tur_boy_ve_yontem(self):
        t = self.belirtec()
        govde = {"gunluk_tavan_usd": 0.3, "kademeler": {}}
        self.assertEqual(self.yaz("/api/ayar", govde, t, Origin="https://kotu.site")[0], 403)
        b = {"Content-Type": "application/json", ia.BELIRTEC_BASLIGI: t}
        self.assertEqual(self.istek("POST", "/api/ayar", govde, b)[0], 403)  # Origin yok
        self.assertEqual(self.yaz("/api/ayar", govde, t, **{"Content-Type": "text/plain"})[0], 415)
        self.assertEqual(self.yaz("/api/ayar", b"x" * (ia.EN_FAZLA_GOVDE + 1), t)[0], 413)
        self.assertEqual(self.yaz("/api/ayar", b"[1]", t)[0], 400)
        self.assertEqual(self.yaz("/api/ayar", govde, "yanlis")[0], 403)
        self.assertEqual(self.yaz("/api/yok", govde, t)[0], 404)
        self.assertIn(self.istek("PUT", "/api/ayar", govde, {ia.BELIRTEC_BASLIGI: t})[0], (405, 501))
        self.assertEqual(self.istek("GET", "/api/oda?kademe=pahali", basliklar={ia.BELIRTEC_BASLIGI: t})[0], 400)

    def test_ayar_kaydedilir_bicim_korunur(self):
        t = self.belirtec()
        durum, _, _ = self.yaz("/api/ayar", {"gunluk_tavan_usd": 0.3, "kademeler": {"ucuz": ["deepseek/y-2"]}}, t)
        self.assertEqual(durum, 200)
        ham = (self.kok / ".isci/ayar.json").read_text()
        self.assertIn('\n  "kademeler"', ham)
        ayar = json.loads(ham)
        self.assertEqual((ayar["gunluk_tavan_usd"], ayar["kademeler"]["ucuz"], ayar["kademeler"]["bedava"]),
                         (0.3, "deepseek/y-2", ["a/b:free", "openrouter/free"]))
        self.assertEqual(self.yaz("/api/ayar", {"gunluk_tavan_usd": 0.3, "kademeler": {"ucuz": ["x y"]}}, t)[0], 400)
        self.assertEqual(json.loads((self.kok / ".isci/ayar.json").read_text())["kademeler"]["ucuz"], "deepseek/y-2")

    def test_is_verilir_anahtar_ve_yol_hicbir_yanitta_yok(self):
        t = self.belirtec()
        durum, icerik, _ = self.yaz("/api/ver", {"kademe": "ucuz", "gorev": "not arama"}, t)
        self.assertEqual(durum, 200, icerik)
        self.assertEqual(self.yaz("/api/ver", {"kademe": "ucuz", "gorev": "ikinci"}, t)[0], 409)
        self.assertEqual(self.yaz("/api/ver", {"kademe": "ucuz", "gorev": "x" * 4001}, t)[0], 400)
        for _ in range(50):
            if not self.uyg.isler.durum()["calisiyor"]:
                break
            time.sleep(0.1)
        yanitlar = [self.istek("GET", y, basliklar={ia.BELIRTEC_BASLIGI: t})[1]
                    for y in ("/api/durum", "/api/oda?kademe=ucuz", "/api/usta", "/api/ayar")]
        self.assertIn("401", yanitlar[0])
        tum = json.loads(yanitlar[0])
        self.assertEqual(sorted(tum["odalar"]), ["bedava", "guclu", "ucuz"])
        self.assertEqual(tum["usta"][-1]["adim"], "kart")
        self.assertEqual(tum["ayar"]["kademeler"]["ucuz"], ["deepseek/x-1"])
        for y in yanitlar:
            self.assertNotIn(SAHTE_ANAHTAR, y)
            self.assertNotIn(str(self.kok), y)
        self.assertIn("panelden verildi", yanitlar[2])


class PanelIsKapanisTesti(unittest.TestCase):
    """Panelden verilen işte usta yok: iş bitince adım boşa döner, günlüğe kapanış satırı düşer."""

    def _kostur(self, betik):
        with tempfile.TemporaryDirectory() as d:
            kok = proje_kur(d)
            sahte = Path(d) / "sahte.py"
            sahte.write_text(betik)
            yonetici = ia.IsYoneticisi(kok, sahte)
            yonetici.baslat("ucuz", "görev", ".")
            for _ in range(100):
                if not yonetici.durum()["calisiyor"]:
                    break
                time.sleep(0.05)
            return isci.json_oku(kok / isci.DURUM_ADI, {}), isci.adimlari_oku(kok), yonetici.durum()

    def test_basarili_is_bitince_adim_bosa_doner(self):
        betik = ("import json, sys\nsys.path.insert(0, %r)\nimport isci\nfrom pathlib import Path\n"
                 "isci.durum_yaz(Path.cwd(), isci.ADIMLAR['denetim'])\nisci.adim_kaydet(Path.cwd(), 'denetim', 'ucuz', '3 satır')\n"
                 "print(json.dumps({'yazilan_dosyalar': ['a.py'], 'isci_notu': '', 'maliyet_usd': 0, 'sure_sn': 1}))\n"
                 % str(Path(isci.__file__).parent))
        durum, adimlar, panel = self._kostur(betik)
        self.assertEqual((durum["adim"], durum["hata"]), (0, None))
        self.assertEqual([a["adim"] for a in adimlar], ["kart", "denetim", "bitti"])
        self.assertEqual(adimlar[-1]["kademe"], "ucuz")
        self.assertIsNone(panel["hata"])

    def test_basarisiz_iste_hata_durumu_korunur(self):
        betik = ("import sys\nsys.path.insert(0, %r)\nimport isci\nfrom pathlib import Path\n"
                 "isci.durum_yaz(Path.cwd(), isci.ADIMLAR['bitti'], hata='OpenRouter 429')\n"
                 "print('HATA: OpenRouter 429', file=sys.stderr)\nsys.exit(1)\n" % str(Path(isci.__file__).parent))
        durum, adimlar, panel = self._kostur(betik)
        self.assertEqual((durum["adim"], durum["hata"]), (0, "OpenRouter 429"))
        self.assertNotIn("bitti", [a["adim"] for a in adimlar])
        self.assertIn("429", panel["hata"])


class UstaGunluguGorunumTesti(unittest.TestCase):
    def test_usta_gunlugu_satirlari_kesilmez_kayar(self):
        sayfa = (Path(__file__).resolve().parent.parent / "sablon/arayuz/index.html").read_text()
        kurallar = [s for s in sayfa.splitlines() if s.startswith(".p-adim")]
        self.assertTrue(kurallar)
        for kural in kurallar:
            self.assertNotIn("ellipsis", kural)
            self.assertNotIn("nowrap", kural)
        self.assertTrue(any("overflow-wrap" in k for k in kurallar))


if __name__ == "__main__":
    unittest.main()
