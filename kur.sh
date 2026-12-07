#!/bin/bash
# İşçi sistemini içinde bulunduğun projeye kurar.
# Kullanım: proje klasöründeyken  bash /yol/isci-sistemi/kur.sh
set -euo pipefail

KAYNAK="$(cd "$(dirname "$0")" && pwd)"
PROJE="$(pwd)"
ANAHTAR_KLASORU="$HOME/.config/isci"
ANAHTAR_DOSYASI="$ANAHTAR_KLASORU/anahtar"

if [ "$PROJE" = "$KAYNAK" ]; then
  echo "HATA: kur.sh'ı kendi proje klasöründen çalıştır, isci-sistemi klasöründen değil." >&2
  exit 1
fi
command -v python3 >/dev/null || { echo "HATA: python3 bulunamadı. Önce Python 3 kur." >&2; exit 1; }

echo "1/4 Dosyalar kopyalanıyor → $PROJE"
mkdir -p "$PROJE/.isci" "$PROJE/.claude/skills/isci-ver"
cp "$KAYNAK/bin/isci.py" "$PROJE/.isci/isci.py"
cp "$KAYNAK/bin/isci_arayuz.py" "$PROJE/.isci/isci_arayuz.py"
cp "$KAYNAK/sablon/.claude/skills/isci-ver/SKILL.md" "$PROJE/.claude/skills/isci-ver/SKILL.md"
[ -f "$PROJE/.isci/ayar.json" ] || cp "$KAYNAK/sablon/ayar.json" "$PROJE/.isci/ayar.json"
[ -f "$PROJE/.isci/ORTAM.md" ] || cp "$KAYNAK/sablon/ORTAM.md" "$PROJE/.isci/ORTAM.md"
rm -rf "$PROJE/.isci/arayuz" && cp -R "$KAYNAK/sablon/arayuz" "$PROJE/.isci/arayuz"

echo "2/4 CLAUDE.md'ye işçi bölümü ekleniyor"
touch "$PROJE/CLAUDE.md"
if ! grep -q "isci-sistemi başlangıç" "$PROJE/CLAUDE.md"; then
  if [ -s "$PROJE/CLAUDE.md" ]; then
    # ilk eklemeden önce yedek; dosya satır sonuyla bitmiyorsa ekle (son satır bölüme yapışmasın)
    [ -f "$PROJE/CLAUDE.md.isci-yedek" ] || cp "$PROJE/CLAUDE.md" "$PROJE/CLAUDE.md.isci-yedek"
    [ -z "$(tail -c 1 "$PROJE/CLAUDE.md")" ] || printf '\n' >> "$PROJE/CLAUDE.md"
  fi
  cat "$KAYNAK/sablon/CLAUDE-EK.md" >> "$PROJE/CLAUDE.md"
fi

echo "3/4 Günlük ve pano git'e girmesin"
touch "$PROJE/.gitignore"
grep -qxF ".isci/gunluk.jsonl" "$PROJE/.gitignore" || printf '.isci/gunluk.jsonl\n.isci/pano.html\n.isci/durum.json\n.isci/bedava.json\n' >> "$PROJE/.gitignore"
grep -qxF ".isci/adimlar.jsonl" "$PROJE/.gitignore" || printf '.isci/adimlar.jsonl\n' >> "$PROJE/.gitignore"

echo "4/4 OpenRouter anahtarı"
if [ -n "${OPENROUTER_API_KEY:-}" ] || [ -s "$ANAHTAR_DOSYASI" ]; then
  echo "    Anahtar zaten kayıtlı."
else
  echo "    openrouter.ai/settings/keys adresinden bir anahtar oluştur ve buraya yapıştır."
  echo "    (Yazdığın görünmez; anahtar proje klasörüne değil $ANAHTAR_DOSYASI dosyasına kaydedilir.)"
  read -r -s -p "    Anahtar: " ANAHTAR; echo
  case "$ANAHTAR" in
    sk-or-*) mkdir -p "$ANAHTAR_KLASORU"; chmod 700 "$ANAHTAR_KLASORU"
             ( umask 177; printf '%s\n' "$ANAHTAR" > "$ANAHTAR_DOSYASI" ) ;;
    *) echo "HATA: bu bir OpenRouter anahtarına benzemiyor (sk-or- ile başlamalı)." >&2; exit 1 ;;
  esac
fi

echo
echo "Kuruldu. Sırada:"
echo "  1) .isci/ORTAM.md dosyasını doldur (ya da Claude'a 'ORTAM.md'yi doldur' de)."
echo "  2) python3 .isci/isci.py durum   → bağlantıyı ve kalan bedava isteği gösterir."
echo "  3) python3 .isci/isci.py arayuz  → canlı arayüz (ayrı bir terminalde aç; odaya tıkla, panelden iş ver)."
echo "  4) claude                         → her zamanki gibi çalış; uzun işleri işçiye verecek."
echo "  Claude limitin dolarsa: python3 .isci/isci.py devral  → aynı projede usta koltuğuna ucuz model oturur."
