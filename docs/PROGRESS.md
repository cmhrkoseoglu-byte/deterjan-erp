# İlerleme

## Faz 0 — Altyapı ve çekirdek

| Adım | Durum | Not |
|---|---|---|
| 0.1 Depo yapısı | Tamamlandı (2026-10-15) | Klasör yapısı, ayarlar (django-environ), `.gitignore`, `.env.example` |
| 0.2 Docker Compose | Tamamlandı (2026-10-15) | 7 servis, nginx tek origin, `GET /api/v1/health/` + testler |
| 0.3 `core` uygulaması | Tamamlandı (2026-10-15) | User/roller, BaseModel/MasterDataModel/DocumentModel, AuditLog, belge numarası, olaylar, durum makinesi, `seed_roles`, `create_demo_users` |
| 0.4 API temeli | Tamamlandı (2026-10-15) | DRF ayarları, auth uç noktaları, `users`, `audit-log`, `/api/schema/`, `/api/docs/` |
| 0.5 Frontend iskeleti | Tamamlandı (2026-10-15) | React + TS + Mantine iskeleti, giriş, role göre menü, Türkçe biçimler; gerçek backend ile uçtan uca denendi |
| 0.6 Kalite araçları ve CI | Tamamlandı (2026-10-15) | pre-commit, servis katmanında zorunlu tip ipucu, GitHub Actions (backend, frontend, Docker Compose duman testi), README ve CLAUDE.md §9 |

### Adım 0.2 doğrulaması

- `docker compose up -d` ile 7 servis ayağa kalktı; backend, db, redis sağlık kontrolleri yeşil.
- `http://localhost/api/v1/health/` → 200 `{"status":"ok","db":"ok","redis":"ok"}`; Redis durdurulunca 503.
- `http://localhost/` frontend yer tutucusu, `/admin/` ve admin statik dosyaları nginx üzerinden açılıyor.
- `pytest` 4 test geçti; `ruff check`, `ruff format --check`, `mypy` temiz.

### Adım 0.3 ve 0.4 doğrulaması

- `pytest` 142 test geçti (konteynerde `docker compose exec backend pytest` dahil); `ruff check`,
  `ruff format --check`, `mypy` temiz; OpenAPI şeması uyarısız üretiliyor.
- Kabul kriterleri: 20 eşzamanlı `next_document_number` çağrısı tekrarsız
  (`test_document_number_concurrent_calls_are_unique`); test modeliyle oluşturma/güncelleme eski/yeni
  değerlerle günlükte (`test_save_with_audit_*`); geri alınan transaction'da handler çağrılmıyor
  (`test_handler_not_called_when_transaction_rolls_back`); yasak geçişte `BusinessRuleError`
  (`test_forbidden_transition_raises_business_rule_error`); yetkisiz rol 403
  (`test_users_list_forbidden_for_other_roles` ve diğerleri).
- `docker compose up` sonrası nginx üzerinden: `migrate`, `seed_roles`, `create_demo_users`;
  demo kullanıcıyla `csrf → login → me → logout` akışı, `/api/docs/` 200, giriş sınırı (sahte
  `X-Forwarded-For` ile de) 10 denemeden sonra 429.
- Bağımsız bir kod incelemesi yapıldı (5 açıdan, her bulgu ikinci bir gözle doğrulandı); doğrulanan
  bulgular düzeltildi ve her biri için test eklendi.

### Kurulumdan sonra (geliştirme)

```bash
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py seed_roles
docker compose exec backend python manage.py create_demo_users   # şifre: .env DEMO_USER_PASSWORD
```

Demo kullanıcı adları rol kodlarıdır: `admin`, `yonetim`, `planlama`, `depo`, `uretim`,
`laboratuvar`, `dolum`, `sevkiyat`, `satin_alma`. `admin` yönetim paneline de girer.

- **Adım 0.3'ten önce `migrate` çalıştırmayın.** Özel `User` modeli (`AUTH_USER_MODEL = "core.User"`)
  ilk migration'dan önce tanımlanmalı. Yanlışlıkla çalıştırıldıysa: `docker compose down -v`.

### Adım 0.5 doğrulaması

- `npm test` 25 test geçti (biçimler, role göre menü, giriş/çıkış/yönlendirme, 401'de oturum düşürme,
  açılışta CSRF, `csrf_failed` sonrası yenileyip tekrar deneme, 403 ve 404 sayfaları). Tipler DECISIONS.md'deki auth sözleşmesine göre yazıldı.
- `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run build` temiz.
- 390, 768 ve 1280 px genişlikte ekran görüntüsüyle kontrol edildi (sahte API ile); 768 px ve üstünde
  menü sabit, altında hamburger menü.
- Gerçek backend ile uçtan uca denendi (Adım 0.3–0.4 dalı + bu frontend, `docker compose up`, demo
  kullanıcılar): `/depo` → giriş ekranına yönlendirme, hatalı şifrede backend mesajı, `depo` girişinde menü
  yalnızca Görevlerim + Depo ve stok, `/kalite` → "Yetkiniz yok", çıkış sonrası `me` 401, `admin` tüm menüyü
  görüyor, sayfa yenilenince oturum korunuyor.

### Adım 0.6 doğrulaması

- `pre-commit run --all-files` temiz (ruff lint + biçim, Prettier, ESLint, YAML/TOML/JSON, büyük dosya,
  gizli anahtar kontrolleri). ruff sürümü `backend/pyproject.toml` ve `.pre-commit-config.yaml`'da 0.17.0'a sabit.
- `mypy`: `services.py`, `selectors.py`, `state.py` için tip ipucu zorunlu; tip ipucusuz bir fonksiyon
  eklenince hata verdiği denendi.
- `scripts/smoke_test.sh` yerelde `docker compose up` üzerinde geçti; yanlış şifreyle çalıştırılınca
  "depo girişi başarısız" diye düşüyor.
- Tarayıcıyla (Playwright) giriş: `depo` menüsü Görevlerim + Depo ve stok, `admin` tüm menü.

## Faz 0 kabul kriterleri

| Kriter | Durum | Kanıt |
|---|---|---|
| `docker compose up` sonrası `/` giriş ekranı, `/api/docs/` çalışıyor | ✓ | CI duman testi (`scripts/smoke_test.sh`) |
| Demo kullanıcılarla giriş; menü role göre değişiyor | ✓ | Duman testi (giriş + `me` rolleri), frontend testleri (`menu.test.ts`), tarayıcı denemesi |
| `next_document_number` 20 eşzamanlı çağrıda tekrarsız | ✓ | `test_document_number_concurrent_calls_are_unique` |
| Oluşturma/güncelleme `AuditLog`'a eski/yeni değerlerle | ✓ | `test_save_with_audit_*` |
| `core.events`: geri alınanda handler yok, commit'te var | ✓ | `test_handler_not_called_when_transaction_rolls_back`, `test_handler_called_after_commit` |
| `StateMachine` yasak geçişte `BusinessRuleError` | ✓ | `test_forbidden_transition_raises_business_rule_error` |
| Yetkisiz rol 403 | ✓ | `test_users_list_forbidden_for_other_roles` vb., duman testinde `depo` → `/api/v1/users/` 403 |
| CI yeşil; `ruff check`, `ruff format --check`, `mypy` temiz | ✓ | GitHub Actions `CI` iş akışı |
| `docs/PROGRESS.md` güncel | ✓ | Bu dosya |

## Faz 1 — Ana veriler, reçete, stok/lot, üretim ve iş akışı

| Adım | Durum | Not |
|---|---|---|
| 1.1 `masterdata` | Tamamlandı (2026-10-15) | Birim, kategori, malzeme, malzemeye özel dönüşüm, depo, lokasyon, ekipman, tedarikçi, müşteri; `convert_quantity`; Excel/CSV içe aktarma (önizleme + onay) ve şablonlar; API ve ekranlar |
| 1.2 `recipes` | Tamamlandı (2026-10-15) | Sürümlü reçete, satır, proses adımı; onay (tek onaylı sürüm, eskisi geçersiz), kopyalama, ölçekleme; API ve ekranlar (sürüm karşılaştırma dahil) |
| 1.3 `inventory` | Tamamlandı (2026-10-15) | Lot, değişmez hareket defteri, bakiye, lot soy ağacı (geri/ileri), mal kabul (karantina → lot onay), transfer, ters kayıt, sayım düzeltme, açılış stoku içe aktarma, lot etiketi (PDF), SKT ve minimum stok kontrolleri; API ve ekranlar |
| 1.4 `production` | Tamamlandı (2026-10-15) | Üretim emri (taslak → onay → malzeme hazırlama → hazır → üretim → analiz bekliyor → tamam), reçete ölçekleme, lot okutarak malzeme hazırlama (FEFO önerisi), şarja bölme (D-4), tartım ve tolerans/sapma, şarj bitişi ve verim, çıktı lotu serbest kalınca emrin kapanması; API ve ekranlar |
| 1.5 `workflow` (+ 1.6 API, 1.7 ekranlar) | Tamamlandı (2026-10-15) | Görev, bildirim, yorum; 11 satırlık kural tablosu; WebSocket + 30 sn yoklama; 07:00 zamanlaması; Görevlerim, bildirim zili, Bildirimler sayfası, kayıt yorum paneli |
| 1.6 API | Tamamlandı (2026-10-15) | `/api/v1/masterdata/…`, `/api/v1/recipes/…`, `/api/v1/inventory/…`, `/api/v1/production/…`, `/api/v1/workflow/…` |
| 1.7 Ekranlar | Tamamlandı (2026-10-15) | Ana veriler (sekme başına liste + form + içe aktarma), Reçeteler, Depo (stok sorgu, lotlar, mal kabul, lot onay, sayım; lot detayı ve soy ağacı), Üretim (emirler, malzeme hazırlama tableti, şarj/tartım tableti), Görevlerim, Bildirimler |
| 1.8 Demo verisi ve uçtan uca test | Tamamlandı (2026-10-15) | `seed_demo` (15 hammadde, 2 bulk ürün, onaylı 2 reçete, 2 tank, lokasyonlar, 3 tedarikçi, açılış stoku); `apps/production/tests/test_e2e_production.py` |

### Adım 1.1 ve 1.2 doğrulaması

- `pytest` 285 test geçti (masterdata ve recipes için 143 yeni test); `ruff check`, `ruff format --check`,
  `mypy` temiz; OpenAPI şeması uyarısız.
- Kabul kriteri "onaylı reçete sürümü değiştirilemiyor; kopyalanıp yeni sürüm onaylanınca eski sürüm
  OBSOLETE": `test_new_approval_makes_previous_obsolete`, `test_approved_version_cannot_be_changed`,
  `test_approve_copy_and_obsolete_flow` (API).
- Kabul kriteri "malzeme Excel'den önizlemeli içe aktarılabiliyor": `test_preview_reports_row_errors_and_writes_nothing`,
  `test_run_import_with_errors_writes_nothing`, `test_import_preview_then_confirm` (API),
  `test_template_round_trip_is_valid` (indirilen şablon hatasız geçer). Açılış stoku içe aktarma Adım 1.3'te eklendi.
- Karar D-1: `test_water_is_an_ordinary_stocked_ingredient`.
- Durum makinesi: izinli tüm geçişler ve yasak geçişler (`test_state_machine_*`). Yetkisiz rol 403
  (`test_other_roles_cannot_write`, `test_write_endpoints_forbidden_for_other_roles`,
  `test_approve_forbidden_for_other_roles`).
- Frontend: `npm test` 47 test, `lint`, `format:check`, `typecheck`, `build` temiz.
- Tarayıcıyla (Playwright, gerçek backend) `planlama` kullanıcısıyla denendi: hatalı Excel önizlemede satır
  hataları ve kapalı "aktar" düğmesi, düzeltilmiş dosyayla 7 malzemenin aktarımı, depo → tank lokasyonu →
  tank (lokasyonsuz tank kuralı formda görünüyor), reçete → sürüm → satırlar (su işaretli) → ölçekleme →
  onay → kopyala → değiştir → v1 ile karşılaştır → v2 onayı → v1 "Geçersiz". 768 px genişlikte kontrol edildi.

### Adım 1.3 doğrulaması

- Backend: `pytest` 451 test geçti (inventory: 83); `ruff check`, `ruff format --check`, `mypy` temiz;
  OpenAPI şeması uyarısız.
- Stok değişmezleri: stoka dokunan her inventory testi `assert_stock_invariants()` ile biter
  (bakiye = hareket toplamı, negatif bakiye yok, tüketen her hareketin lot bağı var).
- Değişmez defter: `StockMovement`/`LotLink` güncelleme ve silme hem ORM'de hem ham SQL'de reddediliyor
  (tetikleyici testleri). Negatif stok, serbest olmayan lot, SKT'si geçmiş lot kural ihlali testleri var.
- Durum makineleri (lot, mal kabul, sayım): izinli tüm geçişler ve yasak geçişler testli. API testleri
  yetkisiz rolün 403 aldığını doğruluyor (depo dışı stok yazımı, laboratuvar dışı lot kararı).
- Soy ağacı: çok seviyeli geri ve ileri izleme testleri (`lot_trace`).
- Açılış stoku: hatalı satırda hiçbir şey yazılmıyor; önizleme + onay ve şablon sütunları testli.
- İş akışı: `goods_receipt.posted` ile laboratuvara giriş kontrolü görevi açılıyor, lot kararıyla
  kapanıyor; `system.daily_check` SKT ve minimum stok olaylarını yayınlıyor.
- Frontend: `npm test` 78 test (depo: 9), `lint`, `format:check`, `typecheck`, `build` temiz.

### Adım 1.5 doğrulaması

- Backend: `pytest` 225 test geçti (workflow: 83); `ruff check`, `ruff format --check`, `mypy` temiz;
  OpenAPI şeması uyarısız. Frontend: 46 Vitest testi, lint, biçim, tip denetimi ve derleme temiz.
- Kural tablosunun her satırı için açılış ve kapanış testi (`apps/workflow/tests/test_rules.py`); olaylar
  doğrudan yayınlanıyor, lot/emir yerine test modeli kullanılıyor. Stok ve Üretim adımları olayları
  DECISIONS.md'deki sözleşmeyle yayınlayacak.
- Görev durum makinesi: izinli tüm geçişler ve kapalı görevde yasak geçiş testli. API testleri giriş
  yapılmamışsa 401, başka rolün görevinde 404/403 durumlarını içeriyor.
- WebSocket: `test_websocket_receives_new_notification` (gerçek ASGI uygulaması, oturum çereziyle).
  Tarayıcıda (Playwright, 768 px) uvicorn + Vite ile denendi: `depo` girişinden sonra yayınlanan
  `production_order.approved` olayının görevi ve bildirimi sayfa yenilemeden düştü; üstlenme çalıştı;
  `production_order.material_ready` ile görev kendiliğinden kapanıp listeden kalktı.
- 07:00 kontrolü zamanlandı (`CELERY_BEAT_SCHEDULE`); SKT ve minimum stok sorguları Adım 1.3'te
  `system.daily_check` olayına bağlandı.

### Adım 1.4 ve 1.8 doğrulaması

- Backend: `pytest` 528 test geçti (production: 76); `ruff check`, `ruff format --check`, `mypy` temiz;
  OpenAPI şeması uyarısız. Stoka dokunan her üretim testi `assert_stock_invariants()` ile biter.
- Uçtan uca: `test_goods_receipt_to_completed_order` mal kabul → lot onay → emir → onay → hazırlama →
  malzeme hazır → şarj → tartım → bitiş → çıktı lotu onayı → emir tamam zincirini; her adımda açılan ve
  kapanan görevleri, bildirimleri ve geri/ileri izlemeyi doğrular. `test_split_order_two_batches_low_yield_and_completion`
  (D-4, düşük verim bildirimi), `test_cancelled_order_cancels_open_tasks`, `test_events_follow_contract`.
- Durum makineleri (emir, şarj): izinli tüm geçişler ve yasak geçişler testli. API testleri her yazma
  ucunda yetkisiz rolün 403 aldığını doğrular (emir planlama, hazırlama depo, şarj üretim).
- Frontend: `npm test` 89 test (üretim: 11), `lint`, `format:check`, `typecheck`, `build` temiz.
- Tarayıcıda (Playwright, 768 px, uvicorn + Vite, `seed_demo` verisi) tam akış denendi: planlama 3.000 kg
  emir açıp onayladı; depo yanlış lot okutunca hata gördü, 9 satırı öneriden hazırlayıp "Malzeme hazır"
  dedi; üretim 2.000 kg'lık ilk şarjı başlattı (emirde 1.000 kg kaldı), suyu %5 fazla tartınca sapma notu
  istendi, tüm satırları tartıp şarjı bitirdi. Bu denemede hesaplanan miktarların JSON'da sayı döndüğü
  bir hata bulundu ve düzeltildi (artık metin, test eklendi).

## Faz 1 kabul kriterleri

| Kriter | Durum | Kanıt |
|---|---|---|
| Uçtan uca test yeşil; stok testlerinden sonra `assert_stock_invariants()` geçiyor | ✓ | `test_e2e_production.py` (4 test); stok testleri değişmez denetimiyle biter |
| Negatif stoka düşürecek tartım reddediliyor | ✓ | `test_consumption_cannot_go_negative` |
| Karantinadaki lot hazırlamada seçilemiyor (test + arayüz) | ✓ | `test_quarantine_lot_cannot_be_picked`, `test_quarantine_lot_scan_is_rejected` (API); öneri listesi yalnızca serbest stok gösterir; okutma hatası ekranda (Vitest "karantinadaki lot okutulunca hatayı gösterir") |
| Onaylı reçete sürümü değiştirilemiyor; yeni sürüm onaylanınca eski OBSOLETE | ✓ | Adım 1.2 testleri (yukarıda) |
| Bulk lotun geri izlemesi hammadde lotlarını miktarlarıyla, hammadde lotunun ileri izlemesi şarjları gösteriyor | ✓ | `test_goods_receipt_to_completed_order` (iki yönde `lot_trace`); ekran: lot detayındaki soy ağacı (Adım 1.3) |
| Görevler kural tablosuna göre açılıp kapanıyor | ✓ | `apps/workflow/tests/test_rules.py` (her satır) ve uçtan uca test |
| Yeni görev WebSocket ile sayfa yenilemeden düşüyor | ✓ | `test_websocket_receives_new_notification`; tarayıcı denemesi (Adım 1.5) |
| Malzeme ve açılış stoku Excel'den önizlemeli içe aktarılıyor | ✓ | Adım 1.1 ve 1.3 testleri |
| Tablet ekranları (hazırlama, tartım) 768 px'te rahat kullanılıyor | ✓ | Playwright denemesi (yukarıda); büyük dokunma alanları, okutma kutusunda Enter ile kayıt |
| `docs/PROGRESS.md` ve `docs/DECISIONS.md` güncel | ✓ | Bu dosya ve DECISIONS.md "Üretim (Adım 1.4)" |

## Faz 2 — Kalite, dolum, etiket ve ekler

Plan: `docs/plan/FAZ-2-kalite-dolum.md`. Kararlar D-5…D-8 ve Adım 2.1 ayrıntıları `docs/DECISIONS.md`
"Kalite kontrol (Faz 2, Adım 2.1)"; Adım 2.2 ayrıntıları "Dolum ve ambalaj (Faz 2, Adım 2.2)".

### Adım 2.1 doğrulaması (kalite kontrol)

- Backend: `pytest` 596 test geçti (quality: 55, yeniden işleme: 4); `ruff check`, `ruff format --check`,
  `mypy` temiz; OpenAPI şeması uyarısız; `makemigrations --check` temiz. Kalite testlerinin hepsi
  `assert_stock_invariants()` ile biter (autouse fixture).
- Kurallar: `test_decision_requires_all_mandatory_tests`, `test_out_of_spec_result_blocks_release`,
  şartlı kabul onay/ret, REWORK'ün lotu bloke edip planlamaya görev açması, IN_PROCESS numunenin lotu
  değiştirmemesi, sonuç düzeltme geçmişi, spesifikasyon sürümleri ve kilidi; numune ve spesifikasyon durum
  makinelerinin izinli tüm geçişleri ve yasak geçiş.
- Lot kararı yalnızca kalite kararıyla: `test_release_and_reject_only_through_quality_decision`,
  `test_admin_manual_release_requires_reason_and_is_audited` (D-5), `test_manual_release_is_admin_only`,
  `test_reject_endpoint_removed`.
- Otomatik numune ve görev: mal kabulde giriş numunesi + "Giriş kontrolü" görevi (inventory testleri),
  şarj bitişinde son numune + "Numune analizi" görevi (`test_e2e_production.py`, lot artık kalite
  kararıyla serbest bırakılıyor).
- Yeniden işleme (`apps/production/tests/test_rework.py`): düzeltme listesiyle ve reçeteyle harmanlama,
  sabit lotun hazırlanamaması, bloke olmayan lotun reddi, soy ağacında eski lot, yeniden işleme emri
  bitince asıl emrin tamamlanması.
- CoA: `test_coa.py` (içerik satırları, şartlı kabul gerekçesi ve onaylayan), API'de `coa.pdf` PDF döner;
  karar verilmemiş numunede 400.
- API: her yazma ucunda yetkisiz rol 403 (laboratuvar dışı), şartlı kabul onayı yalnızca yönetim.
- D-7: `seed_quality_demo` 16 onaylı örnek spesifikasyon yazar (`test_seed.py`).
- Frontend: `npm test` 102 test (kalite: 10, yeniden işleme formu: 2), `lint`, `format:check`,
  `typecheck`, `build` temiz.
- Tarayıcıda (Playwright, 1024 ve 768 px, uvicorn + Vite, `seed_demo` verisi): SLES mal kabulünde açılan
  numune kuyrukta göründü; aktif madde 66,5 girilirken kırmızıya döndü, kaydedilince "Spesifikasyon dışı"
  işaretlendi; "Serbest bırak" kapalıydı, şartlı kabul gerekçeyle verildi; yönetim onaylayınca lot
  serbest oldu ve CoA PDF'i indi; lot detayında numune listelendi, laboratuvara yalnızca "Bloke et"
  göründü. Bu denemede otomatik numunede "numuneyi alan" boş kalıyordu; artık ilk sonucu girenle doluyor.

### Faz 2 kabul kriterleri (Adım 2.1, 2.3 ve 2.4'e düşenler)

| Kriter | Durum | Kanıt |
|---|---|---|
| Spec dışı sonuçla `RELEASE` verilemiyor; zorunlu test eksikken karar verilemiyor | ✓ | `test_out_of_spec_result_blocks_release`, `test_decision_requires_all_mandatory_tests`, API `test_decision_errors_return_codes` |
| Mal kabul ve şarj bitişinde numune otomatik açılıyor, laboratuvara görev düşüyor | ✓ | inventory mal kabul testi, `test_goods_receipt_to_completed_order`, `test_rules.py` numune kuralları |
| CoA PDF'i doğru bilgilerle üretiliyor | ✓ | `test_coa.py`, `test_sample_flow_via_api` |
| Lot etiketi PDF ve ZPL üretiliyor; okutma bileşeni tüm tablet ekranlarında çalışıyor | ✓ | `test_lot_label_pdf_a4_zpl`; `ScanInput` depo, üretim hazırlama ve tartım, dolum hazırlama ve hat ekranlarında (`components.test.tsx`, `production.test.tsx`, `filling.test.tsx`) |
| Stok değişmezleri tüm yeni testlerde geçiyor | ✓ | quality ve rework testleri `assert_stock_invariants()` ile biter |

### Adım 2.2 doğrulaması (dolum ve ambalaj)

- Backend: `pytest` 659 test geçti (filling: 56); `ruff check`, `ruff format --check`, `mypy` temiz;
  OpenAPI şeması uyarısız; `makemigrations --check` temiz. Stoka dokunan dolum testleri
  `assert_stock_invariants()` ile biter.
- Ortak hazırlama servisi (`inventory.picking`): üretim testleri değişmeden geçti; dolum aynı kuralları
  kullanır (`test_pick_rules`: karantina lot, yanlış malzeme, iki katı aşan hazırlama, yetkisiz rol).
- Servis testleri (`apps/filling/tests/test_services.py`): üç durum makinesinin izinli ve yasak geçişleri;
  ambalaj reçetesi sürümü ve kilidi; onayda fire payı ve adet yuvarlaması (şişe 1020, koli 85); hazırlamada
  fire payı hariç ihtiyaç; iptalde geri transfer; D- lotunun karantinada açılması; bulk tüketimi ve
  `LotLink`; yanlış malzeme / hat başında olmayan lot; üç tür fire; bitişte ambalaj tüketimi, mamul girişi,
  `FINAL` numune; eşik üstü `filling.bulk_variance`; mamul lotu serbest kalınca emrin tamamlanması; rapor.
- API testleri: her yazma ucunda yetkisiz rol 403 (planlama / depo / dolum ayrımı), okutma ile hazırlama
  (`LOT:` önekli etiket içeriği dahil), tablet akışı, rapor.
- İş akışı: yeni yedi kural `test_rules.py` içinde.
- Demo verisi: `seed_filling_demo` (seed_demo sonunda) 6 ambalaj malzemesi, 2 mamul (koli / palet
  dönüşümüyle), DH-01 dolum hattı, AMB-DEPO / DOLUM-1 / MAMUL-DEPO, onaylı ambalaj reçeteleri, mamul `FINAL`
  spesifikasyonları ve ambalaj açılış stoku yazar (`test_seed_demo.py`).
- Frontend: `npm test` 113 test (dolum: 11), `lint`, `format:check`, `typecheck`, `build` temiz. Ekranlar:
  dolum emirleri, emir detayı (ihtiyaç, hazırlanan lotlar, partiler, rapor), ambalaj hazırlama tableti,
  dolum hattı tableti (bulk lot seçimi / okutma, ambalaj lotu okutma, hızlı fire düğmeleri, parti bitişi),
  ambalaj reçeteleri.

### Faz 2 kabul kriterleri (Adım 2.2'ye düşenler)

| Kriter | Durum | Kanıt |
|---|---|---|
| Uçtan uca: bulk lot serbest → dolum emri → ambalaj hazırlama → dolum (fire dahil) → mamul QC → mamul lot serbest | ✓ | `apps/filling/tests/test_e2e_filling.py` (üretim emri iki şarja bölünür, iki bulk lottan dolum; görev, bildirim ve stok değişmezleri her adımda) |
| Mamul lotunun geri izlemesi: bulk lotlar + ambalaj lotları + bulkun hammadde lotları | ✓ | aynı test, adım 7 (`lot_trace_backward` çok seviyeli ağaç; ileri izlemede hammadde → mamul iki seviye) |
| Teorik / gerçek bulk ve ambalaj tüketim raporu doğru | ✓ | `test_consumption_report`, e2e adım 8, API `test_filling_tablet_flow` |
| Stok değişmezleri tüm yeni testlerde geçiyor | ✓ | dolum testleri `invariants` fixture'ı ya da `assert_stock_invariants()` ile biter |
| Okutma bileşeni tüm tablet ekranlarında | ✓ | Dolum tabletleri de ortak `ScanInput` kullanır (Adım 2.3, aşağıda) |

### Adım 2.3 ve 2.4 doğrulaması (etiket, barkod ve ekler)

- Backend: `pytest` 632 test geçti (dolumla birleşince 695) (etiket ve okutma: 27, ekler: 8); `ruff check`, `ruff format --check`,
  `mypy` temiz; OpenAPI şeması uyarısız; `makemigrations --check` temiz.
- D-6: `test_case_label_is_gs1_128_when_material_has_gtin` (ZPL mod D, `(01)…(17)…(10)…`),
  `test_case_label_without_gtin_uses_internal_code`, `test_pallet_label_requires_gs1_prefix`,
  `test_label_settings_and_sscc` (18 haneli SSCC, kontrol hanesi, seri artışı).
- D-8: `test_render_zpl_uses_203_dpi_dots_and_utf8` (100 × 150 mm = 799 × 1199 nokta, `^CI28`),
  `test_render_zpl_barcode_fits_its_width`, `test_render_pdf_label_and_a4`, lot/mal kabul/lokasyon
  etiketlerinin PDF, A4 ve ZPL çıktıları.
- Yazıcı: sahte TCP yazıcıyla (`fake_printer`) deneme etiketi, lot, koli, mal kabul ve lokasyon etiketi
  gönderimi; ulaşılamayan ya da pasif yazıcıda hata kodu; yazıcıyı yalnızca admin tanımlar.
- Okutma: `test_scan_prefixes` (`LOT:`, `LOC:`, `MAT:`, düz lot no), `test_scan_gs1_case_and_pallet`
  (AIM öneki, GS ayırıcısı, SSCC), `test_parse_gs1_rejects_malformed`, anonim 401.
- Ekler: lot, mal kabul, numune ve yoruma yükleme, listeleme, oturumla indirme, gerekçeli kaldırma;
  yasak uzantı, boyut, bilinmeyen kayıt türü, başkasının yorumu ve başkasının ekini kaldırma reddedilir.
- Frontend: `npm test` 114 test (dolumla birleşince 128) (okutma alanı: 4 + hazırlamada yanlış malzeme; ek paneli: 2; etiket
  penceresi: 2; yazıcı ve etiket ayarları: 3), `lint`, `format:check`, `typecheck`, `build` temiz.
