# Android uygulaması (Inncos ERP Saha)

Durum: **onaylandı** (CUMHUR, 2026-12-10); A1-A19 yapıldı (web ekranlarının tamamı; portal ve Geçiş hariç). Kararlar: `docs/DECISIONS.md`
"2026-12-10 — Android uygulaması", "2026-12-10 — Android uygulamasının görsel dili" ve
"2026-12-10 — Android uygulamasında web görünümü yok".

## 1. Amaç ve kapsam

Sahadaki tabletler, el terminalleri (dahili barkod okuyuculu) ve yöneticilerin telefonları için
Android uygulaması. Sahibin kararları (2026-12-10):

| Konu | Karar |
|---|---|
| Yol | **Yerel uygulama**, React Native + TypeScript (Expo tabanlı) |
| Kapsam | **Tümü yerel, zamanla** (karar 2026-12-10, "karma" kararının yerine): uygulamada web görünümü yok; önce saha ve yönetici ekranları, sonra web'deki diğer ekranlar sırayla yerel yazılır. Henüz yazılmamış işler bilgisayardaki tarayıcıdan yapılır |
| Cihazlar | Saha tabletleri, el terminali, yönetici telefonları |
| Yerel özellikler | Kamerayla barkod/QR, anlık bildirim, Zebra yazıcı. Çevrimdışı çalışma **yok** |
| Dağıtım | Doğrudan APK; imzalama anahtarı depo dışında, yedeği sahipte |
| Sunucu adresi | APK'ya gömülü; adres değişince yeni APK sürümü |

Kapsam dışı: çevrimdışı kayıt kuyruğu (stok kuralları 1-4 sunucuda, anlık denetlenir), Play Store
(ileride ayrı onayla; aynı anahtarla geçilebilir), iOS.

## 2. Değişmeyen ilkeler

- **İş kuralları ve yetki sunucuda kalır.** Uygulama yalnız mevcut `/api/v1/` uç noktalarını
  çağırır; buton gizlemek yetki sayılmaz (CLAUDE.md kural 12). Yeni sunucu davranışı gerekirse
  (ör. bildirim cihaz kaydı) backend'de, servis katmanında ve testli yazılır.
- **Kimlik doğrulama web ile aynı:** Django oturumu + CSRF. Uygulama `csrftoken` çerezini okuyup
  `X-CSRFToken` gönderir; HTTPS'te Django'nun köken denetimi için `Origin` ve `Referer` başlıkları
  sunucu adresine ayarlanır. İki aşamalı doğrulama (OTP / kurtarma kodu), geçici şifre ve
  hareketsizlik (`X-ERP-Idle-Seconds`) web'deki gibi işler. Şifre cihazda saklanmaz.
- **Tek dil:** metinler Türkçe, kod İngilizce. Hata mesajı sunucudaki `detail`'dir.
- **Gizli bilgi depoya girmez** (depo herkese açık): imzalama anahtarı, şifresi, Firebase servis
  hesabı dosyası `.gitignore`'da ve depo dışında.
- Uygulama kodu `mobile/` klasöründe; `android/` klasörü `expo prebuild` ile üretilir, depoya
  girmez (yerel değişiklikler config plugin olarak `mobile/plugins/` altında).

## 3. Adımlar

