"""Güvenlik incelemesi bulgularının testleri. Çalıştır: python3 -m unittest discover test"""
import argparse
import http.client
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "bin"))
import isci  # noqa: E402
import isci_arayuz as ia  # noqa: E402

DEPO = Path(__file__).resolve().parent.parent


def proje(d, ayar=None):
    kok = Path(d).resolve()
    (kok / ".isci/arayuz").mkdir(parents=True)
    (kok / ".isci/arayuz/index.html").write_text(
        '<meta name="isci-belirtec" content="__OTURUM_BELIRTECI__"><script src="kale.js"></script>')
    (kok / ".isci/ayar.json").write_text(json.dumps(ayar or {"kademeler": {"ucuz": "a/b"}, "gunluk_tavan_usd": 0.5}))
    return kok


class KorunanKlasorTesti(unittest.TestCase):
    """Bulgu 1: büyük/küçük harf ve aynı dosya denetimi."""

    def test_buyuk_harfli_korunan_klasorler_reddedilir(self):
        with tempfile.TemporaryDirectory() as d:
            kok = Path(d)
            for yol in (".GIT/hooks/pre-commit", ".ISCI/isci.py", ".Claude/settings.json", "alt/.Git/config"):
                with self.assertRaises(isci.IsciHatasi, msg=yol):
                    isci.guvenli_yol(kok, yol)

    def test_ayni_dosya_denetimi(self):
        with tempfile.TemporaryDirectory() as d:
            kok = Path(d).resolve()
            (kok / ".git").mkdir()
            (kok / "kisayol").symlink_to(kok / ".git")
            with self.assertRaises(isci.IsciHatasi):
                isci.guvenli_yol(kok, "kisayol/hooks/x")


class YasakDosyaTesti(unittest.TestCase):
    """Bulgu 1b-i: model çıktısı kökteki tehlikeli dosyalara yazamaz."""

    def test_yasak_dosyalar_reddedilir(self):
        with tempfile.TemporaryDirectory() as d:
            kok = Path(d).resolve()
            for yol in ("CLAUDE.md", "claude.MD", ".mcp.json", ".env", ".env.local", ".ENVRC", ".vscode/settings.json",
                        ".github/workflows/x.yml", ".gitignore", "package.json", "Makefile", "makefile",
                        ".gizli/x.py", "src/.env", "src/.vscode/tasks.json"):
                with self.assertRaises(isci.IsciHatasi, msg=yol):
                    isci.dosyalari_yaz(kok, kok, [(yol, "x")])
            self.assertEqual(sorted(p.name for p in kok.iterdir()), [])

    def test_normal_dosyalar_yazilir(self):
        with tempfile.TemporaryDirectory() as d:
            kok = Path(d).resolve()
            self.assertEqual(isci.dosyalari_yaz(kok, kok, [("src/a.py", "x"), ("README.md", "y")]), ["src/a.py", "README.md"])


class YedekTesti(unittest.TestCase):
    """Bulgu 1b-ii: var olan dosyanın üzerine yazmadan önce .bak yedeği."""

    def test_var_olan_dosya_yedeklenir(self):
        with tempfile.TemporaryDirectory() as d:
            kok = Path(d).resolve()
            (kok / "src").mkdir()
            (kok / "src/a.py").write_text("eski")
            isci.dosyalari_yaz(kok, kok / "src", [("a.py", "yeni"), ("b.py", "b")])
            self.assertEqual((kok / "src/a.py").read_text(), "yeni")
            self.assertEqual((kok / "src/a.py.bak").read_text(), "eski")
            self.assertFalse((kok / "src/b.py.bak").exists())


class PanelKlasorTesti(unittest.TestCase):
    """Bulgu 1b-iii: panel varsayılanı kaynak klasör; kök kabul edilmez."""

    def test_varsayilan_kaynak_klasor(self):
        self.assertEqual(ia.kaynak_klasoru({}), "src")
        self.assertEqual(ia.kaynak_klasoru({"kaynak_klasor": "lib"}), "lib")
        self.assertEqual(ia.kaynak_klasoru({"kaynak_klasor": 5}), "src")

    def test_kok_reddedilir_varsayilan_src(self):
        with tempfile.TemporaryDirectory() as d:
            uyg = ia.Uygulama(proje(d), Path("/yok"))
            for kok_yolu in (".", "./", "src/..", ""):
                with self.assertRaises(ia.IstekHatasi, msg=kok_yolu):
                    uyg.klasor_coz(kok_yolu)
            self.assertEqual(uyg.klasor_coz(None), "src")
            self.assertEqual(uyg.klasor_coz("test"), "test")

    def test_panel_kok_gondermez(self):
        self.assertNotIn("klasor: '.'", (DEPO / "sablon/arayuz/panel.js").read_text())


