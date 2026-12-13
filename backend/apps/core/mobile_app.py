"""Android uygulamasının dağıtımı (docs/plan/ANDROID-uygulama.md A9).

Yayınlanan APK ve bilgisi `MEDIA_ROOT/mobile/` altında durur (göç yok):

- `release.json`: `{"version", "version_code", "min_version", "sha256", "size", "file",
  "published_at"}`
- `<file>`: imzalı APK (ör. `inncos-erp-0.11.0.apk`)

Yayınlamayı `publish_mobile_app` yönetim komutu yapar. İndirme, giriş yapmış personele verilen
10 dakikalık imzalı bağlantıyla olur: uygulama bağlantıyı telefonun tarayıcısında açar, böylece
uygulamaya ayrıca "paket kurma" izni gerekmez.
"""

import hashlib
import json
import logging
import os
import re
import shutil
import tempfile
from pathlib import Path
from typing import Any, TypedDict

from django.conf import settings
from django.core import signing
from django.utils import timezone

from apps.core.exceptions import BusinessRuleError
from apps.core.models import User

logger = logging.getLogger(__name__)

DOWNLOAD_SALT = "inncos.mobile-app.download"
DOWNLOAD_MAX_AGE = 600  # saniye
VERSION_RE = re.compile(r"^\d+\.\d+\.\d+$")
RELEASE_FILE = "release.json"


class Release(TypedDict):
    version: str
    version_code: int
    min_version: str
    sha256: str
    size: int
    file: str
    published_at: str


def release_dir() -> Path:
    return Path(settings.MEDIA_ROOT) / "mobile"


def parse_version(value: str) -> tuple[int, int, int]:
    """ "1.2.3" → (1, 2, 3). Biçim dışı değer `BusinessRuleError`."""
    if not VERSION_RE.match(value or ""):
        raise BusinessRuleError("invalid_version", f"Sürüm '1.2.3' biçiminde olmalıdır: {value!r}.")
    major, minor, patch = (int(part) for part in value.split("."))
    return major, minor, patch


def current_release() -> Release | None:
    """Yayındaki sürüm; yayınlanmamışsa ya da APK dosyası yoksa None."""
    path = release_dir() / RELEASE_FILE
    try:
        data: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return None
    if not (release_dir() / str(data.get("file", ""))).is_file():
        return None
    return Release(
        version=str(data["version"]),
        version_code=int(data["version_code"]),
        min_version=str(data.get("min_version") or data["version"]),
        sha256=str(data["sha256"]),
        size=int(data["size"]),
        file=str(data["file"]),
        published_at=str(data["published_at"]),
    )


def site_info() -> dict[str, Any] | None:
    """`/api/v1/site/` yanıtındaki uygulama sürümü (giriş öncesi de okunur)."""
    release = current_release()
    if release is None:
        return None
    return {
        "latest_version": release["version"],
        "latest_version_code": release["version_code"],
        "min_version": release["min_version"],
    }


def publish_release(
    apk: Path, version: str, version_code: int, min_version: str | None = None
) -> Release:
    """APK'yı yayınlar. Sürüm ve sürüm kodu yayındakinden büyük olmalıdır; en düşük sürüm
    verilmezse yayındaki korunur (ilk yayında yeni sürüm). Eski APK silinir."""
    parse_version(version)
    previous = current_release()
    if version_code < 1:
        raise BusinessRuleError("invalid_version_code", "Sürüm kodu pozitif olmalıdır.")
    if previous is not None:
        if version_code <= previous["version_code"]:
            raise BusinessRuleError(
                "version_code_not_increased",
                f"Sürüm kodu yayındakinden ({previous['version_code']}) büyük olmalıdır.",
            )
        if parse_version(version) <= parse_version(previous["version"]):
            raise BusinessRuleError(
                "version_not_increased",
                f"Sürüm yayındakinden ({previous['version']}) büyük olmalıdır.",
            )
    if min_version is None:
        min_version = previous["min_version"] if previous else version
    if parse_version(min_version) > parse_version(version):
        raise BusinessRuleError(
            "min_version_too_high", "En düşük sürüm, yayınlanan sürümden büyük olamaz."
        )
    if not apk.is_file():
        raise BusinessRuleError("apk_not_found", f"APK dosyası bulunamadı: {apk}")
    with apk.open("rb") as handle:
        if handle.read(4) != b"PK\x03\x04":
            raise BusinessRuleError("apk_invalid", "Dosya bir APK (zip) değil.")

    target_dir = release_dir()
    target_dir.mkdir(parents=True, exist_ok=True)
    name = f"inncos-erp-{version}.apk"
    digest = hashlib.sha256()
    with apk.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    # Önce geçici adla kopyala, sonra yerine taşı: yarım dosya hiç yayında görünmez.
    temp = target_dir / f".{name}.tmp"
    shutil.copyfile(apk, temp)
    os.replace(temp, target_dir / name)
    release = Release(
        version=version,
        version_code=version_code,
        min_version=min_version,
        sha256=digest.hexdigest(),
        size=(target_dir / name).stat().st_size,
        file=name,
        published_at=timezone.now().isoformat(),
    )
    fd, temp_json = tempfile.mkstemp(dir=target_dir, prefix=".release-", suffix=".json")
    with os.fdopen(fd, "w", encoding="utf-8") as out:
        json.dump(release, out, ensure_ascii=False, indent=2)
    os.chmod(temp_json, 0o644)
    os.replace(temp_json, target_dir / RELEASE_FILE)
    if previous is not None and previous["file"] != name:
        (target_dir / previous["file"]).unlink(missing_ok=True)
    logger.info("Android uygulaması yayınlandı: %s (%s)", version, version_code)
    return release


def download_token(user: User) -> str:
    """Kullanıcıya 10 dakikalık indirme bağlantısı jetonu (kişiye bağlı, imzalı)."""
    if user.is_portal:
        raise BusinessRuleError("portal_forbidden", "Uygulama yalnız personel içindir.")
    if current_release() is None:
        raise BusinessRuleError("no_release", "Henüz yayınlanmış bir uygulama sürümü yok.")
    return signing.dumps({"u": user.pk}, salt=DOWNLOAD_SALT, compress=True)


def user_for_token(token: str) -> User | None:
    """Geçerli jetonun personel kullanıcısı; süresi geçmiş, bozuk ya da pasif hesapta None."""
    try:
        data = signing.loads(token, salt=DOWNLOAD_SALT, max_age=DOWNLOAD_MAX_AGE)
    except signing.BadSignature:
        return None
    user = User.objects.filter(pk=data.get("u"), is_active=True).first()
    if user is None or user.is_portal:
        return None
    return user
