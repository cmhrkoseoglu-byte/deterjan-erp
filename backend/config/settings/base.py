"""Tüm ortamlar için ortak ayarlar. Değerler ortam değişkenlerinden / .env'den okunur."""

from pathlib import Path

import environ
from celery.schedules import crontab

BASE_DIR = Path(__file__).resolve().parent.parent.parent  # backend/
REPO_DIR = BASE_DIR.parent

env = environ.Env()
# Docker dışında çalışırken depo kökündeki .env okunur; Docker'da değişkenler env_file ile gelir.
environ.Env.read_env(REPO_DIR / ".env", overwrite=False)

SECRET_KEY = env("DJANGO_SECRET_KEY")
DEBUG = env.bool("DJANGO_DEBUG", default=False)
ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS", default=["localhost", "127.0.0.1"])
CSRF_TRUSTED_ORIGINS = env.list("DJANGO_CSRF_TRUSTED_ORIGINS", default=[])

INSTALLED_APPS = [
    "apps.core.admin_config.ERPAdminConfig",  # django.contrib.admin; giriş sınırı ve 2FA
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # Üçüncü taraf
    "rest_framework",
    "django_filters",
    "drf_spectacular",
    "channels",
    # Proje modülleri
    "apps.core",
    "apps.masterdata",
    "apps.recipes",
    "apps.inventory",
    "apps.production",
    "apps.quality",
    "apps.filling",
    "apps.sales",
    "apps.returns",
    "apps.ledger",
    "apps.traceability",
    "apps.costing",
    "apps.purchasing",
    "apps.maintenance",
    "apps.hse",
    "apps.personnel",
    "apps.reporting",
    "apps.ops",
    "apps.golive",
    "apps.workflow",
    "apps.portal",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "apps.core.context.RequestContextMiddleware",
    "apps.core.middleware.SessionSecurityMiddleware",
    # Portal kullanıcısı yalnız giriş ve portal uç noktalarını açar (varsayılan ret).
    "apps.portal.middleware.PortalGateMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
AUTH_USER_MODEL = "core.User"
# nginx arkasında istemci IP'si X-Real-IP başlığından okunur (denetim günlüğü için).
# Backend doğrudan dışarı açılırsa False yapılmalıdır.
TRUST_X_REAL_IP = env.bool("DJANGO_TRUST_X_REAL_IP", default=True)
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        # Proje şablonları (ör. yönetim paneli giriş sayfasına doğrulama kodu alanı) önce gelir.
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

DATABASES = {"default": env.db("DATABASE_URL")}

# Şifre politikası (Faz 5): en az 10 karakter, harf ve rakam, kullanıcı bilgisine benzemeyen,
# yaygın olmayan. Yalnızca yeni ve değişen şifrelere uygulanır.
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": env.int("PASSWORD_MIN_LENGTH", default=10)},
    },
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
    {"NAME": "apps.core.validators.LetterAndDigitValidator"},
]
# Kilitli kullanıcı adıyla şifre denenmez (core.security).
AUTHENTICATION_BACKENDS = ["apps.core.backends.LockoutModelBackend"]

LANGUAGE_CODE = "tr"
TIME_ZONE = "Europe/Istanbul"
USE_I18N = True
USE_TZ = True

STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "/media/"
MEDIA_ROOT = env("MEDIA_ROOT", default=str(BASE_DIR / "media"))

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Redis / Channels / Celery
REDIS_URL = env("REDIS_URL", default="redis://localhost:6379/0")

# channels_redis kanalı Redis'te 5 sn bekleyerek dinler (BZPOPMIN). redis-py 8 bağlantı okuma
# süresini varsayılan 5 sn yaptı; okuma süresi bundan uzun olmazsa her bekleme "Timeout reading
# from redis" ile biter ve bildirim WebSocket'i kopar (apps/workflow/tests/test_channel_layer.py).
CHANNEL_LAYERS = {
    "default": {
        "BACKEND": "channels_redis.core.RedisChannelLayer",
        "CONFIG": {"hosts": [{"address": REDIS_URL, "socket_timeout": 15}]},
    },
}

