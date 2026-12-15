# Inncos ERP — Android uygulaması

React Native + TypeScript (Expo). Plan: `docs/plan/ANDROID-uygulama.md`; kararlar: `docs/DECISIONS.md`
"2026-12-10 — Android uygulaması".

Uygulama yalnız `/api/v1/` istemcisidir: yetki ve iş kuralları sunucudadır. Sunucu adresi
`app.json > expo.extra.serverUrl` içinde, APK'ya gömülüdür.

## Geliştirme

```powershell
cd mobile
npm ci
npm test            # Jest
npm run lint        # ESLint
npm run typecheck   # TypeScript
npm run format:check
```

`android/` klasörü `npm run prebuild` (= `expo prebuild -p android --clean`) ile üretilir ve depoya
girmez. Yerel Android ayarı gerekiyorsa `plugins/` altında config plugin olarak yazılır.

## İmzalı APK derleme (Windows)

Gerekenler:

- Android Studio (içindeki JDK 21 kullanılır) ve Android SDK (platform 36, NDK 27.1.12297006).
- SDK'da CMake 3.31.6: `sdkmanager "cmake;3.31.6"` (3.22.1'in ninja'sı 260 karakterden uzun yolları
  desteklemez).
- Kullanıcı klasörünün adında boşluk varsa NDK'nın boşluksuz bir klasörde gerçek kopyası
  (varsayılan `C:\inncos-ndk\27.1.12297006`): yolda boşluk olunca CMake clang++'ı 8.3 kısa adıyla
  çağırıyor ve C++ kütüphanesi bağlanmıyor; dizin bağlantısı (junction) işe yaramaz, Gradle onu
  gerçek yola çevirir.

  ```powershell
  robocopy "$env:LOCALAPPDATA\Android\Sdk\ndk\27.1.12297006" C:\inncos-ndk\27.1.12297006 /E
  ```

Derleme:

```powershell
powershell -ExecutionPolicy Bypass -File mobile\scripts\build-apk.ps1
```

Çıktı: `mobile/dist/inncos-erp-<sürüm>.apk` (depoya girmez). Betik kaynağı kısa bir klasöre
(`%USERPROFILE%\.inncos-android\b`) kopyalayıp orada `npm ci`, `expo prebuild` ve
`gradlew assembleRelease` çalıştırır (yerel derleme uzun yollara takılmasın diye). NDK yolunu
`scripts/ndk-path.gradle` ile verir. Bu makinede JDK 21'in yerel soketi varsayılan geçici klasörde
açılamadığından betik `JAVA_TOOL_OPTIONS` ile kısa bir klasör gösterir.

Yeni sürümde `app.json`'da `version` ve `android.versionCode` artırılır (versionCode küçülemez,
yoksa güncelleme kurulmaz).

## Cihaza kurulum

1. APK'yı cihaza aktarın (USB ile kopyalama, ya da `adb install -r inncos-erp-<sürüm>.apk`).
2. Cihazda dosyaya dokunun. Android "bilinmeyen kaynaklardan yükleme" izni ister: yalnız APK'yı
   açtığınız uygulama (Dosyalar, Chrome) için izin verin, kurulumdan sonra izni geri alabilirsiniz.