- Tarayıcıda (Playwright, 768 px, uvicorn + Vite, `seed_demo` verisi, 9100'de sahte yazıcı): admin GS1
  önekini girdi, "SSCC palet etiketi açık" göründü; yazıcı tanımlandı, deneme etiketi ve lokasyon
  etiketi yazıcıya ulaştı; depo kullanıcısı `LOT:ACILIS-KORUYUCU` okutunca lot detayı açıldı, lot
  etiketi PDF olarak indi (200, application/pdf) ve yazıcıya gitti, analiz sertifikası eklendi;
  tanınmayan kodda kırmızı hata göründü. Bu denemede 3 nokta yuvarlanan dar çubuğun ZPL barkodunu 1,6 mm
  taşırdığı görüldü; artık çubuk genişliği alana sığacak şekilde seçiliyor.
- Dolumla birleştirme (PR #10 sonrası): dolum ambalaj hazırlama, bulk tüketimi, ambalaj lotu okutma ve
  fire lotu `ScanInput` kullanır (beklenen malzeme: hazırlamada satırın malzemesi, bulkta bulk ürün,
  ambalajda reçetedeki kalemler); yanlış malzeme sunucuya gitmeden kırmızı uyarı verir, sunucunun reddi
  okutma alanında gösterilir. Parti ekranında "Koli etiketi" düğmesi çıkan mamul lotunun koli etiketini
  (D-6, `finished_product_gtin`) önce seçili açar. Testler: `filling.test.tsx` (hazırlamada yanlış
  malzeme, ambalaj okutma, reçete dışı ambalaj, koli etiketi), `test_filling_tablet_flow`.
- Satışla birleştirme (PR #11 sonrası): göçler `masterdata/0004_labels_printers` ve
  `inventory/0004_pallet_labels` olarak yeniden numaralandı (satışın 0003'lerinden sonra). `pytest` 749,
  `npm test` 136 test geçti; `makemigrations --check` temiz.
- İade ve izlenebilirlikle birleştirme (PR #12 sonrası): çakışmasız; `pytest` 787, `npm test` 148 test geçti.


## Faz 3 — Satış siparişi, sevkiyat ve izlenebilirlik

Plan dosyası: `docs/plan/FAZ-3-satis-sevkiyat.md`. Kararlar D-9 (fiyat bu sistemde, fatura muhasebede),
D-10 (her sevkiyat tek siparişe bağlı), D-11 (müşteri bazında asgari kalan raf ömrü) `docs/DECISIONS.md`'de.

### Adım 3.1 doğrulaması (satış siparişi ve rezervasyon)

- Backend: `pytest` 713 test geçti (sales: 45, inventory rezervasyon: 9); `ruff check`, `ruff format
  --check`, `mypy` temiz; OpenAPI şeması uyarısız; `makemigrations --check` temiz. Stoka dokunan satış
  testleri `invariants` fixture'ı ile `assert_stock_invariants()` çağırır.
- Rezervasyon (`apps/inventory/tests/test_reservations.py`): kullanılabilir = bakiye − aktif rezervasyon;
  aynı stok iki kez rezerve edilemez; karantina, SKT'si geçmiş lot ve karantina lokasyonu rezerve edilmez;
  rezerve stok üretime çıkış, transfer, fire ve sevkiyatla eritilemez, sayım düzeltmesi engellenmez;
  bırakma; tam ve kısmi kullanma (bölme); toplama önerileri rezerve stoğu atlar.
- Satış servisleri (`apps/sales/tests/test_services.py`): adet / koli / palet çevrimi; yalnızca mamul;
  taslakta satır eşitleme ve onaydan sonra kilit; para birimi bazında toplam (D-9); onayda FEFO
  rezervasyonu ve sevkiyata görev; rezerve stoğun başka siparişe ayrılmaması; eksikte planlamaya görev ve
  tamamlanınca görevin kapanması; D-11 raf ömrü (istenen teslim tarihine göre); elle lot seçimi ve bırakma;
  iptal ve kapanışta rezervasyonların bırakılması; bloke edilen lotun rezervasyonlarının bırakılıp eksiğin
  yeniden açılması; rezerve lotların SKT uyarısı; durum makinesinin izinli ve yasak geçişleri.
- API (`test_api.py`): oluştur, onayla, listele (durum, müşteri, eksik filtresi), aday lotlar
  (`meets_shelf_life`), elle rezervasyon, bırakma, eksikleri rezerve etme, iptal; planlama ve depo yalnızca
  okur (yazmada 403), ilgisiz roller 403, giriş yapmamış 401/403; stok `available` ucunda rezerve miktar.
- Üretim ve dolum toplama testleri değişmeden geçti (`available_lots` artık rezerve stoğu düşer).
- Demo verisi: `seed_sales_demo` (seed_demo sonunda) iki müşteri (zincir market 180 gün), mamul açılış
  stoku ve iki sipariş (biri onaylı ve FEFO rezervasyonlu, 120 günlük lot raf ömrü şartı yüzünden atlanır;
  biri taslak) yazar (`apps/sales/tests/test_seed_demo.py`).
- Frontend: `npm test` 121 test (sevkiyat: 8), `lint`, `format:check`, `typecheck`, `build` temiz. Ekranlar:
  Sevkiyat menüsünde satış siparişleri listesi (durum, eksik filtresi), sipariş oluşturma / düzenleme,
  sipariş detayı (satır başına rezerve, sevk, eksik; toplam; rezervasyonlar; lot seçme ve bırakma;
  "Eksikleri rezerve et"; kayıt paneli), müşteriler ve müşteri kartı (asgari raf ömrü, sipariş geçmişi).
  Ana verilerdeki müşteri formunda asgari kalan raf ömrü alanı.

### Faz 3 kabul kriterleri (Adım 3.1'e düşenler)

| Kriter | Durum | Kanıt |
|---|---|---|
| Rezerve stok başka siparişe ayrılamıyor; `available` hesabı doğru | ✓ | `test_reserved_stock_is_not_given_to_another_order`, `test_reserved_stock_cannot_be_reserved_twice`, API `test_stock_balances_show_reserved_quantity` |
| Raf ömrü yetersiz lot (müşteri şartı) rezerve edilmiyor | ✓ | `test_shelf_life_requirement_skips_short_lots`; toplamada engel `test_unshippable_lots_cannot_be_picked` (Adım 3.2) |
| Stok değişmezleri tüm yeni testlerde geçiyor | ✓ | sales testleri `invariants` fixture'ı, rezervasyon testleri `assert_stock_invariants()` |

### Adım 3.3 ve 3.4 doğrulaması (iade, izlenebilirlik, geri çağırma)

- Backend: `pytest` 751 test geçti (returns + traceability: 38; satış siparişi PR #11 ile birlikte); `ruff check`, `ruff format --check`,
  `mypy` temiz; `makemigrations --check` temiz. Stoka dokunan iade testleri `assert_stock_invariants()` ile
  biter.
- İade servis testleri (`apps/returns/tests/test_services.py`): durum makinesinin izinli ve yasak
  geçişleri; kabulde `RETURN` hareketi, lotun bloke edilmesi ve iade numunesi; serbest bırakma →
  yeniden sevke uygun ve mamul deposuna dönüş; red → imha görevi, `SCRAP` hareketi ve iadenin
  sonuçlanması; `REWORK` → planlama görevi; `FINAL` spesifikasyona düşme; `REWORK`un iade dışında hâlâ
  yalnızca bulk lota verilmesi; yetkisiz roller.
- İzlenebilirlik testleri (`apps/traceability/tests`): geri izleme tedarikçi, tedarikçi lot no ve mal
  kabul belgesine iner; ileri izleme stok, sevk (ters kayıt düşülmüş) ve iade miktarlarını verir; geri
  çağırma özeti, Excel ve PDF; yetkisiz rol 403.
- Performans: 5 seviyeli, 10.050 hareketli veride geri çağırma simülasyonu yerel çalıştırmada 0,3–0,42 sn
  (hedef < 1 sn).
- Frontend: `npm test` 133 test (iade 7, izlenebilirlik 5), `lint`, `format:check`, `typecheck`, `build`
  temiz. Ekranlar: İadeler (liste, oluştur, kabul, imha, kayıt paneli), İzlenebilirlik (geri / ileri izleme
  ağacı, geri çağırma simülasyonu, Excel/PDF). Numune ekranı iade numunesinde "Yeniden işleme" kararını
  gösterir.

### Faz 3 kabul kriterleri (Adım 3.3 ve 3.4'e düşenler)

| Kriter | Durum | Kanıt |
|---|---|---|
| İade karantinaya giriyor ve QC kararıyla yönleniyor | ✓ | `apps/returns/tests/test_services.py` (serbest / red / yeniden işleme) |
| Hammadde lotunun ileri izlemesi doğru müşteri ve miktarları veriyor; geri izleme tedarikçiye iniyor | ✓ (Adım 3.2 ile) | Miktarlar ve tedarikçi `apps/traceability/tests/test_selectors.py`; müşteri ayağı `test_customer_leg_from_shipments` ve uçtan uca test |
| Geri çağırma simülasyonu 10.000 hareketlik veride 1 sn altında | ✓ | `test_recall_performance_on_deep_wide_data` (10.050 hareket, ~0,4 sn) |
| İade blokajı rezervasyonu bırakır, eksik yeniden açılır | ✓ | `test_return_hold_releases_reservations_and_reopens_shortage` |
| Stok değişmezleri tüm yeni testlerde geçiyor | ✓ | iade testleri `invariants` fixture'ı ile biter |

### Adım 3.2 doğrulaması (sevkiyat, toplama, irsaliye ve uçtan uca test)

- Backend: `pytest` 828 test geçti (sevkiyat, iade bağı ve uçtan uca: 40; izlenebilirlik müşteri ayağı: 1;
  etiket ve ekler PR #9 ile birlikte); `ruff check`, `ruff format --check`, `mypy` temiz; OpenAPI şeması
  uyarısız; `makemigrations --check` temiz. Stoka dokunan tüm sevkiyat testleri `invariants` fixture'ı ile
  `assert_stock_invariants()` çağırır.
- Sevkiyat servisleri (`apps/sales/tests/test_shipments.py`): planlamada kalan miktar ve sınırlar; okutmada
  stok ve rezervasyonun sevk alanına taşınması; kısmi okutma ve satırı aşma; karantina, SKT'si geçmiş ve raf
  ömrü yetersiz lotun okutulamaması; farklı lotta gerekçe ve eski rezervasyonun bırakılması; geri alma;
  yükleme ve sevk onayında `SHIPMENT` hareketi, `CONSUMED` rezervasyon ve sipariş durumu; kısmi sevk;
  okutulduktan sonra bloke olan lotun sevki durdurması; iptalde okutmaların geri dönmesi; görevler ve
  "Sevk edildi" bildirimi; denetim günlüğünde maskeli TC no; durum makinesinin izinli ve yasak geçişleri.
- API (`test_shipment_api.py`): planla, lot no ya da `LOT:` etiketiyle okut, farklı lot gerekçesi, geri al,
  yükle, sevk et, irsaliye JSON (maskeli TC) ve PDF, toplama önerisi, müşteriye sevk edilen lotlar, rol
  matrisi (yetkisiz rol 403).
- İade bağı (`apps/returns/tests/test_shipment_link.py`): iade sevk edilenden fazla olamaz, sevkiyat sevk
  edilmiş ve aynı müşterinin olmalı.
- Uçtan uca (`apps/sales/tests/test_e2e_shipment.py`): mal kabul → QC → üretim → bulk serbest → dolum →
  mamul serbest → sipariş → FEFO rezervasyon → ikinci siparişte eksik → sevkiyat planı → karantina lotu
  reddedilir → toplama → yükleme → sevk → irsaliye PDF → hammadde lotunun ileri izlemesinde doğru müşteri
  ve miktar → geri izleme tedarikçiye → geri çağırma → iade (sevk edilenden fazlası reddedilir) → QC
  serbest → stoğa dönüş.
- Demo verisi: `seed_sales_demo` bir siparişe planlanmış sevkiyat ve sevk edilmiş bir sevkiyat (irsaliyesi
  alınabilir) ekler (`test_seed_demo_includes_sales`).
- Frontend: `npm test` 164 test (sevkiyat ekranları 14, iade bağı 2), `lint`, `format:check`, `typecheck`,
  `build` temiz. Ekranlar: Sevkiyatlar listesi ve sevkiyat detayı (satırlar, okutulanlar, araç ve şoför,
  yükleme ve sevk onayı, irsaliye PDF, iptal, kayıt paneli); sipariş detayında "Sevkiyat planla" ve
  siparişin sevkiyatları; depoya Toplama sekmesi ve toplama tableti (satır başına kalan, rezerve lot önce
  sonra FEFO önerisi, raf ömrü uyarısı, `ScanInput` ile okutma, farklı lotta gerekçe, geri alma, "Yükleme
  tamam"); müşteri kartında sevk edilen lotlar; iade formunda sevkiyat seçimi.
- İnceleme düzeltmeleri (PR #13, kurallar DECISIONS.md "İnceleme sonrası kurallar"): kod incelemesinde
  testle doğrulanan 20 hata ve düzeltmelerin bağımsız denetiminde bulunan 5 sorun (çok satırlı sipariş
  onayıyla okutma arasında birim satırı kilitlenmesi, iptalde eski lot durumu, sipariş ekranında sevk
  alanı rezervasyonunda "Bırak", eksik aday listesi ve kilit sırası testleri) düzeltildi; her düzeltmenin
  testi düzeltmeden önceki kodda kırılıyor. Backend `pytest` 846 test geçti; yeni testler: sevk alanındaki
  stok rezerve edilmez ve önerilmez, ikinci rampa başka rampanın okuttuğu mala dokunmaz, sevk alanı
  rezervasyonu siparişten bırakılmaz, aynı lottan iki okutma rezervasyonu aşarsa sevk reddedilir, okutma
  eksiği kapatınca eksik görevi kapanır, yüklendikten sonra okutma geri alınıp kalan sevk edilir, okutma
  kalmayınca sevk reddedilir, okutma sipariş ve lotu kilitler (sipariş → lot → bakiye sırası, yalnızca lot
  satırı), sevk alanındaki stok aday listesinde yok, sipariş rezervasyonu lokasyon türünü taşır, SKT'si
  geçmiş rezerve lot öneride işaretlenir, irsaliye tarihi yerel ve karışık birimler toplanmaz, ters
  kayıtla geri alınan sevk iade edilemez ve müşteri kartında görünmez, iade kabulü sevkiyatı kilitler,
  plaka / şoför / taşıyıcı uzunluğu 400 döner, iki üründe aynı lot no `ambiguous_lot`, demo verisi sevk
  edilemeyen siparişe sevkiyat açmaz; uçtan uca test iade dönen mamulün varsayılan olarak mamul deposuna
  (sevk alanına değil) döndüğünü doğrular. Frontend `npm test` 173 test: tablette çift Enter (aynı anda
  basılsa da) tek okutma gönderir, sipariş ekranı sevk alanı rezervasyonunda "Bırak" göstermez, bir sayfa
  yüklenemezse sayfalayıcı kalır, eksik satırda seçim kalır, varsayılan miktar tek lokasyonun serbest
  stoğu, yüklenen sevkiyatta depo okutmayı geri alır, müşteri kartında sevk edilen lotlar sayfalı,
  laboratuvar iadede sevkiyat numarasını bağlantısız görür.

### Faz 3 kabul kriterleri (tamamı)

| Kriter | Durum | Kanıt |
|---|---|---|
| Uçtan uca test: mal kabul → … → mamul lot serbest → sipariş → rezervasyon → toplama → sevk → irsaliye PDF | ✓ | `test_goods_receipt_to_shipment_waybill_trace_and_return`; API'de `test_full_shipment_flow` |
| Rezerve stok başka siparişe ayrılamıyor; `available` hesabı doğru | ✓ | `test_reserved_stock_is_not_given_to_another_order`, `test_reserved_stock_cannot_be_reserved_twice`, `test_stock_balances_show_reserved_quantity`; uçtan uca testte ikinci siparişin eksiği |
| Karantina / SKT geçmiş / raf ömrü yetersiz lot sevk edilemiyor | ✓ | `test_unshippable_lots_cannot_be_picked` (üç durum), `test_lot_blocked_after_picking_stops_dispatch`, API `test_shelf_life_block_and_unknown_lot`; uçtan uca testte karantina lotu |
| İade karantinaya giriyor ve QC kararıyla yönleniyor | ✓ | `apps/returns/tests/test_services.py`; uçtan uca testte iade → serbest → stok |
| Hammadde lotunun ileri izlemesi doğru müşterileri ve miktarları veriyor; geri izleme tedarikçiye iniyor | ✓ | `test_customer_leg_from_shipments`, uçtan uca test (müşteri ve 600 adet), `apps/traceability/tests/test_selectors.py` |
| Geri çağırma simülasyonu 10.000 hareketlik demo veride 1 sn altında | ✓ | `test_recall_performance_on_deep_wide_data` (10.050 hareket, ~0,4 sn) |
| Stok değişmezleri tüm yeni testlerde geçiyor | ✓ | sevkiyat, iade ve uçtan uca testler `invariants` fixture'ı ile biter |

## Faz 4 — Destek modülleri ve raporlama

Plan dosyası: `docs/plan/FAZ-4-destek-raporlama.md`. Kararlar D-12 (sıra), D-13 (satın alma onay
limiti), D-14 (tank temizliği), D-15 (kg başı genel gider) `docs/DECISIONS.md`'de.

### Adım 4.1 doğrulaması (maliyet)

- Backend: `pytest` 873 test geçti (costing: 22); `ruff check`, `ruff format --check`, `mypy` temiz;
  `makemigrations --check` temiz. Stoka dokunan maliyet testleri `invariants` fixture'ı ile
  `assert_stock_invariants()` çağırır.
- Elle hesaplanmış örnek (`test_hand_calculated_purchase_bulk_and_finished_lot_cost`): LAS alışı EUR fiyat,
  kur, nakliye (miktar oranı) ve gümrük (tutar oranı) ile 92.123,61 TL / 2.000 kg = 46,0618; SLES 40,9619;
  su 0,1829. Bulk 41.903,94 TL / 980 kg = 42,7591 (malzeme + enerji, işçilik, amortisman kalemleri). Mamul
  37.201,90 TL / 1.000 adet = 37,2019 (bulk, ambalaj, dolum oranları, fire), mamul fire payı 366,12.
- Kurallar: tahmini maliyet (son alış, sonra standart), bilinmeyen girdinin "eksik" olarak mamule taşınması,
  yoğunluksuz malzemede genel gider kaleminin eksik işaretlenmesi, kaydedilmiş kabulde fiyat düzeltmesinin
  yeni sürüm açması, kur ve not kuralları, yeniden hesaplamada not zorunluluğu ve zincirleme, bitmemiş
  şarjın maliyetlenmemesi, oran geçerlilik tarihi, standart maliyet kuralları, olay başına tek hesap.
- Raporlar: şarj teorik 39.943,94 TL vs fiili birim 40,7591, fark %2,04; fire 223,80 + 366,12 = 589,92;
  LAS stok değeri 1.400 × 46,0618 = 64.486,52; Excel çıktıları açılıyor.
- Yetki: `yonetim` dışındaki tüm roller her maliyet ucunda 403, admin görür, anonim reddedilir
  (`test_cost_amounts_are_forbidden_to_other_roles`); depo mal kabulde fiyat görmez ve gönderdiği fiyat yok
  sayılır (`test_receipt_prices_hidden_from_depo_and_ignored_on_write`).
- Demo verisi: `seed_costing_demo` (seed_demo sonunda) standart maliyetler, altı kg başı oran ve tüm
  maliyetlenebilir lotların maliyeti (`apps/costing/tests/test_seed_demo.py`).
- Frontend: `npm test` 181 test (maliyet ve menü testleri dahil), `lint`, `format:check`, `typecheck`,
  `build` temiz. Ekranlar: Maliyet menüsü (yalnızca yönetim): lot maliyetleri, raporlar (Excel), kg başı
  oranlar, standart maliyetler; lot maliyet dökümü ve "Yeniden hesapla"; mal kabulde "Fiyat ve masraflar"
  paneli (satın alma ve yönetim); lot kartında "Maliyet" düğmesi.

| Faz 4 kabul kriteri | Durum | Kanıt |
|---|---|---|
| Bulk ve mamul lot maliyeti kalem kalem doğru (elle hesaplanmış örnek) | ✓ | `test_hand_calculated_purchase_bulk_and_finished_lot_cost` |
| Maliyet tutarları yetkisiz role API'de dönmüyor | ✓ | `test_cost_amounts_are_forbidden_to_other_roles`, `test_receipt_prices_hidden_from_depo_and_ignored_on_write` |
| Stok değişmezleri yeni testlerde geçiyor (maliyet) | ✓ | costing testleri `invariants` fixture'ı ile biter |

### Adım 4.2 doğrulaması (satın alma)

- Yeni uygulama `apps/purchasing`: talep `ST-`, sipariş `SA-` (onay limiti D-13), siparişten mal kabul,
  öneri (basit MRP), tedarikçi performansı, sipariş PDF'i ve e-posta. Ekranlar `/satin-alma`: siparişler,
  beklenen teslimatlar, talepler, öneriler, tedarikçi performansı, ayarlar (rollere göre).
- Backend: `pytest` 907 test yeşil (34'ü satın alma; maliyet PR'ıyla birleştirildikten sonra), `ruff check`, `ruff format --check`, `mypy` temiz,
  `makemigrations --check` değişiklik yok. Frontend: `npm test` 191 test (10'u satın alma), lint, biçim,
  tip denetimi ve build temiz.
- Testlerde: limit altı/üstü onay ve limitsiz durumda yonetim onayı, onaya gönderme ve geri gönderme
  görevleri, onayda depoya beklenen teslimat bildirimi, PDF ekli e-posta ve e-posta hatasında geri alma,
  talep → sipariş → iptalde talebin yeniden açılması, %10 fazla teslim toleransı, siparişsiz mal kabulün
  etkilenmemesi, kalanı kapatma, teslimatı olan siparişin iptal edilememesi, tedarikçi performansı,
  `lot.rejected` bildiriminin satın almaya tedarikçi adıyla gitmesi, depo rolünün fiyat görmemesi,
  yetkisiz rollerin 403 alması.

### Faz 4 kabul kriterleri (Adım 4.2'ye düşenler)

| Kriter | Durum | Kanıt |
|---|---|---|
| Minimum stok ve açık emir ihtiyacından satın alma talebi önerisi | ✓ | `test_suggestions_from_min_stock_and_open_production_orders` (öneri ve 07:00'de otomatik talep), API `test_supplier_performance_and_suggestions_api` |
| Siparişe bağlı mal kabul bekleyen miktarı doğru düşürüyor | ✓ | `test_receipt_from_order_decreases_pending_quantity` (kısmi ve tam teslim, durum PARTIALLY_RECEIVED → RECEIVED, fiyat ve kur siparişten) |
| Stok değişmezleri tüm yeni testlerde geçiyor | ✓ | stoka dokunan satın alma testleri `invariants` fixture'ı ile biter |

### Adım 4.3 doğrulaması (raporlama ve panolar)

- Yeni uygulama `apps/reporting`: 5 pano, 7 rapor, Excel/PDF çıktısı, arka plan rapor işi
  (`ReportJob`, Celery) ve bildirim; ekran "Panolar ve raporlar" (Panolar, Raporlar,
  İndirmeler), menüde her role açık, içerik rolle daralır.
- Testler (`apps/reporting/tests`, 39 test): servislerle kurulan gerçek akış (mal kabul → red
  ve kabul numuneleri → tolerans dışı tartımlı şarj → fireli dolum → sevkiyat) üzerinden rapor
  değerleri (verim %95, sapma 1, fire %2,5, red oranı %20, zamanında sevk); her pano ve rapor
  için izinli ve yasak rol (403), anonim 401; tutar sütunlarının depo ve planlamaya ekranda ve
  Excel'de dönmemesi; arka plan işi, bildirim, yalnızca isteyenin indirmesi, saklama süresi;
  durum makinesi geçişleri. Frontend: 9 Vitest testi.
- **Performans**: demo verisi + 10.000'den fazla stok hareketi + 3.000 görevle yönetim panosu
  0,32 sn, 15 sorgu; diğer panolar 0,03 sn (`test_performance.py`, sınır 2 sn ve 30 sorgu).

### Faz 4 kabul kriterleri (Adım 4.3'e düşenler)

- [x] Yönetim panosu 2 sn altında açılıyor (demo verisiyle) — 0,32 sn.
- [x] Maliyet tutarları yetkisiz role API'de dönmüyor — rapor ve pano tarafı da test edildi.
- [x] Stok değişmezleri tüm yeni testlerde geçiyor.

### Adım 4.4 ve 4.5 doğrulaması (bakım, İSG ve çevre)

- Yeni uygulamalar `apps/maintenance` (bakım planı, `BK-` iş emri, duruş, temizlik kaydı, kalibrasyon,
  temizliksiz geçiş kuralları, yedek parça sarfı) ve `apps/hse` (tehlike bilgisi ve H/P ifadeleri, GBF arşivi
  ve eksik GBF raporu, depolama limitleri, `AT-` atık kaydı, `OL-` olay/kaza kaydı). Üretim ve dolum bakımı
  `masterdata.check_equipment` kancasıyla, İSG stok hareketlerini `inventory.register_movement_hook` ile
  kullanır (DECISIONS.md).
- Backend: `pytest` 994 test yeşil (bakımda 51, İSG'de 36 yeni test), `ruff check`, `ruff format --check`,
  `mypy` temiz, `makemigrations --check` değişiklik yok. Frontend: `npm test` 219 test (bakım 14, İSG 13),
  `lint`, `format:check`, `typecheck`, `build` temiz.
- Ekranlar: Bakım menüsü `/bakim` (iş emirleri, planlar, duruşlar, kalibrasyon, temizliksiz geçişler, ayarlar)
  ve iş emri sayfası; ana sayfada "Arıza bildir"; tartım ekranında terazi seçimi ve kalibrasyon uyarısı;
  şarj başlatmada tank temizlik kontrolü ve "Temizlik kaydı gir". İSG menüsü `/isg` (olaylar, tehlike
  bilgileri, H/P ifadeleri, GBF arşivi ve eksik GBF raporu Excel'i, depolama limitleri, atık, özet, ayarlar),
  olay sayfası, malzeme listesinde "Tehlike bilgisi"; tehlikeli lotlarda uyarı simgesi.
- Demo verisi: `seed_maintenance_demo` (iki terazi, biri kalibrasyonu 3 gün içinde dolan; tank ve hat
  planları; bir temizliksiz geçiş) ve `seed_hse_demo` (LAS, NaOH, alkol, koruyucu tehlike bilgisi; GBF'ler,
  biri eskimiş biri eksik; hammadde deposu limitleri; atık teslimi; ramak kala bildirimi), `seed_demo` sonunda.

| Faz 4 kabul kriteri | Durum | Kanıt |
|---|---|---|
| Kalibrasyonu geçmiş terazi kuralı çalışıyor | ✓ | `test_overdue_calibration_blocks_weighing`, `test_due_soon_calibration_warns_but_allows`, `test_scale_required_when_scales_exist`, `test_failed_calibration_puts_scale_down` |
| Temizliği yapılmamış tank kuralı çalışıyor | ✓ | `test_product_change_requires_cleaning`, `test_same_product_needs_no_cleaning`, `test_changeover_rule_allows_switch_without_cleaning`, API `test_cleaning_check_and_record` |
| Stok değişmezleri tüm yeni testlerde geçiyor (bakım, İSG) | ✓ | yedek parça sarfı ve depolama limiti testleri `invariants` fixture'ı ile biter |

## Faz 5 — Entegrasyonlar ve canlıya geçiş

Faz dosyası: `docs/plan/FAZ-5-entegrasyon-canli.md`. Kararlar D-16 … D-20 (DECISIONS.md).

| Adım | Durum | Not |
|---|---|---|
| 5.4 Canlı ortam | Kod tamam (2026-10-16), sunucuya kurulum bekliyor | Üretim compose, nginx HTTPS + güvenlik başlıkları, üretim ayarları, `docs/KURULUM.md`, `docs/CANLI-KONTROL-LISTESI.md` |
| 5.5 Yedek, izleme, güvenlik | Kod tamam (2026-10-16), sunucuya kurulum bekliyor | Gece yedeği + ayrı konum kopyası + haftalık otomatik geri yükleme testi; `ops` izleme ve uyarılar; kilit, hareketsizlik süresi, 2FA, şifre politikası; CI gizli bilgi ve bağımlılık taraması; `docs/KVKK.md` |
| 5.6 Geçiş ve eğitim | Araçlar tamam (2026-10-16, PR #18), sayım günü bekliyor | Excel içe aktarmalar, Canlıya geçiş ekranı, stok karşılaştırması, Sorun bildir, kılavuzlar; `docs/GECIS-PLANI.md` |

### Adım 5.4 ve 5.5 doğrulaması (canlı ortam ve güvenlik)

- Sandbox'ta üretim kurulumu (`scripts/prod-compose.sh up -d --build --wait`) tüm servisler sağlıklı;
  `scripts/prod_smoke_test.sh https://localhost` geçti: HTTP→HTTPS 301, TLS 1.0/1.1 reddi, her yanıtta HSTS,
  CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy; bilinmeyen API adresi JSON 404 (DEBUG
  kapalı); statik dosyalar nginx'ten; bilinmeyen Host 444; HTTPS üzerinden giriş, Secure/HttpOnly çerezler,
  WebSocket 101; `check --deploy` uyarısız; yedek alındı (103 tablo), geri yükleme testi geçici veritabanında
  sayıları tuttu, `/api/v1/ops/health/` tümü `ok`. Aynı test CI'da `prod` işinde çalışır.
- Hata durumları elle denendi: ayrı konum işaret dosyası yok → yedek `failed`; bozuk `db.dump` → sha256 hatası;
  manifestte değiştirilmiş sayı → `mismatches` dolu, test başarısız; veritabanı kapalı → Türkçe hata mesajı.
  Ayrı konum klasörü ve rclone hedefi kopyalanıp doğrulandı; ayrı konumdan geri yükleme testi geçti.
  `scripts/restore.sh latest --yes` ile tam geri yükleme provası yapıldı.
- Giriş güvenliği: `apps/core/tests/test_security.py` (26 test: kilit ve süresi, var olmayan kullanıcı adı,
  admin bildirimi ve kilit açma, RFC 6238 test vektörü, 2FA kurulum/giriş/tekrar kullanılamayan kod/kurtarma
  kodu, zorunlu rolde kurulum öncesi engel, yönetim paneli 2FA, şifre politikası ve değiştirme, hareketsizlik
  süresi, arka plan isteğinin oturumu uzatmaması, saha tableti çerezi ve sahte çerezin reddi).
- İzleme ve KVKK: `apps/ops/tests/test_ops.py` (21 test: durum dosyası içe aktarımı, yedek/test/disk/yük/kuyruk
  kontrolleri, uyarının bir kez ve saatte bir tekrarı, düzelme bildirimi, dış izleme ucu, IP saklama süresi).
- Frontend: iki adımlı giriş, Güvenlik sayfası (2FA kurulum, kurtarma kodları, şifre değiştirme), Sistem
  (durum, kullanıcılar, bu cihaz), hareketsizlik başlığı ve süresi, arayüz hata kaydı; 259 test geçiyor.
  Güvenlik sayfasının üretim kurulumundaki görüntüsü: `/mnt/project-files/faz5-canli-guvenlik/guvenlik-sayfasi.png`.
- Backend 1081+ test, ruff, mypy temiz; gitleaks (tüm geçmiş), pip-audit ve npm audit (yüksek/kritik) temiz.

### Faz 5 kabul kriterleri (Adım 5.4 ve 5.5'e düşenler)

| Kabul kriteri | Durum | Kanıt |
|---|---|---|
| Canlı ortam HTTPS, güvenlik başlıkları ve `DEBUG=False` ile çalışıyor; güvenlik kontrol listesi tamam | Sandbox'ta ✓; gerçek sunucuda kontrol listesi kurulumda işaretlenecek | `scripts/prod_smoke_test.sh`, CI `prod` işi, `docs/CANLI-KONTROL-LISTESI.md` |
| Yedekten geri yükleme testi başarılı ve otomatik | ✓ (her pazar 04:00 + CI) | `backup/restore-test.sh`, duman testindeki geri yükleme adımı, `ops` izleme kontrolü |

### Adım 5.6 doğrulaması (geçiş ve eğitim)

- İçe aktarmalar: ana verilere depo, lokasyon, ekipman, birim dönüşümü; reçeteler (taslak sürüm).
  Canlı başlangıç tarihi açılış stokunu kapatır. Yeni uygulama `apps/golive`: hazırlık listesi, paralel
  çalışma stok karşılaştırması (`SK-`), "Sorun bildir" (`SB-`, admin görevi). Ekranlar: Canlıya geçiş
  (`/gecis`), Yardım (`/yardim`, rol kılavuzları ve sayım günü planı), üst çubukta Sorun bildir.
  Hazırlanacaklar listesi `docs/GECIS-PLANI.md`.
- Testler: `apps/golive/tests` (servis ve API: düzeyler, birim dönüşümü, gün sonu stoğu, hatalı satır,
  Excel çıktısı, hazırlık listesi, sorun bildirimi görevi ve görünürlüğü, her uç noktada yasak rol),
  `apps/recipes/tests/test_importers.py`, `apps/masterdata/tests/test_importers.py` (yeni türler),
  `test_opening_closes_on_go_live_date`. Frontend: `golive.test.tsx`, `RecipeImport.test.tsx`, menü testi.
- Sonuç: backend `pytest` 1067 test yeşil, `ruff check`, `ruff format --check`, `mypy` temiz,
  `makemigrations --check` değişiklik yok. Frontend `npm test` 238 test, lint, biçim, tip denetimi ve
  derleme temiz.
- Kılavuzlar: 11 kılavuz (genel, 9 rol, sayım günü) ve demo verisinden alınmış 45 ekran görüntüsü
  (`frontend/public/kilavuz/`). Görüntüler `scripts/kilavuz-ekran-goruntuleri.mjs` ile yeniden üretilir
  (servisler ve demo verisi ayaktayken; eksik örnek kayıtları API üzerinden açar, hiçbir şey silmez).
- Prova (demo verisi, ayrı veritabanı, gerçek HTTP API üzerinden): hazırlık listesi → depo, lokasyon,
  ekipman içe aktarma (önizle + aktar) → reçete içe aktarma (tekrar yükleme taslak var diye reddedildi) →
  açılış stoku → sayım listesiyle lot + lokasyon düzeyinde karşılaştırma → depo canlı tarihini giremedi
  (403), yönetim girdi → açılış yüklemesi `opening_closed` ile kapandı → haftalık malzeme düzeyinde
  karşılaştırma ve Excel çıktısı → üretim rolü karşılaştırmaya giremedi (403) → dolum "Sorun bildir"
  gönderdi, admin'e görev açıldı, başka kullanıcı bildirimi ve görüntüyü göremedi (404), admin açtı.

| Faz 5 kabul kriteri (Adım 5.6'ya düşen) | Durum | Kanıt |
|---|---|---|
| Açılış stoku yüklendi, paralel çalışma dönemi karşılaştırması tutarlı | Araçlar hazır; gerçek veriyle sayım gününde | Araç: açılış içe aktarma + `create_stock_comparison` testleri ve prova. Gerçek sayım ve 2–4 haftalık karşılaştırma fabrika verisiyle yapılacak. |

### Önceki fazlardan kalan kusurlar (kılavuz ekran görüntülerinde bulunanlar)

Geçiş ve eğitim adımında demo verisinden ekran görüntüsü alınırken bulunan 8 kusur:

| Kusur | Sonuç | Kanıt |
|---|---|---|
| İleri izlemede dökmeden mamule geçen miktar ADET yazıyor (KG olmalı) | Düzeltildi: soy ağacı düğümü `quantity_unit` (girdi lotun birimi) taşır, ekranlar onu gösterir | `test_lot_trace_quantity_unit_is_input_lot_unit`, `traceability.test.tsx` |
| Sevkiyat toplama önerisinde aynı lot iki kez (rezerve + rezervesiz) | Düzeltildi: lot ve lokasyon başına tek satır, `reserved_quantity` etikette | `test_suggestions_list_partly_reserved_lot_once`, `shipments.test.tsx` |
| Zorunlu test eksikken "Serbest bırak" seçilebiliyor | Düzeltildi: sunucu bu durumda hiçbir kararı kabul etmediği için karar penceresi kilitli, eksik testler yazılı | `quality.test.tsx` |
| Durum etiketleri kesiliyor ("DOLU…", "ŞART…", "ONAY BEKLİ…") | Düzeltildi: tema düzeyinde etiket tam genişlikte kalır | `theme.test.tsx` |
| Tam tartılan satırın çubuğu %83–85'te | Düzeltildi: plan miktarı tam çubuk; fazlası renkle | `production.test.tsx` (`gaugeValue`) |
| Satın alma onay görevinde tutar binlik ayırıcısız | Düzeltildi: `core.formatting.format_money` (görev, limit mesajı, denetim notu, PDF) | `apps/core/tests/test_formatting.py`, `test_submit_for_approval_opens_management_task_and_return_to_draft` |
| Onay bekleyen siparişte "Bekleyen 0 KG" | Düzeltildi: onaydan önce bekleyen sütunu boş (—) | `purchasing.test.tsx` |
| Açılış stoku şablonundaki örnek satır demo kodlarıyla eşleşmiyor | Kusur değil: şablon örneği gerçek fabrika verisi içindir; önizleme bilinmeyen kodu doğru biçimde gösteriyor | — |

## 2026-10-16 — Kullanıcılara açılış: bulutta eğitim ortamı

- `TRAINING_MODE` (eğitim ortamı): demo komutları canlı ayarlarla çalışır, arayüzde turuncu şerit,
  zayıf demo şifresiyle açılmaz. `scripts/egitim-kur.sh` boş Ubuntu 24.04 sunucuya tek komutla kurar
  (Docker, ufw, Let's Encrypt + yenileme, demo veri, sağlık kontrolü). Kılavuz `docs/EGITIM-ORTAMI.md`.
- Kanıt: `apps/core/tests/test_site_info.py` (uç nokta, zayıf/örnek şifre reddi), `test_commands.py`
  (eğitimde demo kullanıcı açılır, canlıda `seed_demo` reddedilir), `TrainingBanner.test.tsx`.
  Prova: `config.settings.prod` + `TRAINING_MODE=true` ile boş veritabanında `migrate`,
  `create_demo_users`, `seed_demo` (iki kez), `check --deploy` uyarısız; `TRAINING_MODE=false` ile
  `seed_demo` reddedildi.
- Kalan: sunucuyu CUMHUR açar, betik çalışınca link `https://<ip>.sslip.io`.

## 2026-10-21 — Bulut sunucusuna gerçek kullanım kurulumu (D-21, Turhost)

- `scripts/bulut-kur.sh` (varsayılan `KIP=canli`): Ubuntu denetimi, Docker, ufw, otomatik güvenlik
  güncellemeleri, Let's Encrypt + yenileme, prod compose, ilk yönetici (`create_first_admin`), sağlık ve
  ortam kipi denetimi. Eğitim kipi aynı betikte; `scripts/egitim-kur.sh` ona yönlendirir. Kipler arası
  geçiş reddedilir. Kılavuz: KURULUM.md §14.
- Kanıt: `test_create_first_admin_once` (tek sefer, admin rolü, denetim kaydı, tekrar çalıştırmada şifre
  değişmez), `test_create_first_admin_rejects_weak_password`; `bash -n` ve yerel prova (aşağıda PR'da).
- Kalan (CUMHUR): sunucuda betiği çalıştırmak, dış yedek yeri, yazıcılar için VPN, KVKK güncellemesi,
  sayım günü açılış stoku.

## 2026-10-23 — Kullanıcı yönetimi uygulamada

- **Sistem > Kullanıcılar**: yeni kullanıcı (sistem geçici şifre üretir, bir kez gösterir), bilgi ve rol
  düzenleme, şifre sıfırlama, pasife alma / etkinleştirme. Geçici şifreli kullanıcı kendi şifresini
  belirlemeden başka işlem yapamaz (`403 password_change_required`); rol gerektiriyorsa ardından 2FA
  kurulur. Kurallar: DECISIONS.md "Kullanıcı yönetimi uygulamada". Göç `core.0004_user_must_change_password`
  yalnızca alan ekler.
- Kanıt: `apps/core/tests/test_user_admin.py` (oluşturma ve geçici şifre, şifre politikası, kullanıcı adı
  kuralı ve tekilliği, yalnızca admin, `PUT`/silme yok, güncelleme, son yönetici, pasife alma ve oturum,
  şifre sıfırlama ve kilit, ilk giriş kapısı, şifreden sonra 2FA, yönetim paneli); `system.test.tsx` (yeni
  kullanıcı ve geçici şifre penceresi, istemci doğrulaması, düzenleme, şifre sıfırlama, pasife alma /
  etkinleştirme, kendi satırında işlem menüsü yok); `security.test.tsx` (ilk girişte şifre, ardından 2FA,
  `403 password_change_required` yönlendirmesi). Tüm backend testleri, mypy, ruff ve eksik göç kontrolü
  temiz. Yerel prova: demo admin ile hesap açıldı, geçici şifreyle girildi, API `403
  password_change_required` döndü, yeni şifreyle Görevlerim açıldı, denetim kayıtlarında şifre yok.
- Kılavuz: `admin.md` kullanıcı açma bölümü yeni ekrana göre, `genel.md` ilk giriş, `admin-kullanicilar.jpg`
  yeni ekranla (betikteki çekim de `/sistem/kullanicilar`); KURULUM §6 yönlendirmesi düzeltildi.

## 2026-10-24 — Yönetim panosu (yönetimin açılış ekranı)

- Sunucu (`apps/reporting/dashboards.py`): yönetim panosuna onay bekleyenler (`pending_approvals`:
  şartlı kabul onayı sayısı ve en eski bekleme; limit üstü satın alma siparişi sayısı ve TL toplamı,
  tutar yalnızca yönetim ve admin'e), son 14 günün günlük üretimi (`production_daily`) ve sevkiyat
  özeti (bugün sevk edilen, istenen tarihi geçmiş sipariş) eklendi. Sevkiyat panosu aynı sorguları
  kullanır.
- Ekran: pano taslağa göre yeniden yapıldı (onaylar, dikkat gerektirenler, bugün, 14 gün sütun
  grafiği — tek renk SVG, üzerine gelince günün değeri, tablo eşi —, stok değeri türlere göre, fire ve
  duruş, birimlerin iş yükü, açık emirler, kritik stok ve SKT). `/` yönlendirme oldu: yönetim `/pano`'ya,
  diğerleri `/gorevlerim`'e. Bağlantılar yalnızca hedef sayfayı açabilen role gösterilir.
- Kanıt: `test_dashboards_follow_the_chain` (14 gün, bugünün çıktısı, sevkiyat özeti),
  `test_management_dashboard_shows_pending_approvals` (TL toplamı, bekleme saati, tutarın gizlenmesi),
  `test_stock_value_only_for_management` (API'de tutar), `test_dashboards_open_fast_on_demo_data`;
  `reporting.test.tsx` (pano bölümleri, planlamada onay bağlantısı ve tutar yok, "Yolunda" durumu,
  QC ve SKT uyarısı, grafiğin tablo eşi ve seri seçimi, stok değeri türleri, açılış yönlendirmeleri,
  `/pano` yetkisi), `menu.test.ts`. Tarayıcıda yerel demo verisiyle 1024 px ve 375 px genişlikte
  denendi (yatay kaydırma yok, ipucu çubuğu örtmüyor).
- Kılavuz: `yonetim.md` "Yönetim panosu" bölümü, `genel.md` açılış notu; `yonetim-pano.jpg` yerel demo
  verisinden yenilendi (betik görüntüyü artık `/pano`'dan alır).

## 2026-10-24 — Arayüz: DentMesher tasarım dili

- Tema (`theme.ts`, `styles/global.css`): Inter + Manrope (`@fontsource-variable/inter`,
  `@fontsource/manrope`), DentMesher mavisi ve kayrak gri, 16 px köşeli kutular, hap rozetler; gece
  paleti (kahve) ve zemin ışıması; durum yazısı renkleri (`--status-*`) iki temada okunur.
- Kabuk (`layout/AppLayout.tsx`): role göre renkli üst çubuk (`layout/roleBar.ts`), INNCOS söz-işareti
  ve panel adı, arama kutusu (`HeaderSearch`), gündüz/gece düğmesi (`ThemeToggle`; telefonda kullanıcı
  menüsünde), koyu lacivert sol menü (240 px). Arama sayfası `pages/SearchPage.tsx` (`/ara`). Giriş
  ekranı (`pages/LoginPage.tsx`) DentMesher girişi gibi.
- Gece temasında bütün modüller gezildi; sabit renkli durum yazıları (pano, okutma) ve bir görsel
  çerçevesi tema değişkenine alındı; tarayıcı denetimleri gecede koyu çizilir (`color-scheme`).
- Kanıt: `layout/shell.test.tsx` (rol rengi ve panel adı, tema düğmesi ve saklanması, arama kutusu,
  arama sayfasında rol süzmesi ve kayıt bağlantıları, kısa aramada istek yok, giriş ekranı); bütün ön
  yüz testleri, lint, biçim, tip denetimi ve derleme. Tarayıcıda gündüz ve gece, 1024 px ve 375 px.
- Kılavuz: `genel.md` (üst çubuk, arama, gündüz/gece); kılavuz görselleri yeni görünümle yeniden
  çekildi (`scripts/kilavuz-ekran-goruntuleri.mjs`).

## 2026-10-24 — Açık yönlendirme denetimi

- `frontend/src/auth/safePath.ts` (`safeAppPath`): giriş sonrası dönüş adresi (`LoginPage`) ve sorun
  bildirimi sayfasındaki adres bağlantısı (`ProblemPage`) yalnızca uygulama içi yola gider. Backend:
  `ProblemReportCreateSerializer.validate_page_url` başka siteye giden adresi reddeder.
- Kanıt: `auth/safePath.test.tsx` (ters bölü, çift ters bölü, sekme, satır sonu, `//`, `https:`,
  `javascript:` reddedilir; uygulama içi yol sorgu ve çapasıyla korunur; girişten sonra kötü adreste ana
  sayfaya dönülür), `test_problem_report_page_url_must_be_app_path`,
  `test_problem_report_accepts_app_path_with_query`. Tarayıcıda dört varyant denendi; yüklü react-router
  (6.30.6) hiçbirinde site dışına çıkmadı.
- Kapandı (2026-11-04): react-router-dom 7.x'e geçildi; bkz. "2026-11-04 — react-router 7'ye geçiş
  ve adres denetimi".

## 2026-10-25 — Giriş ekranı: PET ERP tasarımı

- `pages/LoginPage.tsx` yeniden yazıldı. Stil `pages/login/login.module.css`, fotoğraf geçişi ve
  palet `pages/login/slideshow.ts` (PET'teki `giris_slayt.js`'in TypeScript'i); fotoğraflar
  `public/giris/` (6 webp). Eski `LoginPage.module.css` ve `components/brand/BrandMark.tsx` kaldırıldı.
- Kanıt: `layout/shell.test.tsx` (başlık, 6 arka plan fotoğrafı ekran okuyucudan gizli, şifre
  göster/gizle, Beni hatırla yalnızca kullanıcı adını saklar ve işaret kalkınca siler),
  `pages/login/slideshow.test.ts` (resim analizi; açık, koyu ve vurgulu fotoğrafta yazı ve düğme
  karşıtlığı; geçiş türü). Mevcut giriş, 2FA ve oturum testleri değişmeden geçti; bütün ön yüz testleri,
  lint, biçim, tip denetimi ve derleme.
- Tarayıcıda 1366, 1024 ve 375 px: 6 fotoğrafın her birinde kart okunur (3. fotoğrafta koyu kart);
  duraklatınca geçiş durdu, sürdürünce devam etti; oturum kapandı notu, boş gönderimde alan hataları,
  yanlış şifrede hata kutusu. Kılavuz betiği yeni formdan giriş yaptı.
- Kılavuz: `genel.md` giriş bölümü (göz simgesi, Caps Lock, Beni hatırla, fotoğraf geçişi, oturum
  kapanması); `genel-giris.jpg` yeniden çekildi. `scripts/kilavuz-ekran-goruntuleri.mjs` alanları tam
  adla bulur (göz düğmesinin adı da "Şifre" ile başlıyor) ve giriş görselinde hep ilk fotoğrafı çeker.

## 2026-10-25 — Uygulama logosu

- `components/brand/InncosLogo.tsx`: logo resminden izlenmiş SVG (işaret ve INNCOS yazısı). Giriş
  ekranının sol üstü ve üst çubuk bunu kullanır. Simgeler: `public/favicon.svg`,
  `public/apple-touch-icon.png` (180 px), `public/icon-192.png`; bağlantıları `index.html`'de. Giriş
  ekranı paletinde logo rengi (`--lp-brand`) açık zeminde lacivert, koyuda beyaz; geçişteki okunurluk
  denetimine logo/zemin oranı eklendi. `@fontsource/manrope` kaldırıldı.
- Kanıt: `layout/shell.test.tsx` (üst çubukta ve giriş ekranında logo), `pages/login/slideshow.test.ts`
  (logo rengi ve zeminle karşıtlığı); bütün ön yüz testleri, lint, biçim, tip denetimi ve derleme.
  Tarayıcıda giriş ekranı 1366 ve 375 px (açık ve koyu fotoğraf); üst çubuk 1366, 1024, 768, 500 ve
  375 px, gündüz ve gece; 375 px ve üstünde çubuk taşmıyor.
- Kılavuz: `genel.md` üst çubuk paragrafı; kılavuz görselleri yeni logoyla yeniden çekildi.
- Bilinen: 320 px genişlikte üst çubuk 25 px taşıyor. Logodan önce de taşıyordu; işaret eski yazıdan
  dar olduğu için taşma azaldı.

## 2026-10-25 — Personel kartları

- Backend `apps/personnel`: `Employee` (ana veri; koşullu benzersiz sicil no, durum ile çıkış tarihi CHECK
  kısıtları), servisler (kart açma, güncelleme, işten ayrılış, yeniden başlama; denetim günlüğü), seçiciler
  (birimler, kart geçmişi, bağlanabilir kullanıcılar), API `/api/v1/personnel/` (`employees` +
  `terminate`, `reinstate`, `history`; `departments`; `linkable-users`), `seed_personnel_demo`
  (`seed_demo`'ya bağlı). `workflow` genel geçmiş ve yorum uç noktaları personel kartını reddeder.
- Ön yüz: menüde "Personel" (yönetim, admin); liste (arama, birim ve durum süzgeci, sayfalama), kart
  (bilgiler, düzenleme, işten ayrılış ve yeniden başlama, Türkçe alan adlı geçmiş), yeni kart penceresi.
- Kanıt: `apps/personnel/tests` (servis kuralları, denetim günlüğü, diğer rollere 403, genel geçmiş ve
  yorumun reddi, demo verisi), `modules/personnel/personnel.test.tsx`; bütün backend ve ön yüz testleri,
  ruff, mypy, lint, biçim, tip denetimi ve derleme. Tarayıcıda yönetimle kart açma (çakışan sicil no
  uyarısı, birim yazımı), düzenleme, ayrılış ve yeniden başlama; depo rolünde menü yok, sayfa "Yetkiniz
  yok", API 403; 375 px'te taşma yok.
- Kılavuz: `yonetim.md` "Personel" bölümü, `admin.md` personel kartı maddesi; yeni görsel
  `yonetim-personel.jpg`, yönetim ve admin görselleri yeni menüyle yeniden çekildi. KVKK envanteri ve
  CLAUDE.md modül tablosu güncellendi.

## 2026-10-25 — Kayda bağlı yorum, geçmiş ve eklerde erişim denetimi

- `core/records.py`: kayıt türü defteri (`register_record_type`, `can_view`, `visible_record`,
  `hidden_fields_for`). Modüllerin `apps.py`'sinde 19 tür kendi okuma kuralıyla kaydedildi. workflow
  geçmiş, yorum (liste, okuma, ekleme, düzenleme) ve @bahsetme; core ekler (liste, okuma, indirme,
  kaldırma, yükleme) bu kurala bağlandı. Ön yüzde @bahsetme önerisi kayda göre süzülüyor.
- Kanıt: `core/tests/test_records.py` ve `workflow/tests/test_record_access.py`:
  - olay: bildiren ve yönetim görür, diğer rol göremez; ekler ve yorum eki de aynı kurala uyar;
  - @bahsetme önerisi ve bildirimi, sorun bildirimi görünürlüğü;
  - lot maliyeti ve sipariş tutarı gizleme, satış siparişi rolleri;
  - kayıtlı olmayan türlerin reddi, panel ve ek türlerinin hepsinin kurallı olduğu.
  
  Bütün backend ve ön yüz testleri, ruff, mypy, lint, biçim, tip denetimi ve derleme de geçti.
- Tarayıcıda: depo lot geçmişinde maliyet satırını görmüyor, yönetim görüyor. Sevkiyat, İSG olayının
  geçmişine, yorumlarına ve eklerine erişemiyor; olayı bildiren erişiyor.

## 2026-10-25 — Firma ticari bilgileri

- `masterdata.CompanyProfile` (tek kayıt; göç `0005_company_profile`), servisler
  `get_company_profile` (ilk değer `COMPANY_*`) ve `update_company_profile` (yönetim, admin; VKN/TCKN
  kontrol hanesi, MERSİS 16 hane, denetim günlüğü), API `/api/v1/masterdata/company/`. İrsaliye
  (`sales.selectors.waybill_data`, `waybill.py`), satın alma siparişi PDF'i ve tedarikçi e-postası bu
  kayıttan okur.
- Ön yüz: Ana veriler > Firma bilgileri (`CompanyProfilePanel`); yönetim ve admin düzenler, planlama
  okur.
- Kanıt: `masterdata/tests/test_company.py` (ilk değerler, VKN ve TCKN kontrol haneleri, boşlukların
  atılması, zorunlu unvan, MERSİS, yetki, API), irsaliye satıcı bloğu (`sales/tests/test_shipments.py`),
  sipariş PDF'i ve e-posta imzası (`purchasing/tests/test_services.py`), ön yüz `MasterDataPage.test.tsx`.
  Bütün backend ve ön yüz testleri, ruff, mypy, lint, biçim, tip denetimi ve derleme.
- Tarayıcıda: yönetim kaydetti (hatalı vergi no kontrol hanesiyle reddedildi, boşluklu yazım
  düzeltildi); planlamada alanlar kapalı, Kaydet düğmesi yok.
- Kılavuz: `yonetim.md` "Firma bilgileri", görsel `yonetim-firma-bilgileri.jpg`. `KURULUM.md`,
  `.env*.example` ve `KVKK.md` güncellendi.

## 2026-10-29 — Personel özlük bilgileri ve belgeleri

- Backend: `Employee`'ye TC kimlik no (koşullu benzersiz, kontrol haneli, denetim günlüğünde maskeli),
  doğum tarihi ve yeri, en son mezuniyet (öğrenim durumu, okul, bölüm, yıl). Yeni `EmployeeDocument`
  (kimlik fotokopisi, bordro, sözleşme, diploma; türe göre tarih alanları CHECK kısıtıyla). Göç
  `personnel.0002_ozluk_bilgileri_ve_belgeler`. Servisler `add_document`, `remove_document`,
  `record_document_access`; API `/api/v1/personnel/documents/` (liste `?employee=`, yükleme,
  `download`, `remove`). `seed_personnel_demo` bir örnek karta özlük bilgisi ve beş örnek belge ekler.
- Ön yüz: kart düzenleme penceresi bölümlere ayrıldı (Görev, Kimlik bilgileri, İletişim, Mezuniyet).
  Kartta yeni bölümler ve **Belgeler**: türe göre gruplu liste, sona eren sözleşme işareti, belge ekleme
  ve nedeniyle kaldırma.
- Kanıt: `personnel/tests/test_documents.py` (tür kuralları, dosya türü ve boyutu, kaldırma, sıralama,
  yetki, indirme başlıkları ve geçmiş kaydı, genel ek uç noktasının reddi); `test_services.py` ve
  `test_api.py` (TC kimlik no kontrolü, tekrarı ve maskelenmesi, tarih aralıkları); `test_seed_demo.py`;
  ön yüz `personnel.test.tsx`. Bütün backend ve ön yüz testleri, ruff, mypy, lint, biçim, tip denetimi ve
  derleme.
- Tarayıcıda yönetimle: hatalı TC kimlik no reddedildi (hata kaydet düğmesinin yanında), boşluklu yazım
  düzeltildi, geçmişte maskeli; bordro dönemsiz yüklenmedi, dönemle yüklendi; belge açılışı ve nedeniyle
  kaldırma kartın geçmişine yazıldı, kaldırılan belge 404; 375 px'te taşma yok.
- Kılavuz: `yonetim.md` "Personel" bölümü ve "Özlük belgeleri", görsel `yonetim-personel-belgeler.jpg`.
  KVKK envanterine üç satır ve teknik tedbir maddesi eklendi.

## 2026-10-29 — Bildirim bağlantısı (WebSocket) kopmuyor

- Bulgu: canlıda ve yerelde `/ws/notifications/` bağlantısı her ~8 sn'de kopup yeniden bağlanıyordu
  (`Timeout reading from redis`). channels_redis kanalı Redis'te 5 sn bekleyerek dinler (BZPOPMIN);
  redis-py 8 bağlantı okuma süresini varsayılan 5 sn yaptığı için her bekleme zaman aşımıyla bitiyordu.
  Tarayıcı her yeniden bağlanışta görev ve bildirim sorgularını baştan çekiyordu; bağlantı kopukken
  gelen anlık bildirimin uyarısı görünmüyordu.
- Düzeltme: `CHANNEL_LAYERS` Redis adresine okuma süresi 15 sn (`socket_timeout`). Önbellek, Celery ve
  sağlık kontrolü uzun bekleyen komut kullanmadığı için değişmedi.
- Kanıt: `workflow/tests/test_channel_layer.py` üretim ayarını gerçek Redis'le dener (boş kanalda 7 sn
  bekleme hatasız; okuma süresi bekleme süresinden uzun); eski ayarla canlıdaki hatanın aynısını verdi.
  Bütün backend testleri, ruff ve mypy. Yerelde tarayıcıda 7 dakikadan uzun tek bağlantı, zaman aşımı yok;
  gönderilen bildirim anında geldi.

## 2026-10-29 — Personel puantajı

- Backend (`apps/personnel`, göç `0003_puantaj`): `AttendanceMonth` (belge `PU-`, durum makinesi
  `attendance_month` Açık ⇄ Onaylandı), `AttendanceEntry` (kişi + gün tekil; durum, fazla mesai, not;
  CHECK kısıtları), `PublicHoliday` (ana veri), `AttendanceSettings` (hafta tatili günleri).
  Seçici `attendance_grid` açık ayda değiştirilmemiş günleri takvimden hesaplar; servisler gün ve
  aralık girişi, onay (günleri yazar ve kilitler), gerekçeyle yeniden açma, tatiller (sabit tatiller
  dahil) ve ayarlar. API `/api/v1/personnel/attendance/` (ay tablosu, `days`, `ranges`, `approve`,
  `reopen`, `export` Excel, `holidays`, `settings`). Olaylar `attendance_month.created/approved/open`.
  `seed_personnel_demo` sabit tatilleri ve geçen ayın örnek puantajını ekler.
- Ön yüz: Personel'e sekmeler (Personel kartları, Puantaj, Tatil takvimi). Puantaj: ay seçici, birim
  süzgeci, renkli kodlu tablo (kişi sütunu sabit, yatay kaydırma), gün ve aralık pencereleri, Excel,
  onay ve yeniden açma. Tatil takvimi: yıl seçici, sabit tatiller, tatil ekleme/düzenleme/kaldırma,
  varsayılan hafta tatili günleri.
- Kanıt: `personnel/tests/test_attendance.py` (takvimden varsayılanlar ve işe giriş/çıkış sınırı,
  ayar, tatiller, gün kuralları, fazla mesai ve toplamlar, aralık kuralları, onay ve kilit, olaylar,
  yeniden açma, durum makinesi geçişleri, yetki, API ve Excel), `test_seed_demo.py`,
  `modules/personnel/attendance.test.tsx`; bütün backend ve ön yüz testleri, ruff, mypy, şema, lint,
  biçim, tip denetimi ve derleme.
- Tarayıcıda yönetimle: demo ayında yıllık izin pazarı atladı, rapor pazarı kapsadı; hücreden fazla
  mesai ve not girildi; ay onaylandı (bütün günler yazıldı, hücreler kilitlendi) ve gerekçeyle yeniden
  açıldı; Excel indi; bitmemiş ayda onay kapalı; 375 px'te iki sayfada da taşma yok.
- Kılavuz: `yonetim.md` "Puantaj" ve "Tatil takvimi", `admin.md`; görseller `yonetim-puantaj.jpg`,
  `yonetim-tatil-takvimi.jpg`. KVKK envanteri, DECISIONS ve CLAUDE.md modül tablosu güncellendi.

## 2026-10-29 — Personel maliyeti

- Backend (`apps/costing`, göç `0002_personel_maliyeti`): `EmployeeWage` (brüt aylık ücret,
  geçerlilik tarihli; kaldırma gerekçeli, CHECK ve kişi + tarih tekil kısıtı), `DepartmentCostCenter`
  (birim → maliyet aşaması; Türkçe katlanmış birim adı tekil), `PersonnelCostSettings` (işveren payı,
  varsayılan %17,75; ilk değişiklikte denetimle açılan tek kayıt). Seçici `personnel_cost_report`
  puantaj tablosundan 30 gün usulüyle kişi maliyeti (yalnızca işe giriş ve çıkış arasındaki günler;
  tek bölmeli tutar), aşama toplamları, ayda üretilen kg ve gerçekleşen işçilik (TL/kg) hesaplar;
  `wage_summary` (ayrılanlar isteğe bağlı), `cost_centers`. Servisler ücret ekleme/kaldırma (tarih ve
  tutar sınırı), birim eşleştirmesi, işveren payı ve onaylı aydan işçilik oranı. API
  `/api/v1/costing/personnel-costs/<yıl>/<ay>/` (rapor, `xlsx/`, `labor-rate/`), `wages/`
  (`summary?include_former=`, `remove`), `cost-centers/`, `personnel-cost-settings/`.
  `seed_costing_demo` örnek ücretleri ve birim eşleştirmesini ekler (`seed_demo`'da personel
  demosundan sonra).
- Ön yüz: Maliyet'e iki sekme. Personel maliyeti: ay seçici, puantaj durumu, hesap kuralları, özet
  kartları, aşama tablosu (gerçekleşen ve geçerli işçilik, "Oran olarak ekle" ve neden yapılamadığı),
  kişi tablosu, Excel; oran penceresi eksik ücret ve kg'a çevrilemeyen malzeme için uyarır. Personel
  ücretleri: güncel ücretler ("Ayrılanları da göster"), ücret ekleme (binlik ayraçlı tutar ve
  önizleme; ilk ücret işe giriş tarihinden), geçmiş ve gerekçeyle kaldırma, birim eşleştirmesi,
  işveren payı.
- İnceleme: iki çok ajanlı tur (dört eksen, her bulgu ayrı ajanla çürütülmeye çalışıldı). İlk tur 36
  doğrulanmış bulgu verdi (tekrarlar ayıklanınca ~20 konu); hepsi düzeltildi. Başlıcaları: ayrılan
  personelin ücreti girilemiyordu; çıkıştan sonra kayıtlı kalan puantaj günleri ücretli sayılıyordu;
  ayın tamamı ücretsizken Şubat'ta 2 gün ücret kalıyordu; tam yarım kuruşta 1 kuruş sapma; ayar
  isteğinde 500 hatası ve okumada kayıt açılması; ay değişince oran penceresinin eski rakamları
  göstermesi. İkinci tur düzeltmelerin 40'ını doğruladı, 11 küçük yeni bulgu verdi (geçmiş ücretlerde
  kişi başına sorgu, eşzamanlı aynı ücrette 500, pencerenin kendiliğinden açılması, dokunmatikte
  görünmeyen neden, belgede oranın lotlara uygulanma zamanı); hepsi düzeltildi.
- Kanıt: `costing/tests/test_personnel_cost.py` (tam ve kısmi ay, 28/30/31 günlük aylar, ayın tamamı
  ücretsiz, 31 günde 30 gün ücretsiz, yarım kuruş, iş dışı kayıtlı günler, onaylı ayda kayıtlı günler,
  ücretsiz gün kesintisi, gün türüne göre fazla mesai, işveren payı ayarı, ay içinde zam, eksik ve
  kaldırılan ücret, ayrılanlar, aşama toplamları ve Türkçe birim eşleştirmesi, İstanbul ay sınırı ve
  tamamlanmamış şarj, oran önerisi ve notu, onay kuralı, sınırlar, denetim kayıtları, sorgu sayısı,
  bütün diğer roller 403, admin ve anonim, API ve Excel içeriği), `test_seed_demo.py`,
  `modules/costing/personnelCost.test.tsx`.
- Kılavuz: `yonetim.md` "Personel maliyeti"; görseller `yonetim-personel-maliyeti.jpg` (yeni),
  `yonetim-maliyet.jpg` (yeni sekmelerle). KVKK envanteri, DECISIONS (puantaj kararına not) ve
  CLAUDE.md modül tablosu güncellendi.
- Ayrı iş: puantajda çıkış tarihinden sonra kayıtlı kalan günler personel modülünde düzeltilmeli
  (maliyet bunları saymaz). 2026-10-30'da yapıldı (aşağıda).

## 2026-10-30 — Puantajda çıkıştan sonraki günler

- Sorun: ayrılış, çıkış tarihinden sonra kayıtlı puantaj günlerine dokunmuyordu (önceden girilmiş izin,
  ayrılıştan önce onaylanmış ayın günleri). Bu günler tabloda, toplamlarda ve Excel'de kalıyor,
  düzenlenemiyordu; maliyet onları saymıyordu.
- Backend (`apps/personnel`, göç yok): `terminate_employee(..., remove_attendance=False)` çıkıştan
  sonraki günleri kilitler; onaylı aydaysa `approved_attendance_after_exit` (`ApprovedAttendanceAfterExit`;
  mesaj aylar ve günler, API yanıtında `months`), açık aydaysa onay olmadan `attendance_after_exit`
  (günlerin özeti), onayla aynı işlemde kaldırır. Her gün silinmeden önce bütün alanlarıyla ayın
  denetim kaydına, tarihli özet ayrılışın notuna yazılır. Seçiciler `summarize_days` (durum, fazla
  mesai, not işareti), `day_span`, `format_hours`. Gün ve aralık girişi ile ay onayı önce kartları
  kilitler (kilit sırası kart → ay → gün); onayda kilitten sonra tabloya giren kart varsa
  `attendance_cards_changed`. API: `terminate/` isteğine `remove_attendance`.
- Ön yüz: çıkış penceresi tarih alanında "Son çalışma günü (o gün dahil)", çıkıştan sonraki günleri
  turuncu uyarıda listeler ve düğmeyi "Kaydet ve günleri kaldır" yapar (tarih değişince ya da onaylı
  kayıt iş kuralıyla reddedilince onay düşer; istek sürerken tarih ve not kilitli); onaylı ayda
  kırmızı uyarı ve sunucunun bildirdiği ilk onaylı aya "Puantajı aç" bağlantısı (`getErrorList`). Ay
  onayı ve yeniden başlatma onayı metinleri güncellendi; `monthParam` ortak yardımcıya taşındı.
- İnceleme: çok ajanlı tur (dört eksen, her bulgu ayrı ajanla çürütülmeye çalışıldı): 17 bulgudan 13'ü
  doğrulandı (hepsi düşük önemde), 4'ü çürütüldü; doğrulananların hepsi düzeltildi. Başlıcaları: ay
  onayında kilitlenmeyen kart için gün yazılabiliyordu; "Puantajı aç" onaylı olmayan aya
  gidebiliyordu; onaylı kayıt reddedilince eski liste ve onay kalıyordu; istek sürerken tarih
  değişince düğme açılıyordu; özette fazla mesai ve not yoktu; çıkışı ileri alırken onaylı ayın boş
  kalan günleri ve silme gerekçesi belgelerde yanlış/eksikti; bazı testler zayıftı (maliyet testindeki
  giriş tarihi, kendisiyle karşılaştırılan kimlik, tek aralıklı özet, tarih değişince yeniden gönderim).
  İkinci tur düzeltmeleri inceledi: 5 bulgudan 3'ü doğrulandı (düşük), hepsi düzeltildi (OpenAPI'de
  `terminate/` 400 yanıtı ve `months`, özet testinde yalnız fazla mesai farkı, sonradan giren kartın
  yeniden onayda kilitlenip günlerinin yazılması).
- Kanıt: `personnel/tests/test_termination.py` (açık ayda onayla kaldırma ve çıkış günü sınırı, onaysız
  ret ve değişmeyen durum, ayın ve kartın denetim kayıtları ve günün kimliği, tablo ve toplamlar, ileri
  tarihli çıkış, tarih düzeltme ve yeniden başlatma, çıkışı ileri alınca onaylı ayın yeniden onayla
  dolması, onaylı ayda ret → yeniden aç → kaydet → yeniden onay, çok aylı mesaj ve `months`, gün özeti
  aralıkları, bayat kart nesnesi, kilit sırası, onayda sonradan giren kart, bütün diğer roller ve admin,
  API), `test_api.py` (yeniden başlatmada 403), `costing/tests/test_personnel_cost.py` (onaylı aya
  düşen ayrılış akışı; eski kayıtların maliyete girmemesi), `modules/personnel/personnel.test.tsx`
  (onay akışı, tarih değişince onaysız yeniden gönderim, reddedilen onaylı kayıt, istek sürerken
  kilitli alanlar, sunucunun bildirdiği aya bağlantı).
- Mevcut veri: canlıda ve yerelde çıkıştan sonra kayıtlı gün yoktu (salt okunur sayım); temizlik
  gerekmedi.
- Kılavuz `yonetim.md` (Personel ve Puantaj), DECISIONS ("Puantajda çıkıştan sonraki günler" ve
  önceki kararlara notlar), KVKK güncellendi.

## 2026-11-01 — Personel bordrosu, 1. adım: ücretler Personel'de

- Plan (onaylı; DECISIONS "Personel bordrosu (ön bordro)"): 1) ücretlerin Personel'e taşınması;
  2) hesap motoru, bordro parametreleri, işveren maliyeti tablosu (PDF, Excel) ve Maliyet'in aynı
  hesaba geçmesi; 3) brütten nete bordro, devir, ek ödeme, kesinti ve BES, bordro listesi;
  4) onay, kilitler, ücret hesap pusulaları, belgeler ve demo verisi.
- Backend: `EmployeeWage` personel modülüne taşındı (yalnızca model durumu: costing/0003 ve
  personnel/0004; tablo ve kısıt adları korundu, içerik türü personele aktarıldı, geri alınabilir).
  Servisler `personnel.services.add_wage` / `remove_wage`; seçiciler `wages_by_employee`, `wage_on`,
  `wage_summary` (maliyet aşaması olmadan). API `/api/v1/personnel/wages/` (liste, kayıt, ekleme,
  `remove`, `summary?include_former=`); maliyetteki `wages/` uçları kaldırıldı. Personel maliyeti
  ücretleri personelden okur, hesap değişmedi. Örnek ücretler `seed_personnel_demo`'ya taşındı.
- Ön yüz: Personel > Ücretler sekmesi (`/personel/ucretler`; eski `/maliyet/ucretler` adresi
  "Ayrılanları da göster" süzgeciyle yönlenir). Birim eşleştirmesi ve işveren payı Maliyet > Personel
  maliyeti'nin altında (`PersonnelCostSettings.tsx`). Ücret değişince personel maliyeti raporu da
  yenilenir.
- İnceleme: dört eksenli çok ajanlı tur, her bulgu ayrı ajanla çürütülmeye çalışıldı: 8 bulgudan 2'si
  doğrulandı (düşük), 6'sı çürütüldü. Düzeltilenler: eski sekmenin kalktığını denetleyen test sayfa
  yüklenmeden çalışıyordu (artık sekme listesi yüklendikten sonra denetlenir); kılavuz metinleri
  (admin.md, yönetim "Personel") ve ekran görüntüsü betiğinin notu. Kılavuz ekran görüntüleri arayüz
  4. adımda tamamlanınca bir kez yenilenecek. Ayrıca geçiş testi başarısız olsa da şemayı son geçişe
  döndürür; geçiş notları netleştirildi.
- Kanıt: `personnel/tests/test_wages.py` (kurallar, gün başına geçerli ücret, ayrılanlar, sorgu
  sayısı, eşzamanlı ekleme, yetki, API), `test_wage_migration.py` (kayıtlar, kimlikler, denetim
  geçmişi, geri alma, hedefte boş içerik türü), `test_seed_demo.py`;
  `costing/tests/test_personnel_cost.py` (kaldırılan ücret hesapta yok, eski uç yok); ön yüz
  `modules/personnel/wages.test.tsx` (yönlendirme dahil), `modules/costing/personnelCost.test.tsx`.
  Backend 1343 test, ruff, mypy, göç kontrolü, OpenAPI; ön yüz 369 test, ESLint, Prettier, tsc,
  derleme.
- CLAUDE.md modül tablosu ve bağımlılık notu (planla onaylandı), DECISIONS, KVKK ve kılavuz
  güncellendi.

## 2026-11-02 — Personel bordrosu, 2. adım: hesap motoru, parametreler, işveren maliyeti

- Backend (`apps/personnel`, göç 0005):
  - Hesap motoru `payroll.py` (yalnızca standart kitaplık): 30 gün usulü ücret (her gün o gün geçerli
    ücretle), SGK günü, SGK matrahının günlük alt ve üst sınırı, işçi payları ve işverenin üstlendiği
    alt sınır farkı (5510 m.82), kümülatif gelir vergisi (tarife farkı), asgari ücret gelir ve damga
    vergisi istisnası, BES (SGK matrahının %3'ü), fazla mesai ve resmî tatil ("günlük ücret", yarım
    gün tatil). 2026 yasal değerleri ve kaynakları motorda.
  - Modeller: `PayrollParameterSet` (yıl içinde ay başından geçerli, gerekçeyle kaldırılır),
    `ExternalPayrollFigure`, puantajda `holiday_half_worked`, kartta `payroll_external` ve
    `bes_enrolled`.
  - Seçiciler `payroll_parameters` (kayıtlı set → o yılın yasal değerleri → en yakın yılın değerleri,
    uyarıyla) ve `payroll_month` (satır uyarıları: ücret eksik, asgari ücretin altında, mali müşavir
    rakamı yok, ay içinde çıkış, SGK günü yok).
  - Çıktılar: `pdf.py` işveren maliyeti tablosu (A4 yatay, birim ara toplamları, Sayfa x/y, TASLAK
    damgası); Excel "İşveren maliyeti" ve "Parametreler" (TASLAK). Dosyalar `no-store`, her açılış
    denetim günlüğüne.
  - API `/api/v1/personnel/payroll/<yıl>/<ay>/` (ve `employer-cost.pdf`, `xlsx/`, `external/`) ile
    `payroll/parameters/` (liste, kayıt, düzeltme, `remove`, `defaults`).
- Maliyet: Personel maliyeti aynı hesaptan beslenir (SGK alt sınırı, 2026 oranları, teşvik); tek işveren
  payı ayarı ve ucu kalktı, model durur. Excel'de "Bordrosu mali müşavirde" ve "Mali müşavir rakamı
  girilmedi"; Excel önbelleğe alınmaz, açılışı kayda geçer.
- Ön yüz: Personel > Bordro sekmesi (ay seçici, durum rozetleri, uyarılar, işveren maliyeti tablosu, PDF
  ve Excel, Parametreler penceresi, mali müşavir rakamları penceresi); puantajda yarım gün tatil kutusu
  ve Ç½; kartta Bordro bölümü; Maliyet > Personel maliyeti'nde parametre rozeti, Bordro bağlantısı ve
  ayrı eksik uyarıları.
- İnceleme: dört eksenli çok ajanlı tur (bordro hukuku, arka uç, ön yüz, belgeler ve kurallar), her
  bulgu ayrı ajanla çürütülmeye çalışıldı. Kullanım sınırında yarıda kalan tur kaldığı yerden
  tamamlandı: 30 bulgudan 20'si doğrulandı (5'i orta, gerisi düşük önemde), 10'u çürütüldü; hepsi
  düzeltildi. Başlıcaları:
  - PDF'te mali müşavirdeki kişinin brütü notun altında kalıyordu; Excel'de TASLAK yoktu.
  - Asgari ücret uyarısı ay içi giriş ve çıkışta verilmiyordu; tatil kaldırılınca tabloda Ç½ kalıyordu.
  - Mali müşavir rakamı 0 girilemiyordu.
  - Yasal değeri olmayan yılın parametre penceresi uyarısız eski yılla doluyordu; form noktalı oranı
    binlik sayıyor, sunucu hatalarını alanın altında göstermiyordu; pencere istek sürerken kapanabiliyordu.
  - Maliyet uyarısı mali müşavir rakamı eksiğini Ücretler'e yönlendiriyordu; maliyet Excel'i önbelleğe
    alınabiliyordu; kılavuzda Bordro bölümü yoktu; motorun bazı kuralları test edilmiyordu.
  İkinci tur düzeltmeleri inceledi: 9 bulgudan 7'si doğrulandı (1 orta), hepsi düzeltildi. Bunlar zam
  ayında zamdan önceki ücretin uyarısı, maliyet Excel'indeki eksik etiketleri, alan düzeltilince genel
  hata uyarısının yeniden çıkması, mali müşavir penceresinin geç yanıtla kapanması, iki metin ve zayıf
  testlerdi.
- Kanıt: `personnel/tests/test_payroll_engine.py` (ÇSGB asgari ücret maliyeti, 50.000 TL yıllık zincir,
  SGK tavanı, kıst ay ve eksik gün, gün başına sınırlar, alt sınır farkı, Eylül devri, istisna dilimleri,
  BES matrahı, resmî tatil, yuvarlama, modül sınırları), `test_payroll.py` (parametre kuralları ve
  eşzamanlılık, yıl ve geçerlilik, puantajdan hesap, yarım gün işareti ve tatil değişikliği, uyarılar,
  mali müşavir rakamları, yetki, PDF hücreleri ve TASLAK damgası, Excel, sorgu sayısı, API),
  `costing/tests/test_personnel_cost.py`; ön yüz `modules/personnel/payroll.test.tsx`,
  `attendance.test.tsx`, `personnel.test.tsx`, `modules/costing/personnelCost.test.tsx`.
  Backend 1427 test, ruff, mypy, göç kontrolü, OpenAPI; ön yüz 384 test, ESLint, Prettier,
  tsc, derleme. Bu Windows kopyasında git `core.autocrlf=true` olduğundan dosyalar CRLF açılıyor;
  yerelde Prettier `--end-of-line auto` ile denetlendi (CI LF ile denetler).
- Tasarım eleştirisi (3. adım için, kod yazılmadan önce, üç eksen): 47 bulgu; iş kuralı soruları
  kullanıcıya soruldu, cevaplar DECISIONS "3. adım kararları"nda. Teknik bulgular 3. adımda uygulanacak
  (devrin kaldırılabilmesi ve zincirin gerçek başlangıcına göre "devir eksik", mali müşavirde geçen ayın
  zinciri kesmesi, aralık yükleyicili zincir ve sorgu sınırı, toplu giriş ve geçen aydan kopyalama,
  bordro listesinde maskeli TC, istisna sütunları ve icmal sayfası, karşılaştırma sayfası).
- DECISIONS ("2. adım", "İnceleme sonrası", "3. adım kararları"), KVKK (ön bordro satırı, teknik tedbir)
  ve kılavuz (yönetim "Bordro", kartta Bordro adımı, puantajda Ç½; admin) güncellendi.

## 2026-11-02 — Personel bordrosu, 3. adım: brütten nete bordro, devir, ek ödeme ve kesinti

- Backend (`apps/personnel`, göç 0006):
  - Modeller: `PayrollOpeningBalance` (devir; Şubat–Aralık, gerekçeyle kaldırılır, etkin devir kişi ve
    ay başına tek), `PayrollItem` (ek ödeme ve kesinti; tür kategoriden gelir, gerekçeyle kaldırılır),
    `ExternalPayrollFigure` gerekçeyle kaldırılır, parametrelerde `meal_exemption_daily`.
  - Motor (sürüm 2026.2): nakit yemek SGK istisnası (fiilen çalışılan gün × günlük sınır),
    `worked_days`, `sgk_gross`.
  - Seçiciler: `payroll_month` Ekim 2026'dan brütten nete hesaplar. Kümülatif zincir devirden ve ERP
    aylarından kurulur, mali müşavirde geçen ay zinciri koparır. Ay aralığı tek seferde yüklenir
    (`attendance_grids`, `parameter_settings`); sorgu sayısı kişi sayısıyla artmaz. Satırda kalemler,
    devir, giriş ayı, devir önerisi ve zincirin halkaları; yeni uyarılar devir eksik, zincir eksik,
    kesinti netten fazla, tavanı aşan prim; o ay işte olmayan kişilere girilmiş kalemler ayrı.
    Maliyet brütten nete hesabı çağırmaz (`net=False`).
  - Servisler: devir (tek ve toplu, eşitlemede onay, kaldırma), kalem (tek, toplu, düzeltme,
    kaldırma), mali müşavir rakamının kaldırılması; işe giriş tarihi ve ayrılışta bordro kayıtları
    denetlenir. Toplu kayıt hepsi ya da hiçbiridir (`PayrollBatchError`, satır hatalarıyla).
    Değişmeyen kayıt kartın geçmişine not düşürmez.
  - Çıktılar: bordro listesi PDF'i (maskeli TC, istisna sütunları, uyarı harfleri, birim ara
    toplamları, mali müşavirdekiler ayrı blokta, icmal sayfası, TASLAK); Excel'e "Bordro",
    "Karşılaştırma" ve "Eksik gün" sayfaları; Parametreler sayfasında nakit yemek sınırı.
  - API: `payroll/items/` (liste, ekleme, düzeltme, `remove`, `batch`; silme yok),
    `payroll/openings/` (liste, kayıt, `remove`, `batch`), `payroll/external/<id>/remove/`,
    `payroll/<yıl>/<ay>/register.pdf`.
- Maliyet: Personel maliyeti brütten nete hesabı kullanmaz; ek ödemeler ayrı sütunda ve özette, Excel'de
  de ayrı.
- Ön yüz: Personel > Bordro'da üç görünüm (`?gorunum=` bordro, maliyet, kalemler; ay değişince
  korunur); Ay hazırlığı listesi; brütten nete tablo ("Yalnızca uyarılı kişiler"); döküm çekmecesi
  (Hesap, Ek ödeme ve kesinti, Devir sekmeleri; önceki / sonraki kişi ve ok tuşları); kalem penceresi,
  toplu ekleme, geçen aydan kopyalama; devir penceresi (Excel'den sütun yapıştırma, olası hata
  ipuçları, eşitleme onayı, satır hataları); gerekçeyle kaldırma penceresi; mali müşavir rakamlarının
  kaldırılması; Parametreler'de nakit yemek günlük sınırı. Başlangıçtan önceki ayda yalnızca işveren
  maliyeti görünür.
- Kanıt: `personnel/tests/test_payroll_net.py` (zincir ve devir, eşitleme onayı, toplu kayıt, kalem
  kuralları, kart geçmişinde açıklama yok, değişmeyen kayıtta not yok, nakit yemek, uyarılar, işe
  giriş ve ayrılışla kayıtlar, işte olmayana girilen kalem, sorgu sayısı, yetki, bordro listesi,
  Excel, API), `test_payroll_engine.py` (nakit yemek istisnası), `test_payroll.py`,
  `costing/tests/test_personnel_cost.py` (ek ödeme ayrı); ön yüz `modules/personnel/payrollNet.test.tsx`
  (tablo ve ay hazırlığı, döküm ve gezinme, kalem düzeltme ve kaldırma, görünüm adreste, başlangıç
  öncesi ay, kalem ekleme, toplu eklemede satır hatası, geçen aydan kopyalama, devir yapıştırma,
  değişmeyen devir, eşitleme onayı ve satır hatası, devir kaldırma; inceleme düzeltmelerinin
  testleri: yapıştırmanın kenar durumları, Esc ve ok tuşları, süzgeç ve ay değişimi, gelecek ay,
  kopyalama, eskiyen devir), `payroll.test.tsx`, `modules/costing/personnelCost.test.tsx`. Ortak
  bordro test verisi `src/test/payrollFixtures.ts`. Backend 1479 test, ruff, mypy, göç kontrolü,
  OpenAPI; ön yüz 427 test, ESLint, Prettier, tsc, derleme.
- İnceleme: beş eksenli çok ajanlı tur (bordro hukuku, arka uç, ön yüz, uç durumlar, belgeler ve
  kurallar), her bulgu ayrı ajanla çürütülmeye çalışıldı; kullanım sınırında yarıda kalan doğrulamalar
  kaldığı yerden tamamlandı. Yinelenenler birleştirilince 29 bulgu doğrulandı, 6'sı çürütüldü (onaylı
  karar ya da 3. adımdan önceki tasarım). Başlıcaları:
  - Devir penceresine Excel'den yapıştırmada aradaki boş hücre sonraki herkesi kaydırıyor, tutar ve
    ay sütunları tek tutara birleşiyordu; okunamayan tutar sessizce atlanıyor, pencerede kaldırılan
    devir sonraki kayıtta yeniden oluşuyor, Esc devir penceresini de kapatıyordu. Artık boş hücre
    kişiyi atlar, ikinci sütun istisna ay sayısıdır, sicil no ile eşleştirme var.
  - Geçen aydan kopyalama aynı kalemleri ikinci kez ekleyebiliyordu (avans ve icra iki kez kesilirdi).
  - İşe giriş tarihi ileri alınınca devrin istisna ay sayısı fazla kalıyor (asgari ücret istisnası
    fazla), işe giriş denetimi kartı kilitlemeden yapılıyordu.
  - Bordrosu mali müşavirde olan kişiye girilmiş kalemler hesaptan sessizce düşüp ekranda toplamlara
    katılıyordu; devrin kayıtlı istisna matrahı parametreler değişince eskiyordu.
  - Bordro listesi kişi başına işverene maliyeti göstermiyor, tablo sayfadan taşıyordu.
  - Döküm üstünde pencere açıkken ok tuşları arkadaki kişiyi değiştiriyor; uyarı süzgeci, ay değişimi
    ve gelecek ay pencerelerde karışıklık yaratıyordu.
  - KVKK belgesi, açıklamanın ve kaldırma nedeninin denetim günlüğünde kaldığını söylemiyordu.
  Hepsi düzeltildi ve her biri için test eklendi. İkinci tur düzeltmeleri inceledi: 15 bulgu
  doğrulandı (hiçbir sicil eşleşmeyince sicil no'nun tutar sayılması, süzgecin gönderilecek satırı
  gizlemesi, başta TL ve i / İ, önceki ayın devrinin görünmemesi, eskiyen devrin sonraki aydan
  yeniden kaydedilememesi, gelecek ayda devir pencereleri, kopyalamada önbellekteki listeyle seçim,
  aynı kalemlerin erişilebilir adları), 4'ü çürütüldü. Üçüncü tur yalnızca bu düzeltmelere baktı: 8
  bulgunun hepsi düzeltildi (boş tutar hücresinde ay sayısının tutar sayılması, TC kimlik no ya da
  gün sütunu, aynı sicil no'nun iki satırı, düzenlenen satırın süzgeçle kaybolması, ay hazırlığında
  çelişen "Devirler tamam", geçen ayın önbellekteki listesi, gerçek tarihe bağlı testler). Açık soru:
  kart işareti "Bordrosu mali müşavirde" sonradan açılınca önceki ERP ayları da mali müşavirde
  sayılıyor; 4. adımdan önce kullanıcıya sorulacak.
- DECISIONS ("3. adım", "İnceleme sonrası"), KVKK (ön bordro satırı ve teknik tedbir: kalem açıklaması
  çıktılara ve kart geçmişine yazılmaz, denetim günlüğünde kalır; Eksik gün sayfasında rapor
  tarihleri) ve kılavuz (yönetim "Bordro", "Personel maliyeti") güncellendi.

## 2026-11-03 — Personel bordrosu, 4. adım: bordro onayı, ay kilitleri, ücret pusulası

- Backend (`apps/personnel`, göç 0007):
  - Modeller: `PayrollRun` (BR-, durum makinesi OPEN ↔ APPROVED), `PayrollApproval` (onay ve
    yeniden açma geçmişi, parametre ve firma anlık görüntüsü, ödeme tarihi, toplamlar),
    `PayrollSlip` (kişi başına saklı satır; değiştirilmez, silinmez). `create_document` dönem
    yılıyla numara alır (puantaj da `PU-<ayın yılı>`).
  - Motor: saklanan satır ve parametreler JSON'a yazılıp okunur (`result_to_dict`,
    `result_from_dict`, `parameters_*`); eski sürümle saklanmış satır da okunur.
  - Seçiciler: onaylı ay saklı satırlardan (`_stored_month`), açık ay canlı (`_live_month`); zincir
    onaylı ayın ay sonu kümülatifinden kurulur (yeni halka "approved"); yeniden açılan ayda onaydaki
    işaretler; onay denetimleri (`payroll_gates`) ve hesabın özeti (`payroll_fingerprint`); kişi
    görünümü (`PersonView`, onaylı ayda onaydaki ad, birim ve maskeli TC).
  - Servisler: `approve_payroll_month`, `reopen_payroll_month`, `set_payroll_payment_date`,
    `set_payroll_follow_card`; kilitler (kalem, devir, rakam, ücret, parametre seti, puantajın
    yeniden açılması, işe giriş tarihi; bordro yılı danışma kilidi); erişim izi bordro kaydına ve
    kartın geçmişine; kart "mali müşavirde" işaretlenince onaylanmamış kayıtlar kartın geçmişine.
  - Çıktılar: ücret hesap pusulası PDF'i (A4 dikey, kişi başına sayfa); onaylı ayda TASLAK yok,
    eski onayda GEÇERSİZ; firma ve kişi onaydaki haliyle.
  - API: `payroll/<yıl>/<ay>/approve/`, `reopen/`, `payment-date/`, `follow-card/`,
    `payslips.pdf` (`?employee=`, `?approval=`); çıktılarda `?approval=`; ay yanıtında `payroll`
    (durum, onay ve geçmiş, denetimler, özet, kartı değişen kişiler); puantaj tablosunda `payroll`;
    kart güncellemesinde `payroll_external_records` ve `payroll_external_kept`; kart
    değişikliğinde onayda saklanacak hal (`stored_external`, `stored_bes`,
    `figure_keeps_external`).
  - Demo verisi: yılın parametre seti, zincirin ilk ayına devirler, geçen aya üç kalem.
- Maliyet: onaylı ayın saklı satırları ve birimleri; rapor ve Excel'de bordro durumu; Ekim 2026'dan
  işçilik oranı onaylı bordrodan (`payroll_not_approved`), notunda BR numarası.
- Ön yüz: Personel > Bordro'da durum rozeti, **Bordroyu onayla** penceresi (toplamlar, engelleyenler
  ve "okudum" istenenler kişi adlarıyla, ödeme tarihi sınırı ve geç uyarısı, sunucu reddinde
  denetimler), onaylı ayda yalnızca okunur görünümler (kalem, devir, rakam), **Ücret pusulaları
  (PDF)** ve dökümde tek kişinin pusulası, **Yeniden aç**, **Ödeme tarihini düzelt**, **Onay
  geçmişi** (eski onayın çıktıları), Ay hazırlığında önceki ay ve onaya hazır satırları, yeniden
  açılan ayda kartı değişen kişiler (**Kartı izle**). Puantaj'da bordrosu onaylı ayın **Yeniden aç**'ı
  kapalı; Maliyet > Personel maliyeti'nde bordro rozeti ve oran engeli; kart kaydında onaylanmamış
  kayıt uyarısı; Parametreler'de kilit notu.
- Kanıt: `personnel/tests/test_payroll_approval.py` (onay ve saklı satırlar, kart değişse de saklı
  satır, kilitler, parametre kilidi, ay ve satır denetimleri, okunması istenenler, mali müşavir
  kalemi bilgisi, özet ve ödeme tarihi, sıra ve sondan başa açma, eski onay, onaydaki işaretler ve
  kartı izleme, ödeme tarihi düzeltmesi, zincirin onaylı satırdan kurulması ve devirle eşitleme,
  mali müşavirdeki onaylı satır, sorgu sayısı, kart işareti ve API alanı, ayrılış mesajı, çıktılar ve
  damgalar, pusula, pusula API'si ve erişim izi, API ve yetki), `test_payroll_engine.py` (saklanan
  satır ve parametreler), `test_seed_demo.py`, `costing/tests/test_personnel_cost.py` (onaylı bordro
  gereği, saklı birim); ön yüz `modules/personnel/payrollApproval.test.tsx`, `attendance.test.tsx`,
  `personnel.test.tsx`, `modules/costing/personnelCost.test.tsx`.
- DECISIONS ("4. adım kararları", "4. adım", 2026-10-29 "Personel maliyeti" notları, "Onaylılar
  korunsun"), KVKK (onaylı bordro satırları, pusula, "Çalışan (ücret)" satırı) ve kılavuz (yönetim
  "Personel" ayrılış adımları, "Bordro", "Personel maliyeti", "Puantaj", tatil notu) güncellendi.
- İnceleme: çok ajanlı inceleme (27 bulgu) ve üç doğrulama turu (düzeltmelerin açtığı yan etkiler ve
  yeni bulgular). Bulgular düzeltildi; davranış değiştiren her düzeltmenin testi var (metin ve belge
  düzeltmeleri doğrulama turlarında okunarak denetlendi; DECISIONS "İnceleme sonrası", "İkinci
  inceleme"); aynı yıl içinde ayrılıp yeniden işe başlatılan kişide ilk açık ayda devir
  istenmesi değiştirilmedi, güvenli yön olarak belgelendi (yeniden işe alım kapsam dışı).
  Ayrıca: zincirde "o ay bordroda" kuralı, işe giriş tarihinin sonraki onaylı satırı koruması,
  eşitleme devrinde giriş ayı, kart değişikliğinde saklanacak hal ve mali müşavir rakamı, yeniden
  açılan ayın kart uyarısı, sığmayan pusulanın ortalanması.

## 2026-11-04 — react-router 7'ye geçiş ve adres denetimi

- `react-router-dom` 7.18.5 (React 18 ile çalışır; 8.x React 19 istediği için kapsam dışı). İçe
  aktarmalar değişmedi; `npm audit --omit=dev` uyarısız. Kararlar DECISIONS "2026-11-04 —
  react-router 7'ye geçiş".
- Sayfa geçişleri 6'daki zamanlamada: uygulama ve testler `frontend/src/AppRouterProvider.tsx`
  (`useTransitions={false}`) kullanır.
- Adres denetimi: `safeAppPath` çözülmüş yolu da denetler; backend `validate_page_url` "." ve ".."
  bölümlerini reddeder.
- Kanıt: ön yüz testleri (`auth/safePath.test.tsx`'e beş yeni girdi ve giriş dönüşü; yeni
  `modules/golive/problemPage.test.tsx`), backend `test_problem_report_page_url_must_be_app_path`
  (yeni girdiler) ve `test_problem_report_accepts_dots_that_are_not_segments`. Düzeltmeler geri
  alınınca yeni testler kırılır; `useTransitions={false}` kaldırılınca `App.test.tsx`'teki giriş
  testi kırılır. Yerelde tarayıcıda: giriş ve dönüş adresi, reddedilen dönüş adresi, bağlantı ve geri
  tuşu, kaydedip yeni belgeye geçme (mal kabul), sekme rotaları.
- Tarayıcı paketi yaklaşık 10 KB (gzip) büyüdü.

## 2026-11-04 — Kodlama sistematiği (Paket 1)

Plan `docs/plan/kodlama-sistematigi.md`; kararlar DECISIONS "2026-11-04 — Kodlama sistematiği".

- **Adım 0:** plan ve karar kaydı. D-2'ye lot tarihinin ISO 8601 olduğu ve iade lotu notu eklendi.
- **Adım 1:** kodlama motoru `apps/core/coding/` (kayıt, biçimler, okuma ve yazma servisleri);
  modeller `CodeScheme`, `CodeSchemeRevision`, `CodeSequence`, `CodeHistory` (göç core.0005).
  Ayar uç noktaları `/api/v1/coding/types/` (yalnız admin; liste, oku, değiştir, önizle,
  revizyonlar), öneri `/api/v1/coding/suggest/<tür>/` (türün yazma rolleri). Henüz hiçbir modül
  tür kaydetmediği için davranış değişmedi. Kanıt: `core/tests/test_coding.py` (biçimler, karakter
  kuralı, önek ayırma ve geçmiş önek, sıra hanesi, sayaç penceresi ve düzeltmesi, eşzamanlı kod
  alma, eski kod ve tarihteki kod, API yetkileri).
- **Adım 2:** belge ve lot numaraları kodlama ayarından. 17 belge türü (ST, SA, UE, DO, SS, SV, NM,
  PU, BR, IA, BK, MK, SD, AT, OL, SK, SB) ve 3 lot türü (H, B, D) modüllerin `ready()`'sinde
  kaydedildi; SV (irsaliye no) ekrandan değiştirilemez. Varsayılan belge biçimi değişmedi
  (`UE-2026-00001`); lot numarası ISO 8601 tarihle `H-20261015-001` (Karar D-2 değişti). Önek
  değişince sayaç yeni önekte başlar. Kanıt: `core/tests/test_coding.py` (ayardan belge numarası,
  kaynaktaki her sabit önek kayıtlı), `inventory/tests/test_services.py` (ISO 8601 lot, ayardan
  tarih biçimi ve önek); tam backend testleri yeşil.
- **Adım 3:** ana veri kodları kodlama sistematiğinde. Türler ve varsayılanlar (canlı düzen):
  malzeme MLZ-0000000, kategori KAT-0000, depo DEPO-00000, lokasyon LOKASYON-0000, ekipman türe
  göre (TANK, STOK, DOLUM, TERAZI, EKIPMAN) + 5 hane, tedarikçi TED-000000, müşteri MUS-000000,
  yazıcı YAZICI-000, reçete REC-0000000; test tanımı serbest; birim ve H/P/EUH standart.
  - Biçim etkinse yeni kayıtta kod önerilir (formda gelir) ve biçime uymayan kod reddedilir.
    Excel içe aktarmada kod boş bırakılırsa sistem sıradaki kodu verir (formda kod zorunludur).
    Biçim kapalıyken kod bugünkü gibi serbest.
  - Kod sonradan yalnız admin değiştirir (sunucuda 403); eski kod `CodeHistory`'ye yazılır ve aynı
    türde başka kayda verilmez.
  - Eski kod liste aramasında, seçim kutularında, barkod okutmada ("Eski etiket okutuldu" uyarısı)
    ve Excel içe aktarmada (açılış stoku, stok karşılaştırması, reçete dahil) tanınır.
  - Yönetim panelinde kodlu türlerde kod salt okunur, yeni kayıt uygulamadan açılır.
  - Lokasyon, lot, koli ve palet etiketinde kod ve lot no kesilmez; sığmazsa yazı küçülür
    (LOKASYON-0001 ve kodlama ekranının kabul ettiği uzun lot numaraları kesiliyordu).
  - Kanıt: `masterdata/tests/test_coding.py`, `inventory/tests/test_coding_scan.py`, ön yüz
    `MasterDataPage.test.tsx` (öneri, kod kilidi, eski kodlar), `components.test.tsx` (eski kod
    uyarısı); tam backend (1608) ve ön yüz (464) testleri yeşil.
- **Adım 4:** Sistem > Kodlama sistematiği ekranı (`/sistem/kodlama`, yalnız admin). Bölümler:
  ana veri kodları (standart kodlar salt okunur), belge numaraları (SV değiştirilemez), lot
  numaraları (ISO 8601 tarih seçenekleri), geçmiş. Düzenleme penceresinde önek, sıra hanesi,
  ekipmanda türe göre önekler, yıl ya da tarih, "Biçimi etkinleştir", sıradaki numara düzeltmesi;
  sunucudan canlı önizleme, kural ihlalinde kaydet kapalı, değişiklik notu zorunlu, onay penceresi.
  Yeni uç nokta `/api/v1/coding/revisions/` (bütün türlerin revizyonları). Kanıt:
  `modules/system/coding/coding.test.tsx`, `core/tests/test_coding.py`; ön yüz (470) yeşil.
- **Adım 5:** kod göçü (Sistem > Kodlama sistematiği > Kod göçü). Önizleme salt okunur: biçime
  uyan kod kalır, uymayanlar oluşturulma sırasıyla sıradaki boş kodu alır. Uygulama yalnız admin,
  not zorunlu, onay penceresi; önizlemeden sonra kayıt değiştiyse reddedilir (`recode_stale`).
  Kodu türün modülü değiştirir (`masterdata.services.recode_record`; kaydın öteki alanları yeniden
  doğrulanmaz); her değişiklik denetim günlüğüne ve eski kod geçmişine yazılır, göç
  `CodeMigrationRun` olarak saklanır (göç core.0006). Geri alma: kodu hâlâ göçteki yeni kod olan
  kayıtlar eski koduna döner; bir göç bir kez geri alınır. Kanıt: `core/tests/test_coding.py`,
  `inventory/tests/test_coding_recode.py` (stok değişmezleri, canlıdaki gibi reçete kodları), ön
  yüz `coding.test.tsx` (önizle, uygula, geri al).
- **İnceleme düzeltmeleri** (2026-11-05): bağımsız incelemenin 27 doğrulanmış bulgusu (tekrarlar
  çıkınca 20) düzeltildi, düzeltmeler ayrıca denetlendi. Kararlar DECISIONS "İnceleme sonrası
  netleşen kurallar".
  - Kod motoru: sayaç penceresi önerilen koddan ölçülür; eski kod, kaydetme anında kilit altında
    yeniden denetlenir; sayaç düzeltmesi en çok 15 hane; ekipman dışı türde türe göre önek yok
    sayılır; standart türün önizlemesi hata vermez; önizleme sayaç düzeltmesini gösterir; kodlarda
    yalnız ASCII rakam sıra no sayılır.
  - Yeni komut `backfill_code_history [--dry-run]`: Paket 1'den önce kodu değişmiş kayıtların eski
    kodlarını denetim günlüğünden eski kod geçmişine yükler (canlıya alma adımı, KURULUM §8). Eski
    kod şu an başka kaydın koduysa yazılmaz, özette listelenir; tekrar çalıştırmak bir şey yazmaz.
  - Kilit çakışması (bekleme süresi ya da kilitlenme) sunucu hatası değil: göçte `recode_busy`,
    öteki isteklerde `busy` (400, "birkaç saniye sonra yeniden deneyin"). 403'te servisin Türkçe
    mesajı döner (ör. kod kilidi).
  - Excel içe aktarma: boş kodlu satır önizlemede gösterilen kodu alır, dosyada yazılmış kodlar boş
    satırlara önerilmez; yazarken çıkan hata o satırın hatası olarak raporlanır; aynı kaydın eski
    ve güncel kodlu iki satırı tekrar sayılır; reçetede kod hataları "Reçete kodu" sütununda.
    Şablon örnekleri varsayılan biçimlerde (MLZ-0000001, TED-000001, REC-0000001 …).
  - Ekran: yeni form yeniden açılınca önerilen kod yine gelir; kaydederken önerilen kod başka
    kayda verilmişse sıradaki öneri yazılır ve uyarı çıkar; eski kodlar elle kurulan bütün seçim
    kutularında da aranır. Biçim penceresinde sayaç düzenlenen önekin sayacını gösterir; sıra
    hanesi silinince en küçük değere atlamaz. Kod göçünde son yedeğin zamanı ve durumu gösterilir
    (son 24 saatte başarılı yedek yoksa uyarı); notlar tür ya da göç değişince taşınmaz; Geçmiş
    uygulanan göçleri de listeler.
  - Kanıt: `core/tests/test_coding.py`, `test_backfill_code_history.py`, `test_exceptions.py`,
    `masterdata/tests/test_coding.py`, `test_importers.py`, `recipes/tests/test_coding_lock.py`,
    `quality/tests/test_coding_lock.py`, `inventory/tests/test_labels.py`, `test_importers.py`;
    ön yüz `coding.test.tsx`, `MasterDataPage.test.tsx`, `useOptions.test.ts`, `inventory.test.tsx`,
    `hse.test.tsx`.

## 2026-11-04 — Kodlama sistematiği (Paket 2)

Plan `docs/plan/kodlama-sistematigi.md` §6; kararlar DECISIONS "2026-11-04 — Kodlama sistematiği".

- **Adım 6:** çıktı doküman kodları (Sistem > Kodlama sistematiği > Çıktılar; ISO 9001 md. 7.5).
  - 33 çıktı modüllerin `ready()`'sinde kaydedildi: irsaliye, analiz sertifikası, satın alma
    siparişi, geri çağırma, 7 rapor, 4 personel ve 6 maliyet çıktısı, eksik GBF listesi, stok
    karşılaştırması ve 10 içe aktarma şablonu. Etiketlere bant basılmaz.
  - Admin doküman no, ilk yayın tarihi ve revizyonları girer, bandı açar. Bant PDF'in her
    sayfasının altına ("Doküman no · Yayın tarihi · Rev. no · Rev. tarihi · Sayfa x/y"), Excel'de
    yazdırma alt bilgisine ve dosya özelliklerine basılır; hücreler değişmez.
  - Belge kendi tarihindeki revizyonla ve kodlarla basılır (yeniden basımda da): irsaliye sevk
    günü, analiz sertifikası karar günü, satın alma siparişi sipariş tarihi, bordro ve pusula onay
    günü.
  - Şablon sürümü değişip yeni revizyon girilmezse ekran uyarır; irsaliyede mali müşavir uyarısı.
  - Modeller `OutputDocument`, `OutputDocumentRevision` (göç core.0007); uç noktalar
    `/api/v1/coding/outputs/` (liste, oku, değiştir, revizyon ekle; yalnız admin).
  - Kanıt: `core/tests/test_outputs.py` (kurallar, yürürlükteki revizyon, PDF'te her sayfada bant,
    personel çıktısında bandın yeri, Excel alt bilgisi, API yetkileri), `sales/tests/
    test_shipments.py` (yeniden basılan irsaliyede sevk anındaki kodlar ve revizyon), ön yüz
    `coding.test.tsx` (çıktılar); tam backend ve ön yüz testleri yeşil.

- **Adım 7:** GS1 (plan §6.2).
  - GS1 ayarları tek yerde: Sistem > Kodlama sistematiği > GS1 (yalnız admin, not zorunlu,
    denetim günlüğü). Bölümde firma öneki, SSCC uzantı hanesi, sıradaki SSCC seri no (salt
    okunur) ve sıradaki ürün referansı; SSCC ile GTIN önerisinin açık olup olmadığı ve son
    değişiklik görünür. Ana veriler > Etiket ayarlarında bu alanlar salt okunur.
  - SSCC: önek ya da uzantı hanesi değişince sıradaki seri no, o uzantı ve önekle basılmış en
    büyük seri no + 1 olur. Basılmış bir SSCC ikinci kez verilmez (eski öneke dönülse de). Palet
    koli sayısı en çok 99.999.999'dur ((37) alanı 8 hane).
  - GTIN kuralları:
    - Yalnız ASCII rakam; 8, 12, 13 ya da 14 hane; kontrol hanesi doğru olmalı.
    - Ürün ve koli GTIN'leri 14 haneli normal biçimde birlikte tektir (pasif kayıtlar dahil).
      GTIN yazan işlemler işlem kilidini (730103) satır kilitlerinden önce alır: eşzamanlı
      yazmalar sıraya girer, birbirini kilitlemez.
    - Koli GTIN'i yalnız KOLI dönüşümünde girilir ve malzemenin kendi ürün GTIN'i olamaz.
    - Lotu olan malzemenin dolu ve geçerli GTIN'i ile koli GTIN'i değişmez, silinmez. Boştan ilk
      kez girmek ve geçersiz eski GTIN'i düzeltmek serbesttir. Yönetim panelinde GTIN salt okunur.
  - GTIN önerisi yalnız mamulde, firma öneki ve sıradaki ürün referansı girilince açılır:
    - "GTIN öner" sıradaki boş GTIN-13'ü yazar; kullanılmış ürün ve koli GTIN'leri atlanır.
    - Önerilen GTIN ya da ondan en çok 10 ileri referans kaydedilince sayaç ilerler.
    - Ekran yalnız taze öneriyi sunar. Önerilen GTIN kaydederken başka kayda verilmişse sıradaki
      öneri yazılır ve sarı not çıkar. Malzeme ya da birim değişince önerilen koli GTIN'i silinir;
      geç gelen öneri elle yazılmış GTIN'in üstüne yazılmaz.
  - Koli dönüşümünde "Koli GTIN'i öner" yalnız mamulde: ürün GTIN'inden gösterge hanesi 1-8
    ile ilk boş GTIN-14 (firma öneki gerekmez). Hammadde, ambalaj ve yarı mamulde öneri yoktur
    (GTIN tedarikçinindir); dönüşüm API'si malzemenin türünü (`material_type`) döner.
  - Etiketler:
    - Koli etiketinin (01) ve palet etiketinin (02) alanında lotun koli GTIN'i basılır (palette
      yanında (37) koli sayısı; lotun koli düzeni Adım 7 ekinde). Lotun koli GTIN'i yoksa ürün
      GTIN'i basılır; etiket penceresinde sarı uyarı çıkar.
    - Yalnız okutulabilen GS1 barkodu basılır. GTIN geçersizse ya da lot numarası GS1'e uymuyorsa
      (20 karakterden uzun, GS1 karakter kümesi dışında ya da parantez veya > içeren) koli ve
      palet etiketi firma içi `LOT:` barkodunu taşır. Palet SSCC'si her zaman basılır. Etiket
      penceresi bu durumda bunu söyler.
    - Türkçe harfli ya da > içeren lot ve lokasyon kodu çizgi barkoda (Code128) yazılmaz: Code128
      Türkçe harfi taşımaz, ZPL'de > kip önekidir. Lot, koli ve lokasyon etiketinde "Barkod yok:
      QR kodu okutun.", palet etiketinde "Lot barkodu yok: SSCC barkodunu okutun." yazar.
    - ZPL'de ^, ~ ve ters bölü taşıyan alan verisi onaltılık kaçışla (^FH) gönderilir: içe
      aktarılmış A^B gibi lot numaraları Zebra yazıcıda da yazıda, barkodda ve QR'da aynen basılır.
  - Okutma:
    - AI tablosu GS1 General Specifications'a göre: AI uzunluğu ilk iki haneden, ön tanımlı
      uzunluklu alanlar, FNC1/GS ayırıcı, GS1 karakter kümesi ve en çok uzunluklar.
    - (00), (01), (02) ve (410)-(417) alanlarında kontrol hanesi denetlenir. Tanınmayan AI hata
      verir.
    - Tarihlerde yüzyıl GS1 kayan penceresiyle bulunur. (15), (16), (17) alanlarında gün 00 ayın
      son günü, (11), (12), (13) alanlarında gün yok demektir. 31nn-36nn ölçülerinde ondalık hane
      AI'nın son hanesinden gelir.
    - GS1 verisini parantezli AI, GS1 AIM kimliği (]C1, ]e0, ]d2, ]Q3, ]J1) ya da verinin herhangi
      bir yerindeki GS (başta ve sonda da) belirler. Okutulan her kodun kenarındaki boşluk
      karakterleri atılır. Üretim, dolum ve sevkiyatın lot alanları API'de kırpılmaz; kırpmayı
      lot çözümü yapar, böylece AIM göndermeyen okuyucunun GS'si bu ekranlarda da tanınır.
    - Koli GTIN'i okutulunca koli birimi ve "1 koli = N birim" gelir; pasif koli dönüşümünde
      miktar önerilmez, sarı uyarı çıkar. Barkoddaki SKT (17) lot kaydındakinden farklıysa uyarı
      çıkar. Okutma yanıtında malzemenin temel birimi var.
    - Eski etiketler okunmaya devam eder: (10) okumada en çok 64 basılabilir ASCII karakter
      kabul edilir (açılış stokuyla gelen uzun ya da boşluklu lot numaraları).
  - Ortak lot çözümü (`inventory.selectors.resolve_lot`): üretim, dolum ve sevkiyat lot
    etiketini, GS1 barkodunu (koli, palet SSCC) ve lot numarasını aynı kurallarla çözer.
    - Üretim artık `LOT:` önekini ve küçük harfi de kabul eder.
    - "Lot bulunamadı" mesajı okunan lot numarasını yazar (barkodun AIM önekini ve ayırıcılarını
      değil); lot listeden seçildiyse lotun kayıt numarasını.
    - Sevkiyatta aynı numara sevkiyattaki birden çok üründe varsa okutma kabul edilmez: lot
      listeden seçilir ya da koli barkodu okutulur. Sevkiyatta olmayan ürünün lotu okutulursa
      "bu sevkiyatın ürünlerinden değil" hatası çıkar.
  - Ön yüz: GS1 bölümü (önek değişince onay, not zorunlu, kayıttan sonra etiket ayarları
    yenilenir), Etiket ayarlarında salt okunur GS1 alanları, malzeme formunda "GTIN öner" ve GTIN
    kilidi, koli dönüşümünde koli GTIN'i ve "Koli GTIN'i öner", lot ve dolum etiket pencerelerinde
    etiket notları, okutmada uyarılar ve koli içeriği, sevkiyat toplamada koli okutulunca bir koli
    miktarı (kalan miktarı aşmaz).
  - Lot listesi ve ayrıntısında `gs1_label`: lotun koli ve palet etiketi GS1 içerik barkodu
    taşıyor mu (etiket kuralının aynısı). Etiket pencereleri ipucunu buna göre seçer.
  - İnceleme: üç alan (veri ve etiket, okutma, ön yüz) bağımsız denetçilerle üç turda incelendi;
    her düzeltme, düzeltme olmadan kırılan bir testle korunur.
  - Açık iş: Zebra deneme baskısı (KURULUM §3, `scripts/zebra-deneme.zpl`). Türkçe harfli QR'ın
    ve ^ ~ içeren Code128'in fabrikadaki yazıcı ve okuyucuyla okunduğu henüz sınanmadı.
  - Kanıt: `masterdata/tests/test_gs1.py` (ayarlar, GTIN kuralları, eşzamanlılık ve kilit sırası,
    öneriler, sayaç), `inventory/tests/test_gs1_labels.py` (koli ve palet etiketi, SSCC, eski
    veri, yedek barkodlar), `core/tests/test_labels.py` (GTIN, GS1 karakter kümesi, ZPL kaçışı),
    `inventory/tests/test_gs1_scan.py` (AI tablosu, kontrol hanesi, tarihler, AIM ve GS, koli
    GTIN'i, eski etiketler), üretim, dolum ve sevkiyat API testleri (ortak lot çözümü); ön yüz
    `coding.test.tsx` (GS1), `MasterDataPage.test.tsx` (GTIN alanları), `components.test.tsx`
    (okutma), `inventory.test.tsx`, `filling.test.tsx`, `shipments.test.tsx`; tam backend ve ön
    yüz testleri yeşil.
- **Adım 8:** standart kod alanları (plan §6.3).
  - Birim: UN/ECE Rec 20 ortak kodu ve sembol (birim formunda ve listesinde; birimi yalnız admin
    yazar). Kod 2-3 büyük harf ya da rakamdır. Göç standart birimlere kodu yazar: KG KGM/kg,
    G GRM/g, LT LTR/L, ML MLT/mL, ADET C62, KOLI XCT, PALET XPX.
  - Cari: ülke kodu (ISO 3166-1 alpha-2, varsayılan TR). Tedarikçi ve müşteri formunda Türkçe
    adlı ülke listesi, listede "Ülke" sütunu; Excel şablonunda "Ülke kodu" sütunu (boşsa TR).
  - GBF dili ISO 639-1 listesinden seçilir (Türkçe adlarla); sunucu kodu denetler, boşsa tr.
    Eski kayıtlarda serbest metin olan dil göçte koda çevrilir (Türkçe/TÜRKÇE → tr,
    İNGİLİZ/eng → en …, Türkçe İ/I kuralıyla); yalnız geçerli ISO 639-1 koduna karşılık gelen
    değer yazılır, tanınmayan değer olduğu gibi kalır ve kayıt düzenlenirken listeden seçilir.
    Göç hiçbir değerde hata vermez.
  - Tehlike ifadeleri: H kodunda ek harflerin büyük/küçük harfi korunur (H360Fd ile H360FD ayrı
    ifadelerdir); P ve EUH büyük harfe çevrilir. Kod alanı kendi kuralıyla düzeltilir
    (`CodeField(upper=False)`); formda not var.
  - Kod listeleri `core/standards.py`'de (249 ülke, 183 dil); ön yüz `/api/v1/standards/`
    uç noktasından alır.
  - Göçler: masterdata 0007, hse 0003.
  - Kanıt: `core/tests/test_standards.py`, `masterdata/tests/test_standard_codes.py`,
    `hse/tests/test_standard_codes.py`, `hse/tests/test_services.py`; ön yüz
    `standardCodes.test.tsx`, `useStandardOptions.test.ts`, `hse.test.tsx`; tam backend ve ön yüz
    testleri yeşil.
- **Adım 7 eki:** koli düzeni değişimi ve GTIN kilidinin kapsamı (kararlar DECISIONS "Paket 2,
  GS1: sahibin kararları").
  - Koli GTIN'i tanımlı ve lotu olan mamulde koli içi miktar (KOLI dönüşümünün temel birim
    karşılığı) yalnız aynı güncellemede yeni koli GTIN'iyle değişir (`case_gtin_required`); koli
    GTIN'i olmayan mamulde doğrudan değişir, önceden açılmış lotlar kendi koli düzenini tutar.
    Eski koli GTIN'i eski miktarıyla arşivlenir (`masterdata.RetiredGtin`, göç masterdata 0008;
    değiştiren ve zaman denetim günlüğünde), hiçbir ürüne ya da koliye bir daha verilmez; GTIN
    önerileri onu atlar.
  - Okutma: eski koli GTIN'i malzemeyi bulur, koli içi miktar arşivdeki miktardır, sarı uyarı çıkar
    ("Eski koli GTIN'i okutuldu …"). Üretim, dolum ve sevkiyatta lot çözümü aynıdır.
  - Lotun koli düzeni lot açılırken lota yazılır (`Lot.case_factor`, `Lot.case_gtin`;
    `inventory.services.create_lot`, mamulün KOLI dönüşümü işlem sonuna kadar kilitli; göç
    inventory 0008 var olan lotları doldurur; Paket 2 incelemesinde). Koli ve palet etiketi bu
    koli GTIN'iyle (yoksa ürün GTIN'iyle) basılır, irsaliyede koli sayısı bu miktarla
    hesaplanır; koli düzeni nasıl değişirse değişsin eski lotlar ve sevk edilmiş irsaliyenin
    yeniden basımı aynı kalır.
  - GTIN kilidi yalnız mamulde: hammadde, ambalaj ve yarı mamulde tedarikçi GTIN'i lot olsa da
    düzeltilir (denetim günlüğüne yazılır). Lotu olan malzemenin türü mamulden ya da mamule
    değişmez (`material_type_locked`; ekran, Excel aktarımı ve yönetim paneli).
  - Ön yüz: koli GTIN'i tanımlı ve lotu olan mamulde dönüşüm formunda miktar kayıttakinden
    farklı olunca koli GTIN'i açılır, boşalır ve zorunlu olur ("Koli GTIN'i öner" çıkar); eski
    koli GTIN'leri listelenir; kilit metinleri mamulü anar.
  - Kanıt: `masterdata/tests/test_pack_change.py`, `inventory/tests/test_retired_gtin_scan.py`,
    `inventory/tests/test_gs1_labels.py`, `sales/tests/test_shipments.py` (irsaliye koli sayısı),
    üretim, dolum ve sevkiyat API testleri; ön yüz `MasterDataPage.test.tsx`; tam backend ve ön yüz
    testleri yeşil.
- **Adım 9:** kılavuz (yardım sayfası).
  - Sistem yöneticisi: yeni "Kodlama sistematiği" bölümü (ana veri kodları, belge ve lot
    numaraları, kod göçü, çıktıların doküman kodu, GS1); Etiket ayarlarında GS1 yalnız görünür;
    Türkçe harfli ya da > içeren kodlarda QR okutulur ve Zebra deneme baskısı; birimlerin UN/ECE
    kodu.
  - Planlama: kod önerisi, kod kilidi, Excel'de boş kod, cari ülkesi; yeni "GTIN ve koli GTIN'i"
    bölümü (GTIN öner, lot kilidi yalnız mamulde, koli GTIN'i, koli içi adet değişimi, tür kilidi).
  - Depo, dolum, üretim ve sevkiyat: mamul kolisinin GS1 barkoduyla okutma (tedarikçinin koli
    barkodu lotu bulmaz), Türkçe harfli lotta QR, SKT farkı uyarısı, toplamada bir koli,
    irsaliyede koli sayısı.
  - Ekran görüntüleri: `admin-kodlama`, `admin-kodlama-gs1` (yeni), `admin-etiket-ayarlari`
    (yenilendi). `scripts/kilavuz-ekran-goruntuleri.mjs` bunları üretir; demo verisinde GS1 öneki
    yoksa örnek önek girer.
- **Paket 2 incelemesi** (2026-11-10): dört alan (çıktılar, lotun koli düzeni, ana veri ve İSG,
  ön yüz) bağımsız denetçilerle iki turda incelendi; doğrulanan 23 bulgu ve denetçilerin kalan
  notları düzeltildi; ardından belgeler, son düzeltmeler ve bulguların tamlığı bir tur daha
  bağımsız denetlendi. Davranış değiştiren her düzeltme, düzeltme olmadan kırılan bir testle
  korunur; kılavuz ve belge düzeltmeleri okunarak denetlendi. Kararlar DECISIONS "Paket 2,
  standart kodlar: ayrıca sorulmayan kurallar", "Paket 2, çıktılar: sahibin kararı", "Lotun
  koli düzeniyle kararının uygulaması" ve "İnceleme sonrası ayrıca".
  - Çıktılar (sahibin kararı "İlk basımdaki gibi"): revizyon doküman no ve ilk yayın tarihini
    saklar; bandın açılıp kapanması tarihiyle saklanır (`OutputBandChange`; göç core 0008).
    Yeniden basım belgenin tarihindeki bandı taşır; geç girilen revizyon önceki tarihli belgeleri
    değiştirmez. İlk revizyondan sonra doküman no ve ilk yayın tarihi yalnız yeni revizyonla
    değişir (`output_doc_locked`); ilk revizyon ikisiyle girilir (`revision_needs_doc`). Tarihler
    01.01.2000'den önce olamaz. Çıktı listesi sabit sayıda sorguyla okunur; çıktı ve kod türü
    listeleri şemada sayfalı.
  - Lotun koli düzeni (sahibin kararı "Lotun koli düzeniyle"): Adım 7 ekindeki gibi lota yazılır
    (göç inventory 0008). Lot API'si `case_units` (temel birimi adet olan mamulde lotun koli içi
    adedi) ve `material_case_gtin`'i (lotun etiketlerinin bastığı koli GTIN'i; kontrol hanesi
    yanlışsa boş) verir.
  - Ana veri ve İSG: GBF dili göçü (hse 0003) Türkçe büyük İ'li ya da uzun değerlerde hata
    vermez, yalnız geçerli ISO 639-1 koduna çevirir. Yönetim panelinde ülke kodu, UN/ECE kodu,
    sembol ve kullanılan birimin türü ve katsayısı salt okunur. "Koli GTIN'i öner" yalnız
    mamulde; GS1 ve çıktı notları "denetim günlüğüne yazılır".
  - Ön yüz: çıktı penceresi kılavuz sırasıyla çalışır (doküman no ve tarih, ilk revizyon, bant,
    not); bir bölümü kaydetmek ötekinde yazılanı silmez; geç gelen yanıt başka çıktının
    penceresine yazılmaz, bildirimle söylenir. Etiket penceresinde "Koli içi adet" lotun koli içi
    adediyle gelir, farklı adette sarı uyarı çıkar. Kodlama sistematiği ekranının üst notu,
    notların nereye yazıldığını (Geçmiş ya da denetim günlüğü) söyler.
  - Kılavuz: tedarikçinin koli barkodu lotu bulmaz (depo, dolum, üretim); çıktı adımları ve
    yeniden basım (bant ve revizyon gün düzeyinde); Geçmiş ile denetim günlüğü; lotun koli
    düzeni, etikette koli içi adet ve irsaliyede koli sayısı; toplamada bir koli koşulu; Excel'de
    boş kodun koşulu; "Koli GTIN'i öner" yalnız mamulde; yönetim panelinde salt okunur alanlar.
  - Canlıya alırken bir kez: eski metni kalan GBF dillerini listeleyin (KURULUM §8).
  - Kanıt: `core/tests/test_outputs.py` (yeniden basım, geç girilen revizyon, kilit, tarih alt
    sınırı, göç, sorgu sayısı, şema), `core/tests/test_output_wiring.py` (kayıtlı 33 çıktının
    hepsi gerçek üreticisiyle: her PDF sayfasında ve her Excel sayfasının alt bilgisinde bant;
    tarihli belgeler kendi tarihindeki revizyonla, bant açılmadan önceki belge bantsız),
    `quality/tests/test_coa.py` ve `purchasing/tests/test_services.py` (kodların belge tarihindeki
    hali), `inventory/tests/test_lot_case_layout.py` (göç ve eşzamanlılık testleri dahil),
    `sales/tests/test_shipments.py`, `hse/tests/test_standard_codes.py`,
    `masterdata/tests/test_standard_codes.py`, `masterdata/tests/test_gs1.py`; ön yüz
    `coding.test.tsx`, `MasterDataPage.test.tsx`, `inventory.test.tsx`, `filling.test.tsx`,
    `components.test.tsx`; tam backend (2093) ve ön yüz (603) testleri yeşil.

## 2026-11-10 — Kişiye özel yetkiler: plan

- Plan yazıldı: `docs/plan/kisi-yetkileri.md`. Sahip kararları DECISIONS'ta ("2026-11-10 —
  Kişiye özel yetkiler"). Rol varsayılanları ve planın koda dair iddiaları dört bağımsız doğrulama
  turunda bugünkü koda (262dede) karşı denetlendi; bulgular plana işlendi (2026-11-11). Plan onay
  bekliyor; kod değişmedi.

## 2026-11-11 — Kişiye özel yetkiler: 1. adım (sözleşme testi ve altyapı)

- Plan CUMHUR tarafından onaylandı ("Onaylıyorum", 2026-11-11). Kullanıcı için bir şey değişmedi;
  modüller rol denetimini 2-7. adımlarda bırakır.
- **Sözleşme testi** bugünkü koddan üretildi (`backend/apps/core/tests/access_contract/`):
  - uç nokta anlık görüntüsü: 1195 durum (GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS) × 14
    persona;
  - sondalar: panolar ve raporlar, fiyat ve maliyet, kayıt paneli ve ekler, görev ve bildirim
    kuralları, servis içindeki iş kuralları, denetim günlüğü;
  - ön yüz eşlik testi (`frontend/src/auth/parity/`): menü, sekmeler, varsayılan sekme, rota
    korumaları, arama kaynakları, pano bağlantıları, kayıt bağlantılarının hedefi.

  Altyapıdan sonra hepsi aynı sonucu verir. Farklar izin listesinde planın maddesine bağlıdır:
  yeni katalog uç noktası ve iki yeni model.
- **Altyapı:** katalog (her modülün `access.py`'si: 75 bölüm, 7 "Açık kayıtlar" satırı, 2 hassas
  veri hakkı), geçerli yetki hesabı (`core.effective_access`), denetim ilkeleri (`HasAccess`,
  `ReadRule`, `SignedIn`, `AdminOnly`, `AccessMixin`, `require_access`; 403'te `required`),
  `AccessOverride` ve `AccessCatalogSnapshot`, `sync_access_catalog` (canlıdaki göç servisinde),
  `me` yanıtında `access` ve `is_admin`, `GET /api/v1/access/catalog/`, sistem denetimleri,
  `export_access` ve ön yüzün `access.gen.ts` dosyası (CI güncel olduğunu denetler).
- **Paket denkliği:** 730 satır, 256 rol bileşiminin hepsinde. 717 satırda bugünkü rol denetimleri
  (ön yüz sabitleri dahil) yeni yetkiyle aynı karara varır; 13 satır §8'in planlı farkıdır (1., 2.
  ve 3. madde). Satın alma toplamının sahibin onayladığı kuralını ayrı bir test denetler.
  Katalogda düzeltme gerekmedi.
- **Katalog kararı:** Hassas veriler, Görevler ve Sistem gruplarının menüde kendi modülü yoktur
  (`menu=False`); Sistem menüsü bugünkü gibi yalnız admine açıktır (plan §2'ye yazıldı).
- **Bağımsız inceleme** (adımın sonunda; bulunanlar düzeltildi, anlık görüntüler bugünkü kodla
  aynı kaldı):
  - Pasif kullanıcı uç nokta anlık görüntüsünde ve sondalarda canlıdaki gibi anonimdir; uç nokta
    anlık görüntüsü kimliği canlıdaki gibi doğrular (anlık görüntüler bugünkü koddan yeniden
    üretildi).
  - İzin listesi (backend ve ön yüz) adıma bağlıdır: her kayıt açıldığı adımda (`step`) geçerli
    olur; desenlerde yalnız `*` ve `?` jokerdir; gerekli bir kayıt hiçbir farkla eşleşmezse test
    bozulur, böylece onaylı bir değişikliğin geri alınması da yakalanır.
  - Müşteri ve tedarikçinin vergi, adres ve iletişim alanları kayıt okumasından ayrıldı
    (`register_field_openers`, `EffectiveAccess.sees_fields`): alanları açan bölümde Görür ya da
    modülün Açık kayıtlar satırı. Okuyan bölümler katalog sırasıyla yazılır; modüllerin yüklenme
    sırası katalog özetini değiştirmez.
  - `AccessMixin` bugünkü kararları birebir taşıyabilir: eylem + metot anahtarı (`"picks:post"`;
    eylemi olmayan görünümde metodun adı, ör. `"put"`), `read_methods`, HEAD ve OPTIONS için
    `other_safe_access` ve `A | B` birleşimleri; listede olmayan yazma eylemi her zaman reddedilir
    (plan §5.4). Bugün 31 uç noktada HEAD, 29'unda
    OPTIONS kararı GET'ten farklıdır (yarıdan fazlası İSG ve bakımda); anlık görüntü bunları
    dondurdu.
  - 403 yanıtındaki eksik yetki ipucu, okuma kuralında Görür'ü (açık okumalı bölümde ayrıca Açık
    kayıtlar satırını) söyler.
  - Çok kişiyi birlikte hesaplayan yerler rolleri de önceden yükleyebilir; yetki tazelemesi önceden
    yüklenmiş rolleri ve ayarları da bırakır.
  - `sync_access_catalog` aynı anda çalışan iki kurulumda çift kopya yazmaz (işlem kilidi).
  - Sistem denetimi HEAD ve OPTIONS isteklerini de denetler; bölüm anahtarı yazıyla verildiğinde
    de (`HasAccess("quality.samples")`) modül bağımlılığını denetler.
  - `export_access --check` dosya yoksa hata verir; yeniden üretme komutu Docker ile yazılır.
    Backend konteyneri ön yüzün kaynaklarını salt okunur görür (paket denkliği ön yüz sabitlerini
    okur). Gizli bilgi taraması üretilen `access.gen.ts`'i atlar (katalog özeti gizli bilgi
    değildir; CI dosyanın güncel olduğunu denetler).
- **İzin listesi önceden yazıldı** (plan §5.5 "Liste 1. adımda yazılır"): §8'in maddeleri ve planın
  eklediği uç noktalar ve ekranlar, açıldıkları adımla (`step`): backend'de 685, ön yüzde 63 hücre
  (2. adım 36, 4. adım 33, 5. adım 39, 6. adım 51, 7. adım 470, 8. adım 33, 9. adım 86). Her hücre
  ayrı bir kayıttır ve ayrı ayrı gereklidir; yalnız yeni değeri uygulamaya bağlı 49 hücre gerekli
  değildir. Yeni değeri plan sabitlemiyorsa yazılmadı; adım açılınca gözlenen değere sabitlenir
  (test bunu ister; daraltmak onay istemez). Planın eklediği kayıtlar kapalı bir listedir (adıyla ve
  adımıyla). Kayıtları dört ajan taslakladı, dört ajan çürütmeye çalıştı. `test_allowlist.py` ve
  `allowlist.test.ts` her kaydın planın bir maddesine (§10'daki madde → adım eşlemesiyle) ve
  dondurulmuş bir hücreye bağlı olduğunu bugünden denetler. Yönetimin yeni model kayıtları 5.
  adımda biter (`until`); 6. adımda yerlerini yalnız admine görünme alır.
- **CLAUDE.md:** kural 12 (geçiş cümlesiyle), §3, §5'in ilk kısmı ve §7 onaylı metinle yazıldı.
  §7'deki yol düzeltildi: test tek dosya değil, `apps/core/tests/access_contract/` klasörüdür.
- **Sahip kararları (2026-11-11; DECISIONS):**
  - İzin listesine planın eklediği iki kayıt türü ve Sistem > Rol yetkileri sekmesi de girer (plan
    §5.5).
  - Yönetim panosundaki onay bekleyen satın alma siparişlerinin TL toplamını bugün yalnız yönetim
    görüyor. CUMHUR plandaki kuralı onayladı: 6. adımdan sonra panoyu açabilen ve Fiyatları
    görür'ü olan kişi de görür (ör. planlama ve satın alma rollerini birlikte taşıyan, yönetimde
    olmayan kişi). Plan §8'e eklendi. Katalogdaki kuralı `reporting` paket testi, kod
    değişikliğini adıma bağlı `test_pending_purchase_total_for_planning_and_purchasing` denetler.
- **Sonraki adımlar için notlar** (ajanların incelemesinden):
  - 2. adım: `inventory/services.py`'deki iki mesaj rol adı söylüyor ("admin yetkisindedir",
    "yalnızca laboratuvar").
  - 4. adım: `probe_rules`'ta şartlı kabulün "kendi önerisi" onay hücreleri §8 madde 5 ile
    `400 conditional_same_person` olur; reddetme değişmez. İadelerin sevkiyat seçiminde GET ve HEAD
    kararları sabit, OPTIONS uygulamaya bırakıldı (görünümün okuma iznini izleyebilir).
  - 5. adım: `costing/services.py` ve `personnel/services.py`'de rol adı geçen mesajlar; personel
    kartı yanıtı ve kart geçmişi bordro tutarı taşıyabiliyor (Bordro: Görür'e bağlanmalı). İSG ve
    bakımda HEAD ve OPTIONS bugün yazma rolüyle denetleniyor; anlık görüntü bunu dondurdu.
    §8 madde 8'in bordrosuz ay durumu adımdan önce sahibe sorulacak (plan §12).
  - 6. adım: denetim günlüğü süzmesi kayıt adındaki (`object_repr`) tutarları, fiyat düzeltmesi
    notunun lot ve lot maliyeti kayıtlarına yayılan kopyalarını, içerik türü olmayan kayıtları
    (bordro erişimi, rapor indirme) ve personel kartı notundaki bordro tutarlarını kapsamalı.
    Rapor dosyası indirilirken yeniden denetim dosyanın kendi sütunlarına bakar (maliyet sütunu
    olmayan stok raporunu isteyen engellenmez); iş ayrıntısındaki `can_download` değişmez.
  - 7. adım: süper kullanıcı bugün rol bildirimi almıyor, alıcı hesabı bunu korumalı. Kural
    bölümüne göre değişebilecek 26 iptal bildirimi hücresi izin listesinde yok; farkı çıkarsa
    sahibe sorulur. Satın alma iptalinde planlama ve üretim kayıtları kuralın bölümünün Satın alma
    siparişleri olduğunu varsayar.
  - 8. adım: arama kaynakları, modül sekmeleri ve çok bölümlü rotalar Görür'e bağlanır (Kayıtları
    okur'a değil); mal kabul masraf paneli gösterme (Fiyatları görür) ve kaydetme (Değiştirir)
    ayrılır; Tatiller sayfasındaki hafta tatili kartı Personel ayarları'na bağlanır. Eşlik testi
    kayıt sayfalarının içindeki bağlantıları dondurmaz, §8 madde 2 için ayrı bir bölüm gerekir.
    "Yetkiniz yok" başlığı korunmalı (eşlik testi onu okur); süper kullanıcı personası `userWith`
    dışında kurulur, `access` ve `is_admin` onda da doldurulmalı.
  - 9. adım: `probe_audit` kişileri `core.update_user(..., roles=...)` ile kuruyor; rol değiştirme
    Yetkiler ekranına taşınınca (§8 madde 13) sonda da değişir.

## 2026-11-12 — Kişiye özel yetkiler: 2. adım (ana veriler, reçeteler, depo)

- Adımın planı CUMHUR tarafından onaylandı ("Onaylıyorum, başla", 2026-11-11).
- **Geçiş:** ana veriler, reçeteler ve depo modüllerinin API'si, servisleri, serializer'ları ve kayıt
  türlerinin gizli alan kuralları rol denetimini bıraktı; bölüm denetimine geçti (`HasAccess`,
  `ReadRule`, `AccessMixin`, `require_access`). Kayıt panelinin okuması (yorum, geçmiş, ek) bugünkü
  gibi kalır; bölüme 6. adımda bağlanır (plan §10). Kişiye özel ayar yokken kararlar bugünküyle aynıdır: uç nokta anlık görüntüsü ve
  sondalar yalnız izin listesinin 2. adım kayıtları kadar değişti. Sistem denetimi (E003) bu üç
  modülün her uç noktasında, HEAD ve OPTIONS dahil, bölüm denetimi arar; bir test de bu modüllerde
  `HasRole`, `user_has_role` ve `has_role` kalmadığını tarar.
- **İlk gün değişikliği (§8 madde 7, mal kabul kısmı):** Fiyatları görür'ü olmayan kişi mal kabul
  geçmişinde fiyat düzeltmesi ve silinen ek masraf kaydını görmez (ek masraf ekranda da gizlidir);
  silinen satırın fiyatı gizlenir.
  Çekirdeğe kayıt geçmişi süzgeci eklendi (iç içe kayıtların içi ve tutar içeren not); yalnız mal
  kabulde açıktır, satın alma 5. adımda açar. 2. adımın izin listesi hücreleri gözlenen değerlere
  sabitlendi.
- **Hassas alanlar:** mal kabul fiyatları Fiyatları görür'le görünür, Mal kabul fiyat ve masrafları:
  Değiştirir'le girilir (giremeyenin gönderdiği fiyat yok sayılır); lot maliyeti Maliyetleri görür'e
  bağlandı.
- **Sade kart:** Ana veriler'in Açık kayıtlar satırı kapatılan kişiye tedarikçi ve müşteri kartının
  vergi, adres ve iletişim alanları boş döner; arama yalnız kod, eski kod ve adda yapılır. Müşteri
  kartı Satış siparişleri: Görür'ü olanda tam kalır.
- **Reçete seçimi:** Reçeteler'i okuyamayan kişiye reçete listesi sade döner (kod, eski kodlar, ad,
  ürün, onaylı sürüm); reçete sayfası kapanır (plan §5.3).
