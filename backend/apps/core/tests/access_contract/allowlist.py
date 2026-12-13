"""Anlık görüntüden bilerek ayrılan kararlar (plan §5.5 "İzin listesi").

Her kayıt bir farkı planın bir maddesine bağlar: §8'deki ilk gün değişiklikleri ya da planın adıyla
eklediği uç noktalar ve modeller. Liste 1. adımda bütün maddeleriyle yazıldı (plan §5.5). Kaydın
`step` alanı maddenin açıldığı adımdır (plan §10'daki madde → adım eşlemesi); kayıt `CURRENT_STEP` o
adıma gelince geçerli olur, yani her adım yalnız kendi maddelerini açar. `until` verilirse kayıt o
adımdan sonra geçersizdir (yerini sonraki bir adımın kaydı alır). Kayıt beklenen farkı hücre
hücre yazar: durum, persona, eski ve yeni değer; yeni değeri plan sabitlemiyorsa `ANY`. Buraya plan
dışı bir kayıt eklemek ya da bir kaydı genişletmek sahibin onayını ve DECISIONS kaydını ister.
`test_allowlist.py` her kaydın planın bir maddesine ve dondurulmuş bir hücreye bağlı olduğunu,
sonraki adımların kayıtları dahil, bugünden denetler.

- Desenlerde yalnız `*` (herhangi bir metin) ve `?` (tek karakter) jokerdir; köşeli parantez dahil
  öteki karakterler olduğu gibi eşleşir (durum adları "[kendi önerisi]" gibi parantez taşır).
- `required=True` (varsayılan) kayıt, karşılaştırmada en az bir farkla eşleşmelidir. Onaylı bir
  değişiklik sonradan geri alınırsa (değer dondurulmuş eski değere dönerse) test bunu yakalar.
"""

import json
import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from pathlib import Path

MISSING = "<yok>"  # durum anlık görüntüde (ya da bugünkü kodda) yok
ANY = "<her>"  # eski ya da yeni değer ne olursa olsun

# Uygulanan adım (plan §10). Her adım bu sayıyı artırır ve kendi kayıtlarını ekler.
CURRENT_STEP = 9


def matches(pattern: str, text: str) -> bool:
    """Desen eşleşmesi: yalnız `*` ve `?` jokerdir (ön yüzdeki `allowlist.ts` ile aynı)."""
    regex = "".join(
        ".*" if char == "*" else "." if char == "?" else re.escape(char) for char in pattern
    )
    return re.fullmatch(regex, text, flags=re.DOTALL) is not None


@dataclass(frozen=True, eq=False)
class Allowed:
    """Bir anlık görüntüde izin verilen fark."""

    item: str
    snapshot: str
    case: str
    persona: str = "*"
    old: object = ANY
    new: object = ANY
    step: int = 1
    until: int | None = None
    required: bool = True

    @property
    def active(self) -> bool:
        return self.step <= CURRENT_STEP and (self.until is None or self.until >= CURRENT_STEP)

    def permits(self, snapshot: str, case: str, persona: str, old: object, new: object) -> bool:
        return (
            self.active
            and self.snapshot == snapshot
            and matches(self.case, case)
            and matches(self.persona, persona)
            and (self.old == ANY or self.old == old)
            and (self.new == ANY or self.new == new)
        )

    def __str__(self) -> str:
        return f"{self.item}: {self.snapshot} › {self.case} [{self.persona}]"


def _cells(
    item: str,
    snapshot: str,
    cells: Mapping[str, Iterable[str]],
    *,
    step: int,
    old: object = ANY,
    new: object = ANY,
    until: int | None = None,
    required: bool = True,
) -> tuple[Allowed, ...]:
    """Her (durum, persona) hücresi için ayrı bir kayıt: her hücre ayrı ayrı gereklidir, kısmi bir
    uygulama testi geçemez. Eski değer verilmezse hücrenin dondurulmuş değeridir."""
    return tuple(
        Allowed(
            item=item,
            snapshot=snapshot,
            case=case,
            persona=persona,
            old=old,
            new=new,
            step=step,
            until=until,
            required=required,
        )
        for case, personas in cells.items()
        for persona in personas
    )


def _mirror(
    item: str, snapshot: str, source: str, target: str, *, step: int
) -> tuple[Allowed, ...]:
    """Yeni bir kayıt türünün hücreleri, aynı okuma kuralını izleyen var olan türün dondurulmuş
    hücreleriyle aynıdır: `source` geçen her durumun her personası için `target`'lı yeni hücre
    (eski değer yok, yeni değer kaynağın dondurulmuş değeri). Farklı çıkan hücre farktır."""
    data = json.loads((Path(__file__).parent / "data" / f"{snapshot}.json").read_text("utf-8"))
    personas, legend = data["_personas"], data["_codes"]
    entries: list[Allowed] = []
    for case, value in data.items():
        if case.startswith("_") or source not in case:
            continue
        values = (
            dict(zip(personas, (legend[code] for code in value), strict=True))
            if isinstance(value, str)
            else dict(value)
        )
        for persona, frozen in values.items():
            entries.append(
                Allowed(
                    item=item,
                    snapshot=snapshot,
                    case=case.replace(source, target),
                    persona=persona,
                    old=MISSING,
                    new=frozen,
                    step=step,
                )
            )
    return tuple(entries)


# Fiyatları görür'ü olan ve olmayan giriş yapmış personalar (rol paketleri, plan §3.18).
_PRICE_HOLDERS = ("yonetim", "satin_alma", "admin", "superuser")
_NO_PRICES = (
    "no_role",
    "planlama",
    "depo",
    "uretim",
    "laboratuvar",
    "dolum",
    "sevkiyat",
    "depo+sevkiyat",
)
_SIGNED_OUT = ("anonymous", "inactive")
# Mal kabulün geçmişte gizlenen alanları: satır fiyatı, para birimi, kur, ek masraf tutarı ve
# silinen ek masraf kaydının kendisi.
_RECEIPT_PRICE_FIELDS = ("amount", "currency", "exchange_rate", "extra_cost", "unit_price")
# 2. adımda gözlenen mal kabul geçmişi, fiyatları görmeyen kişide: fiyat düzeltmesi ve silinen ek
# masraf kaydı yok, silinen satırın içi fiyatsız, notlar aynen.
_RECEIPT_HISTORY_WITHOUT_PRICES = {
    "entries": [
        {"action": "status_change", "money": {}, "note": ""},
        {"action": "update", "money": {"line": [{}, None]}, "note": "Satır # kaldırıldı (taslak)"},
        {"action": "create", "money": {}, "note": ""},
    ],
    "status": 200,
}

# İade kayıtları: Değiştirir'i olmayan, giriş yapmış personalar (iadelerin sevkiyat seçimi).
_RETURNS_DENIED = (
    "no_role",
    "yonetim",
    "planlama",
    "depo",
    "uretim",
    "laboratuvar",
    "dolum",
    "satin_alma",
)

_SIGNED_IN_PERSONAS = (
    "no_role",
    "yonetim",
    "planlama",
    "depo",
    "uretim",
    "laboratuvar",
    "dolum",
    "sevkiyat",
    "satin_alma",
    "admin",
    "superuser",
    "depo+sevkiyat",
)