3. Play Protect "tanınmayan uygulama" uyarısı verirse "Yine de yükle"yi seçin (uygulama Play
   Store'da değil, kendi anahtarımızla imzalı).
4. Inncos ERP'yi açın, ERP kullanıcı adı ve şifrenizle girin. İki aşamalı doğrulama açıksa
   doğrulayıcı uygulamadaki kodu girin.

İlk kurulum için en kolay yol: cihazın tarayıcısında ERP'nin giriş sayfasını açıp
**"Android uygulamasını indir"** bağlantısına dokunun (giriş gerekmez); inen dosyaya dokunup kurun.

Güncelleme: aynı anahtarla imzalı, daha yüksek `versionCode`'lu APK aynı yolla kurulur; uygulama
verisi (oturum) korunur. Farklı anahtarla imzalı APK eskisinin üzerine kurulamaz.

## Dağıtım ve güncelleme (A9)

- Yeni sürüm: `app.json`'da `version` ve `android.versionCode` artırılır, `build-apk.ps1` ile
  derlenir, `publish-apk.ps1` ile sunucuda yayınlanır (`docs/KURULUM.md` §16).
- Uygulama açılışta ve öne gelince (en çok 10 dakikada bir) sunucudaki sürüme bakar. Yeni sürüm
  varsa ana sayfada **"Yeni sürüm var"** şeridi ve Hesabım'da "Uygulama sürümü" bölümünde indirme
  düğmesi çıkar. Kurulu sürüm sunucudaki en düşük sürümün altındaysa (giriş öncesi de) yalnız
  **"Güncelleme gerekli"** ekranı görünür.
- "Yeni sürümü indir" herkese açık indirme adresini telefonun tarayıcısında açar;
  indirme bitince bildirimden dosyaya dokunulur, Android kurulumu sorar (ilk seferde tarayıcıya
  "bilinmeyen uygulamaları yükleme" izni verilir).

## Saha tableti ve el terminalinde sabitleme

Uygulamanın cihazda tek başına açık kalması için uygulamada ayrı kod yoktur; Android'in kendi
araçları kullanılır:

- **Ekran sabitleme (her Android):** Ayarlar → Güvenlik → Diğer güvenlik ayarları → **Uygulama
  sabitleme** açık, "Sabitlemeyi kaldırmadan önce PIN iste" açık. Inncos ERP açıkken Son
  uygulamalar → uygulama simgesi → **Sabitle**. Çıkmak için Geri + Son uygulamalar basılı tutulup
  PIN girilir.
- **Zebra el terminali:** Zebra'nın kilitli modu (StageNow / Enterprise Home Screen) ile yalnız
  Inncos ERP'ye izin veren profil kurulur; DataWedge profili (yukarıda) değişmez.
- **Ortak tablet:** her vardiyada kişi kendi hesabıyla girer ve çıkışta "Çıkış" yapar; anlık
  bildirim yalnız cihaza son giriş yapana gider. Web'deki "saha tableti" işareti (kısa hareketsizlik
  süresi) tarayıcı çerezi olduğundan uygulamaya geçmez; uygulama sunucudaki hareketsizlik süresini
  kullanır.

## El terminali ayarı (barkod okuyucu)

Uygulama okuyucuyu **klavye modunda** kullanır: okuyucu okuduğu kodu tuş olarak yazar ve sona Enter
ekler. "Okut" sekmesinde alan odaktayken tetiğe basmak yeterlidir.

- **Zebra (DataWedge):** Inncos ERP (`com.inncos.erp`) için bir profil açın; "Barcode input" açık,
  "Keystroke output" açık, "Send ENTER key" (Basic data formatting → Send ENTER) açık, "Intent
  output" kapalı. GS1-128 etiketleri için "Send control characters" açık olmalı (GS ayırıcısı).
- **Honeywell:** Ayarlar → Scanning → Internal Scanner → Default profile → Data Processing
  Settings: "Wedge method: Keyboard" (ya da Standard), "Suffix: \n" (Enter).
- Kamerayla okutmada ilk kullanımda kamera izni istenir; reddedilirse Android ayarlarından
  Uygulamalar → Inncos ERP → İzinler → Kamera ile açılır.

## Anlık bildirim (A8)

Firebase'in `google-services.json` dosyası `%USERPROFILE%\.inncos-android\` altına konur; derleme
betiği onu `INNCOS_GOOGLE_SERVICES` ile `app.config.js`'e verir. Dosya yoksa APK bildirimsiz derlenir.
Sunucu tarafı ve Firebase projesinin açılışı: `docs/KURULUM.md` §15.

## Yönetim ekranları (A10)

Ana sayfadaki "Yönetim" kutucukları yalnız yetkisi olana görünür (asıl denetim sunucudadır):

- **Panolar**: Panolar ve raporlar bölümlerinden birinde Görür olana; web'deki panoların aynısı,
  dakikada bir ve aşağı çekince yenilenir.
- **Onaylar**: Şartlı kabul: Onaylar ya da Limit üstü sipariş onayı: Onaylar olana; şartlı kabul
  kararları (onayla / reddet) ve yönetim onayındaki satın alma siparişleri (onayla / taslağa geri
  gönder).
- **Satış siparişleri**: Satış siparişleri: Görür olana; açık siparişler, eksikler ve sevkiyatlar
  (salt okunur).
- **İzlenebilirlik**: İzlenebilirlik: Görür olana; geri / ileri izleme ve geri çağırma
  simülasyonu. Lot okutulur ya da "Lotu bul" ile aranır. Okut ekranında lot kartının altındaki
  "Geri izle / İleri izle" aynı ekranı o lotla açar.

## Kalite ekranları (A11)