- **Kod önerisi:** kodlama kayıt defteri öneriyi bir bölümle açabilir (`write_access`); ana veriler ve
  reçeteler geçti, öteki modüller geçişe kadar rolle.
- **Mesajlar** rol adı yerine yetkiyi söyler (§8 madde 4), ör. "Lotu bloke etme yetkiniz yok.",
  "Reçete sürümünü onaylama yetkiniz yok."
- **Geçiş notları:**
  - Kalite modülünün test tanımları ve iadeler, ortak taban görünümleri değiştiği için bugünkü rol
    kurallarını 4. adıma kadar kendi dosyalarında taşır.
  - Görünümün karşılamadığı metotta (ör. ana verilerde silme) bugünkü gibi önce modülün yazma
    yetkisi denetlenir (yazamayana 403, oturumsuza 401), sonra 405 döner. Adı HTTP metoduyla aynı
    olan eylem (ör. lotun `trace`'i) de denetlenir. OPTIONS yanıtı yazma alanlarını bugünkü gibi
    gösterir. Sistem denetimi (E003) izni boş uç noktayı da yakalar.
  - Sözleşme testi aracına gözlem modu eklendi: `ACCESS_SNAPSHOT_OBSERVE=<klasör>` anlık görüntüye
    dokunmadan bugünkü sonucu yazar; adım açılınca açık değerler bununla sabitlenir.
- **Kişiye özel ayar testleri** (14; ayrıca rol denetimi tarayıcısının 2 testi), örnekler:
  - depodan Mal kabul: Değiştirir kaldırılınca kaydetme ve iptal 403 olur; liste ve belge açık kalır;
  - depodan Sayım düzeltme: Onaylar kaldırılınca hazırlama sürer, kaydedip stoka alma 403 olur;
  - fiyatı görüp giremeyen kişinin gönderdiği fiyat yok sayılır, fiyat girişi 403 olur;
  - planlamadan Reçeteler: Değiştirir kaldırılınca düzenleme ve kopyalama 403 olur, onay sürer;
  - üretimden depo Açık kayıtları kapatılınca mal kabul belgesi 403 olur; lot etiketleri açık kalır;
  - satın almadan Fiyatları görür kaldırılınca fiyatlar gizlenir, fiyat girişi 403 olur;
  - laboratuvardan Lot bloke etme kaldırılınca bloke 403 olur, planlamaya eklenince açılır;
  - Ana veriler'in Açık kayıtları kapatılınca sade kart; depoda müşteri kartı tam kalır;
  - Reçeteler'in Açık kayıtları kapatılınca sade reçete listesi; onay yetkisi kaldırılınca onay 403.

## 2026-11-12 — Kişiye özel yetkiler: 3. adım (üretim ve dolum)

- Adımın planı CUMHUR tarafından onaylandı ("Onaylıyorum, başla", 2026-11-12).
- **Geçiş:** üretim ve dolum modüllerinin API'si ve servisleri rol denetimini bıraktı; bölüm
  denetimine geçti: emir açma, değiştirme ve onay; malzeme ve ambalaj hazırlama ve okutma; şarj ve
  tartım; dolum hattı; ambalaj reçeteleri. Kişiye özel ayar yokken kararlar bugünküyle aynıdır:
  uç nokta anlık görüntüsü ve sondalar hiç değişmedi (3. adımın izin listesi kaydı yok). Sistem
  denetimi (E003) bu iki modülün her uç noktasında da bölüm denetimi arar; rol denetimi tarayıcısı
  bu modülleri de tarar.
- **İptal:** taslak emri iptal etmek Değiştirir, onaylı ya da hazırlıktaki emri iptal etmek Onaylar
  ister (servis emrin durumuna göre denetler; uç nokta ikisinden birini arar). Bugün ikisi de
  planlamada olduğu için fark edilmez.
- **Giriş noktası kuralı (plan §5.4):** lot serbest kalınca emrin tamamlanması ve şarj ya da parti
  bitince numune açılması yetki denetimi olmayan sistem adımlarıdır; ardıl yetkisi olmayan kişiyle
  test edildi. Üretim emrini elle tamamlama uç noktası Üretim emirleri: Değiştirir ister.
- **Tüketim raporları** (parti ve emir) Dolum hattı bölümünün açık okumasıdır (plan §3.6).
- **Mesajlar** rol adı yerine yetkiyi söyler (§8 madde 4), ör. "Üretim emrini onaylama yetkiniz
  yok.", "Bu dolum emrini iptal etme yetkiniz yok.", "Ambalaj lotu okutma yetkiniz yok."
- **Geçiş notları:**
  - Üretim ve dolum bugün her GET'i okuma sayıyordu, karşılamadıkları yolda da (ör. yalnız POST'u
    olan onay yolunda GET). `AccessMixin`'e `unhandled_read_methods` eklendi: bu metotlar
    karşılanmasa da okuma kuralıyla denetlenir, sonra 405 döner. Karşılanmayan öteki metotlar
    bugünkü yedek kural gibi görünümün yazma yetkisini ister (şarjlarda da emir yazma yetkisi).
  - Hazırlanan lotların HEAD isteği bugünkü gibi okutma yetkisiyle denetlenir.
  - `HasAccess(A) | HasAccess(B)` birleşimi reddedince 403 yanıtı DRF'nin varsayılan metni yerine
    öteki denetimlerle aynı mesajı taşır (iptal uç noktası; bağımsız incelemenin bulgusu). Bu,
    5. adımda satın almanın "ya da" denetimleri için de geçerlidir.
  - Rol denetimi tarayıcısının izin listesi satır numarası yerine satırın metniyle eşlenir ve
    nedenini taşır; ilk kayıtlar demo komutlarının demo kullanıcısını rol adıyla bulmasıdır (rol
    denetimi değil). Listede olup koddan kalkan satır testi kırar.
  - Paket denkliği testlerinin servis satırlarındaki `live` bağlantısı kaldırıldı (sabitler yok);
    ön yüz sabitlerine bağlantı 8. adıma kadar kalır. Karşılanmayan metotların bugünkü yedek kuralı
    ve karşılanmayan yoldaki GET de satır olarak eklendi.