CELERY_BROKER_URL = env("CELERY_BROKER_URL", default=REDIS_URL)
CELERY_RESULT_BACKEND = None
CELERY_TIMEZONE = TIME_ZONE
CELERY_TASK_ALWAYS_EAGER = False
# Zamanlanmış işler (Celery Beat, CELERY_TIMEZONE saatine göre)
CELERY_BEAT_SCHEDULE = {
    "daily-check-0700": {
        "task": "core.publish_daily_check",
        "schedule": crontab(hour=7, minute=0),
    },
    # Faz 5 (Adım 5.5): izleme ve KVKK saklama süreleri.
    "ops-heartbeat": {"task": "ops.heartbeat", "schedule": crontab(minute="*")},
    "ops-run-checks": {"task": "ops.run_checks", "schedule": crontab(minute="*/5")},
    "core-purge-personal-data-0330": {
        "task": "core.purge_expired_personal_data",
        "schedule": crontab(hour=3, minute=30),
    },
}

# Django REST Framework
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["apps.core.authentication.SessionAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_PAGINATION_CLASS": "apps.core.pagination.StandardPagination",
    "PAGE_SIZE": 50,
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "EXCEPTION_HANDLER": "apps.core.exceptions.api_exception_handler",
}

# Kaba kuvvet denemelerine karşı IP başına giriş denemesi sınırı (API ve yönetim paneli ortak).
LOGIN_RATE_LIMIT = env("LOGIN_RATE_LIMIT", default="10/minute")
CSRF_FAILURE_VIEW = "apps.core.api.views.csrf_failure"

# Önbellek: giriş sınırı sayaçları tüm worker'larda ortak olsun diye Redis (ayrı veritabanı).
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.redis.RedisCache",
        "LOCATION": env("CACHE_URL", default="redis://localhost:6379/2"),
    }
}

SPECTACULAR_SETTINGS = {
    "TITLE": "Deterjan ERP API",
    "DESCRIPTION": "Deterjan fabrikası üretim takip sistemi API'si.",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "SCHEMA_PATH_PREFIX": r"/api/v1",
    "COMPONENT_SPLIT_REQUEST": True,
    "ENUM_NAME_OVERRIDES": {
        "HealthStateEnum": "apps.core.api.serializers.HEALTH_STATES",
        "AuditActionEnum": "apps.core.models.AuditLog.Action",
        "ImportRowActionEnum": "apps.masterdata.api.serializers.IMPORT_ROW_ACTIONS",
        "RecipeVersionStatusEnum": "apps.recipes.models.RecipeVersion.Status",
        "LotStatusEnum": "apps.inventory.models.Lot.Status",
        "StockDocumentStatusEnum": "apps.inventory.models.GoodsReceipt.Status",
        "ProductionBatchStatusEnum": "apps.production.models.ProductionBatch.Status",
        "SampleStageEnum": "apps.quality.models.SampleStage",
        "AttachmentKindEnum": "apps.core.models.Attachment.Kind",
        "EmployeeDocumentKindEnum": "apps.personnel.models.EmployeeDocument.Kind",
        "AttendanceStatusEnum": "apps.personnel.models.AttendanceStatus",
        "PayrollItemCategoryEnum": "apps.personnel.models.PayrollItemCategory",
        "LedgerEntryKindEnum": "apps.ledger.models.LedgerEntry.Kind",
        "LedgerPaymentMethodEnum": "apps.ledger.models.LedgerEntry.Method",
        # Cari ödeme şekliyle aynı adlı alan: lot maliyetinin yöntemi.
        "LotCostMethodEnum": "apps.costing.models.LotCost.Method",
        "LedgerMissingPriceKindEnum": "apps.ledger.api.serializers.MISSING_PRICE_KINDS",
        "PayrollItemKindEnum": "apps.personnel.models.PayrollItemKind",
        "CostStageEnum": "apps.costing.models.CostStage",
        "LotLabelKindEnum": "apps.inventory.api.serializers.LOT_LABEL_KINDS",
        "FillingOrderStatusEnum": "apps.filling.models.FillingOrder.Status",
        "PackagingSpecStatusEnum": "apps.filling.models.PackagingSpec.Status",
        "ConsumptionKindEnum": "apps.filling.models.ConsumptionKind",
        "ScrapKindEnum": "apps.filling.models.ScrapRecord.Kind",
        "SalesOrderStatusEnum": "apps.sales.models.SalesOrder.Status",
        "CurrencyEnum": "apps.core.models.Currency",
        "StockReservationStatusEnum": "apps.inventory.models.StockReservation.Status",
        "CustomerReturnStatusEnum": "apps.returns.models.CustomerReturn.Status",
        "ReturnDispositionEnum": "apps.returns.models.CustomerReturnLine.Disposition",
        "PurchaseOrderStatusEnum": "apps.purchasing.models.PurchaseOrder.Status",
        "PurchaseRequestStatusEnum": "apps.purchasing.models.PurchaseRequest.Status",
        "PurchaseRequestSourceEnum": "apps.purchasing.models.PurchaseRequest.Source",
        "LotSourceEnum": "apps.inventory.models.Lot.Source",
        "HazardStatementKindEnum": "apps.hse.models.HazardStatement.Kind",
        "HazardClassEnum": "apps.hse.models.HazardClass",
        "BackupRunKindEnum": "apps.ops.models.BackupRun.Kind",
        "BackupRunStatusEnum": "apps.ops.models.BackupRun.Status",
        "BackupRunOffsiteEnum": "apps.ops.models.BackupRun.Offsite",
        "CodeKindEnum": "apps.core.api.coding.CODE_KINDS",
        "CodeMigrationRunKindEnum": "apps.core.models.CodeMigrationRun.Kind",
    },
    # Şema ve dokümantasyon yalnızca giriş yapmış kullanıcılara açık (dev.py'de herkese açık).
    "SERVE_PERMISSIONS": ["rest_framework.permissions.IsAuthenticated"],
    "SERVE_AUTHENTICATION": ["apps.core.authentication.SessionAuthentication"],
}

