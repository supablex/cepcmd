# CepCMD — Mac için ChatGPT ve hızlı not penceresi

**Bu paket bir uygulama kurucusu ve kaynak kodudur. Hazır, noter onaylı bir DMG değildir.** Mac’te `CepCMD-Kur.command` dosyası çalıştırılınca Electron indirilir ve `CepCMD.app` oluşturulur. Node.js, npm veya Xcode kurman gerekmez.

## Kurulum

1. ZIP dosyasının tamamını çıkart.
2. Çıkan **CepCMD** klasöründeki **CepCMD-Kur.command** dosyasına çift tıkla.
3. Terminal açılır; ilk kurulumda resmi Electron çalışma bileşeni GitHub’dan indirilir ve SHA-256 özeti doğrulanır. İnternet hızına göre birkaç dakika sürebilir.
4. Kurulum tamamlanınca **CepCMD.app** açılır. Uygulama, kullanıcı klasöründeki **Applications / Uygulamalar** klasörüne kaydedilir.
5. **ChatGPT** sekmesinde hesabına giriş yap.

Gereksinim: **macOS 13 Ventura veya daha yeni**, Apple Silicon ya da Intel Mac, ilk kurulum ve ChatGPT için internet. Kurucu işlemciyi otomatik seçer. Yalnızca notları kullanırken internet gerekmez.