- **Numuneler**: Numuneler: Görür olana; kuyruk (Değiştirir), sonuç girişi ve düzeltme
  (Değiştirir), karar (Onaylar), iptal, şartlı kabul onayı (Şartlı kabul: Onaylar).
- **Spesifikasyonlar** ve **Test tanımları**: Spesifikasyonlar ve test tanımları: Görür olana;
  yazma Değiştirir, spesifikasyon onayı Onaylar ister.
- Okut ekranında lot kartının altında lotun numuneleri; karantinadaki / bloke lota "Numune aç".

## Depo, üretim ve dolum ekranları (A12)

- **Stok sorgu** (Stok: Görür) ve **Lotlar** (Lotlar: Görür); lot ayrıntısında hareketler ve ters
  kayıt (Stok: Değiştirir), elle serbest bırakma (Elle serbest bırakma: Onaylar), bloke (Lot
  bloke: Onaylar), yeniden işleme emri (Üretim emirleri: Değiştirir).
- **Üretim emirleri** ve **Dolum emirleri**: Görür ile liste ve ayrıntı; yeni emir ve taslak
  Değiştirir, onay ve onaylı emrin iptali Onaylar ister.
- **Ambalaj reçeteleri**: Görür ile liste; yazma Değiştirir, onay Onaylar.

## Satış, iadeler ve portal talepleri (A13)

- **Satış siparişleri** (Satış siparişleri: Görür): yeni sipariş ve taslak Değiştirir; onay ve
  onaylı siparişin iptali Onaylar; sevkiyat planı Sevkiyatlar: Değiştirir ister.
- **Sevkiyatlar** (Sevkiyatlar: Görür): araç, şoför ve iptal Değiştirir ister.
- **Müşteri iadeleri** (İadeler ya da İade kabul: Görür): taslak ve iptal İadeler: Değiştirir;
  teslim alma ve imha İade kabul: Değiştirir.
- **Portal talepleri** ve **Sipariş takibi** (Satış siparişleri: Görür); talebi siparişe çevirme
  ve ret Değiştirir; sevk edilen lotlar "Sevk edilen lotlar" yetkisiyle görünür.

## Satın alma ve cari hesaplar (A14)

- **Satın alma talepleri** (Satın alma talepleri: Görür): açma Değiştirir; başkasının talebini düzenleme ve
  iptal Satın alma siparişleri: Değiştirir ister. **Öneriler** Talep önerileri: Görür.
- **Satın alma siparişleri** (Satın alma siparişleri: Görür): taslak ve gönderme Değiştirir; onay
  sunucunun onay limitine göre; onaylı siparişin iptali Onaylar; yönetim onayındakini taslağa
  geri gönderme "Limit üstü sipariş onayı" ister. Siparişten mal kabul Beklenen teslimatlar:
  Değiştirir ister. Tutarlar Fiyatları görür yetkisiyle görünür.
- **Beklenen teslimatlar**, **Tedarikçi performansı**, **Ayarlar** (ayar yazma Değiştirir).
- **Cari hesaplar** (Müşteri / Tedarikçi carileri: Görür): tutarlar Fiyatları görür ister;
  kayıt girme, iptal ve fiyat girme Değiştirir ile Fiyatları görür ister.

## Bakım ve İSG (A15)

- **İş emirleri** (Bakım iş emirleri: Görür): yeni iş emri "Bakım planları ve iş emri açma:
  Değiştirir"; başlatma, tamamlama, iptal ve parça ekleme Bakım iş emirleri: Değiştirir ile
  sorumlu birim rolü ya da "Tüm birimlerin iş emirlerini yürütme" ister. **Arıza bildirimi**
  Arıza bildirimi: Değiştirir.
- **Duruşlar**, **Bakım planları**, **Kalibrasyon**, **Ürün geçişleri** (Temizliksiz geçişler),
  **Ayarlar**: yazma işlemleri ilgili bölümün Değiştirir yetkisini ister. Şarj başlatırken tank
  temizlik isterse Tank temizliği: Değiştirir ile temizlik kaydı girilir.
- **İSG olayları**: Olay bildirimi yetkisi olan yalnız kendi bildirdiklerini görür; inceleme,
  kapatma ve iptal Olaylar ve kazalar: Değiştirir ister. **GBF arşivi**, **Tehlike bilgileri**
  ve **H/P ifadeleri** (Tehlike bilgileri ve H/P ifadeleri), **Depolama limitleri**, **Atık**,
  **İSG özeti**, **İSG ayarları**: yazma ilgili bölümün Değiştirir yetkisini ister. GBF dosyası (PDF) yükleme web'de kalır.