# Oturum ve CSRF çerezleri (SPA aynı origin'de; CSRF çerezini JavaScript okur)
# Mutlak süre: girişten en çok 12 saat. Hareketsizlik süresi ayrıca uygulanır (core.middleware).
SESSION_COOKIE_AGE = env.int("DJANGO_SESSION_COOKIE_AGE", default=60 * 60 * 12)
SESSION_IDLE_TIMEOUT_MINUTES = env.int("SESSION_IDLE_TIMEOUT_MINUTES", default=60)
# Müşteri ve tedarikçi portalı (docs/plan/musteri-siparis-takibi.md §4.2).
PORTAL_IDLE_TIMEOUT_MINUTES = env.int("PORTAL_IDLE_TIMEOUT_MINUTES", default=30)
# Admin'in "saha tableti" olarak işaretlediği cihazlarda (imzalı çerez) daha kısa.
FIELD_DEVICE_IDLE_TIMEOUT_MINUTES = env.int("FIELD_DEVICE_IDLE_TIMEOUT_MINUTES", default=10)
FIELD_DEVICE_COOKIE = "erp_field_device"

# Hesap kilitleme: pencere içinde eşik kadar hatalı denemede hesap belirtilen süre kilitlenir.
LOGIN_LOCKOUT_THRESHOLD = env.int("LOGIN_LOCKOUT_THRESHOLD", default=5)
LOGIN_LOCKOUT_WINDOW_MINUTES = env.int("LOGIN_LOCKOUT_WINDOW_MINUTES", default=15)
LOGIN_LOCKOUT_MINUTES = env.int("LOGIN_LOCKOUT_MINUTES", default=15)
# İki aşamalı doğrulamanın (TOTP) zorunlu olduğu roller; boş liste = herkes için isteğe bağlı.
OTP_REQUIRED_ROLES = env.list("OTP_REQUIRED_ROLES", default=["admin", "yonetim"])
# Anlık bildirim (mobil uygulama, Firebase Cloud Messaging HTTP v1). Hizmet hesabı JSON dosyasının
# konteyner içindeki yolu; boşsa anlık bildirim kapalıdır. Proje kimliği boşsa dosyadan okunur.
FCM_SERVICE_ACCOUNT_FILE = env("FCM_SERVICE_ACCOUNT_FILE", default="")
FCM_PROJECT_ID = env("FCM_PROJECT_ID", default="")
OTP_ISSUER = env("OTP_ISSUER", default="Deterjan ERP")
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_HTTPONLY = False

# Demo kullanıcı şifresi (yalnızca create_demo_users komutu, geliştirme ya da eğitim ortamında)
DEMO_USER_PASSWORD = env("DEMO_USER_PASSWORD", default="")
# Eğitim ortamı: canlı ayarlarla çalışır ama demo kullanıcı/veri yüklenebilir ve arayüz her ekranda
# "Eğitim ortamı" şeridi gösterir. Gerçek veri girilen sunucuda kapalıdır (docs/EGITIM-ORTAMI.md).
TRAINING_MODE = env.bool("TRAINING_MODE", default=False)

# Üretim: verim (çıktı / şarj miktarı) bu yüzdenin altındaysa `production.low_yield` olayı.
PRODUCTION_LOW_YIELD_THRESHOLD_PCT = env("PRODUCTION_LOW_YIELD_THRESHOLD_PCT", default="97")