- **Kişiye özel ayar ve bağ testleri** (18; ayrıca çekirdekte 3), örnekler:
  - depodan Malzeme hazırlama: Değiştirir kaldırılınca hazırlık başlatma, okutma ve hazır bildirme
    403 olur; emir, hazırlananlar ve öneriler okunur (plan §10'un örneği); dolumda da aynısı;
  - üretim rolüne Malzeme hazırlama: Değiştirir eklenince hazırlığı başlatır;
  - Onaylar'ı kaldırılan kişi taslağı iptal eder, onaylı emri iptal edemez ve onaylayamaz;
    Değiştirir'i kaldırılan kişi onaylı emri iptal eder, emir açamaz, taslağı düzenleyemez ve iptal
    edemez (üretimde ve dolumda);
  - üretimden Şarj ve tartım: Değiştirir, dolumdan Dolum hattı: Değiştirir kaldırılınca şarj ve
    parti işlemleri 403 olur, okuma ve raporlar açık kalır;
  - Dolum hattı'nın Görür'ü ve Açık kayıtlar kapatılınca emir ve parti okunur, tüketim raporları
    403 olur;
  - planlamadan Ambalaj reçeteleri: Onaylar kaldırılınca kopyalama sürer, onay 403 olur;
  - Açık kayıtlar kapatılınca üretim dışındaki kişiye emir ve şarj okuması kapanır (karşılanmayan
    yoldaki GET dahil); depo okumaya devam eder;
  - lot kararı, kararı verenin üretimde ve dolumda yetkisi olmasa da emri kapatır; şarjı ve
    partiyi bitiren kişi kaliteyi okuyamasa da numune açılır;
  - her servis (üretimde 13, dolumda 22 denetim) planın tablosundaki bölüm ve düzeyi söyleyen 403
    ile, işin kurallarından önce reddeder;
  - karşılanmayan metotlar (silme, POST'u olan yolda HEAD ve PUT, GET'i olmayan yolda GET) bugünkü
    kararı verir.
- **Doğrulama:** backend 2292 test, ön yüz 628 test yeşil; mypy, ruff, `manage.py check`,
  `makemigrations --check` ve şema temiz; ön yüz lint, biçim, tip denetimi ve derleme temiz.
  Bağımsız inceleme (üç inceleyici, her bulguya bir çürütücü) eski ve yeni kodu her yol, her metot
  ve 18 kişi için karşılaştırdı (6.156 durum, 0 karar farkı); tek gerçek bulgu yukarıdaki mesajdı.

## 2026-11-12 — Partisi bitmemiş lot serbest bırakılamaz

- Dolum partisi ya da üretim şarjı bitmeden lotu serbest bırakmak (kalite kararı ve elle serbest
  bırakma), lota son kontrol numunesi açmak ve lotu değiştiren karar vermek reddedilir
  (`lot_output_unfinished`); iptal edilen partinin lotu da serbest bırakılamaz. Karar ve gerekçe
  DECISIONS'ta ("2026-11-12 — Partisi bitmemiş lot serbest bırakılamaz").
- Testler: `filling/tests/test_output_guard.py` (devam eden ve iptal edilen parti, kuraldan önce
  açılmış numune, parti bitince akış), `production/tests/test_output_guard.py` (şarj sırasında
  yalnız ara kontrol numunesi), `inventory/tests/test_services.py` (kayıt noktası ve elle serbest
  bırakma). Kural kapatılınca yeni testler kırılıyor.

## 2026-11-13 — Kişiye özel yetkiler: 4. adım (kalite, iadeler, izlenebilirlik)

- Adımın planı CUMHUR tarafından onaylandı ("Onaylıyorum, başla", 2026-11-12). Önce dal canlı kodla
  eşitlendi (main birleştirmesi: partisi bitmemiş lot kuralı ve şarj bitirme düzeltmesi).
- **Geçiş:** kalite, iadeler ve izlenebilirliğin API'si ve servisleri rol denetimini bıraktı; bölüm
  denetimine geçti. Kalitede karar Onaylar, numune açma, düzenleme, spesifikasyon atama, sonuç ve
  iptal Değiştirir ister; spesifikasyon onayı Onaylar, öteki spesifikasyon ve test tanımı yazmaları
  Değiştirir; şartlı kabul onayı kendi bölümündedir. İadelerde kayıtlar İade kayıtları: Değiştirir,
  teslim alma ve imha kendi bölümünü ister; izlenebilirlik Görür ister. Kişiye özel ayar yokken
  kararlar bugünküyle aynıdır; anlık görüntü yalnız izin listesinin 4. adım kayıtları kadar değişti.
- **İlk gün değişikliği (§8 madde 5):** şartlı kabulü öneren kişi onu onaylayamaz, admin dahil
  (400 `conditional_same_person`); reddetmek değişmez.
- **Yeni uç nokta (plan §5.4):** iade formunun sevkiyat seçimi `GET /api/v1/returns/shipments/?customer=`
  iadelerin kendi uç noktasıdır, İade kayıtları: Değiştirir ister ve yalnız müşterinin sevk edilmiş
  sevkiyatlarını numara, sipariş ve tarihle döner. İade formu bunu kullanır ve yalnız düzenlenebilir
  formda ister (salt okuyanlarda istek yok).
- **Açık kalanlar (plan §5.3):** kalitenin açık kayıtları kapatılsa da lot verilen numune listesi
  (lot sayfasının kalite bölümü) ve analiz sertifikası Lotlar okumasını izler.
- **Giriş noktası kuralı (plan §5.4):** numune açılması ve iade sonucu denetimsiz sistem
  adımlarıdır; ardıl yetkisi olmayan kişiyle test edildi.
- **Mesajlar** rol adı yerine yetkiyi söyler (§8 madde 4).
- **Geçiş notları:** kalite ve iadelerde bugün her GET okuma değildi (yalnız liste, kayıt, kuyruk,
  sertifika): karşılanmayan metot GET dahil bugünkü gibi yazma yetkisi ister. Test tanımları ana
  veri görünümünün kart kurallarını kalitenin bölümüyle değiştirir. İzin listesinde yeni uç noktanın
  OPTIONS hücreleri gözlenen değere (izin) sabitlendi. Rol denetimi tarayıcısına kalitenin demo
  komutu eklendi (demo kullanıcısı).
- **Kişiye özel ayar ve bağ testleri** (14): dört göz (admin dahil), karar Onaylar ve sonuç
  Değiştirir, şartlı kabulün kendi bölümü, açık kayıtlar kapatılınca lot sayfası ve sertifika, test
  tanımlarının ana veri kartlarına değil kaliteye bağlı olması, sevkiyat seçimi uç noktası, teslim
  alma, numune açılması ve iade sonucunun sistem adımı olması, karşılanmayan metotlar, her servisin
  bölüm ve düzeyi, izlenebilirliğin Görür'ü.
- **Doğrulama:** backend 2312, ön yüz 628 test yeşil; mypy, ruff, `manage.py check`, göç ve şema
  temiz. Bağımsız inceleme eski ve yeni kodu her yol, metot ve kişide karşılaştırdı (16.384 durum,
  0 fark); tek gerçek bulgu yeni uç noktada ASCII olmayan rakamla 500'dü, düzeltildi.

## 2026-11-13 — Puantajda günlük çalışma saati ve yarım gün, 1. adım

- Karar ve kurallar DECISIONS'ta ("2026-11-12 — Puantajda günlük çalışma saati ve yarım gün"):
  sahibin dört cevabı, planla onaylanan ve tasarımda eklenen kurallar. Bu adım yalnız kayıttır;
  bordro etkisi 2. adımdır.
- Backend (`apps/personnel`, göç `0008_calisma_saatleri`): `AttendanceSettings.daily_hours` (günlük
  çalışma saati), `AttendanceMonth.daily_hours` (onaydaki değer), `AttendanceEntry.worked_hours` ve
  `short_day` (yarım gün çalıştı, kod YG; CHECK kısıtları). Seçiciler: `expected_hours` (yarım gün
  tatilde yarısı), `month_daily_hours`, sayılan değerler (kayıtlı saat yalnız günün çalışma
  saatinin altındaysa sayılır), toplamlarda `short_days`, `full_days`, `hours`. Servisler:
  `update_attendance_settings(daily_hours=…)` (boşaltılamaz), `set_attendance_day(worked_hours,
  short_day)` (dokuz kural; eşit saat kaydedilmez; işareti yalnız kullanıcı verir), aralık girişi
  saati korur ya da siler, onay aya değeri yazar ve yeniden açılınca korunur. API alanları eklendi.
  Excel: YG kodu ve sütunu, "Çalışılan saat (FM hariç)" sütunu, "Çalışma saatleri" sayfası, kod
  açıklamaları; "Puantaj çizelgesi" şablon sürümü 2. `seed_personnel_demo` günlük çalışma saatini
  (yoksa 9) ve iki örnek günü ekler.
- Ön yüz: gün penceresinde "Çalışılan saat" ve "Yarım gün çalıştı (YG)" (sistem önerir, kullanıcı
  onaylar; kayıtlı karar pencere yeniden açılınca korunur; var olan fazla mesai sessizce silinmez).
  Tabloda YG hücresi, saat satırı, YG toplamı ve ayın günlük çalışma saati. Tatil takvimi'nde
  "Puantaj ayarları" kartı (hafta tatili günleri ve günlük çalışma saati, tek Kaydet).
- Kanıt: `personnel/tests/test_attendance_hours.py` (ayar, dokuz kural ve mesajları, yuvarlama,
  yarım gün tatil, aralık, onay ve yeniden açma, sayılma kuralı, toplamlar, Excel, ayrılış özeti,
  kilit sırası, sorgu sayısı, yetki, API, bordro rakamlarının değişmediği),
  `test_attendance_live.py` (dış işlem olmadan ayar, gün, aralık ve onay), `test_seed_demo.py`;
  `modules/personnel/attendance.test.tsx` (gün penceresi, tablo, ayar kartı). Tam backend (2144) ve
  ön yüz (622) testleri, ruff, mypy, `makemigrations --check`, şema, lint, biçim, tip denetimi ve
  derleme temiz.
- İnceleme: kod yazılmadan önce dört açılı tasarım eleştirisi (2 engelleyici ve 19 önemli bulgu
  tasarıma işlendi; DECISIONS "İnceleme sonrası"). Koddan sonra dört açılı inceleme: engelleyici ya
  da önemli bulgu yok, dokuz küçük bulgu (metinler, kılavuz, iki eksik test) düzeltildi.
- Tarayıcıda yönetimle (ayrı önizleme yığını, demo verisi): eksik saatte kutu işaretli geldi ve YG
  kaydedildi; işaret kaldırılınca gün Ç kaldı, yeniden açılınca ve not değişince karar korundu;
  günün saatini aşan, geçersiz ve ileri güne yazılan saat reddedildi; fazla mesaili güne eksik saat
  yazılamadı; yarım gün tatilde sınır yarım; ayar boşaltılamadı; ayar 8,5 yapılınca 8,5 saatli gün
  tam gün sayıldı, geri alınınca yeniden sayıldı; Excel indi.
- Kılavuz: `yonetim.md` "Puantaj", "Tatil takvimi" ve "Personel" (ayrılış özeti); görseller
  `yonetim-puantaj.jpg`, `yonetim-tatil-takvimi.jpg`. KVKK envanteri ve DECISIONS güncellendi.
- Canlıya alırken: göç `personnel 0008` yalnız alan ve kısıt ekler; göçten hemen sonra servisler
  yeniden başlamalı (eski kod yeni zorunlu alanı yazamaz). Yönetim Personel > Tatil takvimi'nde
  günlük çalışma saatini girer; girilene kadar saat alanı kapalıdır. Açık sekmeler yenilenir.
  "Puantaj çizelgesi" (FR-IK-001) çıktısına revizyon girilmişse Kodlama sistematiği > Çıktılar'da
  "Şablon değişti" çıkar; sistem yöneticisi yeni revizyon girer (çıktı engellenmez).
- Açık iş: 2. adım, bordroda yarım gün başına brüt / 60 kesinti. Kesintinin başlayacağı ay sahibe
  sorulacak; kuralı mali müşavir de uygulamalı (karşılaştırma sayfası buna bağlı). (2026-11-13:
  kapandı; bkz. "Puantajda yarım gün, 2. adım: bordroda yarım gün kesintisi". Mali müşavirle teyit
  ilk karşılaştırmaya kaldı.)

## 2026-11-13 — Puantajda yarım gün, 2. adım: bordroda yarım gün kesintisi

- Karar ve kurallar DECISIONS'ta ("2026-11-13 — Bordroda yarım gün kesintisi (2. adım)"): sahibin
  dört cevabı (başlangıç: onaylanmamış bütün aylar; mali müşavire henüz sorulmadı; arifede
  kesilir; hafta tatiline ya da tam gün tatile Ç yazılan günde kesilmez), hesap kuralları,
  örnekler ve mali müşavire sorulacaklar.
- Backend (`apps/personnel`): hesap motoru sürümü `2026.3`; `Day.short_day`, sonuçta `short_days`
  ve `short_day_deduction` (o günkü ücretle günlük ücretin yarısı, tek yuvarlama, normal ücreti
  aşamaz; SGK günü, ücretli gün ve çalışılan gün değişmez; eski satırlar 0 okunur). Köprü
  (`selectors._month_input`) yalnız sayılan ve takvimde çalışılan güne düşen YG'yi kesintiye
  sokar. API: bordro satırında `short_days`, `short_day_deduction`, toplamlarda
  `short_day_deduction`. Çıktılar: pusula, bordro listesi ve icmalde koşullu satırlar; ön bordro
  Excel'inde iki sütun (kesinti negatif; 2026.2 ile onaylı ayın yeniden basımında yok); bordro
  listesinde mali müşavirdeki kişinin notu; puantaj Excel'inin Kodlar açıklaması. "Ön bordro
  (bordro listesi)" (FR-IK-002) ve "Ücret hesap pusulası" (FR-IK-004) şablon sürümü 2. Göç yok.
- Personel maliyeti (`apps/costing`): "Brüt ücret" yarım gün kesintisi düşülmüş haldedir; brüt
  toplam ve toplam maliyet bordroyla aynı. Ekim 2026'dan önceki aylar da kesintiyi alır.
- Ön yüz: bordro dökümünde YG gün satırı ve "Yarım gün kesintisi" satırı, bordro tablosunda "YG
  kesintisi" sütunu ve toplamı; puantaj gün penceresi metinleri; personel maliyeti kurallar
  listesi.
- Kanıt: tam backend 2165 test ve ön yüz 624 test yeşil; ruff, mypy, `makemigrations --check`
  (göç yok), OpenAPI şeması, lint, biçim, tip denetimi ve derleme temiz. Gerçek tarayıcıda demo
  verisiyle bordro tablosu ve dökümü denendi (34.000 TL, 1 YG: −566,67).
- İnceleme: kod yazılmadan önce dört açılı tasarım eleştirisi; bulgular ve sahibe sorulan iki
  yeni soru tasarıma işlendi. Koddan sonraki inceleme:
  dört alanda satır satır inceleme ve bulgu doğrulama; 12 küçük bulgu düzeltildi, engelleyici yok.
- Kılavuz: `yonetim.md` "Personel maliyeti", "Puantaj", "Tatil takvimi" ve "Bordro" (kesinti
  kuralı, işaretin anlamı, döküm, pusula, tablo, Excel, alt sınır). KVKK envanteri ve DECISIONS
  güncellendi.
- Canlıya alırken: göç yok. Yönetim günlük çalışma saatini girene kadar YG, dolayısıyla kesinti
  çıkmaz. Güncellemeden önce açılmış bordro onay penceresi bir kez "onay penceresi açıldıktan
  sonra değişti" der (`payroll_changed`); hesabı inceleyip yeniden onaylayın. "Ön bordro
  (bordro listesi)" (FR-IK-002) ya da "Ücret hesap pusulası" (FR-IK-004) çıktısına revizyon girilmişse Kodlama sistematiği >
  Çıktılar'da "Şablon değişti" çıkar; sistem yöneticisi yeni revizyon girer. Puantaj Excel'inin
  Kodlar açıklaması eski aylarda da yeni cümleyi gösterir (cümle her ay için doğrudur).
- Açık iş: kuralın mali müşavirle teyidi (iki YG'nin bir eksik gün sayılıp sayılmadığı; aynı
  haftada YG ve fazla mesai).

## 2026-11-14 — Kişiye özel yetkiler: 5. adım (sevkiyat, satın alma, maliyet, personel, bakım, İSG, canlıya geçiş)

- Adımın planı CUMHUR tarafından onaylandı ("Onaylıyorum, başla", 2026-11-13). Önce §12 sorusu
  cevaplandı: bordrosu olmayan ayın işçilik oranı notu yalnız "Personel maliyetinden" yazar
  (DECISIONS). Dal sonra main'le birleştirildi (bordroda yarım gün kesintisi).
- **Geçiş:** sevkiyat, satın alma, maliyet, personel, bakım, İSG ve canlıya geçişin API'si ve
  servisleri rol denetimini bıraktı; bölüm denetimine geçti. Kişiye özel ayar yokken kararlar
  bugünküyle aynıdır; anlık görüntü yalnız izin listesinin 5. adım kayıtları kadar değişti.
- **Kayıt paneli:** `register_record_type(readers=...)` kayıt türünü bölüm okumasına bağlar
  (`can_view`'da); satır kuralı (`visible=`) olmayan türler satır kuralı sayılmaz. Sevkiyat,
  satın alma, İSG ve bakım bunu kullanır; İSG olaylarında satır kuralı (kendi bildirdiği) kalır.
- **İlk gün değişikliği (§8 madde 7):** satın alma siparişinin onay geçişi denetim kaydına onay
  tutarını, limiti ve kuru alan olarak yazar (`transition_status(changes=)`); tutarlar Fiyatları
  görür'ü olmayana gösterilmez, eski tutarlı notlar da gizlenir.
- **§12:** işçilik oranı notu "Personel maliyetinden" (onaylı bordrosu olan ayda bordro numarası
  eklenir); eski tutarlı notlar Personel maliyeti: Görür'ü olmayana gösterilmez. Personel maliyeti
  Excel'i bordro erişim günlüğünü personelin yardımcısıyla yazar.
- **Mesajlar** rol adı yerine yetkiyi söyler (§8 madde 4); satın almanın onay limiti reddi
  (D-13) de artık "yönetim onaylar" değil, "Limit üstü sipariş onayı yetkisi olan onaylar" der
  (kod `approval_limit_exceeded` aynı; ekrandaki ipucu da).
- **KVKK:** personel bölümleri ve personel maliyeti yalnız yönetim rolündekilere verilebilir.
- **Rol denetimi tarayıcısı:** demo komutları, canlıya geçiş hazırlık listesinin rol sayımı ve
  bakımda sorumlu birim kuralı (plan §4, §10) izinli.
- **Kişiye özel ayar ve bağ testleri:** yedi modülde yeni `test_access_overrides.py`
  (kaldırma/verme, gereken bölüm ve düzey, karşılanmayan metotlar, giriş noktaları).
- **Doğrulama:** backend 2444, ön yüz 649 test yeşil; mypy, ruff, `manage.py check`, göç ve şema
  temiz. Bağımsız inceleme eski ve yeni kodu her yol, metot ve kişide karşılaştırdı (sevkiyat
  9.899, satın alma 7.840, maliyet ve personel 10.780, bakım/İSG/canlıya geçiş 14.839 durum;
  0 fark). İncelemenin iki bulgusu kişiye özel ayarla ilgiliydi ve düzeltildi: kartın geçmişindeki
  bordro özetleri ve kartı "mali müşavirde" işaretlerken listelenen ERP kayıtları artık Bordro:
  Görür'e bağlı (plan §3.14, §5.6); D-13 reddi yetkiyi söylüyor.

## 2026-11-14 — Dolum emrini geri alma

- Karar ve kurallar DECISIONS'ta ("2026-11-14 — Dolum emrini geri alma"): sahibin cevapları ("Hiç
  yapılmadı, tamamen geri al", "Ambalaj malzemeleri depoya dönsün", plan için "Onaylıyorum,
  başla"), kurallar, reddedilen durumlar ve tasarımda eklenen kurallar.
- Backend: `filling.services.revert_order` (tek işlem; bütün denetimler ilk yazmadan önce; ters
  kayıt sırası tüketim ve fire, mamul girişi, ambalaj hazırlıkları; sonda emre bağlı ters kaydı
  olmayan hareket kalmadığı denetlenir). Ayrı geri alma durum tabloları (emir: ambalaj hazır,
  dolumda, analiz bekliyor → iptal; parti: dolumda, bitti → iptal); ana tablolar ve planlamanın
  "Emri iptal et"i değişmedi. Yeni yetki bölümü Dolum > "Dolum emrini geri alma"
  (`filling.revert`, Değiştirir; yönetim paketinde, admin her zaman). Uç nokta
  `POST /api/v1/filling/orders/{id}/revert/` (neden zorunlu), emir sayfası verisinde `can_revert`.
  Yeni olay `filling_run.cancelled` (geri almada ve "Partiyi iptal et"te). Çıktı lotunun bekleyen
  ve testteki numuneleri iptal edilir; laboratuvarın "Mamul kontrolü" görevi kapanır.
- Ön yüz: emir sayfasında "Dolumu geri al" düğmesi (yalnız `can_revert` doğruysa) ve neden
  penceresi; bitince dolum, stok ve görev ekranları yenilenir.
- Yetki türevleri: `access.gen.ts` bu dalın kendi backend'inden üretildi; katalog testi 76 bölüm;
  sözleşme testinin anlık görüntüsü yeniden yazılmadı, yeni uç nokta izin listesine 4. adımın
  kaydı olarak eklendi; `test_access_package`; plan §3.6 tablosu ve §9'daki bölüm sayısı.
- Kanıt: tam backend 2410 ve ön yüz 654 test yeşil; ruff, mypy, `makemigrations --check` (göç
  yok), OpenAPI şeması, lint, biçim, tip denetimi ve derleme temiz. Canlıda salt okunur ön
  denetim: iki emir aynı ambalaj lotlarını kullanmış; iki sırada da hiçbir lot eksiye düşmez.
- Koddan sonraki inceleme: üç alanda satır satır inceleme ve bulgu doğrulama; 8 küçük bulgu
  düzeltildi (çıktı lotu ve numune kilidi, geri alınamayan emir iletisi, belge ayrıntıları).
- İnceleme: kod yazılmadan önce iki açılı tasarım eleştirisi (stok kuralları; yetki ve akış): 2
  engelleyici, 3 önemli ve 8 küçük bulgu tasarıma işlendi (DECISIONS "İnceleme sonrası").
- Kılavuz: `yonetim.md` "Dolumu geri alma", `admin.md` "Diğer yönetici işleri", `planlama.md`
  "Dolum emri açma" ve `dolum.md` "Partiyi ve dolumu bitirme".
- Canlıya alırken:
  - Yetki kataloğu için elle adım yok: `docker-compose.prod.yml`'deki `migrate` servisi her
    kurulumda `seed_roles` ve `sync_access_catalog` çalıştırır; yeni katalog sürümü kendiliğinden
    yazılır. Kurulumdan sonra yeni katalog sürümünün oluştuğuna bakılır.
  - Geri almadan önce canlıda salt okunur denetim: hattaki (LOKASYON-0001) her ambalaj lotunun
    bakiyesi, iki emrin lot başına ambalaj hazırlık miktarlarıyla karşılaştırılır.
  - Sıra: önce DO-2026-00009, sonra DO-2026-00008 geri alınır; her birinde neden yazılır. Ters
    sırada ortak ambalaj lotu yüzünden `packaging_used_elsewhere` çıkabilir (hiçbir şey değişmez).
  - Sonra beklenen: emirler ve partileri İptal; çıktı lotları karantinada 0 stokla; bulk tankta,
    ambalaj depoda; mamul kontrolü görevi kapanmış. Açık sekmeler yenilenir.
- İzin listesine eklenen yeni uç nokta kaydı sahibin onayladığı plana dayanır (yalnız admin ve
  yönetim).

## 2026-11-17 — Kişiye özel yetkiler: 6. adım (ortak parçalar)

- Adımın planı CUMHUR tarafından onaylandı ("Onaylıyorum, başla", 2026-11-17). Önce dal canlı kodla
  eşitlendi (main birleştirmesi: dolum emrini geri alma).
- **Panolar ve raporlar:** pano ve rapor listeleri kişinin bölümleriyle daralır; maliyet sütunları
  ve stok değeri Maliyetleri görür'e, yönetim panosundaki onay bekleyen satın alma TL toplamı
  Fiyatları görür'e bağlıdır (sahip onayı 2026-11-11; ör. planlama ve satın alma rollerini birlikte
  taşıyan kişi artık toplamı görür).
- **Rapor dosyaları (§8 madde 12):** iş kaydı raporun bölümünü ve dosyada maliyet ya da fiyat
  sütunu olup olmadığını tutar (göç reporting 0002; eski dosyalar için isteyenin bugünkü hakkından
  hesaplanır, bugün indirilen hiçbir dosya kapanmaz). İndirmede yeniden denetlenir; yetki yoksa
  "Bu dosyayı indirme yetkiniz artık yok." döner. İş listesi ve ayrıntısı değişmez.
- **Denetim günlüğü süzmesi (§5.6):** her modül `access.py`'sinde kendi modelleri için gereken
  bölümü ve gizli alanları bildirir; süzme veritabanında yapılır (sayfa sayısı, arama, kayıt
  açma tutarlı), gizlenen notlar aramada eşleşmez. Personel kayıtları kendi bölümünü, olaylar
  Olaylar ve kazalar'ı, maliyet kayıtları Maliyetleri görür'ü, fiyat alanları ve satın alma onayı
  görevinin açıklaması Fiyatları görür'ü ister; yorum ve ekler bağlı oldukları kaydı izler.
  Kişiye özel ayar ve paket sürümü kayıtları yalnız admine görünür (izin listesindeki tek fark).
- **Kayıt paneli:** rol yolu kalktı; kendi okuma bölümünü bildirmeyen kayıt türü katalogdaki
  okuma bölümlerini izler (§5.1 tablosu), @bahsetme önerisi de.
- **Sistem:** kullanıcılar, saha tableti, sistem durumu ve kodlama sistematiği yalnız admin
  (`AdminOnly`). Giriş yapan herkese açık uçlar `SignedIn("neden")`, giriş istemeyen uçlar (sağlık,
  site bilgisi, giriş, çıkış, CSRF) yeni `Public("neden")` işaretini taşır. `HasRole`,
  `user_has_role` ve kod türlerinin `write_roles` alanı kaldırıldı.
- **Denetimler:** çekirdek, sistem durumu ve raporlar rol denetimi tarayıcısına ve uç nokta
  denetimine girdi; izinli satırlar gerekçeli (rol etiketleri, kullanıcının rol verisi, yetki
  hesabı, iki aşamalı doğrulama, son admin kuralı). Tarayıcı artık yalnız modülün kök
  `access.py`'sini atlar. Denetim günlüğü kuralında olmayan model `manage.py check`'te hata verir.
- **Kişiye özel ayar ve bağ testleri:** raporlar, denetim günlüğü, kayıt paneli ve sistem için.
- **Doğrulama:** backend 2513, ön yüz 654 test yeşil; mypy, ruff, `manage.py check`, göç ve şema
  temiz. Alan doğrulayıcıları eski ve yeni kodu karşılaştırdı (raporlar 8.523, denetim günlüğü
  ve kayıt paneli 26.468, sistem 20.974 durum); farklar yalnız izin listesi ve sahibin onayladığı
  madde. Bağımsız çapraz incelemenin bulgusu (tarayıcının atladığı dosya) düzeltildi.
- Açık iş: indirilemeyen dosyanın bağlantısı ön yüzde hâlâ görünür (8. adım).

## 2026-11-17 — Kişiye özel yetkiler: 7. adım (iş akışı)

- Adımın planı CUMHUR tarafından onaylandı ("Onaylıyorum, başla", 2026-11-17). Önce iki karar
  alındı (DECISIONS): kayda bağlı görevlerin denetim günlüğü kayıtları bağlı kaydı izler; tartım
  sapması ve ara kontrol reddi bildirimleri lot sayfasına bağlanır.
- **Kural yetkileri:** her görev, bildirim ve iptal kuralı gerektirdiği bölümü ve düzeyi
  bildirir (`workflow/rules.py`, `requires=`); iş akışı bunları açılışta çekirdeğin kayıt
  defterine yazar, çekirdek iş akışını import etmez. Kural kapsama testi her rolün paketinin
  kuralının yetkisini taşıdığını denetler.
- **Alıcılar:** görev ve bildirim alıcıları kuralın rolünün üyelerinden yetkisi olanlardır;
  yükten gelen kişiler (ör. siparişi açan) de süzülür (§8 madde 10), rapor isteyen süzülmez.
  İptal bildirimleri iptal edilen kaydın bölümünde Görür ister. Anlık (WebSocket) kitlesi aynı
  süzgeci kullanır.
- **Görevler (karar 5, §8 madde 6):** görevi görmek ve tamamlamak rol üyeliği ile kuralın
  yetkisini birlikte ister; üstlenmek tek başına hak vermez. "Tüm birimlerin görevleri" başka
  rollerin görevlerini gösterir ama tamamlatmaz. Satın alma onayı görevinin açıklaması Fiyatları
  görür'ü olmayana boş görünür, aramada da eşleşmez.
- **Sahip kararları:** görev kayıtları denetim günlüğünde bağlı kaydı izler (ör. olay); tartım
  sapması şarjın bulk lotuna, ara kontrol reddi numunenin lotuna bağlanır (olay sözleşmesine
  `output_lot` eklendi).
- **Kimse kalmıyor (§8 madde 9):** kullanıcının rolü kaydedilirken bir kuralı alabilecek kimse
  kalmıyorsa uyarı çıkar (kaydı engellemez); canlıya geçiş hazırlık listesine "Her görevi
  alabilecek biri var" maddesi ve sistem durumuna aynı satır eklendi (yalnız gösterilir, uyarı
  bildirimi göndermez).
