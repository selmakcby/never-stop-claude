"""isci.py güvenlik ve ayrıştırma testleri. Çalıştır: python3 -m unittest discover test"""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "bin"))
import isci  # noqa: E402


class GuvenliYolTesti(unittest.TestCase):
    def setUp(self):
        self.klasor = Path(tempfile.mkdtemp()) / "cikti"
        self.klasor.mkdir()

    def test_normal_yol_kabul_edilir(self):
        hedef = isci.guvenli_yol(self.klasor, "src/app.py")
        self.assertEqual(hedef, (self.klasor / "src/app.py").resolve())

    def test_ust_klasore_cikis_reddedilir(self):
        with self.assertRaises(isci.IsciHatasi):
            isci.guvenli_yol(self.klasor, "../../.zshrc")

    def test_mutlak_yol_reddedilir(self):
        with self.assertRaises(isci.IsciHatasi):
            isci.guvenli_yol(self.klasor, "/etc/passwd")

    def test_ev_dizini_kisaltmasi_reddedilir(self):
        with self.assertRaises(isci.IsciHatasi):
            isci.guvenli_yol(self.klasor, "~/.ssh/authorized_keys")

    def test_korunan_klasorler_reddedilir(self):
        for yol in (".git/hooks/pre-commit", ".claude/settings.json", ".isci/ayar.json"):
            with self.assertRaises(isci.IsciHatasi):
                isci.guvenli_yol(self.klasor, yol)

    def test_bos_yol_reddedilir(self):
        with self.assertRaises(isci.IsciHatasi):
            isci.guvenli_yol(self.klasor, "  ")


class AyiklamaTesti(unittest.TestCase):
    def test_iki_dosya_ve_not(self):
        metin = ("Yaptım.\n<<<DOSYA a.py>>>\nprint(1)\n<<<SON>>>\n"
                 "<<<DOSYA b/c.txt>>>\nmerhaba\ndünya\n<<<SON>>>\nTest yazmadım.")
        dosyalar, isci_notu = isci.dosyalari_ayikla(metin)
        self.assertEqual(dosyalar, [("a.py", "print(1)\n"), ("b/c.txt", "merhaba\ndünya\n")])
        self.assertEqual(isci_notu, "Yaptım.\nTest yazmadım.")

    def test_dosyasiz_cevap(self):
        dosyalar, isci_notu = isci.dosyalari_ayikla("Bunu yapamam.")
        self.assertEqual(dosyalar, [])
        self.assertEqual(isci_notu, "Bunu yapamam.")

    def test_yarim_cevap_hata_verir(self):
        with self.assertRaises(isci.IsciHatasi):
            isci.dosyalari_ayikla("<<<DOSYA a.py>>>\nprint(1)\n")


class HarcamaTesti(unittest.TestCase):
    def test_ozet_kademe_basina_toplar(self):
        kayitlar = [
            {"kademe": "ucuz", "girdi_token": 100, "cikti_token": 50, "maliyet_usd": 0.01},
            {"kademe": "ucuz", "girdi_token": 10, "cikti_token": 5, "maliyet_usd": 0.02},
            {"kademe": "bedava", "girdi_token": 7, "cikti_token": 3, "maliyet_usd": 0},
        ]
        sonuc = isci.ozet(kayitlar)
        self.assertEqual(sonuc["ucuz"]["is"], 2)
        self.assertEqual(sonuc["ucuz"]["token"], 165)
        self.assertAlmostEqual(sonuc["ucuz"]["usd"], 0.03)
        self.assertEqual(sonuc["bedava"]["is"], 1)

    def test_bugunku_harcama_eski_kaydi_saymaz(self):
        from datetime import datetime, timezone
        bugun = datetime.now(timezone.utc).isoformat(timespec="seconds")
        kayitlar = [{"zaman": bugun, "maliyet_usd": 0.5},
                    {"zaman": "2020-01-01T00:00:00+00:00", "maliyet_usd": 9}]
        self.assertAlmostEqual(isci.bugunku_harcama(kayitlar), 0.5)