# Plan dışı yeni modeller ve uç noktalar: cari hesaplar (DECISIONS 2026-11-18).
_LEDGER_MODELS = "yeni model: cari hesaplar (DECISIONS 2026-11-18)"
_LEDGER_ENDPOINTS = "yeni uç nokta: cari hesaplar (DECISIONS 2026-11-18)"
# Denetim günlüğünü bugün okuyanlar.
_AUDIT_READERS = ("yonetim", "admin", "superuser")
# Cari hesap uç noktaları: Müşteri carileri sevkiyatta Görür, yönetimde Görür + Değiştirir;
# Tedarikçi carileri satın alma ve yönetimde Görür + Değiştirir. Yazma, iade önerisi ve PDF ekstre
# ayrıca Fiyatları görür ister.
_LEDGER_MANAGERS = ("admin", "superuser", "yonetim")
_LEDGER_OTHERS = ("no_role", "planlama", "depo", "uretim", "laboratuvar", "dolum")
_CUSTOMER_VIEWERS = ("sevkiyat", "depo+sevkiyat")
_CUSTOMER_VIEW_PATHS = ("", "export-xlsx/", "missing-prices/", "{pk}/", "{pk}/statement/")
_CUSTOMER_PRICE_PATHS = ("{pk}/return-suggestion/", "{pk}/statement-pdf/")
_CUSTOMERS = "/api/v1/ledger/customers/"
# Plan dışı yeni uç nokta: dolum emrini geri alma (DECISIONS 2026-11-14).
_FILLING_REVERT = "yeni uç nokta: dolum emrini geri alma (DECISIONS 2026-11-14)"
# Plan dışı yeni uç nokta: siparişin termini (docs/plan/musteri-siparis-takibi.md §3.1;
# DECISIONS 2026-11-19). Satış siparişleri: Değiştirir ister; OPTIONS okumayı izler.
_PROMISED_DATE = "yeni uç nokta: sipariş termini (DECISIONS 2026-11-19)"
_PROMISED_DATE_PATH = "/api/v1/sales/orders/{pk}/promised-date/"
_ORDER_WRITERS = ("admin", "superuser", "yonetim", "sevkiyat", "depo+sevkiyat")
_ORDER_OUTSIDERS = ("no_role", "uretim", "laboratuvar", "dolum", "satin_alma")
# Plan dışı yeni uç noktalar: müşteri sipariş takibi (docs/plan/musteri-siparis-takibi.md §3.2;
# DECISIONS 2026-11-19). Salt okunur, Satış siparişleri: Görür ister.
_TRACKING = "yeni uç nokta: müşteri sipariş takibi (DECISIONS 2026-11-19)"
_TRACKING_PATH = "* /api/v1/sales/tracking/*"
# Plan dışı yeni bildirim: geciken teslim (docs/plan/musteri-siparis-takibi.md §3.4; DECISIONS
# 2026-11-19). Sevkiyat ve yönetim rolüne, Satış siparişleri: Görür olana; sistem olayı.
# Plan dışı yeni uç noktalar ve model: müşteri ve tedarikçi portalı, B1 (docs/plan/
# musteri-siparis-takibi.md §4.2; DECISIONS 2026-11-19). Hesapları yalnız admin yönetir;
# `portal/me/` yalnız portal kullanıcısına açıktır (personaların hepsi çalışan olduğundan hepsi
# 403 alır).
_PORTAL = "yeni uç nokta: portal hesapları (DECISIONS 2026-11-19)"
_PORTAL_MODEL = "yeni model: portal hesabı (DECISIONS 2026-11-19)"
_PORTAL_ACCOUNTS = "* /api/v1/portal/accounts/*"
_PORTAL_ME = "* /api/v1/portal/me/"
# Müşteri portalı okumaları (B2): yalnız müşteri portalı kullanıcısı açar; personaların hepsi
# çalışan olduğundan giriş yapan herkes 403 alır.
_PORTAL_CUSTOMER = "yeni uç nokta: müşteri portalı (DECISIONS 2026-11-19)"
_PORTAL_CUSTOMER_PATH = "* /api/v1/portal/customer/*"
# Tedarikçi portalı okumaları (B3): yalnız tedarikçi portalı kullanıcısı açar.
_PORTAL_SUPPLIER = "yeni uç nokta: tedarikçi portalı (DECISIONS 2026-11-19)"
_PORTAL_SUPPLIER_PATH = "* /api/v1/portal/supplier/*"
# Portal sipariş talebi (B4, DECISIONS 2026-11-20): müşteri uçları yalnız müşteri portalına; iç
# ekran (`portal/requests/`) Satış siparişleri: Görür ile okunur, siparişe çevirme ve reddetme
# Değiştirir ister. Talep kaydının yorum, geçmiş ve ek kuralları satış siparişiyle aynıdır.
_PORTAL_REQUEST = "yeni uç nokta: portal sipariş talebi (DECISIONS 2026-11-20)"
_PORTAL_REQUEST_MODEL = "yeni model: portal sipariş talebi (DECISIONS 2026-11-20)"
_PORTAL_EMAIL = "yeni model ve bildirim: portal e-postası (DECISIONS 2026-11-20)"
_STAFF_REQUESTS = "/api/v1/portal/requests/"
_STAFF_REQUEST = "/api/v1/portal/requests/{pk}/"
_STAFF_REQUEST_ACTIONS = "POST /api/v1/portal/requests/{pk}/*/"
_ORDER_READERS = (*_ORDER_WRITERS, "planlama", "depo")
_STAFF_NON_ADMIN = (
    "no_role",
    "yonetim",
    "planlama",
    "depo",
    "uretim",
    "laboratuvar",
    "dolum",
    "sevkiyat",
    "satin_alma",
    "depo+sevkiyat",
)
_OVERDUE = "yeni bildirim: geciken teslim (DECISIONS 2026-11-19)"
# Plan dışı yeni uç noktalar ve model: mobil uygulamanın anlık bildirim cihazı (docs/plan/
# ANDROID-uygulama.md A8; DECISIONS 2026-12-11). Bildirimler gibi giriş yapan herkese açıktır
# (kişinin kendi cihazı); kayıt denetim günlüğünde öteki modeller gibi görünür.
_PUSH_DEVICE = "yeni uç nokta: anlık bildirim cihazı (DECISIONS 2026-12-11)"
_PUSH_DEVICE_MODEL = "yeni model: anlık bildirim cihazı (DECISIONS 2026-12-11)"
_PUSH_DEVICE_PATH = "* /api/v1/workflow/push-devices/*"
# Plan dışı yeni uç noktalar: Android uygulamasının dağıtımı (docs/plan/ANDROID-uygulama.md A9;
# DECISIONS 2026-12-13). Bağlantıyı giriş yapan personel alır; indirme, telefonun tarayıcısı
# oturumsuz açtığı için herkese açıktır ama yalnız kişiye bağlı, 10 dakikalık imzalı jetonla
# dosya verir (jetonsuz istek 404).
_MOBILE_APP = "yeni uç nokta: Android uygulamasının dağıtımı (DECISIONS 2026-12-13)"
_MOBILE_APP_LINK = "* /api/v1/mobile-app/link/"
_MOBILE_APP_DOWNLOAD = "* /api/v1/mobile-app/download/"
_OVERDUE_NOTIFIED = "notify sales_orders_overdue: notified"
_OVERDUE_ACTOR = "notify sales_orders_overdue: notified as actor"
_OVERDUE_RECIPIENTS = ("yonetim", "sevkiyat", "depo+sevkiyat")
_OVERDUE_OTHERS = (
    "inactive",
    "no_role",
    "planlama",
    "depo",
    "uretim",
    "laboratuvar",
    "dolum",
    "satin_alma",
    "admin",
    "superuser",
)

