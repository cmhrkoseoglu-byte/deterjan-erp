"""Android uygulamasının dağıtımı (A9): yayınlama, sürüm bilgisi, imzalı indirme bağlantısı."""

import json
from io import StringIO
from pathlib import Path
from typing import Any

import pytest
from django.core import signing
from django.core.management import CommandError, call_command
from rest_framework.test import APIClient

from apps.core import mobile_app
from apps.core.exceptions import BusinessRuleError
from apps.core.models import User

pytestmark = pytest.mark.django_db

APK_BYTES = b"PK\x03\x04" + b"inncos" * 100


@pytest.fixture(autouse=True)
def media(settings, tmp_path: Path) -> Path:
    settings.MEDIA_ROOT = str(tmp_path / "media")
    return tmp_path


def make_apk(directory: Path, name: str = "app.apk", content: bytes = APK_BYTES) -> Path:
    path = directory / name
    path.write_bytes(content)
    return path


def client_as(user: Any) -> APIClient:
    client = APIClient()
    client.force_authenticate(user)
    return client


# --- Yayınlama -----------------------------------------------------------------------------------


def test_publish_writes_release_and_site_info(media):
    release = mobile_app.publish_release(make_apk(media), "0.11.0", 12)

    assert release["min_version"] == "0.11.0"
    assert release["size"] == len(APK_BYTES)
    assert (mobile_app.release_dir() / "inncos-erp-0.11.0.apk").read_bytes() == APK_BYTES
    stored = json.loads((mobile_app.release_dir() / "release.json").read_text(encoding="utf-8"))
    assert stored["sha256"] == release["sha256"]

    site = APIClient().get("/api/v1/site/").json()
    assert site["mobile_app"] == {
        "latest_version": "0.11.0",
        "latest_version_code": 12,
        "min_version": "0.11.0",
    }


def test_site_without_release_has_null_mobile_app():
    assert APIClient().get("/api/v1/site/").json()["mobile_app"] is None


def test_new_release_keeps_min_version_and_removes_old_apk(media):
    mobile_app.publish_release(make_apk(media), "0.11.0", 12, "0.10.0")
    mobile_app.publish_release(make_apk(media, "b.apk"), "0.12.0", 13)

    assert mobile_app.current_release()["min_version"] == "0.10.0"
    files = sorted(p.name for p in mobile_app.release_dir().iterdir())
    assert files == ["inncos-erp-0.12.0.apk", "release.json"]


@pytest.mark.parametrize(
    ("version", "code", "min_version", "error"),
    [
        ("0.11.0", 12, None, "version_code_not_increased"),
        ("0.10.9", 13, None, "version_not_increased"),
        ("0.12", 13, None, "invalid_version"),
        ("0.12.0", 13, "0.13.0", "min_version_too_high"),
    ],
)
def test_publish_rules(media, version, code, min_version, error):
    mobile_app.publish_release(make_apk(media), "0.11.0", 12)

    with pytest.raises(BusinessRuleError) as raised:
        mobile_app.publish_release(make_apk(media), version, code, min_version)
    assert raised.value.code == error
    assert mobile_app.current_release()["version"] == "0.11.0"


def test_publish_rejects_non_apk(media):
    with pytest.raises(BusinessRuleError) as raised:
        mobile_app.publish_release(make_apk(media, content=b"<html>"), "0.11.0", 12)
    assert raised.value.code == "apk_invalid"
    assert mobile_app.current_release() is None


def test_release_without_apk_file_is_not_offered(media):
    mobile_app.publish_release(make_apk(media), "0.11.0", 12)
    (mobile_app.release_dir() / "inncos-erp-0.11.0.apk").unlink()

    assert mobile_app.current_release() is None
    assert APIClient().get("/api/v1/site/").json()["mobile_app"] is None


def test_management_command(media):
    out = StringIO()
    call_command(
        "publish_mobile_app",
        str(make_apk(media)),
        "--app-version=0.11.0",
        "--version-code=12",
        "--min-version=0.10.0",
        stdout=out,
    )
    assert "Yayınlandı: 0.11.0" in out.getvalue()

    with pytest.raises(CommandError, match="Sürüm kodu"):
        call_command(
            "publish_mobile_app", str(make_apk(media)), "--app-version=0.12.0", "--version-code=5"
        )


# --- İndirme -------------------------------------------------------------------------------------


def test_download_link_and_download(media, make_user):
    mobile_app.publish_release(make_apk(media), "0.11.0", 12)
    user = make_user("depo")

    link = client_as(user).post("/api/v1/mobile-app/link/")
    assert link.status_code == 200
    body = link.json()
    assert body["version"] == "0.11.0"
    assert body["expires_in"] == 600
    assert body["url"].startswith("/api/v1/mobile-app/download/?token=")

    # Telefonun tarayıcısı oturumsuz açar.
    response = APIClient().get(body["url"])
    assert response.status_code == 200
    assert response["Content-Type"] == "application/vnd.android.package-archive"
    assert "inncos-erp-0.11.0.apk" in response["Content-Disposition"]
    assert b"".join(response.streaming_content) == APK_BYTES


def test_download_link_requires_login(media):
    mobile_app.publish_release(make_apk(media), "0.11.0", 12)
    assert APIClient().post("/api/v1/mobile-app/link/").status_code in (401, 403)


def test_download_link_without_release(make_user):
    response = client_as(make_user("depo")).post("/api/v1/mobile-app/link/")
    assert response.status_code == 400
    assert response.json()["code"] == "no_release"


def test_portal_user_gets_no_link(media, make_user):
    mobile_app.publish_release(make_apk(media), "0.11.0", 12)
    portal = make_user(account_type=User.AccountType.CUSTOMER_PORTAL)

    with pytest.raises(BusinessRuleError):
        mobile_app.download_token(portal)
    # Portal kapısı (oturumla gelen istekte) yeni uç noktayı da kapatır.
    client = APIClient()
    client.force_login(portal)
    response = client.post("/api/v1/mobile-app/link/")
    assert response.status_code == 403
    assert response.json()["code"] == "portal_forbidden"


@pytest.mark.parametrize("case", ["bad", "expired", "inactive", "portal"])
def test_download_rejects_invalid_token(media, make_user, monkeypatch, case):
    mobile_app.publish_release(make_apk(media), "0.11.0", 12)
    user = make_user("depo")
    token = mobile_app.download_token(user)
    if case == "bad":
        token = token[:-2] + "xx"
    elif case == "expired":
        monkeypatch.setattr(mobile_app, "DOWNLOAD_MAX_AGE", -1)
    elif case == "inactive":
        User.objects.filter(pk=user.pk).update(is_active=False)
    elif case == "portal":
        token = signing.dumps(
            {"u": make_user(account_type=User.AccountType.CUSTOMER_PORTAL).pk},
            salt=mobile_app.DOWNLOAD_SALT,
            compress=True,
        )

    response = APIClient().get("/api/v1/mobile-app/download/", {"token": token})
    assert response.status_code == 404


def test_token_from_other_salt_is_rejected(media, make_user):
    mobile_app.publish_release(make_apk(media), "0.11.0", 12)
    token = signing.dumps({"u": make_user("depo").pk}, compress=True)
    assert mobile_app.user_for_token(token) is None