class MesajTesti(unittest.TestCase):
    def test_proje_disi_girdi_reddedilir(self):
        kok = Path(tempfile.mkdtemp())
        with self.assertRaises(isci.IsciHatasi):
            isci.mesajlari_kur(kok, "görev", ["../gizli.txt"])

    def test_ortam_sisteme_dosya_kullaniciya_girer(self):
        kok = Path(tempfile.mkdtemp())
        (kok / ".isci").mkdir()
        (kok / ".isci/ORTAM.md").write_text("Dil: Python")
        (kok / "a.py").write_text("x = 1")
        sistem, kullanici = isci.mesajlari_kur(kok, "x'i 2 yap", ["a.py"])
        self.assertIn("Dil: Python", sistem["content"])
        self.assertIn('<dosya yol="a.py">', kullanici["content"])
        self.assertNotIn("x = 1", sistem["content"])



class KayitTesti(unittest.TestCase):
    def test_basarisiz_is_de_maliyetiyle_kaydedilir(self):
        cevap = {"model": "m/x", "usage": {"prompt_tokens": 10, "completion_tokens": 20, "cost": 0.5}}
        k = isci.kayit_olustur("ucuz", "m/y", cevap, 1.2, [], "görev", "basarisiz")
        self.assertEqual((k["durum"], k["maliyet_usd"], k["dosyalar"], k["model"]),
                         ("basarisiz", 0.5, [], "m/x"))

    def test_kullanim_yoksa_sifir(self):
        k = isci.kayit_olustur("bedava", "m/y", {}, 0.1, ["a.py"], "g" * 300, "tamam")
        self.assertEqual((k["girdi_token"], k["maliyet_usd"], len(k["gorev"]), k["model"]),
                         (0, 0, 120, "m/y"))

    def test_dosyalar_yalniz_izinli_klasore_yazilir(self):
        import tempfile
        from pathlib import Path
        with tempfile.TemporaryDirectory() as d:
            kok = Path(d).resolve(); (kok / "is").mkdir()
            self.assertEqual(isci.dosyalari_yaz(kok, kok / "is", [("a.py", "x")]), ["is/a.py"])
            with self.assertRaises(isci.IsciHatasi):
                isci.dosyalari_yaz(kok, kok / "is", [("b.py", "x"), ("../c.py", "x")])
            self.assertFalse((kok / "is" / "b.py").exists())