class SunucuGuvenlikTesti(unittest.TestCase):
    def setUp(self):
        self._d = tempfile.TemporaryDirectory()
        self.kok = proje(self._d.name)
        self.sunucu, self.uyg = ia.sunucu_kur(self.kok, 0, isci_yolu=Path("/yok"))
        self.port = self.sunucu.server_address[1]
        threading.Thread(target=self.sunucu.serve_forever, daemon=True).start()

    def tearDown(self):
        self.sunucu.shutdown()
        self.sunucu.server_close()
        self._d.cleanup()

    def istek(self, yol, basliklar):
        b = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        b.putrequest("GET", yol, skip_host=True, skip_accept_encoding=True)
        for ad, deger in {"Host": f"127.0.0.1:{self.port}", **basliklar}.items():
            b.putheader(ad, deger)
        b.endheaders()
        c = b.getresponse()
        govde = c.read().decode()
        b.close()
        return c.status, govde, c

    def test_mutlak_istek_satiri_belirteci_atlayamaz(self):
        """Bulgu 2."""
        durum, govde, _ = self.istek(f"http://127.0.0.1:{self.port}/api/durum", {})
        self.assertEqual(durum, 400, govde)
        durum, _, _ = self.istek("api/durum", {})
        self.assertEqual(durum, 400)

    def test_csp_inline_script_yok_ve_corp(self):
        """Bulgu 5."""
        _, _, c = self.istek("/", {})
        csp = c.getheader("Content-Security-Policy")
        script = [p for p in csp.split(";") if p.strip().startswith("script-src")][0]
        self.assertNotIn("unsafe-inline", script)
        self.assertEqual(c.getheader("Cross-Origin-Resource-Policy"), "same-origin")

    def test_isleyici_zaman_asimi(self):
        """Bulgu 7."""
        self.assertEqual(ia.Isleyici.timeout, 15)


class SayfaTesti(unittest.TestCase):
    def test_sayfalarda_satir_ici_script_yok(self):
        """Bulgu 5: CSP 'unsafe-inline' olmadan çalışsın diye."""
        import re
        for ad in ("index.html", "vektor.html"):
            sayfa = (DEPO / "sablon/arayuz" / ad).read_text()
            for etiket in re.findall(r"<script[^>]*>", sayfa):
                self.assertIn("src=", etiket, ad)
            self.assertNotRegex(sayfa, r"\son[a-z]+=", ad)


class GunlukTesti(unittest.TestCase):
    """Bulgu 3: dosya yazma hatasında da ücretli iş günlüğe girer."""

    def test_yazma_hatasi_gunlugu_atlamaz(self):
        with tempfile.TemporaryDirectory() as d:
            kok = Path(d).resolve()
            args = argparse.Namespace(kademe="ucuz", klasor=".", gorev="g")
            cevap = {"choices": [{"message": {"content": "<<<DOSYA a.py>>>\nx\n<<<SON>>>"}, "finish_reason": "stop"}],
                     "usage": {"cost": 0.25}, "model": "a/b"}
            for hata in (OSError("disk dolu"), ValueError("bozuk")):
                with mock.patch.object(isci, "dosyalari_yaz", side_effect=hata):
                    with self.assertRaises(isci.IsciHatasi):
                        isci.sonucu_isle(kok, args, "a/b", cevap, 1.0, 100)
            kayitlar = isci.gunlugu_oku(kok)
            self.assertEqual([(k["durum"], k["maliyet_usd"]) for k in kayitlar], [("basarisiz", 0.25)] * 2)
            self.assertAlmostEqual(isci.bugunku_harcama(kayitlar), 0.5)


class CliKlasorTesti(unittest.TestCase):
    """Bulgu 9: ver --klasor da guvenli_yol'dan geçer (ağa çıkmadan reddedilir)."""

    def test_disari_cikan_klasor_reddedilir(self):
        with tempfile.TemporaryDirectory() as d:
            kok = proje(d)
            eski = os.getcwd()
            os.chdir(kok)
            try:
                for kotu in ("..", "../disari", "/tmp", ".git"):
                    args = argparse.Namespace(kademe="ucuz", klasor=kotu, gorev="g", dosya=None)
                    with mock.patch.object(isci, "istek_akis", side_effect=AssertionError("ağa çıkıldı")), \
                            mock.patch.object(isci, "anahtari_oku", return_value="sk-or-x"):
                        with self.assertRaises(isci.IsciHatasi, msg=kotu):
                            isci.komut_ver(args)
            finally:
                os.chdir(eski)


class IsKilidiTesti(unittest.TestCase):
    """Bulgu 8: beklenmeyen istisnada panel kilitli kalmaz."""

    def test_beklenmeyen_hatada_calisiyor_duser(self):
        with tempfile.TemporaryDirectory() as d:
            yonetici = ia.IsYoneticisi(proje(d), Path("/yok"))
            with mock.patch.object(ia.subprocess, "run", side_effect=RuntimeError("beklenmeyen")), \
                    mock.patch("threading.excepthook"):
                yonetici.baslat("ucuz", "g", "src")
                for _ in range(50):
                    if not yonetici.durum()["calisiyor"]:
                        break
                    time.sleep(0.05)
            self.assertFalse(yonetici.durum()["calisiyor"])
            self.assertTrue(yonetici.durum()["hata"])


class KurulumTesti(unittest.TestCase):
    """Bulgu 12: CLAUDE.md satır sonu + ilk eklemede yedek."""

    def test_claude_md_yedek_ve_satir_sonu(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d)
            (p / "CLAUDE.md").write_text("kendi notum")
            ortam = {**os.environ, "OPENROUTER_API_KEY": "sk-or-test", "HOME": d}
            for _ in range(2):  # ikinci kurulum yedeği ezmez, bölümü ikilemez
                subprocess.run(["bash", str(DEPO / "kur.sh")], cwd=p, env=ortam, check=True, capture_output=True)
            icerik = (p / "CLAUDE.md").read_text()
            self.assertTrue(icerik.startswith("kendi notum\n"))
            self.assertEqual(icerik.count("isci-sistemi başlangıç"), 1)
            self.assertEqual((p / "CLAUDE.md.isci-yedek").read_text(), "kendi notum")


class DepoTesti(unittest.TestCase):
    """Bulgu 13."""

    def test_gitignore(self):
        satirlar = (DEPO / ".gitignore").read_text().splitlines()
        for gerekli in ("__pycache__/", "*.pyc", ".DS_Store"):
            self.assertIn(gerekli, satirlar)


if __name__ == "__main__":
    unittest.main()
