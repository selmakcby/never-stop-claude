# Never Stop Claude

Claude Code usta, OpenRouter'daki bedava ve ucuz modeller çırak.

Siz yine yalnızca Claude ile konuşursunuz. Claude planı yapar, uzun kodu çırağa yazdırır, gelen kodu okuyup test eder. Böylece Claude kullanım hakkınız uzun çıktılara harcanmaz.

## Ne ölçtüm

Aynı işi Claude'a bir kez tek başına, bir kez bu sistemle verdim (6 Aralık 2026, her karşılaştırma tek koşu):

| İş | Claude'un yazdığı | Süre |
|---|---|---|
| Küçük (bir modül ve testleri) | yüzde 69 daha az | 1,4 kat uzun |
| Büyük (üç modül ve testleri) | yüzde 58 daha az | 2 kat uzun |

Limitinizin tam olarak ne kadar uzayacağını ölçmedim. Ölçtüğüm şey Claude'un yazdığı miktar.

## Gerekenler

- Claude Code
- Python 3 (ek paket gerekmez)
- Bir OpenRouter hesabı ve anahtarı

## Kurulum

1. [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys) adresinden bir anahtar oluşturun. Anahtara harcama limiti ve bitiş tarihi koyun.
2. Bu repoyu indirin, sonra kendi proje klasörünüzde kurulum betiğini çalıştırın:

   ```bash
   git clone https://github.com/selmakcby/never-stop-claude.git ~/never-stop-claude
   cd ~/projem
   bash ~/never-stop-claude/kur.sh
   ```

   Betik anahtarı sorar. Anahtar proje klasörüne değil `~/.config/isci/anahtar` dosyasına kaydedilir.
3. Claude Code'u her zamanki gibi açın: `claude`

Kurulum projenize şunları ekler: `.isci/` klasörü (araç, ayar, arayüz), `.claude/skills/isci-ver/` yeteneği ve `CLAUDE.md` dosyanızın sonuna kısa bir bölüm. `CLAUDE.md` doluysa eski hali `CLAUDE.md.isci-yedek` olarak saklanır.

## Kullanım

| Komut | Ne yapar |
|---|---|
| `claude` | Her zamanki gibi çalışın; uzun işleri Claude kendisi çırağa verir |
| `python3 .isci/isci.py durum` | Harcamayı ve kalan bedava isteği gösterir |
| `python3 .isci/isci.py arayuz` | Canlı arayüzü açar: kimin ne yaptığını görür, odaya tıklayıp panelden iş verirsiniz |
| `python3 .isci/isci.py devral` | Claude limitiniz dolduğunda aynı projede ustayı başka bir modele devreder |

Projenizi çırağa tanıtmak için `.isci/ORTAM.md` dosyasını doldurun ya da Claude'a "ORTAM.md'yi doldur" deyin.

## Kademeler

Modeller `.isci/ayar.json` dosyasındadır, istediğiniz gibi değiştirebilirsiniz.

| Kademe | Ne zaman | Varsayılan model |
|---|---|---|
| `bedava` | Her iş önce buraya gider | Baidu Ernie 5.5 Flash, Nvidia Nemotron 3 Ultra |
| `ucuz` | Bedava hata verirse ya da iki kez beceremezse | DeepSeek V4.1 Flash |
| `guclu` | Ucuz da iki kez beceremezse | Kimi K3.1 Pro |

Günlük harcama tavanı varsayılan olarak 0,50 dolardır; dolunca araç kendisi durur.

## Bilmeniz gerekenler

- Bedava modeller para yüklemeden günde 50 istek verir; hesaba 10 dolar yüklediyseniz 1.000.
- Çırağa gizli bilgi vermeyin: şifre, anahtar, müşteri verisi. Kodunuz başka bir şirketin modeline gider.
- Anahtarınızı kimseyle paylaşmayın, depoya koymayın.
- Çırak yalnız izin verdiğiniz klasöre yazar. Var olan bir dosyayı yeniden yazarsa eski hali yanında `.bak` olarak kalır.
- `devral` yalnız tek seferlik komut çalıştırma biçiminde denendi; uzun ve etkileşimli oturumlarda denenmedi. Konuşma geçmişi taşınmaz; proje dosyaları ve talimatlar aynı kalır.
- Güvenlik ayrıntıları ve bilinen sınırlar: [NOTLAR-GUVENLIK.md](NOTLAR-GUVENLIK.md)

## Testler

```bash
python3 -m unittest discover -s test
```

## Lisans

Tüm hakları saklıdır. Aracı kendi projelerinize kurup kullanabilirsiniz; kopyalayıp yayınlamak, türev yayınlamak ya da satmak için yazılı izin gerekir. Ayrıntı: [LICENSE](LICENSE)

`sablon/arayuz/font/` klasöründeki yazı tipleri kendi sahiplerine aittir ve SIL Open Font License 1.1 ile dağıtılır; lisans metinleri aynı klasördeki `OFL-*.txt` dosyalarındadır.