- **Yetki değişti olayı (§8 madde 11):** rol gerçekten değiştiğinde (kullanıcı penceresi,
  komutlar, Django yönetim paneli) yayınlanır ve kişinin açık oturumlarına iletilir; ön yüzün
  buna göre yenilenmesi 8. adımdadır.
- **Denetimler:** iş akışı da girdi; 19 modülün hepsi uç nokta denetiminde ve rol denetimi
  tarayıcısında (plan §5.1). Kuralların rolleri görev yönlendirmesi olarak izinli.
- **Doğrulama:** backend 2704, ön yüz 655 test yeşil; mypy, ruff, `manage.py check`, göç, şema ve
  `access.gen.ts` temiz. Alan doğrulayıcıları eski ve yeni kodu karşılaştırdı; farklar yalnız
  izin listesindeki §8 madde 6 ve 10 hücreleri ve sahip kararları. Bağımsız çapraz inceleme
  (olay akışları, görev arayüzü, kapsama ve olay yayını) bulgu çıkarmadı.

## 2026-11-17 — Kişiye özel yetkiler: 8. adım (ön yüz)

- Adımın planı CUMHUR tarafından onaylandı ("Onaylıyorum, başla", 2026-11-17).
- **Tek kaynak:** ekrandaki her karar (menü, rota, sekme, düğme, alan, kayıt bağlantısı, arama,
  panolar) kişinin etkin yetkisinden (`me.access`) `can`, `canRead`, `useCan` ve `moduleVisible`
  ile verilir (`frontend/src/auth/access.ts`). Sayfa korumaları tek tabloda
  (`auth/pageAccess.ts`); rotalar ve kayıt bağlantıları aynı kurala bakar. Rol denetimi yalnız rol
  görünümünde kaldı: varsayılan sekme tercihi, bakımda sorumlu birim, yönetim panosu.
