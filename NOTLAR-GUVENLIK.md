# Güvenlik notları

Bu araç tek kullanıcılı bir bilgisayarda, kullanıcının kendi projesinde çalışmak için tasarlandı.

## Neler korunuyor

- Arayüz sunucusu yalnız `127.0.0.1`'e bağlanır. Her istekte `Host` (ve varsa `Origin`) denetlenir; `/api/` altındaki her istek, sayfa yüklenirken üretilen rastgele oturum belirtecini ister. Yazma uç noktaları yalnız POST + JSON kabul eder, gövde 16 KB ile sınırlıdır, görev metni en çok 4000 karakterdir.
- İşçi modelin yazdığı her yol proje içinde kalır; `.git`, `.isci`, `.claude` (büyük/küçük harf fark etmez) korunur. `CLAUDE.md`, `.mcp.json`, `.env*`, `.envrc`, `.gitignore`, `package.json`, `Makefile`, `.vscode/`, `.github/` ve kökteki nokta ile başlayan klasörlere işçi yazamaz.
- İşçi var olan bir dosyayı yeniden yazarsa eski hali yanında `<ad>.bak` olarak kalır (düzeltme işleri aynı dosyayı yeniden yazar; bu yüzden üzerine yazma tamamen yasak değildir).
- Panelden verilen iş proje köküne yazamaz; varsayılan klasör `ayar.json` içindeki `kaynak_klasor`, yoksa `src`.
- API anahtarı hiçbir yanıtta, panelde ya da hata mesajında görünmez; model çıktısı sayfaya yalnız metin olarak basılır. Sayfada satır içi script yoktur (CSP `script-src 'self'`).

## Bilinen sınırlar

- **Aynı bilgisayardaki başka yerel kullanıcı:** sunucu `127.0.0.1`'e bağlı olduğu için aynı makinede oturum açmış başka bir kullanıcı sayfayı açıp paneli kullanabilir. Paylaşılan makinede arayüzü açık bırakma.
- **Belirteç kuyruğu:** sayfa her yüklendiğinde yeni belirteç üretilir, son 20 tanesi geçerlidir. Sayfayı çok kez yükleyen yerel bir süreç senin sekmeni geçersiz kılabilir (yalnız hizmet aksatma; veri sızmaz). Sayfayı yenilemek düzeltir.
- **Günlük tavan:** tavan iş başlamadan önce denetlenir. Tek bir pahalı iş tavanı aşabilir. Panelden girilebilecek tavan en çok 100 $; OpenRouter hesabında ayrıca harcama sınırı koy.
- **`devral`:** usta koltuğuna başka model oturtur ve OpenRouter anahtarını Claude Code sürecine verir. Güvenmediğin bir depoda (başkasının projesi, indirilen kod) `devral` kullanma.