macOS dosyayı açmayı engellerse paketin içeriğini inceleyip Apple’ın [güvenilir bir uygulamayı açma yönergelerine](https://support.apple.com/guide/mac-help/open-a-mac-app-from-an-unknown-developer-mh40616/mac) başvur. Bu sürüm yerel olarak imzalanır; Apple Developer ID ile imzalanmamıştır ve noter onayı yoktur. Sistem güvenliğini kapatan komut içermez.

Kurucu aynı konumda zaten bir CepCMD.app bulursa üzerine yazmaz; mevcut sürümü açar. Yeniden kurmak için önce CepCMD’den çık, mevcut CepCMD.app dosyasını farklı bir klasöre taşı ve kurucuyu yeniden çalıştır.

## Kullanım

| İşlem | Kısayol veya düğme |
| --- | --- |
| CepCMD’yi aç / gizle | **⌥ Option + 1** |
| Kopyala / yapıştır | **⌘C / ⌘V** |
| ChatGPT sekmesi | **⌘1** |
| Notlar sekmesi | **⌘2** |
| Ayarlar | **⌘,** |
| ChatGPT’yi yenile | **⌘R** |
| Pencereyi gizle | **⌘W** veya pencereyi kapatma düğmesi |
| Uygulamadan tamamen çık | **⌘Q** veya menüden **CepCMD’den çık** |

- Pencere SuperCmd gibi davranır: bulunduğun masaüstünde (tam ekran uygulamaların üzerinde de) her şeyin önünde açılır, başka bir yere tıklayınca gizlenir. Dock simgesi yoktur; menü çubuğu simgesi kullanılır. Saydamlık Ayarlar’dan değiştirilebilir.
- **Notlar** alanına metin yazabilir veya **Panodan yapıştır** düğmesini kullanabilirsin. Not, bu Mac’e otomatik kaydedilir.
- **Kopyala ve ChatGPT’yi aç** notunu panoya kopyalar. ChatGPT’nin mesaj alanına tıklayıp **⌘V** ile yapıştır; mesajı sen gönderirsin.
- ChatGPT’nin kendi **Kopyala** düğmesini veya seçtiğin metin için **⌘C** kullanabilirsin. Üst araç çubuğundaki **Yapıştır** düğmesinden önce mesaj alanına tıkla.
- Başka bir programa metin aktarmak için buradan kopyala, diğer programa geç ve **⌘V** kullan.
- Kısayol çakışırsa Ayarlar’dan diğer seçeneklerden birini seç. Yeni kısayol kaydedilemezse çalışan eski kısayol korunur.
- İstersen **Mac açılınca başlat** seçeneğini etkinleştir. Bu seçenek başlangıçta kapalıdır. Global kısayolun çalışması için CepCMD arka planda açık olmalıdır.
- Pencereyi kapatmak gizler; normal **Çıkış** işlemi uygulamayı kapatır. Menü çubuğundaki CepCMD simgesinden tekrar gösterebilirsin.

## ChatGPT erişimi ve sınırlar

ChatGPT, uygulama içindeki ayrı bir tarayıcı görünümünde doğrudan `https://chatgpt.com/` adresinden açılır. Bu bir API sohbet istemcisi değildir. API anahtarı istemez; hesabının mevcut web erişimi ve sınırları geçerlidir. CepCMD, OpenAI’ın veya SuperCmd’nin resmi uygulaması değildir.

**Canlı hesapla gömülü giriş bu ortamda doğrulanmadı.** ChatGPT, bir kimlik sağlayıcı veya bir güvenlik kontrolü gömülü tarayıcıyı reddedebilir. Böyle bir durumda **Tarayıcıda aç** düğmesi kullanılabilir. Normal tarayıcıda giriş yapmak, oturumu otomatik olarak CepCMD’ye aktarmayacaktır. Sayfa veya giriş akışı değişirse uygulamanın güncellenmesi gerekebilir. Ses, kamera ve ekran paylaşımı bu sürümde etkin değildir.

**Önde kalma yalnızca normal masaüstü kullanımı içindir.** İşletim sistemi pencereleri, tam ekran uygulamalar ve korumalı oturumlar pencereyi örtebilir. LockDown Browser, sınav/kiosk kısıtlamaları, süreç koruması, görünmez çalışma ve zorla kapanmayı engelleme bu sürümün kapsamında değildir. Uygulama normal şekilde kapatılabilir.

## Verilerin

Notlar ve ayarlar `~/Library/Application Support/CepCMD/settings.json` dosyasında düz metin olarak saklanır; şifreli değildir. Pano geçmişi tutulmaz ve pano arka planda izlenmez. Panodan metin okuma yalnızca sen ilgili düğmeyi kullandığında yapılır. ChatGPT’nin kendi web oturumu aynı uygulama verileri klasörü altında saklanır. CepCMD ayrı bir telemetri veya uygulama sunucusu kullanmaz; ChatGPT’ye gönderdiğin içerik doğrudan ChatGPT hizmetine gider.

Kaldırmak için CepCMD’den çık ve CepCMD.app dosyasını Çöp Sepeti’ne taşı. Yerel not ve oturumu da silmek istersen Finder’da **Git → Klasöre Git** ile `~/Library/Application Support/CepCMD` klasörünü açıp içeriğini silebilirsin; bu işlem yerel notunu ve oturumunu kaldırır.

## Geliştirici kullanımı

İsteğe bağlı: Node.js kurulu bir geliştirme ortamında proje klasöründe `npm install`, ardından `npm start` çalıştırılabilir. `npm test` temel davranış ve adres doğrulama testlerini, `npm run check` sözdizimi kontrollerini çalıştırır. Bağımlılık Electron 44.2.0 sürümüne sabitlenmiştir. Normal Mac kurulumu npm kullanmaz.

Doğrulama ayrıntıları `DOGRULAMA.md` dosyasındadır. macOS kurulumu, gerçek global kısayol, pencere seviyesi ve canlı ChatGPT oturumu Mac üzerinde ayrıca denenmelidir.

Teknik dayanaklar: [Electron uygulama paketleme](https://www.electronjs.org/docs/latest/tutorial/application-distribution), [WebContentsView](https://www.electronjs.org/docs/latest/api/web-contents-view), [global kısayollar](https://www.electronjs.org/docs/latest/api/global-shortcut), [uzak içerik güvenliği](https://www.electronjs.org/docs/latest/tutorial/security), [macOS sürüm gereksinimi](https://www.electronjs.org/docs/latest/breaking-changes#removed-macos-12-support).
