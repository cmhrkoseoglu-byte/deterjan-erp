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

Güncelleme: aynı anahtarla imzalı, daha yüksek `versionCode`'lu APK aynı yolla kurulur; uygulama
verisi (oturum) korunur. Farklı anahtarla imzalı APK eskisinin üzerine kurulamaz.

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