ALLOWED: tuple[Allowed, ...] = (
    # 1. adım: planın eklediği uç nokta (plan §5.1, §5.5). Giriş yapan herkese açık (SignedIn).
    *(
        Allowed(
            item="yeni uç nokta: yetki kataloğu (plan §5.1)",
            snapshot="endpoints",
            case="* /api/v1/access/catalog/",
            persona=persona,
            old=MISSING,
            new="401",
        )
        for persona in ("anonymous", "inactive")
    ),
    *(
        Allowed(
            item="yeni uç nokta: yetki kataloğu (plan §5.1)",
            snapshot="endpoints",
            case="* /api/v1/access/catalog/",
            persona=persona,
            old=MISSING,
            new="allow",
        )
        for persona in _SIGNED_IN_PERSONAS
    ),
    # 1. adım: planın eklediği modeller (plan §5.2). Denetim günlüğünde bugünkü gibi yönetime de
    # görünürler; yalnız admine kalmaları denetim günlüğü süzmesiyle gelir (plan §5.6, 6. adım), bu
    # yüzden yönetimin kaydı 5. adımda biter.
    *(
        Allowed(
            item="yeni model: kişiye özel yetki ve paket sürümü (plan §5.2)",
            snapshot="probe_audit",
            case=f"model: core.{model}",
            persona=persona,
            old=MISSING,
            new="full",
            until=5 if persona == "yonetim" else None,
        )
        for model in ("accessoverride", "accesscatalogsnapshot")
        for persona in ("yonetim", "admin", "superuser")
    ),
    # 2. adım — Mal kabul geçmişinde tutar içeren notlar ve silinen satır ve ek masraf kayıtlarının
    # içindeki fiyatlar Fiyatları görür'ü olmayana gösterilmez (§8 madde 7, plan §5.6): fiyat
    # düzeltmesi ve silinen ek masraf kaydı listelenmez, silinen satırın fiyatı gizlenir.
    *_cells(
        "§8 madde 7 (mal kabul)",
        "probe_prices",
        {"goods_receipt.history": _NO_PRICES},
        step=2,
        new=_RECEIPT_HISTORY_WITHOUT_PRICES,
    ),
    # Mal kabulün gizli alan listesi (yeni durum) ve geçmişte gizlenen alanlar.
    *_cells(
        "§8 madde 7 (mal kabul)",
        "probe_prices",
        {"record_type.hidden_fields.inventory.goodsreceipt": _PRICE_HOLDERS},
        step=2,
        old=MISSING,
        new=[],
    ),
    *_cells(
        "§8 madde 7 (mal kabul)",
        "probe_prices",
        {"record_type.hidden_fields.inventory.goodsreceipt": _SIGNED_OUT + _NO_PRICES},
        step=2,
        old=MISSING,
        new=list(_RECEIPT_PRICE_FIELDS),
    ),
    *_cells(
        "§8 madde 7 (mal kabul)",
        "probe_records",
        {
            f"history hides | inventory.goodsreceipt.{name}": _PRICE_HOLDERS
            for name in _RECEIPT_PRICE_FIELDS
        },
        step=2,
        old=MISSING,
        new=False,
    ),
    *_cells(
        "§8 madde 7 (mal kabul)",
        "probe_records",
        {
            f"history hides | inventory.goodsreceipt.{name}": _SIGNED_OUT + _NO_PRICES
            for name in _RECEIPT_PRICE_FIELDS
        },
        step=2,
        old=MISSING,
        new=True,
    ),
    # 4. adım — İade formunun sevk edilmiş sevkiyat seçimi iadelerin kendi uç noktasıdır; "İade
    # kayıtları: Değiştirir" ister (plan §5.4).
    *_cells(
        "yeni uç nokta: iadelerin sevkiyat seçimi (plan §5.4)",
        "endpoints",
        {
            "* /api/v1/returns/*shipment*": (
                "anonymous",
                "inactive",
            )
        },
        step=4,
        old=MISSING,
        new="401",
    ),
    *_cells(
        "yeni uç nokta: iadelerin sevkiyat seçimi (plan §5.4)",
        "endpoints",
        {
            "GET /api/v1/returns/*shipment*": _RETURNS_DENIED,
            "HEAD /api/v1/returns/*shipment*": _RETURNS_DENIED,
        },
        step=4,
        old=MISSING,
        new="403",
    ),
    # OPTIONS görünümün okuma iznini izler (AccessMixin'de `metadata`; iade kayıtlarının açık
    # okuması); 4. adımda gözlenen değere sabitlendi.
    *_cells(
        "yeni uç nokta: iadelerin sevkiyat seçimi (plan §5.4)",
        "endpoints",
        {"OPTIONS /api/v1/returns/*shipment*": _RETURNS_DENIED},
        step=4,
        old=MISSING,
        new="allow",
    ),
    *_cells(
        "yeni uç nokta: iadelerin sevkiyat seçimi (plan §5.4)",
        "endpoints",
        {
            "* /api/v1/returns/*shipment*": (
                "sevkiyat",
                "admin",
                "superuser",
                "depo+sevkiyat",
            )
        },
        step=4,
        old=MISSING,
        new="allow",
    ),
    # 4. adım — Şartlı kabulü öneren kişi onaylayamaz, admin dahil (karar 10; plan §5.11
    # `conditional_same_person`). Reddetme değişmez.
    *_cells(
        "§8 madde 5",
        "probe_rules",
        {
            "quality.conditional_release.approve [kendi önerisi]": (
                "yonetim",
                "admin",
                "superuser",
            )
        },
        step=4,
        old="ok",
        new="400 conditional_same_person",
    ),
    # Plan dışı yeni uç nokta (DECISIONS 2026-11-14; sahibin onayladığı geri alma planı):
    # fiilen yapılmamış dolumu geri alma "Dolum emrini geri alma: Değiştirir" ister (yalnız admin
    # ve yönetim). OPTIONS görünümün okuma iznini izler (dolum kayıtlarının açık okuması); gözlenen
    # değere sabitlendi.
    *_cells(
        _FILLING_REVERT,
        "endpoints",
        {"* /api/v1/filling/orders/{pk}/revert/": _SIGNED_OUT},
        step=4,
        old=MISSING,
        new="401",
    ),
    *_cells(
        _FILLING_REVERT,
        "endpoints",
        {"POST /api/v1/filling/orders/{pk}/revert/": ("admin", "superuser", "yonetim")},
        step=4,
        old=MISSING,
        new="allow",
    ),
    *_cells(
        _FILLING_REVERT,
        "endpoints",
        {
            "POST /api/v1/filling/orders/{pk}/revert/": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            )
        },
        step=4,
        old=MISSING,
        new="403",
    ),
    *_cells(
        _FILLING_REVERT,
        "endpoints",
        {"OPTIONS /api/v1/filling/orders/{pk}/revert/": _SIGNED_IN_PERSONAS},
        step=4,
        old=MISSING,
        new="allow",
    ),
    *_cells(
        _PROMISED_DATE,
        "endpoints",
        {f"* {_PROMISED_DATE_PATH}": _SIGNED_OUT},
        step=9,
        old=MISSING,
        new="401",
    ),
    *_cells(
        _PROMISED_DATE,
        "endpoints",
        {
            f"POST {_PROMISED_DATE_PATH}": _ORDER_WRITERS,
            f"OPTIONS {_PROMISED_DATE_PATH}": (*_ORDER_WRITERS, "planlama", "depo"),
        },
        step=9,
        old=MISSING,
        new="allow",
    ),
    *_cells(
        _PROMISED_DATE,
        "endpoints",
        {
            f"POST {_PROMISED_DATE_PATH}": (*_ORDER_OUTSIDERS, "planlama", "depo"),
            f"OPTIONS {_PROMISED_DATE_PATH}": _ORDER_OUTSIDERS,
        },
        step=9,
        old=MISSING,
        new="403",
    ),
    *_cells(_TRACKING, "endpoints", {_TRACKING_PATH: _SIGNED_OUT}, step=9, old=MISSING, new="401"),
    *_cells(
        _TRACKING,
        "endpoints",
        {_TRACKING_PATH: (*_ORDER_WRITERS, "planlama", "depo")},
        step=9,
        old=MISSING,
        new="allow",
    ),
    *_cells(
        _TRACKING, "endpoints", {_TRACKING_PATH: _ORDER_OUTSIDERS}, step=9, old=MISSING, new="403"
    ),
    *_cells(
        _PORTAL,
        "endpoints",
        {_PORTAL_ACCOUNTS: _SIGNED_OUT, _PORTAL_ME: _SIGNED_OUT},
        step=9,
        old=MISSING,
        new="401",
    ),
    *_cells(
        _PORTAL,
        "endpoints",
        {_PORTAL_ACCOUNTS: ("admin", "superuser")},
        step=9,
        old=MISSING,
        new="allow",
    ),
    *_cells(
        _PORTAL,
        "endpoints",
        {_PORTAL_ACCOUNTS: _STAFF_NON_ADMIN, _PORTAL_ME: (*_STAFF_NON_ADMIN, "admin", "superuser")},
        step=9,
        old=MISSING,
        new="403",
    ),
    *_cells(
        _PORTAL_CUSTOMER,
        "endpoints",
        {_PORTAL_CUSTOMER_PATH: _SIGNED_OUT},
        step=9,
        old=MISSING,
        new="401",
    ),
    *_cells(
        _PORTAL_CUSTOMER,
        "endpoints",
        {_PORTAL_CUSTOMER_PATH: (*_STAFF_NON_ADMIN, "admin", "superuser")},
        step=9,
        old=MISSING,
        new="403",
    ),
    *_cells(
        _PORTAL_SUPPLIER,
        "endpoints",
        {_PORTAL_SUPPLIER_PATH: _SIGNED_OUT},
        step=9,
        old=MISSING,
        new="401",
    ),
    *_cells(
        _PORTAL_SUPPLIER,
        "endpoints",
        {_PORTAL_SUPPLIER_PATH: (*_STAFF_NON_ADMIN, "admin", "superuser")},
        step=9,
        old=MISSING,
        new="403",
    ),
    *_cells(
        _PORTAL_REQUEST,
        "endpoints",
        {
            f"* {_STAFF_REQUESTS}": _SIGNED_OUT,
            f"* {_STAFF_REQUEST}": _SIGNED_OUT,
            _STAFF_REQUEST_ACTIONS: _SIGNED_OUT,
        },
        step=9,
        old=MISSING,
        new="401",
    ),
    *_cells(
        _PORTAL_REQUEST,
        "endpoints",
        {f"* {_STAFF_REQUESTS}": _ORDER_READERS, f"* {_STAFF_REQUEST}": _ORDER_READERS},
        step=9,
        old=MISSING,
        new="allow",
    ),
    *_cells(
        _PORTAL_REQUEST,
        "endpoints",
        {
            f"* {_STAFF_REQUESTS}": _ORDER_OUTSIDERS,
            f"* {_STAFF_REQUEST}": _ORDER_OUTSIDERS,
            _STAFF_REQUEST_ACTIONS: (*_ORDER_OUTSIDERS, "planlama", "depo"),
        },
        step=9,
        old=MISSING,
        new="403",
    ),
    *_cells(
        _PORTAL_REQUEST,
        "endpoints",
        {_STAFF_REQUEST_ACTIONS: _ORDER_WRITERS},
        step=9,
        old=MISSING,
        new="allow",
    ),
    # Portal e-postası günlüğü: denetim günlüğünü okuyanlar görür; gönderilemeyince yalnız
    # admin'e bildirim (B5).
    *_cells(
        _PUSH_DEVICE,
        "endpoints",
        {_PUSH_DEVICE_PATH: _SIGNED_OUT},
        step=9,
        old=MISSING,
        new="401",
    ),
    *_cells(
        _PUSH_DEVICE,
        "endpoints",
        {_PUSH_DEVICE_PATH: _SIGNED_IN_PERSONAS},
        step=9,
        old=MISSING,
        new="allow",
    ),
    *_cells(
        _MOBILE_APP,
        "endpoints",
        {_MOBILE_APP_LINK: _SIGNED_OUT},
        step=9,
        old=MISSING,
        new="401",
    ),
    *_cells(
        _MOBILE_APP,
        "endpoints",
        {
            _MOBILE_APP_LINK: _SIGNED_IN_PERSONAS,
            _MOBILE_APP_DOWNLOAD: (*_SIGNED_OUT, *_SIGNED_IN_PERSONAS),
        },
        step=9,
        old=MISSING,
        new="allow",
    ),
    *_cells(
        _PUSH_DEVICE_MODEL,
        "probe_audit",
        {"model: workflow.pushdevice": _AUDIT_READERS},
        step=9,
        old=MISSING,
        new="full",
    ),
    *_cells(
        _PORTAL_EMAIL,
        "probe_audit",
        {"model: portal.outboundemail": _AUDIT_READERS},
        step=9,
        old=MISSING,
        new="full",
    ),
    *_cells(
        _PORTAL_EMAIL,
        "probe_workflow",
        {"notify portal_email_failed: notified": ("admin",)},
        step=9,
        old=MISSING,
        new=True,
    ),
    *_cells(
        _PORTAL_EMAIL,
        "probe_workflow",
        {"notify portal_email_failed: notified": ("anonymous",)},
        step=9,
        old=MISSING,
        new=None,
    ),
    *_cells(
        _PORTAL_EMAIL,
        "probe_workflow",
        {
            "notify portal_email_failed: notified": (
                "depo",
                "depo+sevkiyat",
                "dolum",
                "inactive",
                "laboratuvar",
                "no_role",
                "planlama",
                "satin_alma",
                "sevkiyat",
                "superuser",
                "uretim",
                "yonetim",
            )
        },
        step=9,
        old=MISSING,
        new=False,
    ),
    *_cells(
        _PORTAL_EMAIL,
        "probe_workflow",
        {"notify portal_email_failed: notified as actor": ("admin",)},
        step=9,
        old=MISSING,
        new=False,
    ),
    *_cells(
        _PORTAL_EMAIL,
        "probe_workflow",
        {
            "notify portal_email_failed: notified as actor": (
                "anonymous",
                "depo",
                "depo+sevkiyat",
                "dolum",
                "inactive",
                "laboratuvar",
                "no_role",
                "planlama",
                "satin_alma",
                "sevkiyat",
                "superuser",
                "uretim",
                "yonetim",
            )
        },
        step=9,
        old=MISSING,
        new=None,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_audit",
        {
            "model: portal.orderrequest": _AUDIT_READERS,
            "model: portal.orderrequestline": _AUDIT_READERS,
        },
        step=9,
        old=MISSING,
        new="full",
    ),
    *_mirror(
        _PORTAL_REQUEST_MODEL, "probe_records", "sales.salesorder", "portal.orderrequest", step=9
    ),
    # MT numara önerisi: öteki belge türleri gibi yalnız admin (satış siparişi SS ile aynı).
    *_mirror(
        _PORTAL_REQUEST_MODEL,
        "probe_records",
        "coding.suggest | document.SS",
        "coding.suggest | document.MT",
        step=9,
    ),
    # İşlem uçlarında OPTIONS okumayı izler (Görür'ü olan izinli).
    *_cells(
        _PORTAL_REQUEST,
        "endpoints",
        {"OPTIONS /api/v1/portal/requests/{pk}/*/": _SIGNED_OUT},
        step=9,
        old=MISSING,
        new="401",
    ),
    *_cells(
        _PORTAL_REQUEST,
        "endpoints",
        {"OPTIONS /api/v1/portal/requests/{pk}/*/": _ORDER_READERS},
        step=9,
        old=MISSING,
        new="allow",
    ),
    *_cells(
        _PORTAL_REQUEST,
        "endpoints",
        {"OPTIONS /api/v1/portal/requests/{pk}/*/": _ORDER_OUTSIDERS},
        step=9,
        old=MISSING,
        new="403",
    ),
    # "Portal talebi incele" görevi (sondada gözlenen; sevkiyat rolündeki Satış siparişleri:
    # Değiştirir'i olanlar alır ve tamamlar, yönetim listede görür).
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: can_act": ("admin", "depo+sevkiyat", "sevkiyat", "superuser")},
        step=9,
        old=MISSING,
        new=True,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: can_act": ("anonymous", "inactive")},
        step=9,
        old=MISSING,
        new=401,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {
            "task portal_order_request: can_act": (
                "depo",
                "dolum",
                "laboratuvar",
                "no_role",
                "planlama",
                "satin_alma",
                "uretim",
            )
        },
        step=9,
        old=MISSING,
        new=None,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: can_act": ("yonetim",)},
        step=9,
        old=MISSING,
        new=False,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: claim": ("admin", "depo+sevkiyat", "sevkiyat", "superuser")},
        step=9,
        old=MISSING,
        new=200,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: claim": ("anonymous", "inactive")},
        step=9,
        old=MISSING,
        new=401,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {
            "task portal_order_request: claim": (
                "depo",
                "dolum",
                "laboratuvar",
                "no_role",
                "planlama",
                "satin_alma",
                "uretim",
            )
        },
        step=9,
        old=MISSING,
        new=404,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: claim": ("yonetim",)},
        step=9,
        old=MISSING,
        new=403,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: claim pushed": ("admin",)},
        step=9,
        old=MISSING,
        new=["sevkiyat", "admin", "depo+sevkiyat"],
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {
            "task portal_order_request: claim pushed": (
                "anonymous",
                "depo",
                "dolum",
                "inactive",
                "laboratuvar",
                "no_role",
                "planlama",
                "satin_alma",
                "uretim",
                "yonetim",
            )
        },
        step=9,
        old=MISSING,
        new=None,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: claim pushed": ("depo+sevkiyat", "sevkiyat")},
        step=9,
        old=MISSING,
        new=["sevkiyat", "depo+sevkiyat"],
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: claim pushed": ("superuser",)},
        step=9,
        old=MISSING,
        new=["sevkiyat", "superuser", "depo+sevkiyat"],
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {
            "task portal_order_request: claimer complete": (
                "admin",
                "depo+sevkiyat",
                "sevkiyat",
                "superuser",
            )
        },
        step=9,
        old=MISSING,
        new=200,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: claimer complete": ("anonymous",)},
        step=9,
        old=MISSING,
        new=None,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {
            "task portal_order_request: claimer complete": (
                "depo",
                "dolum",
                "laboratuvar",
                "no_role",
                "planlama",
                "satin_alma",
                "uretim",
            )
        },
        step=9,
        old=MISSING,
        new=404,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: claimer complete": ("inactive",)},
        step=9,
        old=MISSING,
        new=401,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: claimer complete": ("yonetim",)},
        step=9,
        old=MISSING,
        new=403,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {
            "task portal_order_request: claimer listed": (
                "admin",
                "depo+sevkiyat",
                "sevkiyat",
                "superuser",
                "yonetim",
            )
        },
        step=9,
        old=MISSING,
        new=True,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: claimer listed": ("anonymous",)},
        step=9,
        old=MISSING,
        new=None,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {
            "task portal_order_request: claimer listed": (
                "depo",
                "dolum",
                "laboratuvar",
                "no_role",
                "planlama",
                "satin_alma",
                "uretim",
            )
        },
        step=9,
        old=MISSING,
        new=False,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: claimer listed": ("inactive",)},
        step=9,
        old=MISSING,
        new=401,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {
            "task portal_order_request: complete": (
                "admin",
                "depo+sevkiyat",
                "sevkiyat",
                "superuser",
            )
        },
        step=9,
        old=MISSING,
        new=200,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: complete": ("anonymous", "inactive")},
        step=9,
        old=MISSING,
        new=401,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {
            "task portal_order_request: complete": (
                "depo",
                "dolum",
                "laboratuvar",
                "no_role",
                "planlama",
                "satin_alma",
                "uretim",
            )
        },
        step=9,
        old=MISSING,
        new=404,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: complete": ("yonetim",)},
        step=9,
        old=MISSING,
        new=403,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {
            "task portal_order_request: description shown": (
                "admin",
                "depo+sevkiyat",
                "sevkiyat",
                "superuser",
                "yonetim",
            )
        },
        step=9,
        old=MISSING,
        new=True,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: description shown": ("anonymous", "inactive")},
        step=9,
        old=MISSING,
        new=401,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {
            "task portal_order_request: description shown": (
                "depo",
                "dolum",
                "laboratuvar",
                "no_role",
                "planlama",
                "satin_alma",
                "uretim",
            )
        },
        step=9,
        old=MISSING,
        new=None,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {
            "task portal_order_request: listed": (
                "admin",
                "depo+sevkiyat",
                "sevkiyat",
                "superuser",
                "yonetim",
            )
        },
        step=9,
        old=MISSING,
        new=True,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: listed": ("anonymous", "inactive")},
        step=9,
        old=MISSING,
        new=401,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {
            "task portal_order_request: listed": (
                "depo",
                "dolum",
                "laboratuvar",
                "no_role",
                "planlama",
                "satin_alma",
                "uretim",
            )
        },
        step=9,
        old=MISSING,
        new=False,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {
            "task portal_order_request: listed mine": (
                "admin",
                "depo",
                "dolum",
                "laboratuvar",
                "no_role",
                "planlama",
                "satin_alma",
                "superuser",
                "uretim",
                "yonetim",
            )
        },
        step=9,
        old=MISSING,
        new=False,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: listed mine": ("anonymous", "inactive")},
        step=9,
        old=MISSING,
        new=401,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: listed mine": ("depo+sevkiyat", "sevkiyat")},
        step=9,
        old=MISSING,
        new=True,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {
            "task portal_order_request: notification body shown": (
                "admin",
                "depo",
                "dolum",
                "laboratuvar",
                "no_role",
                "planlama",
                "satin_alma",
                "superuser",
                "uretim",
                "yonetim",
            )
        },
        step=9,
        old=MISSING,
        new=None,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: notification body shown": ("anonymous", "inactive")},
        step=9,
        old=MISSING,
        new=401,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: notification body shown": ("depo+sevkiyat", "sevkiyat")},
        step=9,
        old=MISSING,
        new=True,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {
            "task portal_order_request: notified": (
                "admin",
                "depo",
                "dolum",
                "inactive",
                "laboratuvar",
                "no_role",
                "planlama",
                "satin_alma",
                "superuser",
                "uretim",
                "yonetim",
            )
        },
        step=9,
        old=MISSING,
        new=False,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: notified": ("anonymous",)},
        step=9,
        old=MISSING,
        new=None,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: notified": ("depo+sevkiyat", "sevkiyat")},
        step=9,
        old=MISSING,
        new=True,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {
            "task portal_order_request: notified as actor": (
                "admin",
                "anonymous",
                "depo",
                "dolum",
                "inactive",
                "laboratuvar",
                "no_role",
                "planlama",
                "satin_alma",
                "superuser",
                "uretim",
                "yonetim",
            )
        },
        step=9,
        old=MISSING,
        new=None,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: notified as actor": ("depo+sevkiyat", "sevkiyat")},
        step=9,
        old=MISSING,
        new=False,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {
            "task portal_order_request: pushed": (
                "admin",
                "depo",
                "dolum",
                "inactive",
                "laboratuvar",
                "no_role",
                "planlama",
                "satin_alma",
                "superuser",
                "uretim",
                "yonetim",
            )
        },
        step=9,
        old=MISSING,
        new=False,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: pushed": ("anonymous",)},
        step=9,
        old=MISSING,
        new=None,
    ),
    *_cells(
        _PORTAL_REQUEST_MODEL,
        "probe_workflow",
        {"task portal_order_request: pushed": ("depo+sevkiyat", "sevkiyat")},
        step=9,
        old=MISSING,
        new=True,
    ),
    # Denetim günlüğünü okuyanlar portal hesabını bütün alanlarıyla görür.
    *_cells(
        _PORTAL_MODEL,
        "probe_audit",
        {"model: portal.portalaccount": _AUDIT_READERS},
        step=9,
        old=MISSING,
        new="full",
    ),
    *_cells(
        _OVERDUE,
        "probe_workflow",
        {_OVERDUE_NOTIFIED: _OVERDUE_RECIPIENTS},
        step=9,
        old=MISSING,
        new=True,
    ),
    *_cells(
        _OVERDUE,
        "probe_workflow",
        {_OVERDUE_NOTIFIED: _OVERDUE_OTHERS},
        step=9,
        old=MISSING,
        new=False,
    ),
    *_cells(
        _OVERDUE,
        "probe_workflow",
        {_OVERDUE_NOTIFIED: ("anonymous",), _OVERDUE_ACTOR: ("anonymous", *_OVERDUE_OTHERS)},
        step=9,
        old=MISSING,
        new=None,
    ),
    *_cells(
        _OVERDUE,
        "probe_workflow",
        {_OVERDUE_ACTOR: _OVERDUE_RECIPIENTS},
        step=9,
        old=MISSING,
        new=False,
    ),
    # 5. adım — Onaya gönderme ve onay kayıtlarında tutar, kur ve limit notta değil ayrı alan
    # satırlarında görünür; nottaki tutar aramada bulunmaz.
    *_cells(
        "§8 madde 7 (satın alma)",
        "probe_audit",
        {
            "trail: purchasing.purchaseorder status_change [status] note$": (
                "yonetim",
                "admin",
                "superuser",
            )
        },
        step=5,
        old=2,
        new=MISSING,
    ),
    *_cells(
        "§8 madde 7 (satın alma)",
        "probe_audit",
        {
            "trail: purchasing.purchaseorder status_change [*$*]*": (
                "yonetim",
                "admin",
                "superuser",
            )
        },
        step=5,
        old=MISSING,
        new=2,
    ),
    *_cells(
        "§8 madde 7 (satın alma)",
        "probe_audit",
        {
            "read: detail purchasing.purchaseorder status_change": (
                "yonetim",
                "admin",
                "superuser",
            )
        },
        step=5,
        old="purchasing.purchaseorder status_change [status] note$",
        new=(
            "purchasing.purchaseorder status_change [approval_limit_try, approval_total_try$, "
            "exchange_rate$, status]"
        ),
    ),
    *_cells(
        "§8 madde 7 (satın alma)",
        "probe_audit",
        {
            "amounts: notes": (
                "yonetim",
                "admin",
                "superuser",
            )
        },
        step=5,
        new=[
            "costing.lotcost create",
            "inventory.goodsreceipt update",
            "inventory.goodsreceiptline update",
            "inventory.lot update",
            "personnel.employee custom",
        ],
    ),
    *_cells(
        "§8 madde 7 (satın alma)",
        "probe_audit",
        {
            "search: 12.345,60": (
                "yonetim",
                "admin",
                "superuser",
            )
        },
        step=5,
        old=["purchasing.purchaseorder status_change ×2"],
        new=[],
    ),
    # 5. adım — Tutar taşıyan alanların listesi 7. ve 8. maddeyle değişir (uygulamaya bağlı, gerekli
    # değil).
    *_cells(
        "§8 madde 7 ve madde 8",
        "probe_audit",
        {
            "amounts: fields": (
                "yonetim",
                "admin",
                "superuser",
            )
        },
        step=5,
        new=[
            "costing.costrate rate_per_kg",
            "costing.lotcost finished_scrap_cost",
            "costing.lotcost note",
            "costing.lotcost total_cost",
            "costing.lotcost unit_cost",
            "inventory.goodsreceipt extra_cost.amount",
            "inventory.goodsreceiptextracost amount",
            "inventory.goodsreceiptline currency",
            "inventory.goodsreceiptline exchange_rate",
            "inventory.goodsreceiptline unit_price",
            "inventory.lot cost_is_estimated",
            "inventory.lot unit_cost",
            # Cari hesaplar (docs/plan/cari-hesaplar.md; DECISIONS 2026-11-18): mal kabul cariye
            # yazılır, cari hareketin para birimi ve kuru tutar alanıdır.
            "ledger.ledgerentry currency",
            "ledger.ledgerentry exchange_rate",
            "personnel.employeewage gross_monthly",
            "personnel.payrollitem amount",
            "purchasing.purchaseorder approval_total_try",
            "purchasing.purchaseorder currency",
            "purchasing.purchaseorder exchange_rate",
            "purchasing.purchaseorder line.unit_price",
            "purchasing.purchaseorderline unit_price",
            "workflow.task description",
        ],
        required=False,
    ),
    # 5. adım — İşçilik oranı notunda tutar yerine bordro numarası (denetim günlüğü; gerekli değil).
    *_cells(
        "§8 madde 8",
        "probe_audit",
        {
            "read: detail costing.costrate create (işçilik notu)": (
                "yonetim",
                "admin",
                "superuser",
            )
        },
        step=5,
        new="costing.costrate create [kind, note, rate_per_kg$, stage, valid_from]",
        required=False,
    ),
    *_cells(
        "§8 madde 8",
        "probe_audit",
        {
            "trail: costing.costrate create [kind, note$, rate_per_kg$, stage, valid_from]": (
                "yonetim",
                "admin",
                "superuser",
            )
        },
        step=5,
        old=1,
        new=MISSING,
        required=False,
    ),
    *_cells(
        "§8 madde 8",
        "probe_audit",
        {
            "trail: costing.costrate create [kind, note, rate_per_kg$, stage, valid_from]": (
                "yonetim",
                "admin",
                "superuser",
            )
        },
        step=5,
        old=MISSING,
        new=1,
        required=False,
    ),
    # 5. adım — Satın alma siparişi geçmişinde tutar içeren notlar ve silinen satırların fiyatları
    # Fiyatları görür'ü olmayana gösterilmez; onaya gönderme ve onay kayıtlarında tutar, kur ve
    # limit ayrı alan satırlarındadır (fiyatları görenlerde de).
    *_cells(
        "§8 madde 7 (satın alma)",
        "probe_prices",
        {
            "purchase_order.history": (
                "depo",
                "depo+sevkiyat",
            )
        },
        step=5,
        new={
            "entries": [
                {"action": "status_change", "money": {}, "note": ""},
                {"action": "status_change", "money": {}, "note": ""},
                {
                    "action": "update",
                    "money": {"line": [{}, None]},
                    "note": "Satır # kaldırıldı (taslak)",
                },
                {"action": "update", "money": {}, "note": ""},
                {"action": "create", "money": {"currency": [None, "EUR"]}, "note": ""},
            ],
            "status": 200,
        },
    ),
    *_cells(
        "§8 madde 7 (satın alma)",
        "probe_prices",
        {
            "purchase_order.history": (
                "yonetim",
                "satin_alma",
                "admin",
                "superuser",
            )
        },
        step=5,
        new={
            "entries": [
                {
                    "action": "status_change",
                    "money": {
                        "approval_limit_try": [None, None],
                        "approval_total_try": ["36000.00", "36000.00"],
                        "exchange_rate": ["36.000000", "36.000000"],
                    },
                    "note": "",
                },
                {
                    "action": "status_change",
                    "money": {
                        "approval_limit_try": [None, None],
                        "approval_total_try": [None, "36000.00"],
                        "exchange_rate": ["36.000000", "36.000000"],
                    },
                    "note": "",
                },
                {
                    "action": "update",
                    "money": {"line": [{"unit_price": "20.0000"}, None]},
                    "note": "Satır # kaldırıldı (taslak)",
                },
                {
                    "action": "update",
                    "money": {"exchange_rate": ["35.000000", "36.000000"]},
                    "note": "",
                },
                {
                    "action": "update",
                    "money": {"exchange_rate": ["34.000000", "35.000000"]},
                    "note": "",
                },
                {
                    "action": "create",
                    "money": {"currency": [None, "EUR"], "exchange_rate": [None, "34.000000"]},
                    "note": "",
                },
            ],
            "status": 200,
        },
    ),
    # 5. adım — Personel maliyetinden açılan yeni gider oranının notunda tutar yerine bordro
    # numarası yazar.
    *_cells(
        "§8 madde 8",
        "probe_prices",
        {
            "costing.labor_rate.detail": (
                "yonetim",
                "admin",
                "superuser",
            )
        },
        step=5,
        new={"labor_rate": {"note": "Personel maliyetinden", "rate_per_kg": "<n>"}, "status": 200},
    ),
    *_cells(
        "§8 madde 8",
        "probe_prices",
        {
            "costing.labor_rate.list": (
                "yonetim",
                "admin",
                "superuser",
            )
        },
        step=5,
        new={
            "labor_rate": [{"note": "Personel maliyetinden", "rate_per_kg": "<n>"}],
            "status": 200,
        },
    ),
    # 6. adım — Kişiye özel ayarlar ve paket sürümleri denetim günlüğünde yalnız admine görünür
    # (plan §5.6); yönetimin 1. adımdaki kaydı 5. adımda biter.
    *_cells(
        "yeni model: kişiye özel yetki ve paket sürümü (plan §5.2, §5.6)",
        "probe_audit",
        {
            "model: core.accessoverride": ("yonetim",),
            "model: core.accesscatalogsnapshot": ("yonetim",),
        },
        step=6,
        old=MISSING,
        new="absent",
    ),
    # 6. adım — Rapor dosyası indirilirken raporun yetkisi yeniden denetlenir: dosyayı istedikten
    # sonra yetkisini kaybeden kişi indiremez. İş ayrıntısı ve listeler değişmez.
    *_cells(
        "§8 madde 12",
        "probe_reports",
        {
            "job.filling.stale.download": (
                "no_role",
                "depo",
                "uretim",
                "laboratuvar",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "job.production.stale.download": (
                "no_role",
                "depo",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "job.quality.stale.download": (
                "no_role",
                "depo",
                "uretim",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "job.shipments.stale.download": (
                "no_role",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "satin_alma",
            ),
            "job.stock-movements.stale.download": (
                "no_role",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
            ),
            "job.stock-status.stale.download": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "job.task-durations.stale.download": (
                "no_role",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
        },
        step=6,
        old="200",
        new="403",
    ),
    # 7. adım — Yükten gelen bildirim alıcıları da yetkiyle süzülür (ör. siparişi açan kişi).
    *_cells(
        "§8 madde 10",
        "probe_workflow",
        {
            "notify shipment_dispatched: payload user notified": (
                "no_role",
                "uretim",
                "laboratuvar",
                "dolum",
                "satin_alma",
            )
        },
        step=7,
        old=True,
        new=False,
    ),
    # 7. adım — Görevi üstlenen kişi gereken yetkisini ya da rolünü kaybederse görevi görmez ve
    # tamamlayamaz; yetkili başka bir üye tamamlar (karar 5). İptal bildirimi de aynı süzgeçten
    # geçer (plan §5.7).
    *_cells(
        "§8 madde 6",
        "probe_workflow",
        {
            "task batch_sample_analysis: claimer listed": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task conditional_release_approval: claimer listed": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task dispatch_shipment: claimer listed": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "satin_alma",
            ),
            "task finished_qc: claimer listed": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task incident_review: claimer listed": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task incoming_qc: claimer listed": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task maintenance_work_order_dolum: claimer listed": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task maintenance_work_order_laboratuvar: claimer listed": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task maintenance_work_order_planlama: claimer listed": (
                "no_role",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task maintenance_work_order_uretim: claimer listed": (
                "no_role",
                "planlama",
                "depo",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task maintenance_work_order_yonetim: claimer listed": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task material_prep: claimer listed": (
                "no_role",
                "planlama",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
            ),
            "task packaging_prep: claimer listed": (
                "no_role",
                "planlama",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
            ),
            "task pick_shipment: claimer listed": (
                "no_role",
                "planlama",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
            ),
            "task plan_shipment: claimer listed": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "satin_alma",
            ),
            "task problem_reported: claimer listed": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task purchase_order_approval: claimer listed": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task purchase_request: claimer listed": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "depo+sevkiyat",
            ),
            "task return_qc: claimer listed": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task return_rework: claimer listed": (
                "no_role",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task return_scrap: claimer listed": (
                "no_role",
                "planlama",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
            ),
            "task rework_order: claimer listed": (
                "no_role",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task sales_shortage: claimer listed": (
                "no_role",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task start_batch: claimer listed": (
                "no_role",
                "planlama",
                "depo",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task start_filling: claimer listed": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "cancel filling_order_cancelled after packaging_prep: claimer notified": (
                "no_role",
                "uretim",
                "laboratuvar",
                "sevkiyat",
                "satin_alma",
            ),
            "cancel filling_order_cancelled after start_filling: claimer notified": (
                "no_role",
                "uretim",
                "laboratuvar",
                "sevkiyat",
                "satin_alma",
            ),
            "cancel production_order_cancelled after material_prep: claimer notified": (
                "no_role",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
            ),
            "cancel production_order_cancelled after start_batch: claimer notified": (
                "no_role",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
            ),
            "cancel purchase_order_cancelled after purchase_order_approval: claimer notified": (
                "no_role",
                "planlama",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
            ),
            "cancel sales_order_cancelled after plan_shipment: claimer notified": (
                "no_role",
                "uretim",
                "laboratuvar",
                "dolum",
                "satin_alma",
            ),
            "cancel sales_order_cancelled after sales_shortage: claimer notified": (
                "no_role",
                "uretim",
                "laboratuvar",
                "dolum",
                "satin_alma",
            ),
            "cancel shipment_cancelled after dispatch_shipment: claimer notified": (
                "no_role",
                "uretim",
                "laboratuvar",
                "dolum",
                "satin_alma",
            ),
            "cancel shipment_cancelled after pick_shipment: claimer notified": (
                "no_role",
                "uretim",
                "laboratuvar",
                "dolum",
                "satin_alma",
            ),
        },
        step=7,
        old=True,
        new=False,
    ),
    # Görevi göremeyen üstlenen (rolünü ya da kuralın yetkisini taşımayan) 404 alır.
    *_cells(
        "§8 madde 6",
        "probe_workflow",
        {
            "task batch_sample_analysis: claimer complete": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task conditional_release_approval: claimer complete": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task dispatch_shipment: claimer complete": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "satin_alma",
            ),
            "task finished_qc: claimer complete": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task incident_review: claimer complete": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task incoming_qc: claimer complete": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task maintenance_work_order_dolum: claimer complete": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task maintenance_work_order_laboratuvar: claimer complete": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task maintenance_work_order_planlama: claimer complete": (
                "no_role",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task maintenance_work_order_uretim: claimer complete": (
                "no_role",
                "planlama",
                "depo",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task maintenance_work_order_yonetim: claimer complete": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task material_prep: claimer complete": (
                "no_role",
                "planlama",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
            ),
            "task packaging_prep: claimer complete": (
                "no_role",
                "planlama",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
            ),
            "task pick_shipment: claimer complete": (
                "no_role",
                "planlama",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
            ),
            "task plan_shipment: claimer complete": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "satin_alma",
            ),
            "task problem_reported: claimer complete": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task purchase_order_approval: claimer complete": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task purchase_request: claimer complete": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "depo+sevkiyat",
            ),
            "task return_qc: claimer complete": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task return_rework: claimer complete": (
                "no_role",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task return_scrap: claimer complete": (
                "no_role",
                "planlama",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
            ),
            "task rework_order: claimer complete": (
                "no_role",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task sales_shortage: claimer complete": (
                "no_role",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task start_batch: claimer complete": (
                "no_role",
                "planlama",
                "depo",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
            "task start_filling: claimer complete": (
                "no_role",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            ),
        },
        step=7,
        old=200,
        new=404,
    ),
    # Yönetim, Tüm birimlerin görevleri ile görevi görür ama kendi rolünün görevi olmadığından
    # tamamlayamaz (karar 5): 403.
    *_cells(
        "§8 madde 6",
        "probe_workflow",
        {
            "task batch_sample_analysis: claimer complete": ("yonetim",),
            "task dispatch_shipment: claimer complete": ("yonetim",),
            "task finished_qc: claimer complete": ("yonetim",),
            "task incoming_qc: claimer complete": ("yonetim",),
            "task maintenance_work_order_dolum: claimer complete": ("yonetim",),
            "task maintenance_work_order_laboratuvar: claimer complete": ("yonetim",),
            "task maintenance_work_order_planlama: claimer complete": ("yonetim",),
            "task maintenance_work_order_uretim: claimer complete": ("yonetim",),
            "task material_prep: claimer complete": ("yonetim",),
            "task packaging_prep: claimer complete": ("yonetim",),
            "task pick_shipment: claimer complete": ("yonetim",),
            "task plan_shipment: claimer complete": ("yonetim",),
            "task problem_reported: claimer complete": ("yonetim",),
            "task purchase_request: claimer complete": ("yonetim",),
            "task return_qc: claimer complete": ("yonetim",),
            "task return_rework: claimer complete": ("yonetim",),
            "task return_scrap: claimer complete": ("yonetim",),
            "task rework_order: claimer complete": ("yonetim",),
            "task sales_shortage: claimer complete": ("yonetim",),
            "task start_batch: claimer complete": ("yonetim",),
            "task start_filling: claimer complete": ("yonetim",),
        },
        step=7,
        old=200,
        new=403,
    ),
    # 9. adım — "Kim neyi görür" raporu ve Excel'i: yalnız admin (plan §5.10).
    *_cells(
        "yeni uç nokta: Kim neyi görür raporu (plan §5.10)",
        "endpoints",
        {
            "* /api/v1/access/report*": (
                "anonymous",
                "inactive",
            )
        },
        step=9,
        old=MISSING,
        new="401",
    ),
    *_cells(
        "yeni uç nokta: Kim neyi görür raporu (plan §5.10)",
        "endpoints",
        {
            "* /api/v1/access/report*": (
                "no_role",
                "yonetim",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            )
        },
        step=9,
        old=MISSING,
        new="403",
    ),
    *_cells(
        "yeni uç nokta: Kim neyi görür raporu (plan §5.10)",
        "endpoints",
        {
            "* /api/v1/access/report*": (
                "admin",
                "superuser",
            )
        },
        step=9,
        old=MISSING,
        new="allow",
    ),
    # 9. adım — Yetkilerim: giriş yapan herkes (plan §5.10).
    *_cells(
        "yeni uç nokta: Yetkilerim (plan §5.10)",
        "endpoints",
        {
            "* /api/v1/auth/me/access/": (
                "anonymous",
                "inactive",
            )
        },
        step=9,
        old=MISSING,
        new="401",
    ),
    *_cells(
        "yeni uç nokta: Yetkilerim (plan §5.10)",
        "endpoints",
        {
            "* /api/v1/auth/me/access/": (
                "no_role",
                "yonetim",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "admin",
                "superuser",
                "depo+sevkiyat",
            )
        },
        step=9,
        old=MISSING,
        new="allow",
    ),
    # 9. adım — Kişinin yetki matrisi: yalnız admin (plan §5.10).
    *_cells(
        "yeni uç nokta: kişinin yetki matrisi (plan §5.10)",
        "endpoints",
        {
            "* /api/v1/users/{*}/access/": (
                "anonymous",
                "inactive",
            )
        },
        step=9,
        old=MISSING,
        new="401",
    ),
    *_cells(
        "yeni uç nokta: kişinin yetki matrisi (plan §5.10)",
        "endpoints",
        {
            "* /api/v1/users/{*}/access/": (
                "no_role",
                "yonetim",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            )
        },
        step=9,
        old=MISSING,
        new="403",
    ),
    *_cells(
        "yeni uç nokta: kişinin yetki matrisi (plan §5.10)",
        "endpoints",
        {
            "* /api/v1/users/{*}/access/": (
                "admin",
                "superuser",
            )
        },
        step=9,
        old=MISSING,
        new="allow",
    ),
    # 9. adım — Yetki geçmişi: yalnız admin (plan §5.10).
    *_cells(
        "yeni uç nokta: yetki geçmişi (plan §5.10)",
        "endpoints",
        {
            "* /api/v1/users/{*}/access/history/": (
                "anonymous",
                "inactive",
            )
        },
        step=9,
        old=MISSING,
        new="401",
    ),
    *_cells(
        "yeni uç nokta: yetki geçmişi (plan §5.10)",
        "endpoints",
        {
            "* /api/v1/users/{*}/access/history/": (
                "no_role",
                "yonetim",
                "planlama",
                "depo",
                "uretim",
                "laboratuvar",
                "dolum",
                "sevkiyat",
                "satin_alma",
                "depo+sevkiyat",
            )
        },
        step=9,
        old=MISSING,
        new="403",
    ),
    *_cells(
        "yeni uç nokta: yetki geçmişi (plan §5.10)",
        "endpoints",
        {
            "* /api/v1/users/{*}/access/history/": (
                "admin",
                "superuser",
            )
        },
        step=9,
        old=MISSING,
        new="allow",
    ),
    # Plan dışı yeni modeller (cari hesaplar, docs/plan/cari-hesaplar.md; DECISIONS 2026-11-18):
    # denetim günlüğünü bugün okuyanlar (admin, yönetim) cari hareketi ve cari fiyatını bütün
    # alanlarıyla görür; mal kabul ve sevkiyat cariye yazıldığından kayıt izinde cari hareketleri de
    # vardır.
    *_cells(
        _LEDGER_MODELS,
        "probe_audit",
        {
            "model: ledger.ledgerentry": _AUDIT_READERS,
            "model: ledger.shipmentlineprice": _AUDIT_READERS,
        },
        step=8,
        old=MISSING,
        new="full",
    ),
    *_cells(
        _LEDGER_MODELS,
        "probe_audit",
        {"trail: ledger.ledgerentry create *": _AUDIT_READERS},
        step=8,
        old=MISSING,
        new=2,
    ),
    # Kayıt numarası önerisi: cari hareket belge türü (CH), öteki belge türleri gibi yalnız admin.
    *_cells(
        _LEDGER_MODELS,
        "probe_records",
        {"coding.suggest | document.CH": ("admin", "superuser")},
        step=8,
        old=MISSING,
        new="200",
    ),
    *_cells(
        _LEDGER_MODELS,
        "probe_records",
        {"coding.suggest | document.CH": _SIGNED_OUT},
        step=8,
        old=MISSING,
        new="401 not_authenticated",
    ),
    *_cells(
        _LEDGER_MODELS,
        "probe_records",
        {"coding.suggest | document.CH": (*_NO_PRICES, "yonetim", "satin_alma")},
        step=8,
        old=MISSING,
        new="403 permission_denied",
    ),
    *_cells(
        _LEDGER_ENDPOINTS,
        "endpoints",
        {"* /api/v1/ledger/*": _SIGNED_OUT},
        step=8,
        old=MISSING,
        new="401",
    ),
    *_cells(
        _LEDGER_ENDPOINTS,
        "endpoints",
        {
            f"* {_CUSTOMERS}*": _LEDGER_MANAGERS,
            "* /api/v1/ledger/suppliers/*": (*_LEDGER_MANAGERS, "satin_alma"),
        },
        step=8,
        old=MISSING,
        new="allow",
    ),
    *_cells(
        _LEDGER_ENDPOINTS,
        "endpoints",
        {
            f"* {_CUSTOMERS}*": (*_LEDGER_OTHERS, "satin_alma"),
            "* /api/v1/ledger/suppliers/*": (*_LEDGER_OTHERS, *_CUSTOMER_VIEWERS),
        },
        step=8,
        old=MISSING,
        new="403",
    ),
    *_cells(
        _LEDGER_ENDPOINTS,
        "endpoints",
        {
            **{
                f"{method} {_CUSTOMERS}{path}": _CUSTOMER_VIEWERS
                for method in ("GET", "HEAD")
                for path in (*_CUSTOMER_VIEW_PATHS, "{pk}/statement-xlsx/")
            },
            f"OPTIONS {_CUSTOMERS}*": _CUSTOMER_VIEWERS,
        },
        step=8,
        old=MISSING,
        new="allow",
    ),
    *_cells(
        _LEDGER_ENDPOINTS,
        "endpoints",
        {
            **{
                f"{method} {_CUSTOMERS}{path}": _CUSTOMER_VIEWERS
                for method in ("GET", "HEAD")
                for path in _CUSTOMER_PRICE_PATHS
            },
            f"POST {_CUSTOMERS}*": _CUSTOMER_VIEWERS,
        },
        step=8,
        old=MISSING,
        new="403",
    ),
)


def permitted(snapshot: str, case: str, persona: str, old: object, new: object) -> Allowed | None:
    """Farkı izin veren kayıt (yoksa `None`)."""
    for allowed in ALLOWED:
        if allowed.permits(snapshot, case, persona, old, new):
            return allowed
    return None


def required_for(snapshot: str) -> list[Allowed]:
    """Bu anlık görüntünün geçerli ve eşleşmesi gereken kayıtları."""
    return [item for item in ALLOWED if item.snapshot == snapshot and item.active and item.required]