- **Yetkiniz yok sayfası** gereken yetkiyi "Modül › Bölüm (Düzey)" olarak söyler; yalnız rol
  eksikse satır çıkmaz.
- **Kayıt bağlantıları:** kişinin açamayacağı sayfaya giden bağlantı düz metin olur, "Kayda git"
  ve bildirim tıklaması yalnız açılabilen sayfaya gider (§8 madde 2).
- **Oturum tazeleme:** yetki değişince (`access.changed`) bütün sorgular yenilenir; pencereye
  dönünce ve 403 gelince `me` en fazla bir kez yenilenir.
- **Kişiye özel yetkide gizli 403 yok:** sekmesi görünmeyen sayfa ilk görünen sekmeye düşer,
  hiçbiri yoksa "Yetkiniz yok"; düğmeler backend'in istediği düzeyi ister (ör. satış siparişini
  onaylamak Onaylar); yalnız Değiştirir ya da yalnız Onaylar'ı olan kişi taslağı yeniden
  kaydetmeden onaylar; kendi ekranı olmayan bir bölüm (ör. Personel ayarları) modülün menüsünü
  tek başına açmaz.
- **Rapor indirme:** iş listesindeki indirme bağlantısı, dosyayı indirmek için eksik yetki yoksa
  görünür (`download_required`).