## Ana veriler ve reçeteler (A16)

- **Ana veriler**: malzemeler, tedarikçiler, müşteriler, depolar, lokasyonlar, ekipmanlar,
  kategoriler, birim dönüşümleri (Ana veri kartları: Görür; yazma Değiştirir); birimler ve
  yazıcılar (Referans veriler). Kodlama biçimi açıksa yeni kayıtta kodu sistem verir; kodu
  sonradan yalnız sistem yöneticisi değiştirir. Lotu olan mamulün GTIN'i kilitlidir.
- **Firma bilgileri** (Firma bilgileri: Değiştirir), **Etiket ayarları** (Referans veriler:
  Değiştirir). Lokasyon etiketi ve yazıcı deneme etiketi cihazdan yazıcıya gider.
- **Reçeteler** (Reçeteler: Görür; yazma Değiştirir; onay sunucunun onay yetkisine göre).
  Excel'den içe aktarma web'de kalır.

## Maliyet ve raporlar (A17)

- **Maliyet**: lot maliyetleri ve lot maliyeti ayrıntısı (Lot maliyeti: Görür; yeniden hesap
  Değiştirir), maliyet raporları (Excel), gider oranları ve standart maliyetler (Gider oranları
  ve standart maliyet: Görür; yazma Değiştirir). Personel maliyeti A18'de geldi.
- **Raporlar** (raporlama bölümlerinden birini görene; rapor listesi rolüne göre sunucudan) ve
  **İndirmeler** (kişinin kendi arka plan dosyaları).
- Excel / PDF dosyası uygulamanın önbelleğine yazılır ve Android paylaşım penceresi açılır
  (`expo-file-system`, `expo-sharing`); dosya oradan bir uygulamada açılır, kaydedilir ya da
  gönderilir. Depolama izni istenmez.

## Personel ve bordro (A18)

- **Personel** kutucukları yalnızca yönetim ve sistem yöneticisine görünür (kişisel veri):
  personel kartları ve özlük belgeleri (Personel kartları), puantaj ve tatil takvimi (Puantaj;
  ay onayı Onaylar, ayarlar Personel ayarları), ücretler (Ücretler), bordro (Bordro; onay Onaylar;
  parametreler Personel ayarları).
- Belge yükleme Android'in dosya seçicisiyle yapılır (`File.pickFileAsync`, depolama izni yok);
  belge, bordro ve puantaj çıktıları paylaşım penceresiyle açılır.
- **Personel maliyeti** Maliyet altında (Personel maliyeti: Görür; oran ekleme ayrıca Gider
  oranları: Değiştirir).
- Web'de kalan: bordro kalemlerinde toplu ekleme ve geçen aydan kopyalama, toplu devir penceresi
  (Excel'den yapıştırma).

## Sistem ve yardım (A19)

- **Sistem** kutucukları yalnız sistem yöneticisine görünür: sistem durumu, kullanıcılar
  (çalışanlar ve portal hesapları), kişinin yetkileri, rol yetkileri, kodlama sistematiği, bu
  cihaz (saha tableti işareti uygulamanın çerezindedir; işaretli cihazda oturum 10 dakika
  hareketsizlikte kapanır).
- **Yardım** herkese açıktır; kılavuzlar web'deki Markdown'un aynısıdır, ekran görüntüleri
  sunucudan (`/kilavuz/...`) yüklenir, kılavuzdaki bağlantılar web'de açılır.
- Web'den kopyalanan iki dosya: yetki kataloğu (`src/screens/system/access.gen.ts`, web'deki
  `frontend/src/auth/access.gen.ts`) ve kılavuzlar (`src/screens/help/guides.generated.ts`).
  Web'dekiler değişince `node scripts/sync-web.mjs` çalıştırılır; `system` ve `help` testleri
  farkı yakalar. Kişi yetkilerinin hesabı (`src/screens/system/matrix.ts`) web'deki
  `matrix.ts`'in aynısıdır, web'in testleri burada da çalışır (`accessMatrix.test.ts`).
- Web'de kalan: kişi yetkilerinde sütun onay kutuları ve kaydetme özetindeki menü farkı.

Web'deki ekranların tamamı telefonda (portal ve Canlıya geçiş ekranları hariç;
`docs/plan/ANDROID-uygulama.md`).