class ArayuzTesti(unittest.TestCase):
    def test_akis_satiri_birikir_ve_girdi_degismez(self):
        b0 = {"metin": "a", "bitis": None, "kullanim": {}, "model": None}
        b1 = isci.akis_satirini_isle('data: {"model":"m","choices":[{"delta":{"content":"b\\nc"}}]}', b0)
        b2 = isci.akis_satirini_isle('data: {"choices":[{"delta":{},"finish_reason":"length"}],"usage":{"cost":0.1}}', b1)
        self.assertEqual((b0["metin"], b2["metin"], b2["bitis"], b2["kullanim"], b2["model"]),
                         ("a", "ab\nc", "length", {"cost": 0.1}, "m"))
        b3 = isci.akis_satirini_isle('data: {"choices":[{"delta":{"reasoning":"abcd"}}]}', b0)
        self.assertEqual((b3["dusunce"], b3["metin"]), (4, "a"))
        for bos in (": OPENROUTER PROCESSING", "data: [DONE]", "", "data: {bozuk"):
            self.assertEqual(isci.akis_satirini_isle(bos, b2), b2)

    def test_akis_hatasi(self):
        with self.assertRaises(isci.IsciHatasi):
            isci.akis_satirini_isle('data: {"error":{"message":"x"}}', {"metin": "", "bitis": None, "kullanim": {}, "model": None})

    def test_ozet_yalniz_bugun_ve_basarili_satir(self):
        kayitlar = [
            {"zaman": "2026-12-05T10:00:00+00:00", "kademe": "ucuz", "model": "m", "satir": 9, "sure_sn": 1, "maliyet_usd": 1.0, "durum": "tamam"},
            {"zaman": "2026-12-06T10:00:00+00:00", "kademe": "bedava", "model": "m", "satir": 271, "sure_sn": 37.5, "maliyet_usd": 0, "durum": "tamam"},
            {"zaman": "2026-12-06T11:00:00+00:00", "kademe": "guclu", "model": "m", "satir": 0, "sure_sn": 5, "maliyet_usd": 0.1, "durum": "basarisiz"},
            {"zaman": "2026-12-06T12:00:00+00:00", "kademe": "ucuz", "model": "m", "sure_sn": 5, "maliyet_usd": 0.0076}]
        o = isci.ozet_kur({"adim": 3, "aktif": {"kademe": "ucuz"}}, kayitlar, 0.5, {"kalan": 998, "limit": 1000}, "2026-12-06")
        self.assertEqual((o["adim"], len(o["isler"]), o["harcanan_usd"], o["toplam_satir"], o["tavan_usd"]),
                         (3, 3, 0.1076, 271, 0.5))
        self.assertEqual(isci.ozet_kur({}, [], 0.5, {}, "2026-12-06")["adim"], 0)

    def test_arayuz_dosyasi_klasor_disina_cikamaz(self):
        with tempfile.TemporaryDirectory() as d:
            kok = Path(d).resolve(); (kok / ".isci/arayuz").mkdir(parents=True)
            (kok / ".isci/arayuz/index.html").write_text("x"); (kok / ".isci/ayar.json").write_text("{}")
            self.assertEqual(isci.arayuz_dosyasi(kok, "/?kare=1").name, "index.html")
            for kotu in ("/../ayar.json", "/../../etc/passwd", "/yok.html", "/"+"..%2Fayar.json"):
                self.assertIsNone(isci.arayuz_dosyasi(kok, kotu))

    def test_durum_yazimi_isi_durdurmaz_ve_gecici_ad_surece_ozel(self):
        import os
        with tempfile.TemporaryDirectory() as d:
            kok = Path(d).resolve()
            isci.durum_yaz(kok, 3, {"kademe": "ucuz"})
            self.assertEqual(isci.json_oku(kok / isci.DURUM_ADI, {})["adim"], 3)
            self.assertEqual([p.name for p in (kok / ".isci").iterdir()], ["durum.json"])
            (kok / ".isci" / "durum.json").unlink(); (kok / ".isci").rmdir(); (kok / ".isci").write_text("dosya")
            isci.durum_yaz(kok, 4)  # klasör yerine dosya var: hata fırlatmamalı

    def test_isci_proje_kokune_gore_yol_yazarsa_klasor_ikilenmez(self):
        with tempfile.TemporaryDirectory() as d:
            kok = Path(d).resolve(); (kok / "src").mkdir()
            self.assertEqual(isci.dosyalari_yaz(kok, kok / "src", [("src/notlar.py", "x"), ("b.py", "y"), ("src/alt/c.py", "z")]),
                             ["src/notlar.py", "src/b.py", "src/alt/c.py"])
            self.assertFalse((kok / "src" / "src").exists())
            self.assertEqual(isci.klasor_onekini_at(kok, kok / "src", "src"), "src")
            self.assertEqual(isci.klasor_onekini_at(kok, kok, "src/a.py"), "src/a.py")

    def test_devral_ortami_anahtari_yalniz_cocuk_surece_verir(self):
        ortam = {"PATH": "/bin", "ANTHROPIC_API_KEY": "eski"}
        yeni = isci.devral_ortami(ortam, "sk-or-x")
        self.assertEqual((yeni["ANTHROPIC_BASE_URL"], yeni["ANTHROPIC_AUTH_TOKEN"], yeni["ANTHROPIC_API_KEY"], yeni["PATH"]),
                         ("https://openrouter.ai/api", "sk-or-x", "", "/bin"))
        self.assertEqual(ortam, {"PATH": "/bin", "ANTHROPIC_API_KEY": "eski"})

    def test_kademe_tek_model_ya_da_liste(self):
        self.assertEqual(isci.model_listesi("a/b"), ["a/b"])
        self.assertEqual(isci.model_listesi(["a/b", "", 3, "c/d"]), ["a/b", "c/d"])
        self.assertEqual((isci.model_listesi(None), isci.model_listesi("")), ([], []))

    def test_yedege_yalniz_gecici_hatada_gecilir(self):
        self.assertTrue(isci.yedege_gecilir_mi("OpenRouter 429: istek sınırı doldu"))
        self.assertTrue(isci.yedege_gecilir_mi("OpenRouter bağlantısı koptu: x"))
        self.assertFalse(isci.yedege_gecilir_mi("OpenRouter 402: bakiye yetersiz"))
        self.assertFalse(isci.yedege_gecilir_mi("OpenRouter 401: anahtar geçersiz"))

if __name__ == "__main__":
    unittest.main()