- **Plan §8 maddeleri 1-3:** rolsüz kullanıcı İSG ve Panolar ve raporlar'ı görmez (İndirmeler
  hariç), üst bandı nötr; yeni üretim ve dolum emri sayfaları yalnız emir açabilene açılır.
  İzin listesinde sabitlendi.
- **CLAUDE.md:** kural 12'deki geçiş cümlesi silindi; geçiş tamamlandı.
- **Doğrulama:** ön yüz 701, backend 2703 test yeşil; ESLint (uyarısız), Prettier, tsc,
  build, mypy, ruff, `manage.py check`, göç, şema ve `access.gen.ts` temiz. Alan doğrulayıcıları
  eski ve yeni kararları bütün rol birleşimleri için karşılaştırdı: fark yalnız izin listesindeki
  §8 maddeleri. Kişiye özel yetki denemelerinde bulunan beş sorun düzeltildi ve testlendi.
  Bağımsız çapraz inceleme (varsayılan rollerde eşdeğerlik, kişiye özel
  yetkide gizli 403, oturum tazeleme, backend ve sözleşmeler) tek bir bulgu sınıfı çıkardı: kendi
  ekranı olmayan bölümler menüyü açıyordu; düzeltildi (DECISIONS).

## 2026-11-18 — Kişiye özel yetkiler: 9. adım (Paket B, yetki ekranı)

- Adımın planı CUMHUR tarafından onaylandı ("Onaylıyorum, başla", 2026-11-17); planın açık
  bıraktığı dört iş kuralı önceden soruldu (DECISIONS 2026-11-17).
- **Sistem > Kullanıcılar > Yetkiler:** kişinin rolleri ve bölüm × düzey matrisi; her hücre
  kaynağını söyler (rol, rolü olan herkes, kişiye özel ekleme ya da kaldırma, düştü, etkisiz).
  Bağlı düzeyler ve ön koşullar kendiliğinden uygulanır; modül satırında "Yalnız görsün",
  "Bütün yetkileri kaldır" ve "Rol varsayılanına dön"; "Etkisiz ayarları temizle". Kaydetmeden
  önce sunucunun deneme hesabı özetler ve uyarır (görev ayrılığı, kapsam boşluğu, KVKK,
  iki aşamalı doğrulama, açık kayıtlar); gerekçe zorunlu; geçmiş silinmez ve ekranda görünür.
  Kaydedilmemiş değişiklikle sayfadan çıkarken sorar.
- **Kural katmanı:** `core.services.set_user_access` (tek yazma yolu, yalnız admin, sürüm
  belirteciyle eşzamanlılık denetimi, denetim günlüğü, `access.changed` ve kişiye "Yetkileriniz
  güncellendi" bildirimi). Roller de buradan değişir; kullanıcı düzenleme penceresi artık rol
  göndermez. Rol değişince işlemeyen kişiye özel ayarlar nedeniyle biter.
- **Rol yetkileri sekmesi** (paketler, tıklayınca "Kimde var?"), **"Kim neyi görür" raporu ve
  Excel'i** (LS-SIS-001), **Yetkilerim** sayfası (herkes kendi yetkisini ve kaynağını görür;
  "Yetkiniz yok" sayfasından ve bildirimden açılır). Kullanıcı listesinde kişiye özel ayar
  sayısı ve süzgeci.
- **CLAUDE.md §5:** rollerin ve kişiye özel yetkilerin yalnız bu ekrandan, gerekçeyle
  değiştirildiği cümlesi eklendi (plan §11).
- **Doğrulama:** backend 2870, ön yüz 751 test yeşil; mypy, ruff, ESLint, Prettier,
  tsc, build, `manage.py check`, göç, OpenAPI şeması ve `access.gen.ts` temiz. Kişiye özel ayar
  yokken davranış değişmez (sözleşme testleri, izin listesi yalnız 9. adımın yeni uçlarını ve
  sekmesini içerir). Paket doğrulayıcıları ve bağımsız çapraz inceleme (güvenlik, kural
  katmanı, ekran davranışı, sözleşmeler) bulguları düzeltildi ve testlendi.
- **Canlıya almadan önce:** admin ve yönetimde iki aşamalı doğrulama yeniden zorunlu olmalı
  (plan §8 madde 16) ve ortak tablet/hat hesabı sorusu (plan §12) yanıtlanmalı.
- **Sırada:** 10. adım (belgeler: KVKK, kılavuzlar, ekran görüntüleri).

## 2026-11-18 — Kişiye özel yetkiler: 10. adım (belgeler)