# Ekler (Adım 2.4): en büyük dosya boyutu.
ATTACHMENT_MAX_BYTES = env.int("ATTACHMENT_MAX_BYTES", default=20 * 1024 * 1024)
# Etiket yazıcısına (TCP 9100) bağlantı zaman aşımı, saniye.
PRINTER_TIMEOUT_SECONDS = env.float("PRINTER_TIMEOUT_SECONDS", default=5.0)
# Dolum: gerçek bulk tüketimi teorikten (sağlam adet × dolum miktarı) bu yüzdeden fazla saparsa
# `filling.bulk_variance` olayı (planlama ve yönetime uyarı).
FILL_VARIANCE_THRESHOLD_PCT = env("FILL_VARIANCE_THRESHOLD_PCT", default="1.5")

# Firma bilgileri: irsaliye ve analiz sertifikası başlığı.
COMPANY_NAME = env("COMPANY_NAME", default="")
COMPANY_ADDRESS = env("COMPANY_ADDRESS", default="")
COMPANY_TAX_OFFICE = env("COMPANY_TAX_OFFICE", default="")
COMPANY_TAX_NO = env("COMPANY_TAX_NO", default="")

# --- izleme ve yedek (Faz 5, Adım 5.5) ---------------------------------------------------------
# Yedek servisinin durum dosyaları (backup konteyneri yazar, backend ve worker salt okur).
BACKUP_STATUS_DIR = env("BACKUP_STATUS_DIR", default="/backups/status")
# Geliştirmede yedek servisi yok; üretimde açık (prod.py).
OPS_BACKUP_CHECK_ENABLED = env.bool("OPS_BACKUP_CHECK_ENABLED", default=False)
BACKUP_MAX_AGE_HOURS = env.int("BACKUP_MAX_AGE_HOURS", default=26)
RESTORE_TEST_MAX_AGE_DAYS = env.int("RESTORE_TEST_MAX_AGE_DAYS", default=8)
OPS_DISK_PATHS = env.list("OPS_DISK_PATHS", default=["/", MEDIA_ROOT, "/backups"])
OPS_DISK_ALERT_PCT = env.float("OPS_DISK_ALERT_PCT", default=85.0)
# 15 dakikalık yük ortalamasının çekirdek sayısına oranı bu değeri aşarsa uyarı.
OPS_LOAD_ALERT_RATIO = env.float("OPS_LOAD_ALERT_RATIO", default=1.0)
OPS_QUEUE_ALERT_LENGTH = env.int("OPS_QUEUE_ALERT_LENGTH", default=100)
OPS_ALERT_REPEAT_MINUTES = env.int("OPS_ALERT_REPEAT_MINUTES", default=60)

# --- KVKK saklama süreleri (docs/KVKK.md) ------------------------------------------------------
# Giriş/çıkış ve başarısız giriş kayıtlarındaki IP adresleri bu süreden sonra silinir.
AUDIT_IP_RETENTION_DAYS = env.int("AUDIT_IP_RETENTION_DAYS", default=365)

# --- hata takibi (Sentry ya da Sentry uyumlu, ör. GlitchTip) -----------------------------------
# Boşsa kapalı. Kişisel veri (çerez, IP, istek gövdesi, kullanıcı adı) gönderilmez.
SENTRY_DSN = env("SENTRY_DSN", default="")
if SENTRY_DSN:
    import sentry_sdk

    sentry_sdk.init(
        dsn=SENTRY_DSN,
        environment=env("SENTRY_ENVIRONMENT", default="production"),
        release=env("APP_VERSION", default="") or None,
        send_default_pii=False,
        max_request_body_size="never",
        traces_sample_rate=0.0,
    )

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": "INFO"},
}

# E-posta (Faz 4: satın alma siparişi gönderimi). Örnek: EMAIL_URL=smtp+tls://kullanici:sifre@smtp.ornek.com:587
# Tanımsızsa e-postalar konsola yazılır (gönderilmez).
vars().update(env.email_url("EMAIL_URL", default="consolemail://"))
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default="erp@localhost")
# Müşteriye giden portal e-postaları yalnız SMTP tanımlıysa gönderilir; değilse günlüğe
# "gönderilmedi" yazılır (docs/plan/musteri-siparis-takibi.md §4.5).
EMAIL_CONFIGURED = bool(env("EMAIL_URL", default=""))
# E-postadaki portal bağlantısının adresi; verilmezse ilk güvenilir köken (https://...).
PORTAL_BASE_URL = env(
    "PORTAL_BASE_URL",
    default=CSRF_TRUSTED_ORIGINS[0] if CSRF_TRUSTED_ORIGINS else "http://localhost",
).rstrip("/")