Her adım ayrı PR, testli (Jest + React Native Testing Library; backend değişikliği varsa pytest),
sonunda imzalı APK. Canlıya alma (yeni APK'nın cihazlara dağıtımı ya da backend değişikliği)
yalnız sahibin isteğiyle.

### A1 — İskelet, giriş ve imzalı test APK'sı

- `mobile/`: Expo (React Native, TypeScript), uygulama kimliği `com.inncos.erp`, adı
  "Inncos ERP", INNCOS simgesi.
- API istemcisi: oturum çerezi, CSRF, `Origin`/`Referer`, hareketsizlik başlığı, Türkçe hata.
- Giriş ekranı: kullanıcı adı + şifre; `otp_required` gelirse kod alanı; hesap kilidi, geçici
  şifre ve 2FA kurulum zorunluluğu için açıklayıcı mesaj (bu ikisi web'den yapılır).
- Ana ekran: kullanıcı, roller, okunmamış bildirim sayısı, bana/rolüme açık görevler (yalnız
  okuma), "Web ekranları" (web görünümü, aynı oturumla), çıkış, sürüm bilgisi. (Web görünümü
  A1b'de kaldırıldı.)
- Release imzası: anahtar depo dışında (`%USERPROFILE%\.inncos-android\`), şifreler kullanıcı
  `gradle.properties`'inde; config plugin imza ayarını prebuild'de ekler.
- Testler: API istemcisi (CSRF, başlıklar, hata çözümü), giriş akışı (OTP dahil).
- CI: `mobile` işi (lint, typecheck, jest). APK derlemesi CI'da yok (anahtar CI'da değil).
- Teslim: imzalı `inncos-erp-0.1.0.apk`, kurulum anlatımı (`mobile/README.md`).

### A1b — Web görünümü kalkar; görevler, bildirimler ve hesabım yerel

- Uygulamadaki web görünümü (ve `react-native-webview`) kaldırılır; altta yüzen menü: Ana sayfa,
  Görevlerim, Bildirimler, Hesabım.
- Görevlerim: bana/rolüme açık görevler (sayfalı), "Üstlen" ve "Tamamla" (isteğe bağlı not);
  yetki ve durum denetimi sunucuda (`claim`, `complete`).
- Bildirimler: tümü / okunmamış, dokununca okundu, "Tümünü okundu say".
- Hesabım: kullanıcı ve roller, şifre değiştirme (geçici şifreyle girişte zorunlu ekran), iki
  aşamalı doğrulama kurulumu (QR + gizli anahtar + doğrulayıcıda aç bağlantısı, kurtarma kodları),
  rol istemiyorsa kapatma, çıkış. Sunucuda değişiklik yok.

### A2 — Barkod okutma altyapısı

Onaylanan kapsam (CUMHUR, 2026-12-10): menüde "Okut" sekmesi; el terminali **klavye modunda**
(okuyucu "tuş gönder + Enter"; ek yerel kod yok), kamera `expo-camera` ile (Android'de ML Kit;
Code 128/GS1-128, QR, DataMatrix, EAN-13, ITF-14); sunucuda çözüm, bulununca kısa, bulunamayınca
iki uzun titreşim; ilk kullanım lot kartı (durum, SKT, lokasyon bakiyeleri) ve lokasyon/malzeme/
palet özeti. Zebra/Honeywell "intent" modu klavye modu yetmezse ayrı küçük adım. İlk taslak:

- Donanım okuyucu: klavye kaması (Enter ile biten giriş) ve Zebra DataWedge / Honeywell yayın
  (intent) modu; cihaz ayarı uygulamada.
- Kamera: ML Kit ile barkod/QR (Code 128, GS1-128, QR, DataMatrix).
- Okunan kod `/api/v1/inventory/scan/` ile sunucuda çözülür (web'deki `ScanInput` ile aynı); yanlış
  malzeme uyarısı sesli + titreşimli.
- Lot sorgulama ekranı (lot kartı özet, bakiye, durum) ilk kullanım örneği.

### A3 — Depo ekranları

Onaylanan kapsam (CUMHUR, 2026-12-10): ana sayfada yetkiye göre "Depo işlemleri" kutucukları
(Mal kabul, Transfer, Sayım, Lot sorgula → Okut). Mal kabul: açık taslaklar, yeni kabul
(tedarikçi, tarih, irsaliye, karantina/depo lokasyonu, satırlar: malzeme seç ya da okut, miktar,
birim, tedarikçi lot no, üretim tarihi, SKT), taslak kaydı, "Kabulü kaydet" (lotlar açılır),
gerekçeli iptal; fiyat ve ek masraf web'de. Transfer: lot okut → kaynak bakiye → hedef lokasyon
okut ya da seç → miktar (varsayılan tüm bakiye). Sayım: lokasyon ve lot okut, sistem miktarı,
sayılan miktar ve neden; taslak; Onaylar yetkisiyle "Sayımı kaydet"; iptal. Sunucuda değişiklik
yok; etiket basımı A7. İlk taslak:

Mal kabul (lot girişi), lokasyonlar arası transfer, sayım, lot sorgulama. Web'deki tablet
akışlarıyla aynı servisleri kullanır.

### A4 — Üretim: hazırlama ve tartım

Onaylanan kapsam (CUMHUR, 2026-12-10): ana sayfada yetkiye göre "Üretim" kutucukları (Malzeme
hazırlama: production.prep Değiştirir; Şarj ve tartım: production.batches Değiştirir). Hazırlama:
onaylı/hazırlanan emirler, ihtiyaç satırları (gereken, hazırlanan, kalan), FEFO önerisi, lot
okutma, miktar (varsayılan kalan), "Malzeme hazır"; su ve yeniden işlenen lot hazırlanmaz.
Şarj: malzemesi hazır/üretimdeki emirler, "Şarjı başlat" (tank emrinki, miktar önerilen),
satırlar (plan, tartılan, tolerans durumu), terazi seçimi (cihazda hatırlanır; süresi geçmiş ya da
arızalı terazi seçilemez; su terazisiz), lot okut ya da seç, tolerans aşılırsa not, "Şarjı bitir",
tartımsız şarjı iptal. Emir oluşturma ve onay web'de (onaylar A10). Sunucuda değişiklik yok.
İlk taslak:

Üretim emri hazırlama ve şarj tartımı (terazi seçimi cihaz başına, kalibrasyonu geçmiş/arızalı
terazi engeli web'deki gibi), okutulan lotun reçete kalemiyle eşleşmesi.

### A5 — Dolum hattı

Onaylanan kapsam (CUMHUR, 2026-12-10): ana sayfada yetkiye göre "Dolum" kutucukları (Ambalaj
hazırlama: filling.prep Değiştirir; Dolum hattı: filling.runs Değiştirir). Ambalaj hazırlama:
onaylı, hazırlanan ve ambalajı hazır emirler; ambalaj satırları (gereken, hazırlanan, kalan), FEFO
önerisi, lot okutma, miktar (varsayılan kalan), "Ambalaj hazır". Dolum hattı: ambalajı hazır ve
dolumdaki emirler; partiler, "Partiyi başlat" (dolum lotu karantinada açılır); partide bulk
tüketimi (tank lotu okut ya da seç, miktar), ambalaj lotu okutma (yanlış malzeme sunucuda
reddedilir), fire (bulk/ambalaj/mamul, neden listeden, "Diğer"de not zorunlu), "Partiyi bitir"
(sağlam adet), kayıtsız partiyi gerekçeyle iptal; emirde "Dolumu bitir" (analiz bekler). Emir
oluşturma, onay ve dolum emrini geri alma web'de; etiket basımı A7'de. Sunucuda değişiklik yok.

### A6 — Sevkiyat toplama

Onaylanan kapsam (CUMHUR, 2026-12-11): ana sayfada yetkiye göre "Sevkiyat" kutucuğu (Toplama ve
yükleme: sales.picking Değiştirir ya da sales.shipments Onaylar). Planlanan, toplanan ve yüklenen
sevkiyatlar; satırlar (sipariş, toplanan, kalan), satır başına öneri (önce rezerve lotlar, sonra
SKT; müşterinin kalan raf ömrünü karşılamayan lot işaretli), lot okutma ya da öneriden seçme, miktar
(varsayılan kalan); rezerve olmayan lotta sunucunun istediği gerekçe alanı açılır. Okutulan lotlar
listelenir, yanlış okutma notla geri alınır; "Yükleme tamam". Sevk onayı (sales.shipments
Onaylar): araç plakası, şoför adı, taşıyıcı ve "Sevki onayla". Şoför TC kimlik no (KVKK), irsaliye
PDF'i, sevkiyat planlama ve iptal web'de. Sunucuda değişiklik yok.

### A7 — Zebra yazıcı

Bulut sunucu fabrikadaki ağ yazıcısına erişemez; etiketin ZPL'i sunucudan alınır, uygulama aynı
ağdaki Zebra'ya doğrudan (TCP 9100) gönderir. Yazıcı listesi ve IP'ler mevcut etiket
ayarlarından. Deneme baskısı fabrikada sahiple yapılır.

Onaylanan kapsam (CUMHUR, 2026-12-11, "Sunucu değişikliğiyle"): etiket uç noktalarına (lot, koli,
mal kabul, palet) `printer` parametresi; verilince ZPL o yazıcının dpi'ı ile çizilir ve baskı
"Etiket cihazdan yazdırıldı" notuyla denetim günlüğüne yazılır (yalnız `output=zpl`; pasif ya da
ZPL olmayan yazıcı reddedilir). Yeni uç nokta yok (yetki sözleşmesi değişmez); deneme etiketi
cihazda üretilir. Uygulamada `react-native-tcp-socket` ile TCP gönderimi; yazıcı listesi Ana
veriler > Yazıcılar (aktif, ZPL), seçim cihazda hatırlanır; Hesabım'da "Etiket yazıcısı" ve
"Deneme etiketi"; Okut'taki lot kartında lot ve (mamulde) koli etiketi, kaydedilen mal kabulde lot
etiketleri, biten dolum partisinde koli etiketi (kopya sayısıyla). Sunucu değişikliği canlıya
alınana kadar canlı sunucu `printer` parametresini yok sayar: etiket 203 dpi çizilir, baskı
denetime yazılmaz.

### A8 — Anlık bildirim

- Backend: cihaz kaydı (`workflow` modülünde `PushDevice`: kullanıcı, FCM jetonu, son görülme),
  bildirim oluşunca Celery ile FCM'ye gönderim; çıkışta ve hesap kapatılınca kayıt silinir.
  Uç noktalar `POST /api/v1/workflow/push-devices/` ve `.../unregister/` (giriş yapan herkes);
  yetki sözleşmesine sahibin onayıyla eklenir (DECISIONS 2026-12-11).
- Firebase projesi sahibin Google hesabında açılır; `google-services.json` derleme bilgisayarında,
  hizmet hesabı anahtarı sunucuda `secrets/fcm.json` (KURULUM §15); ikisi de depoya girmez.
- Uygulama kapalıyken bildirim; dokununca görev varsa Görevlerim, yoksa Bildirimler açılır.
  İlk girişte izin istenir, Hesabım'dan açılıp kapatılır.
- KVKK: bildirimde yalnız başlık gider (metin gönderilmez).

### A9 — Dağıtım ve güncelleme

- `/api/v1/site/` yanıtına "en düşük ve son uygulama sürümü" eklenir; eski sürümde uyarı ve
  indirme bağlantısı.
- İmzalı APK sunucudan (giriş yapmış kullanıcıya) indirilebilir.
- Saha tableti işareti ve el terminali kiosk (sabit uygulama) kurulum anlatımı.
- **Yapıldı (2026-12-13, DECISIONS "Android uygulamasının dağıtımı"):** `publish_mobile_app`
  komutu ve `mobile/scripts/publish-apk.ps1`; herkese açık indirme (`/api/v1/mobile-app/download/`,
  giriş sayfasında ve web kullanıcı menüsünde bağlantı); uygulamada "Yeni sürüm var" şeridi,
  "Güncelleme gerekli" ekranı ve Hesabım'da sürüm;
  sabitleme anlatımı `mobile/README.md`'de.

### A10 — Yönetici ekranları

Pano ve özet rakamlar (günlük üretim, dolum, sevkiyat, kritik stok, açık siparişler), bekleyen
onaylar (QC kararı, reçete, satın alma), stok sorgulama (malzeme/lot bakiyesi, lot geçmişi,
izlenebilirlik), sipariş ve sevkiyat durumu.

Yapılan (0.12.0): ana sayfada "Yönetim" kutucukları. **Panolar**: rolüne açık panolar
(yönetim, depo, laboratuvar, üretim, sevkiyat), web'deki veri ve kurallarla, dakikada bir
yenilenir; tablolar telefonda satır kartıdır. **İzlenebilirlik**: geri ve ileri izleme, geri
çağırma simülasyonu; lot okutularak ya da lot no / malzeme aranarak seçilir; Okut ekranındaki
lot kartında "Geri izle / İleri izle". Sunucuda değişiklik yok.

Yapılan (0.13.0): **Onaylar**: şartlı kabul kararları (onayla / reddet, ret notu zorunlu;
Şartlı kabul: Onaylar) ve yönetim onayındaki satın alma siparişleri (satırlar, tutar, onay limiti;
Onayla ya da gerekçeyle taslağa geri gönder; Limit üstü sipariş onayı). **Satış siparişleri**:
açık / tümü, yalnız eksikli, arama; ayrıntıda satır başına rezerve / planlanan / sevk edilen / eksik
miktar ve sevkiyatlar (salt okunur).

Kalan (sonraki paketlerde): sipariş girişi ve onayı A13, satın alma siparişi düzenleme A14,
reçete onayı A16, geri çağırma Excel/PDF çıktısı A17 (dosyalar telefonda paylaşılır).

### A11-A19 — Web'deki diğer ekranlar

Sahibin kararı (2026-12-13, "tüm ekranları androide aktaralım"): web'deki ekranların tamamı
aşağıdaki sırayla yerel yazılır; her paket web'deki ekran ve kuralların aynısıdır, ekran listesi
paket başında ayrıca onaylatılmaz, paket sonunda APK ve özet gösterilir. Yalnız iş kuralı kararı
gerekirse sorulur.

| Paket | Kapsam |
|---|---|
| A11 | Kalite: numune, sonuç girişi, onay/red, şartlı kabul, spesifikasyonlar |
| A12 | Depo, üretim ve dolum kalanları: lot listesi ve geçmişi, bakiyeler, hareketler, emir oluşturma/onay, ambalaj reçeteleri |
| A13 | Satış: siparişler, müşteriler, sevkiyat planlama, portal talepleri, iadeler |
| A14 | Satın alma ve cari hesaplar |
| A15 | Bakım ve İSG |
| A16 | Ana veriler ve reçeteler |
| A17 | Maliyet ve raporlar (Excel/PDF telefonda paylaşılır) |
| A18 | Personel, puantaj, ücretler, bordro |
| A19 | Sistem (kullanıcılar, yetkiler, denetim günlüğü, kodlama, yazıcılar) ve yardım |

**A11 yapıldı (0.14.0):** "Kalite" kutucukları. **Numuneler**: kuyruk (Numuneler: Değiştirir;
en eski önce, bekleme süresi) ve tüm numuneler (arama, aşama, durum); numunede sınırlarla sonuç
girişi (sayısal / uygun-değil / metin, sınır dışı önizleme, eksi değer), gerekçeli düzeltme ve eski
sonuçlar, onaylı spesifikasyonu atama, karar (Onaylar; serbest bırakma lokasyonu, gerekçe, zorunlu
test eksikken kapalı), iptal ve bekleyen şartlı kabulün onayı. Okut ekranındaki lot kartında lotun
numuneleri ve karantinadaki / bloke lota numune açma. **Spesifikasyonlar**: süzgeçli liste, yeni
spesifikasyon, taslakta test satırı ekle / düzenle / kaldır, değişiklik notu, onay, onaylıdan yeni
sürüm. **Test tanımları**: liste, yeni / düzenle (kod biçimi açıksa kodu sistem verir; kodu sonra
yalnız admin değiştirir), pasife al / etkinleştir. Analiz sertifikası (PDF) ve lot sayfasındaki
"Yeniden işleme emri aç" A17 / A12'de.

**A12 yapıldı (0.15.0):** **Depo**: Stok sorgu (bakiye, rezerve / kullanılabilir, lot durumu
süzgeci, arama) ve Lotlar (durum, "yalnız stoğu olanlar", arama); lot ayrıntısında bilgiler,
lokasyon bakiyeleri, hareketler ve gerekçeli ters kayıt, elle serbest bırakma (karantinadaki stok
için hedef lokasyon) ve bloke, transfer (lot seçili açılır), izleme, etiket, kalite bölümü ve bloke
bulk lota "Yeniden işleme emri". Okut ekranında "Lot ayrıntısı". Mal kabul ve sayım listelerinde
"Tüm belgeler" (arama, durum). **Üretim**: Üretim emirleri (durum, arama), yeni emir ve taslak
düzenleme (onaylı reçete, miktar, birim, tarih, tank, üretim lokasyonu, öncelik), onay, gerekçeli
iptal, ihtiyaç listesi, hazırlanan lotlar, şarjlar; yeniden işleme emrinde düzeltme listesi; şarj
başlatmada tank temizlik / duruş denetimi. **Dolum**: Dolum emirleri (yeni, taslak, onay, iptal,
dolumu geri alma, ambalaj ihtiyacı, partiler) ve Ambalaj reçeteleri (yeni, taslak satırları, onay,
yeni sürüm). Web'de kalan: açılış stoku Excel aktarımı, dolum tüketim raporu tablosu, lot maliyeti
ve palet (A17), şarj başlatırken tank değiştirme ve temizlik kaydı girme (A15).

**A13 yapıldı (0.16.0):** **Satış siparişleri**: yeni sipariş ve taslak düzenleme (müşteri,
tarihler, termin, müşteri sipariş no, teslim adresi, satırlarda mamul / miktar / birim / fiyat /
para birimi), onay (termin zorunlu), gerekçeli termin değişikliği, eksikleri rezerve etme, satıra
lot rezerve etme (raf ömrü uyarısı), rezervasyon bırakma, sevkiyat planı (satır başına miktar,
araç, şoför, TC no), kapatma, gerekçeli iptal; ayrıntıda rezervasyonlar ve sevkiyatlara geçiş.
**Sevkiyatlar**: açık / tüm sevkiyatlar ve arama; sevkiyatta araç ve şoför (TC no maskeli),
iptal, siparişe geçiş. **Müşteri iadeleri**: liste (durum, arama), taslak (müşteri, isteğe bağlı
sevkiyat, karantina lokasyonu, ürün ve lot satırları), teslim alma, iptal, imha kararlı satırı
imha; lot ve numuneye geçiş. **Portal talepleri**: karar bekleyen / hepsi, siparişe çevirme
(taslak sipariş açılır), gerekçeli ret. **Sipariş takibi**: açık siparişi olan müşteriler
(geciken, arama); müşteride kart, siparişler (vade, gecikme, sevk / sipariş, sevkiyatlar;
yalnız gecikenler, bu hafta, bitenler) ve sevk edilen lotlar. Web'de kalan: irsaliye PDF'i (A17),
müşterinin cari bakiyesi (A14 cari ekranında).

**A14 yapıldı (0.17.0):** **Satın alma**: talepler (durum, arama; aç, düzenle, gerekçeli iptal;
başkasının talebini yalnız sipariş yazma yetkisi olan düzenler), öneriler (öneriden talep aç),
siparişler (durum, arama), sipariş formu (tedarikçi, tarih, para birimi ve kur, satırlarda
malzeme / miktar / birim / fiyat / teslim tarihi / not ve bağlı açık talepler), sipariş
ayrıntısında yönetim onayına gönderme, onay (limit sunucuda), taslağa geri gönderme, tedarikçiye
gönderme (e-postayla ya da yalnız işaretleme), siparişten taslak mal kabul (mal kabul ekranına
geçer), kalanı kapatma, iptal; beklenen teslimatlar (geciken işaretli), tedarikçi performansı
(tarih aralığı), ayarlar (onay limiti, fazla teslim toleransı). Fiyatlar yalnız Fiyatları görür
yetkisiyle. **Cari hesaplar**: müşteri ve tedarikçi listesi (bakiyesi olanlar, vadesi geçenler,
arama, toplamlar), cari özeti ve yaşlandırma, tarih aralıklı ekstre, tahsilat / ödeme / dekont /
iade dekontu (önerilen tutar) / açılış, elle kaydı ters kayıtla iptal, fiyatı eksik sevkiyat
satırına fiyat. Web'de kalan: sipariş PDF'i, cari Excel ve mutabakat PDF'i (A17).

**A15 yapıldı (0.18.0):** **Bakım**: iş emirleri (açık / tümü, arama), yeni iş emri (ekipman, tür,
başlık, sorumlu birim, termin, kontrol listesi), iş emrinde başlatma, kontrol listesiyle tamamlama
(süre, kalibrasyonda sonuç ve sertifika), gerekçeli iptal, yedek parça (serbest lot bakiyesinden
stoklu ya da stok dışı); arıza bildirimi (ekipmanı durdurarak), duruşlar (başlatma, bitirme, son 30
gün ve özet), bakım planları (gün ya da çalışma sayısı periyodu, aktif / pasif), kalibrasyon
durumu, ürün geçişi temizlik kuralları, ayarlar. Şarj başlatırken tank seçimi ve tank temizlik
isterse temizlik kaydı. **İSG**: olaylar (durum, tür, arama), olay bildirimi (yer, lokasyon,
ekipman, yaralanan, ağırlık), olayda inceleme bilgisi, incelemeye alma, kapatma ve iptal (geçişler
sunucudan), GBF arşivi ve eksik / eskimiş GBF raporu, GBF kaydı, malzeme tehlike bilgisi
(piktogram, uyarı kelimesi, H/P ifadeleri), H/P ifadeleri, depolama limitleri ve doluluk, atık
teslimleri (iptal) ve lisanslı firmalar, İSG özeti (tarih aralığı), ayarlar. Web'de kalan: GBF
dosyası yükleme, olay ekleri, Excel çıktıları (A17).

**A16 yapıldı (0.19.0):** **Ana veriler**: malzemeler, tedarikçiler, müşteriler, depolar,
lokasyonlar, ekipmanlar, kategoriler, birim dönüşümleri, birimler, yazıcılar; her türde liste
(arama, aktif / pasif / tümü, tür süzgeci), kayıt formu (web'deki alanlar, kod önerisi ve otomatik
kod, eski kodlar, GTIN ve koli GTIN'i önerisi ve kilidi, eski koli GTIN'leri), onaylı pasife alma;
malzemede tehlike bilgisi, lokasyonda etiket yazdırma, yazıcıda deneme etiketi. Firma bilgileri
ve etiket ayarları (GS1 alanları salt okunur). **Reçeteler**: liste, reçete kartı (düzenleme,
aktif / pasif, sürümler, yeni sürüm), sürümde şarj bilgisi, satır ve proses adımı ekleme /
düzenleme / kaldırma (taslakta), onay (notlu), kopyalama, sürüm karşılaştırma ve hedef miktara
ölçekleme. Web'de kalan: Excel'den içe aktarma (ana veri ve reçete).

**A17 yapıldı (0.20.0):** **Maliyet**: lot maliyetleri (arama, kaynak süzgeci, yalnız tahmini,
sayfalı), lot maliyeti (güncel sürüm ve kalemleri, girdi lotuna geçiş, önceki sürümler, notlu ve
isteğe bağlı zincirleme yeniden hesap), maliyet raporları (stok değeri, birim maliyet trendi, şarj
teorik / fiili, fire maliyeti, en pahalı kalemler; tarih ve tür süzgeci, Excel), gider oranları
(bugün geçerli işareti, oran ekleme), standart maliyetler (ekleme, düzenleme, aktif / pasif).
**Raporlar**: sunucunun rolüne açtığı raporlar, süzgeçler (tarih, ilişkili kayıt, seçenek, lot no,
SKT günü), özet, sayfalı satırlar, Excel ve PDF (büyük rapor arka planda); **İndirmeler**:
hazırlanan dosyalar, hazırlanırken kendini yeniler. Dosyalar paylaşım penceresiyle açılır
(`expo-file-system`, `expo-sharing`). Personel maliyeti A18'e kaldı (bordroya bağlı).

**A18 yapıldı (0.21.0):** **Personel kartları**: liste (arama, birim, çalışan / ayrılan süzgeci),
kart (görev, kimlik, iletişim, mezuniyet), açma ve düzenleme, işten ayrılış (çıkıştan sonraki
puantaj günlerini kaldırma onayıyla), yeniden işe başlama, özlük belgeleri (cihazdan PDF / JPG /
PNG yükleme, açma, gerekçeyle kaldırma), geçmiş. **Puantaj**: ay çizelgesi (kişi başına kaydırılan
gün şeridi, toplamlar, lejant), gün girişi (çalışılan saat, YG, fazla mesai, yarım gün tatil),
aralık girişi (kişi / birim / herkes), Excel, ay onayı ve gerekçeyle yeniden açma. **Tatil
takvimi** ve puantaj ayarları. **Ücretler**: ücret ekleme, geçmiş, gerekçeyle kaldırma. **Bordro**:
ay hazırlığı, brütten nete bordro, işveren maliyeti, mali müşavir rakamları, ek ödeme ve kesintiler
(tek tek), onay (denetimler, okudum işaretleri, ödeme tarihi), yeniden açma, ödeme tarihi
düzeltme, onay geçmişi, kartı izle, çıktılar (bordro listesi, işveren maliyeti, ücret pusulaları,
Excel), kişi dökümü (hesap, kalemler, kişi başına devir), bordro parametreleri. **Personel
maliyeti** (Maliyet altında): aşamalar, kişiler, işçilik oranı ekleme, birimlerin maliyet aşaması,
Excel. Web'de kalan: kalemlerde toplu ekleme ve geçen aydan kopyalama, toplu devir penceresi
(Excel'den yapıştırma); telefonda devir kişi dökümünden tek tek girilir.

**A19 yapıldı (0.22.0):** ana sayfada "Sistem" (yalnız sistem yöneticisi) ve "Yardım" (herkes)
kutucukları. **Sistem durumu**: kontroller, disk, sunucu yükü, bekleyen iş, son yedekler ve geri
yükleme testleri (dakikada bir yenilenir). **Kullanıcılar**: çalışanlar (arama, rol / durum /
kişiye özel süzgeci, hesap açma, düzenleme, kilit açma, 2FA sıfırlama, şifre sıfırlama, pasife
alma / etkinleştirme; geçici şifre bir kez gösterilir) ve portal hesapları (müşteri / tedarikçi
hesabı açma, şifre sıfırlama, kilit, pasif / etkin). **Kişinin yetkileri**: roller, hassas veriler,
modül kartlarında bölüm başına Görür / Değiştirir / Onaylar düğmeleri, açık kayıtlar, toplu işlemler
(rol varsayılanı, yalnız görsün, hepsini kaldır), arama, yalnız kişiye özel, etkisizleri temizle;
kaydetmeden önce sunucunun ön izlemesi ve gerekçe; geçmiş. Hesap web'in `matrix.ts`'inin aynısıdır.
**Rol yetkileri**: rollerin paketleri, harfe basınca "kimde var?", Excel. **Kodlama sistematiği**:
ana veri, belge ve lot numarası biçimleri (canlı ön izleme), GS1, çıktılar ve revizyonlar, kod göçü
ve geri alma, geçmiş. **Bu cihaz**: saha tableti işareti (uygulamanın çerezinde). **Yardım**: rol
bazında kılavuzlar, web'deki metnin aynısı (ekran görüntüleri sunucudan). Web'de kalan: kişi
yetkilerinde sütun onay kutuları ve kaydetme özetindeki "menüye eklenecek / kalkacak modüller"
(web menüsüne göre hesaplanır). Yetki kataloğu ve kılavuzlar web'den kopyalanır
(`mobile/scripts/sync-web.mjs`; testler farkı yakalar).

Taşınmaz: müşteri ve tedarikçi portalı (uygulama yalnız personel içindir) ve Geçiş (Excel'den
geçiş kontrol) ekranları.

## 4. İmzalama anahtarı

- Tek anahtar, 2048 bit RSA, 30 yıl geçerli; Play Store'a geçilirse de aynı anahtar kullanılır.
- Anahtar dosyası ve şifresi **depoya girmez**. Asıl kopya bu bilgisayarda
  `%USERPROFILE%\.inncos-android\inncos-release.jks`; sahip bir kopyasını şifresiyle birlikte
  ayrı bir yerde (USB / kasa) saklar. Anahtar kaybolursa kurulu uygulamalar güncellenemez,
  kaldırılıp yeniden kurulur (cihazda saklı veri yok, kayıp yalnız yeniden giriş).

## 5. Kabul kriterleri (A1)

- İmzalı APK bir Android cihaza (Android 7.0+) kurulur, canlı sunucuya giriş yapılır, 2FA'lı hesap
  kodla girer, görevler ve okunmamış bildirim sayısı görünür, web ekranları aynı oturumla açılır,
  çıkış oturumu kapatır.
- `mobile` testleri, lint ve typecheck yeşil; mevcut backend/frontend testleri etkilenmez.