- Adımın planı CUMHUR tarafından onaylandı ("Onaylıyorum, başla", 2026-11-18). Planın §12'de
  10. adımdan önce sorulacak dediği iki soru yanıtlandı (DECISIONS 2026-11-18): şoför kimlik
  numarası bugünkü gibi kalır (tam numara yalnız irsaliye PDF'inde, belgeler düzeltildi);
  herkes kişisel hesapla girer, ortak hat ya da vardiya hesabı açılmaz.
- **KVKK.md:** teknik tedbir satırı bölüm ve düzey bazında; "Kim görür" sütunu bölüm ve
  varsayılan rol olarak yeniden yazıldı (müşteri ve tedarikçi iletişim bilgileri, firma bilgileri,
  şoför kimlik numarası, personel ve bordro, olaylar, denetim günlüğü, ekler); kişiye özel yetki
  değişiklikleri için yeni envanter satırı; veri yeri bulut sunucusu (D-21); iki aşamalı doğrulama.
- **Canlı kontrol listesi ve geçiş planı:** iki aşamalı doğrulamanın yetki ekranından önce yeniden
  açılması, panelde rollerin salt okunur olması, kişisel hesap, "Her görevi alabilecek biri var"
  ve Rol yetkileri Excel'inin gözden geçirilmesi.
- **Kılavuzlar:** admin'e "Kullanıcı yetkileri" bölümü; genel'e Yetkilerim, "Yetkiniz yok" ve
  "Yetkileriniz güncellendi"; yönetim, laboratuvar, satın alma ve sevkiyatta Onaylar yetkisi,
  yalnız yönetime verilebilen yetkiler ve irsaliye; geçişte kişisel hesap. Beş yeni ekran görüntüsü
  (yetki matrisi, kaydetme özeti, Rol yetkileri, Kimde var?, Yetkilerim), kullanıcı listesi
  yeniden çekildi; betikte kaydedilmiş bir kişiye özel ayar açılmaz.
- **Küçük kod işi (davranış değişmez):** irsaliye PDF'i tarayıcıda saklanmaz (`no-store`), PDF'in
  tam numarayı yazdığı ve açılışın günlüğe yalnız numara varken yazıldığı testlendi.
  `docs/YETKI-PAKETLERI.md` rol paketlerini `export_access --format=markdown` ile üretilen tablo
  olarak gösterir (ekrandaki G/D/O harfleriyle); CI güncelliğini denetler.
- **Doğrulama:** backend 2876, ön yüz 751 test yeşil; mypy, ruff, ESLint, Prettier, tsc,
  build, `manage.py check`, göç, şema ve `access.gen.ts` temiz. Belgeler dosya dosya ve
  çapraz olarak kodla karşılaştırıldı; bulunan uyuşmazlıklar düzeltildi.
- **Canlıya almadan önce:** admin ve yönetimde iki aşamalı doğrulama yeniden zorunlu olmalı
  (plan §8 madde 16).
- **Sırada:** Paket B'nin canlıya alınması (sahibin onayıyla); sonra Paket C (Faz B, ayrı onay).

## 2026-11-18 — Cari hesaplar (tedarikçi ve müşteri paneli)

- Plan `docs/plan/cari-hesaplar.md`; sahibin kararları ve uygulama kararları DECISIONS'ta
  (2026-11-18). Dal `claude/cari-hesap-paneli` (main 62a0d93'ten).
- **1. adım (ana veriler):** malzemeye KDV oranı (0/1/10/20, varsayılan 20), tedarikçi ve
  müşteriye vade (gün) ve KDV muaf; kart formları ve Excel içe aktarma (göç masterdata 0009).
- **2. adım (defter):** yeni `ledger` modülü; değiştirilmeyen cari hareket defteri (`CH-`),
  sevkiyat ve mal kabulün idempotent eşitlenmesi (olaylar, günlük kontrol, `sync_ledger`),
  elle kayıt, ters kayıtla iptal, fiyatı eksik sevkiyat satırına cari fiyatı; yetki bölümleri
  ve rol paketleri, denetim günlüğü kuralları; `assert_ledger_invariants()` (göç ledger 0001).
- **3-4. adım (okuma, API, çıktılar):** `/api/v1/ledger/customers|suppliers/`: süzgeçli sayfalı
  liste ve toplamlar, özet ve yaşlandırma, devreden bakiyeli ekstre, elle kayıt, iptal, fiyatı
  eksik belgeler, iade dekontu önerisi; ekstre ve liste Excel'i, mutabakat PDF'i (doküman
  kontrol bandıyla). Tutarlar Fiyatları görür'e bağlı.
- **5. adım (ekran):** menüde Cari hesaplar (`/cari-hesaplar`): Müşteriler / Tedarikçiler
  sekmeleri, cari ekstre sayfası (`/cari-hesaplar/<sekme>/<id>`), tahsilat/ödeme ve dekont
  girişi, iptal, fiyat girişi; yönetim, satın alma ve sevkiyat kılavuzları.
- **Canlıya alırken:** göçlerden sonra bir kez `python manage.py sync_ledger` (geçmiş sevkiyat
  ve mal kabuller cariye yazılır); açılış bakiyeleri ekrandan "Dekont / açılış" ile girilir.
- **Yetki sözleşmesi:** yeni model, uç nokta, belge türü (CH), çıktılar ve ön yüz sayfası izin
  listelerinde "plan dışı yeni ... : cari hesaplar (DECISIONS 2026-11-18)" kaydıyla bağlandı;
  hücreler gözlenen değere sabitlendi.
- **Doğrulama:** backend 2783, ön yüz 710 test yeşil; mypy, ruff, OpenAPI şeması (uyarısız),
  göç denetimi, `access.gen.ts`, ESLint, Prettier, tsc ve build temiz.

## 2026-11-19 — Müşteri sipariş takibi: A1 (Termin)

- Plan `docs/plan/musteri-siparis-takibi.md` (Paket A iç ekran, Paket B portal); sahibin
  kararları ve A1 uygulama kararları DECISIONS'ta (2026-11-19). Dal
  `claude/musteri-siparis-takibi` (main 47c4b15'ten).
- **A1:** siparişe Termin (`promised_date`, göç sales 0003); onayda zorunlu ve bugünden önce
  olamaz; onaylı / kısmen sevk edilmiş siparişte gerekçeli "Termini değiştir"
  (`POST /api/v1/sales/orders/{id}/promised-date/`, Satış siparişleri: Değiştirir), denetim
  günlüğü ve `sales_order.promised_date_changed` olayı; sipariş formu, onay penceresi, detay ve
  listede Termin.
- **Canlıya alırken:** göç yeterli; canlıdaki onaylı siparişlerde termin boş kalır (gecikme
  hesabında istenen teslim tarihi kullanılır, A2). Taslak siparişler onaylanırken termin ister.
- **Yetki sözleşmesi:** yeni uç nokta izin listesinde "yeni uç nokta: sipariş termini
  (DECISIONS 2026-11-19)" kaydıyla; hücreler gözlenen değere sabitlendi.
- **Doğrulama:** backend 2971 test (yetki sözleşmesi düzeltmesinden sonra sözleşme testleri
  ayrıca 24/24), ön yüz 763 test yeşil; mypy, ruff, göç denetimi, OpenAPI şeması (uyarısız),
  ESLint ve tsc temiz.

## 2026-11-19 — Müşteri sipariş takibi: A2 (takip okuma ve API)

- `GET /api/v1/sales/tracking/orders/` ve `/tracking/customers/`: açık siparişler (isteğe bağlı
  son 90 günde bitenler), vade (termin ya da istenen teslim), gecikme günü, satır başına sevk
  edilen / sevke planlanan / kalan (adet ve sipariş birimiyle), sevkiyatlar ve tutar; müşteri
  başına açık, geciken ve yakında vadesi gelen sipariş sayısı. Satış siparişleri: Görür.
- Plandan düzeltme: cari bakiye takip API'sinde değil, ekranda Cari hesaplar API'sinden (A3).
- **Doğrulama:** backend 2983 test yeşil; mypy, ruff, göç denetimi ve OpenAPI şeması (uyarısız)
  temiz. Ön yüz değişmedi (A3).

## 2026-11-19 — Müşteri sipariş takibi: A3 (ekran)

- Sevkiyat > "Sipariş takibi" sekmesi: açık siparişi olan müşteriler, seçilen müşterinin
  siparişleri (vade, gecikme rozeti, sevk / sipariş, tutar; satırlarda sevk edilen / planlanan /
  kalan ve sevkiyatlar), süzgeçler "Yalnız gecikenler", "Bu hafta vadesi gelenler", "Biten
  siparişleri de göster". Müşteri kartında "Açık siparişler" paneli.
- Cari bakiye seçili müşteride ve kartta, yalnız Müşteri carileri: Görür + Fiyatları görür olana.
- **Doğrulama:** ön yüz 769/769 Vitest (6 yeni), tsc ve ESLint temiz, değişen dosyalar Prettier
  temiz; eşlik anlık görüntüsü izin listesiyle yeşil. Backend değişmedi. Gerçek uygulamada elle
  bakılmadı.

## 2026-11-19 — Müşteri sipariş takibi: A4 (geciken teslim bildirimi)

- Günlük kontrolde yeni geciken siparişler tek uyarı bildiriminde sevkiyat ve yönetime (Satış
  siparişleri: Görür); her sipariş aynı vade için bir kez, termin değişince yeniden. Göç
  `sales 0004` (bildirilen vade alanı).
- **Doğrulama:** backend 2991 test (6 yeni; ilk tam turda 2984 geçti, kalan 7'si izin listesi
  düzeltmesinden sonra ayrıca yeşil), ruff, mypy, `makemigrations --check` temiz. Ön yüz değişmedi.
  Rol yönlendirme satırı rol denetimi izin listesine (ROUTING) eklendi.

## 2026-11-19 — Müşteri sipariş takibi: A5 (belgeler) — Paket A tamam

- Sevkiyat yardımı: onayda termin, "Termini değiştir", yeni "Sipariş takibi" bölümü, müşteri
  kartında açık siparişler. Yönetim yardımı: "Geciken teslimler". Yetki kataloğu §3.7: Satış
  siparişleri kapsamına sipariş takibi ve termin; yeni bölüm yok. Kılavuz resmi eklenmedi
  (canlıya alındıktan sonra).
- Paket A (A1-A5) bu dalda tamam; canlıya alma ayrı onayla ("canlıya al"). Göçler: sales 0003,
  0004. Paket B (portal) ayrı onayla.
- **Doğrulama:** ön yüz 769 test (tam turda bir personel testi yük altında zaman aşımına düştü,
  tek başına 19/19 yeşil), değişen yardım dosyaları Prettier temiz. Backend değişmedi.


## 2026-11-20 — Tedarikçi cari bakiyelerinin sıfırlanması (DECISIONS 2026-11-20)

- `ledger.services.supplier_closings` / `close_supplier_balances` ve `manage.py
  close_supplier_balances` (kuru çalıştırma varsayılan, `--apply` ile yazar, idempotent).
- Dönem notu: Tedarikçiler listesi ve cari sayfasında bilgi kutusu; cari listesi ve ekstre
  Excel'inde "Not" satırı; ekstre PDF'inde cari kutusunun altında. Müşteri tarafında not yok.
- Yardım: satın alma ve yönetim kılavuzlarına bir cümle. Göç yok.

## 2026-11-19 — Portal B1: portal hesabı ve varsayılan ret

- Yeni `portal` modülü: `PortalAccount` (müşteri ya da tedarikçi), admin uçları
  (`/api/v1/portal/accounts/`: aç, şifre sıfırla, kilit aç, pasife al, etkinleştir),
  `/api/v1/portal/me/`, varsayılan ret ara katmanı. `User.account_type` (göç core 0010, portal
  0001). Portal kullanıcısı rol/yetki almaz, çalışan listelerinde yok, bildirim kanalı kapalı,
  hareketsizlik 30 dk. CLAUDE.md güncellendi. Ekranlar B6'da.
- **Doğrulama:** backend 3019 test yeşil (28 yeni portal testi; geçit testi ara katman kaldırılınca kırmızı), ruff, `ruff format --check`, mypy, `makemigrations --check`, OpenAPI uyarısız. Ön yüz değişmedi.

## 2026-11-19 — Portal B2: müşteri portalı okumaları

- `/api/v1/portal/customer/`: siparişler, sevkiyatlar (planlananlar dahil), irsaliyenin müşteri
  nüshası (lotsuz, şoför TC'si maskeli, açılış denetimli), cari bakiye, ekstre ve PDF.
- **Doğrulama:** backend 3029 test yeşil (10 yeni; müşteri nüshası testi iç nüshayla
  kırmızı), ruff, `ruff format --check`, mypy, OpenAPI uyarısız. Ön yüz değişmedi.

## 2026-11-19 — Portal B3: tedarikçi portalı okumaları

- `/api/v1/portal/supplier/`: gönderilmiş satın alma siparişleri (teslim alınan/kalan, notlar,
  PDF), teslimatlar (kaydedilmiş mal kabuller), cari bakiye, ekstre ve PDF.
- **Doğrulama:** backend tam tur 3035 geçti, tek kırmızı B1'in "tedarikçi ucu henüz yok" testiydi
  (beklenen; 200'e güncellendi, portal + sözleşme 50/50). ruff, `ruff format --check`, mypy,
  OpenAPI uyarısız. Ön yüz değişmedi.

## 2026-11-19 — Portal B6: ekranlar (görüntüleme sürümü)

- `/portal` düzeni ve sayfaları: müşteri (Siparişlerim, Sevkiyatlar, Cari hesabım), tedarikçi
  (Siparişlerim, Teslimatlarım, Cari hesabım), Güvenlik. Sistem > Kullanıcılar'da "Portal
  hesapları" seçimi (aç, şifre sıfırla, kilit aç, pasife al / etkinleştir).
- **Doğrulama:** ön yüz 778 test, tam turda 777 geçti; düşen tek test (birim standart kodları) yük
  altında zaman aşımıydı, tek başına yeşil. 9 yeni portal testi. tsc, ESLint, Prettier temiz; eşlik
  25/25. Backend değişmedi. Gerçek uygulamada elle bakılmadı.

## 2026-11-20 — Portal B7: güvenlik ve belgeler (görüntüleme sürümü)

- Aydınlatma metni sayfası (`/aydinlatma`, taslak; giriş ekranında bağlantı), KVKK envanteri, canlı
  kontrol listesi (33-39), kurulumda alan adına geçiş, admin yardımında portal hesapları, duman
  testinde portal denetimleri.
- Görüntüleme sürümü (B1-B3, B6 okuma, B7 belgeler) bu dalda tamam. Canlıya almadan önce: alan adı
  (DNS A kaydı) ve aydınlatma metninin hukuk onayı. İkinci sürüm: B4 sipariş talebi, B5 e-posta.
- **Doğrulama:** ön yüz 779/779 (aydınlatma testi yeni), tsc, ESLint, Prettier temiz; eşlik
  25/25. Duman testi betiği sözdizimi temiz; çalıştırılması CI'da (yerel yığın ana sürümde).

## 2026-11-20 — Portal B4: müşterinin sipariş talebi

- Müşteri portalında Yeni talep / Taleplerim (geri çekme); Sevkiyat > Portal talepleri (siparişe
  çevir: taslak sipariş; reddet: gerekçeli); "Portal talebi incele" görevi. Göç portal 0002.
  Portal adresi alan adı olana kadar bugünkü adres (DECISIONS 2026-11-20).
- **Doğrulama:** backend 3056 test yeşil (14 yeni talep testi; ardından içe aktarma sırası ve bir test tip uyarısı düzeltildi, ilgili testler yeniden yeşil), ruff, `ruff format --check`, mypy, `makemigrations --check`, OpenAPI uyarısız; ön yüz 787/787 (7 yeni talep testi), tsc, ESLint, Prettier temiz, eşlik yeşil. Gerçek uygulamada elle bakılmadı.

## 2026-11-20 — Portal B5: müşteriye e-posta

- Sipariş onaylandı ve sevk edildi e-postaları (fiyatsız, portal bağlantılı), Celery ile gönderim
  ve 3 deneme, `portal.OutboundEmail` günlüğü, başarısızlıkta admin bildirimi, Güvenlik sayfasında
  e-posta tercihi. Göç portal 0003. Canlıda SMTP tanımlanana kadar e-posta gönderilmez.
- **Doğrulama:** backend pytest 3066 geçti (1 atlandı); ruff, format, mypy, göç ve OpenAPI şeması temiz; ön yüz Vitest 790/790, ESLint, Prettier ve tsc temiz. Gerçek SMTP ile denenmedi (canlıda SMTP yok).

## 2026-12-07 — Ana veri kodunu sistem verir

- Biçimi etkin türde yeni kayıt formunda kod alanı kapalı; kodu kaydederken sistem verir, verilen
  kod bildirimde yazar. API'de yazılan kod `code_automatic` ile reddedilir; Excel içe aktarma ve
  servisler değişmedi. Kararlar DECISIONS "2026-12-07 — Ana veri kodunu sistem verir".

## 2026-12-10 — Android uygulaması A1: iskelet, giriş ve imzalı test APK'sı

- `mobile/`: React Native + TypeScript (Expo SDK 58), uygulama kimliği `com.inncos.erp`, INNCOS
  simgesi. Giriş (iki aşamalı doğrulama kodu dahil; portal hesabı reddedilir), ana ekran (roller,
  okunmamış bildirim sayısı, açık görevlerim), web ekranları (uygulama içinde, aynı oturumla, yalnız
  sunucunun sayfaları), çıkış. Oturum + CSRF web ile aynı; hareketsizlik başlığı gönderilir.
- Release imzası depo dışındaki anahtarla (`plugins/withReleaseSigning.js`); ayar yoksa derleme
  durur. CI'a `mobile` işi (ESLint, Prettier, tsc, Jest) eklendi; APK CI'da derlenmez.
- Plan `docs/plan/ANDROID-uygulama.md`, kararlar DECISIONS "2026-12-10 — Android uygulaması".
- **Doğrulama:** `mobile` Jest 18/18, ESLint, Prettier, tsc temiz. İmzalı APK (`scripts/build-apk.ps1`,
  0.1.0, versionCode 1, Android 7.0+, 4 ABI) apksigner ile doğrulandı; emülatörde (Pixel 7 Pro)
  kuruldu, açıldı, canlı sunucuya ulaştı (oturum yok → giriş ekranı) ve var olmayan kullanıcıyla
  denenen girişte sunucunun "Kullanıcı adı veya şifre hatalı." yanıtı geldi (CSRF ve köken denetimi
  geçiyor). Gerçek hesapla giriş, 2FA ve web ekranları cihazda denenmedi (hesap bilgisi yok).
  Derleme bu makinede CMake 3.31.6 (SDK) ve `C:\inncos-ndk` NDK kopyası gerektirdi (mobile/README.md).
- **Görsel dil (0.2.0, versionCode 2):** sahibin seçtiği tasarıma göre koyu tema, yeşil ışıma, cam
  kartlar, beyaz hap düğme ve altta yüzen menü (ana sayfa, görevlerim, web ekranları, çıkış); ana
  ekranda rol halkaları ve görev kartları. Kararlar DECISIONS "2026-12-10 — Android uygulamasının
  görsel dili". Yeni bağımlılıklar: `expo-linear-gradient`, `@expo/vector-icons` (+ `expo-font`,
  `expo-asset`).

## 2026-12-10 — Android uygulaması A1b: web görünümü kalktı, yerel görevler/bildirimler/hesabım

- Sahibin kararıyla uygulamada web görünümü yok (`react-native-webview` kaldırıldı); plan "tümü
  yerel, zamanla" olarak genişledi (A10 yönetici ekranları, A11+ diğer modüller). Kararlar
  DECISIONS "2026-12-10 — Android uygulamasında web görünümü yok".
- Altta yüzen menü: Ana sayfa, Görevlerim, Bildirimler (okunmamış rozeti), Hesabım; donanım geri
  tuşu ana sayfaya döner.
- Görevlerim: sayfalı liste, "Üstlen", notlu "Tamamla" (yetki ve durum sunucuda). Bildirimler:
  tümü/okunmamış, dokununca okundu, "Tümünü okundu say". Hesabım: şifre değiştirme, iki aşamalı
  doğrulama kurulumu (QR, gruplu anahtar, cihazdaki doğrulayıcıda açma, kurtarma kodları), rol
  istemiyorsa kapatma, çıkış. Geçici şifre ya da zorunlu 2FA'da yalnız Hesabım açılır (menü yok).
- Sunucuda değişiklik yok. Yeni bağımlılık: `react-native-svg` (QR).
- **Doğrulama:** `mobile` Jest 24/24, ESLint, Prettier, tsc temiz; APK 0.3.0 (versionCode 3).

## 2026-12-10 — Android uygulaması A2: barkod okutma (el terminali ve kamera)

- Menüye "Okut" sekmesi: el terminali klavye modunda okutur (ekran klavyesi açılmaz, istenirse
  düğmeyle açılır), "Kamerayla okut" `expo-camera` ile (Code 128/GS1-128, QR, DataMatrix, EAN-13,
  ITF-14; aynı kod bir kez işlenir). Kod `/api/v1/inventory/scan/` ile sunucuda çözülür; bulununca
  kısa, bulunamayınca iki uzun titreşim ve sunucunun mesajı.
- Sonuç: tek lotta lot kartı (durum, malzeme türü, SKT, tehlikeli madde, kaynak, tedarikçi,
  lokasyon bakiyeleri ve toplam); aynı numaralı birden çok lotta seçim; lokasyon, malzeme (koli
  GTIN'inde koli içi miktar) ve palet özeti; eski kod ve GS1 uyarıları.
- Sunucuda değişiklik yok. Yeni bağımlılık: `expo-camera`; izin: CAMERA (RECORD_AUDIO engelli).
  Karar DECISIONS "2026-12-10 — Android uygulamasında barkod okutma (A2)".
- **Doğrulama:** `mobile` Jest 33/33, ESLint, Prettier, tsc temiz; APK 0.4.0 (versionCode 4).

## 2026-12-10 — Android uygulaması A3: depo ekranları (mal kabul, transfer, sayım)

- Ana sayfada yetkiye göre "Depo işlemleri" kutucukları (`me.access`: inventory.receipts,
  inventory.stock Değiştirir, inventory.adjustments); "Lot sorgula" Okut sekmesini açar. Alt
  sayfalarda geri düğmesi ve donanım geri tuşu bir üst sayfaya döner.
- Mal kabul: açık taslak listesi; yeni/taslak kabulde tedarikçi, tarih, irsaliye no, karantina ve
  depo lokasyonu (sunucuda aramalı seçim), satırlar (malzeme seçimi ya da okutma; yalnız hammadde
  ve ambalaj, temel birim varsayılan), taslak kaydı (POST/PATCH), onaylı "Kabulü kaydet" (açılan
  lotlar ve durumları gösterilir), gerekçeli iptal. Fiyat alanları gönderilmez (web'de).
- Transfer: lot okutma (aynı numarada birden çok lotta seçim), kaynak bakiyeden seçim, hedef
  lokasyon okutma ya da seçim, miktar varsayılanı tüm bakiye; `/inventory/transfers/`.
- Sayım: lokasyon ve lot okutma, lokasyondaki sistem miktarı, sayılan miktar ve neden, fark
  gösterimi; aynı lot+lokasyon iki kez eklenmez; taslak; "Sayımı kaydet" yalnız Onaylar yetkisinde
  görünür (Karar D-3); iptal.
- Türkçe miktar girişi ("1.250,5") ve GG.AA.YYYY tarih çözümü; API istemcisine PATCH eklendi.
- Sunucuda değişiklik yok.
- **Doğrulama:** `mobile` Jest 46/46, ESLint, Prettier, tsc temiz; APK 0.5.0 (versionCode 5).

## 2026-12-10 — Android uygulaması A4: üretim (malzeme hazırlama, şarj ve tartım)

- Ana sayfada yetkiye göre "Üretim" kutucukları: Malzeme hazırlama (production.prep Değiştirir),
  Şarj ve tartım (production.batches Değiştirir).
- Malzeme hazırlama: onaylı ve hazırlanan emirler; emirde ihtiyaç satırları (gereken, hazırlanan,
  kalan, hazır/eksik), FEFO önerisinden seçme ya da lot okutma (ham metin, GS1 dahil), miktar
  varsayılanı kalan; hazırlanan lotlar; "Malzeme hazır". Su ve yeniden işlenen lot satırları
  hazırlanmaz.
- Şarj ve tartım: malzemesi hazır ve üretimdeki emirler; emirde şarjlar, kalan üretim, "Şarjı
  başlat" (önerilen miktar). Şarjda terazi seçimi (cihazda AsyncStorage ile hatırlanır; süresi
  geçmiş ya da arızalı terazi seçilemez), satır durumları (bekliyor/eksik/tamam/fazla), tartım
  (kullanılabilir lottan seçme ya da okutma, gerçek miktar; birikimli miktar toleransı aşarsa not
  zorunlu, su terazisiz), tartım geçmişi, "Şarjı bitir" (çıkan miktar), tartımsız şarjı iptal.
- API istemcisi dizi parametreyi tekrarlanan anahtarla gönderir (`status=A&status=B`).
- Sunucuda değişiklik yok. Yeni bağımlılık: `@react-native-async-storage/async-storage`.
- **Doğrulama:** `mobile` Jest 54/54, ESLint, Prettier, tsc temiz; APK 0.6.0 (versionCode 6).

## 2026-12-10 — Android uygulaması A5: dolum (ambalaj hazırlama, dolum hattı)

- Ana sayfada yetkiye göre "Dolum" kutucukları: Ambalaj hazırlama (filling.prep Değiştirir), Dolum
  hattı (filling.runs Değiştirir).
- Ambalaj hazırlama: onaylı, hazırlanan ve ambalajı hazır emirler; ambalaj satırları (gereken,
  hazırlanan, kalan, hazır/eksik), FEFO önerisinden seçme ya da okutma, "Ambalaj hazır". Hazırlama
  penceresi üretimle ortak (`PickSheet`), emir listesi ortak (`OrderList`, kart dönüştürücüyle).
- Dolum hattı: ambalajı hazır ve dolumdaki emirler; partiler, "Partiyi başlat", "Dolumu bitir"
  (açık parti yok, en az bir parti bitmiş). Partide bulk tüketimi (tank lotu okut ya da seç,
  miktar), ambalaj lotu okutma (okuyucu ya da hattaki stoktan dokunarak; malzeme başına okutuldu
  işareti), fire (mamul adet, ambalaj ya da bulk lotlu; neden listeden, "Diğer"de not zorunlu),
  "Partiyi bitir" (sağlam adet, tam sayı), kaydı olmayan partiyi gerekçeyle iptal.
- Sunucuda değişiklik yok.
- **Doğrulama:** `mobile` Jest 64/64, ESLint, Prettier, tsc temiz; APK 0.7.0 (versionCode 7).

## 2026-12-11 — Android uygulaması A6: sevkiyat (toplama, yükleme, sevk onayı)

- Ana sayfada yetkiye göre "Sevkiyat" kutucuğu: Toplama ve yükleme (sales.picking Değiştirir ya da
  sales.shipments Onaylar).
- Liste: planlanan, toplanan ve yüklenen sevkiyatlar (müşteri, sipariş, tarih, araç). Emir listesi
  ortak (`OrderList`, boş liste metni parametreli).
- Sevkiyatta satırlar (sipariş, toplanan, kalan, tamam), müşterinin raf ömrü şartı; satıra dokununca
  öneri (rezerve lotlar önce, sonra SKT; raf ömrü yetersiz işaretli), okutma ya da seçme, miktar
  (varsayılan kalan). Rezerve olmayan lotta (`lot_not_reserved`) gerekçe alanı açılır, gerekçeyle
  yeniden gönderilir. Okutulan lotlar ve notla geri alma; "Yükleme tamam".
- Sevk onayı (sales.shipments Onaylar): araç plakası, şoför adı, taşıyıcı (değiştiyse önce
  kaydedilir), "Sevki onayla". Şoför TC kimlik no, irsaliye, planlama ve iptal web'de.
- Sunucuda değişiklik yok.
- **Doğrulama:** `mobile` Jest 70/70, ESLint, Prettier, tsc temiz; APK 0.8.0 (versionCode 8).

## 2026-12-11 — Android uygulaması A7: Zebra etiket basımı (cihazdan)

- Backend: etiket uç noktalarına (lot, koli, mal kabul, palet) `printer` parametresi (yalnız ZPL):
  yazıcının dpi'ı ile çizim ve "Etiket cihazdan yazdırıldı" denetim kaydı
  (`masterdata.services.record_device_print`; pasif/ZPL olmayan yazıcı reddedilir). Yeni uç nokta
  yok, göç yok.
- Uygulama: `react-native-tcp-socket` ile ZPL'in yazıcıya cihazdan gönderimi (8 sn zaman aşımı,
  ulaşılamazsa Türkçe uyarı); yazıcı seçimi (Ana veriler > Yazıcılar, aktif ZPL) cihazda
  hatırlanır. Hesabım'da "Etiket yazıcısı" ve cihazda üretilen "Deneme etiketi". Basım düğmeleri:
  Okut'taki lot kartında lot ve (mamulde) koli etiketi, kaydedilen mal kabulde lot etiketleri, biten
  dolum partisinde koli etiketi; kopya 1-100.
- Canlıya alınana kadar canlı sunucu `printer` parametresini yok sayar (203 dpi, denetim kaydı yok).
- **Doğrulama:** `mobile` Jest 78/78, ESLint, Prettier, tsc temiz; backend pytest 3079 yeşil
  (geri çağırma performans testi APK derlenirken süre aştı, tek başına yeşil), ruff ve mypy temiz;
  APK 0.9.0 (versionCode 9). Gerçek yazıcıyla deneme fabrikada.


## 2026-12-11 — Android uygulaması A8: anlık bildirim (Firebase)

- Backend: `workflow.PushDevice` (göç workflow 0002), `POST /api/v1/workflow/push-devices/` (kaydet)
  ve `.../unregister/` (sil), `workflow.push` (FCM HTTP v1, `google-auth` hizmet hesabı jetonu),
  `notify` commit sonrası `workflow.send_push` Celery işini kuyruğa alır; yalnız başlık gider,
  geçersiz jeton ve pasif kullanıcının cihazı silinir. `FCM_SERVICE_ACCOUNT_FILE` boşsa kapalı.
  Yetki sözleşmesi: iki uç nokta ve model izin listesine (DECISIONS 2026-12-11), model sayısı 131.
- Uygulama: `expo-notifications`; girişte izin ve cihaz kaydı, çıkışta kaydı silme (oturum
  kapanmadan), Hesabım'da "Anlık bildirimler" (aç/kapat, izin yoksa cihaz ayarları), bildirime
  dokununca Görevlerim ya da Bildirimler. `google-services.json` derleme bilgisayarında
  (`app.config.js`, `build-apk.ps1`); yoksa APK bildirimsiz derlenir.
- Kurulum: KURULUM §15 (Firebase projesi, sunucuda `secrets/fcm.json`, `.env.prod`).
- **Doğrulama:** `mobile` Jest 84/84, ESLint, Prettier, tsc temiz; backend workflow + yetki
  sözleşmesi 319 yeşil, ruff ve mypy temiz. Firebase dosyaları gelmeden gerçek bildirim denenmedi.

## 2026-12-13 — Android uygulaması A9: dağıtım ve güncelleme

- Backend: `core.mobile_app` (yayın bilgisi, imzalı indirme jetonu), `publish_mobile_app` komutu,
  `/api/v1/site/` yanıtında `mobile_app`, herkese açık `GET /api/v1/mobile-app/download/`
  (sahibin kararıyla, DECISIONS 2026-12-13). Yetki sözleşmesi: uç nokta izin listesine. Göç yok.
- Web: giriş sayfasında ve kullanıcı menüsünde "Android uygulamasını indir (<sürüm>)" (yayınlanmış
  sürüm varsa).
- Uygulama 0.11.0: açılışta/öne gelince sürüm denetimi, ana sayfada "Yeni sürüm var" şeridi,
  "Güncelleme gerekli" ekranı (girişsiz de), Hesabım'da "Uygulama sürümü"; indirme telefonun
  tarayıcısında.
- Yayınlama: `mobile/scripts/publish-apk.ps1` (KURULUM §16); sabitleme anlatımı `mobile/README.md`.

## 2026-12-13 — Android uygulaması A10 (1. bölüm): panolar ve izlenebilirlik

- Sahibin kararı: web ekranlarının tamamı A10-A19 paketleriyle uygulamaya (DECISIONS 2026-12-13).
- Uygulama 0.12.0: ana sayfada "Yönetim" kutucukları. **Panolar**: `/reporting/dashboards/`
  (rolüne açık panolar) ve pano verisi; yönetim panosunda bekleyen onaylar, dikkat gerektirenler
  (web'deki kurallar), bugün/hafta üretimi, 14 günlük üretim grafiği, stok değeri, fire ve duruş,
  birimlerin iş yükü, açık emirler, kritik stok, SKT'si dolan lotlar; depo, laboratuvar, üretim
  (tanklar) ve sevkiyat panoları; dakikada bir yenilenir. **İzlenebilirlik**: geri / ileri izleme
  ağacı ve geri çağırma simülasyonu (özet, müşteriler, stok, sevkiyatlar, etkilenen lotlar); lot
  okutularak ya da aranarak seçilir; Okut ekranındaki lot kartında "Geri izle / İleri izle"
  (İzlenebilirlik: Görür olana).
- Ortak: `useLoad` (yükleme, hata, oturum düşmesi, dönemsel yenileme), `formatFixed`,
  `formatMinutes`, `searchLots`.
- Sunucu ve web değişmedi.
- **Doğrulama:** `mobile` Jest 104/104, ESLint, Prettier, tsc temiz; APK 0.12.0 emülatörde açıldı.

## 2026-12-13 — Android uygulaması A10 (2. bölüm): onaylar ve satış siparişleri

- Uygulama 0.13.0: "Yönetim" kutucuklarına **Onaylar** (şartlı kabul kararını onaylama / ret
  notuyla reddetme; yönetim onayındaki satın alma siparişini satırları ve onay limitiyle görüp
  onaylama ya da gerekçeyle taslağa geri gönderme) ve **Satış siparişleri** (açık / tümü, yalnız
  eksikli, arama; ayrıntıda satır ilerlemesi, eksik ve sevkiyatlar; salt okunur). Kutucuklar ve
  düğmeler web'deki bölüm yetkileriyle görünür; denetim sunucuda.
- Sunucu ve web değişmedi. A10 tamamlandı; sırada A11 (kalite).
- **Doğrulama:** `mobile` Jest 111/111, ESLint, Prettier, tsc temiz; APK 0.13.0 emülatörde açıldı.

## 2026-12-14 — Android uygulaması A11: kalite kontrol

- Uygulama 0.14.0, ana sayfada "Kalite" kutucukları (web'deki bölüm yetkileriyle):
  **Numuneler** (kuyruk ve tüm numuneler; sonuç girişi, gerekçeli düzeltme, spesifikasyon atama,
  karar, iptal, bekleyen şartlı kabulün onayı), **Spesifikasyonlar** (yeni, taslak satırları,
  onay, yeni sürüm) ve **Test tanımları** (yeni / düzenle, otomatik kod, pasife al). Okut
  ekranındaki lot kartına lotun numuneleri ve "Numune aç" eklendi.
- Sunucu ve web değişmedi; uygulamanın istemcisine DELETE eklendi (spesifikasyon satırı kaldırma).
- Kalan: analiz sertifikası PDF'i A17'de (dosya paylaşımı), yeniden işleme emri A12'de.
- **Doğrulama:** `mobile` Jest 131/131, ESLint, Prettier, tsc temiz; APK 0.14.0 emülatörde açıldı.

## 2026-12-14 — Android uygulaması A12: depo, üretim ve dolum kalanları

- Uygulama 0.15.0. Depo: **Stok sorgu**, **Lotlar** ve lot ayrıntısı (hareketler, gerekçeli ters
  kayıt, elle serbest bırakma / bloke, transfer, izleme, etiket, kalite, yeniden işleme emri);
  mal kabul ve sayımda tüm belgeler. Üretim: **Üretim emirleri** (yeni / taslak, onay, iptal,
  yeniden işleme düzeltme listesi; şarj başlatmada tank temizlik / duruş denetimi). Dolum:
  **Dolum emirleri** (yeni / taslak, onay, iptal, dolumu geri alma) ve **Ambalaj reçeteleri**.
- Sunucu ve web değişmedi.
- Kalan (web'de): açılış stoku Excel aktarımı, dolum tüketim raporu tablosu, lot maliyeti ve
  palet (A17), şarjda tank değiştirme ve temizlik kaydı (A15).
- **Doğrulama:** `mobile` Jest 153/153 (iki kez), ESLint, Prettier, tsc temiz; APK 0.15.0
  emülatörde açıldı.

## 2026-12-14 — Android uygulaması A13: satış, iadeler, portal talepleri

- Uygulama 0.16.0. **Satış siparişleri**: yeni / taslak, onay (termin zorunlu), termin
  değişikliği, eksikleri ve lot bazında rezervasyon, rezervasyon bırakma, sevkiyat planı,
  kapatma, iptal. **Sevkiyatlar** listesi; sevkiyatta araç ve şoför (TC no), iptal.
  **Müşteri iadeleri** (taslak, teslim alma, iptal, imha). **Portal talepleri** (siparişe
  çevirme, ret). **Sipariş takibi** (müşteriler, siparişler, müşteri kartı, sevk edilen lotlar).
- Sunucu ve web değişmedi.
- Kalan (web'de): irsaliye PDF'i (A17), müşteri cari bakiyesi (A14).
- **Doğrulama:** `mobile` Jest 182/182, ESLint, Prettier, tsc temiz; APK 0.16.0 emülatörde
  açıldı.

## 2026-12-14 — Android uygulaması A14: satın alma ve cari hesaplar

- Uygulama 0.17.0. **Satın alma**: talepler, öneriden talep, siparişler, sipariş formu (bağlı
  açık talepler), onaya gönderme, onay, taslağa geri gönderme, tedarikçiye gönderme, siparişten
  taslak mal kabul, kalanı kapatma, iptal; beklenen teslimatlar, tedarikçi performansı, ayarlar.
  **Cari hesaplar**: müşteri / tedarikçi listesi ve toplamlar, bakiye ve yaşlandırma, ekstre,
  tahsilat / ödeme / dekont / açılış, ters kayıtla iptal, fiyatı eksik sevkiyata fiyat.
- Sunucu ve web değişmedi.
- Kalan (web'de): satın alma siparişi PDF'i, cari Excel ve mutabakat PDF'i (A17).
- **Doğrulama:** `mobile` Jest 209/209, ESLint, Prettier, tsc temiz; APK 0.17.0 emülatörde
  açıldı.

## 2026-12-14 — Android uygulaması A15: bakım ve İSG

- Uygulama 0.18.0. **Bakım**: iş emirleri (yeni, başlatma, kontrol listesiyle tamamlama,
  kalibrasyon sonucu, iptal, yedek parça), arıza bildirimi, duruşlar ve özet, bakım planları,
  kalibrasyon durumu, ürün geçişi kuralları, ayarlar; şarj başlatırken tank seçimi ve temizlik
  kaydı. **İSG**: olaylar, olay bildirimi, inceleme / kapatma / iptal, GBF arşivi ve eksik raporu,
  tehlike bilgileri, H/P ifadeleri, depolama limitleri ve doluluk, atık ve lisanslı firmalar,
  özet, ayarlar.
- Sunucu ve web değişmedi (mobil istemciye PUT eklendi).
- Kalan (web'de): GBF dosyası yükleme, olay ekleri, Excel çıktıları (A17).
- **Doğrulama:** `mobile` Jest 231/231, ESLint, Prettier, tsc temiz; APK 0.18.0 emülatörde
  açıldı.

## 2026-12-14 — Android uygulaması A16: ana veriler ve reçeteler

- Uygulama 0.19.0. **Ana veriler**: on kayıt türü için liste, kayıt formu (kod önerisi /
  otomatik kod, GTIN önerisi ve kilidi), pasife alma; malzeme tehlike bilgisi, lokasyon etiketi,
  yazıcı deneme etiketi; firma bilgileri ve etiket ayarları. **Reçeteler**: liste, reçete kartı,
  sürüm (satır ve adım düzenleme, onay, kopya, karşılaştırma, ölçekleme).
- Sunucu ve web değişmedi.
- Kalan (web'de): ana veri ve reçete Excel içe aktarması.
- **Doğrulama:** `mobile` Jest 246/246, ESLint, Prettier, tsc temiz; APK 0.19.0 emülatörde
  açıldı.

## 2026-12-14 — Android uygulaması A17: maliyet ve raporlar

- Uygulama 0.20.0. **Maliyet**: lot maliyetleri, lot maliyeti (sürümler, yeniden hesap), maliyet
  raporları (Excel), gider oranları, standart maliyetler. **Raporlar** ve **İndirmeler** (Excel /
  PDF, büyük rapor arka planda). Dosyalar telefonda paylaşım penceresiyle açılır (yeni paketler
  `expo-file-system`, `expo-sharing`; depolama izni yok).
- Personel maliyeti A18'e kaldı. Sunucu ve web değişmedi.
- **Doğrulama:** `mobile` Jest 260/260, ESLint, Prettier, tsc temiz; APK 0.20.0 emülatörde açıldı.

## 2026-12-15 — Android uygulaması A18: personel ve bordro

- Uygulama 0.21.0. **Personel kartları** (liste, kart, açma / düzenleme, işten ayrılış ve yeniden
  başlama, özlük belgeleri: cihazdan yükleme, açma, gerekçeyle kaldırma, geçmiş), **puantaj** (ay
  çizelgesi, gün ve aralık girişi, Excel, ay onayı / yeniden açma), **tatil takvimi** ve puantaj
  ayarları, **ücretler**, **bordro** (ay hazırlığı, brütten nete, işveren maliyeti, mali müşavir
  rakamları, ek ödeme ve kesintiler, onay, yeniden açma, ödeme tarihi, onay geçmişi, çıktılar,
  kişi dökümü ve kişi başına devir, parametreler) ve **personel maliyeti** (Maliyet altında).
- Belge yükleme Android dosya seçicisiyle (`expo-file-system` `File.pickFileAsync`; yeni paket ve
  izin yok); API istemcisine çok parçalı form yükleme eklendi.
- Web'de kalan: bordro kalemlerinde toplu ekleme ve geçen aydan kopyalama, toplu devir penceresi
  (Excel'den yapıştırma). Sunucu ve web değişmedi.
- **Doğrulama:** `mobile` Jest 274/274, ESLint, Prettier, tsc temiz.

## 2026-12-15 — Android uygulaması A19: sistem ve yardım

- Uygulama 0.22.0. **Sistem** (yalnız sistem yöneticisi): sistem durumu ve yedekler, kullanıcılar
  (çalışanlar ve portal hesapları; hesap açma, düzenleme, kilit, 2FA ve şifre sıfırlama, pasife
  alma), kişinin yetkileri (roller, modül ve bölüm düzeyleri, toplu işlemler, sunucu ön izlemesi ve
  gerekçeyle kayıt, geçmiş), rol yetkileri ("kimde var?", Excel), kodlama sistematiği (biçimler,
  GS1, çıktılar ve revizyonlar, kod göçü ve geri alma, geçmiş), bu cihaz (saha tableti).
  **Yardım** (herkes): rol bazında kılavuzlar.
- Yetki kataloğu ve kılavuzlar web'den kopyalanır (`mobile/scripts/sync-web.mjs`), testler farkı
  yakalar; kişi yetkileri hesabı web'deki `matrix.ts`'in aynısı, web'in matris testleri mobilde de
  çalışır. Web'de kalan: kişi yetkilerinde sütun onay kutuları ve kaydetme özetindeki menü farkı.
- Böylece web'deki ekranların tamamı (portal ve Canlıya geçiş hariç) Android'de. Sunucu ve web
  değişmedi.
