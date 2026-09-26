# CepCMD 1.0 — doğrulama kaydı

Bu paket Linux ortamında hazırlandı. **Mac üzerinde çalıştırıldığı veya canlı bir ChatGPT hesabıyla giriş yapıldığı iddia edilmez.**

## Tamamlanan kontroller

- `npm test`: 6/6 test geçti. Tam alan adı doğrulaması, zararlı adres biçimlerinin reddi, bozuk ayar varsayılanları, metin boyutu ve Türkçe/Norveççe karakterler, kısayol çakışmasında eski kaydın korunması, kısayol değişimi, arkada/simge durumundaki pencere için açma kararı.
- `npm run check`: uygulama JavaScript dosyalarının ve Mac kurucusunun sözdizimi kontrolleri geçti.
- Electron 44.2.0 npm paketi kurulum betikleri çalıştırılmadan alındı; kullanılan temel Electron API’leri paketin tip bildirimleriyle karşılaştırıldı. Bu bir derleme veya yerel çalıştırma testi değildir.
- Apple Silicon ve Intel Electron dağıtım adları, resmi paketteki checksum listesinde bulundu.
- Uygulama, menü çubuğu ve retina ikon dosyaları üretildi. Kurulum dosyası çalıştırılabilir olarak işaretlendi.
- Teslim ZIP’inin bütünlüğü, gerekli dosyaları ve kurucu çalıştırma izni kontrol edildi.

## Tamamlanamayan kontroller

- Yerel tarayıcı çalışma bileşeni indirilemedi. Ardından Browser ile yerel önizlemeyi açma isteği tarayıcı URL güvenlik politikası tarafından reddedildi. Bu kısıtlama aşılmadı.
- **Görsel arayüz kontrolü yapılmadı.** `tests/ui.test.cjs` isteğe bağlı bir arayüz testi olarak dahil edildi; bu ortamda çalıştırılmadı. Bu test masaüstü köprüsünü taklit eder, Mac davranışını doğrulamaz.
- **Mac kurulumu, yerel imzalama, global kısayol, pencere seviyesi, gerçek sistem panosu ve başlangıçta açılma denenmedi.**
- **ChatGPT giriş, oturum, OAuth, dosya indirme ve canlı sohbet akışı denenmedi.** Gömülü tarayıcı sağlayıcı tarafından engellenebilir; tarayıcıda açma seçeneği, uygulama içinde girişin çalıştığı anlamına gelmez.

## Mac üzerinde ilk kullanım kontrolü

1. Kurucu tamamlandığında CepCMD.app açılıyor mu?
2. Başka bir uygulamadayken (tam ekran dahil) ⌥1 CepCMD’yi öne getiriyor mu?
3. Başka bir yere tıklayınca gizleniyor mu? Saydamlık kaydırıcısı çalışıyor mu?
4. ChatGPT hesabıyla oturum açılabiliyor mu?
5. ChatGPT ve Notlar alanlarında ⌘C / ⌘V çalışıyor mu?
6. Uygulamadan ⌘Q ile çıkıp yeniden açınca not korunuyor mu?
7. Ayarlar’dan yeni kısayol seçildiğinde aç / gizle işlevi devam ediyor mu?

Korumalı sınav/kiosk oturumlarında çalışma, uygulamanın kapatılamaması veya tüm sistem pencerelerinin üstünde görünme için test ya da garanti yoktur; bu davranışlar tasarım kapsamında değildir.
