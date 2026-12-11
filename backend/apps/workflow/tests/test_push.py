"""Anlık bildirim (mobil uygulama, Firebase Cloud Messaging): cihaz kaydı ve gönderim."""

import json
from types import SimpleNamespace
from typing import Any

import pytest
from rest_framework.test import APIClient

from apps.core.exceptions import BusinessRuleError
from apps.workflow import push, services
from apps.workflow.models import Notification, PushDevice

pytestmark = pytest.mark.django_db

BASE = "/api/v1/workflow/push-devices"
FCM_FILE = "/run/secrets/fcm.json"


def client_as(user: Any) -> APIClient:
    client = APIClient()
    client.force_authenticate(user)
    return client


class FakeFcm:
    """`push.send` yerine geçer: gönderilen mesajları tutar, istenen jetonda hata verir."""

    def __init__(self) -> None:
        self.sent: list[push.Message] = []
        self.stale: set[str] = set()
        self.broken: set[str] = set()

    def __call__(self, message: push.Message) -> None:
        if message.token in self.stale:
            raise push.StaleToken("UNREGISTERED")
        if message.token in self.broken:
            raise RuntimeError("FCM 503 UNAVAILABLE")
        self.sent.append(message)


@pytest.fixture
def fcm(settings, monkeypatch) -> FakeFcm:
    settings.FCM_SERVICE_ACCOUNT_FILE = FCM_FILE
    fake = FakeFcm()
    monkeypatch.setattr(push, "send", fake)
    return fake


# --- Cihaz kaydı ---------------------------------------------------------------------------------


def test_register_and_unregister_device(make_user):
    user = make_user()
    client = client_as(user)

    created = client.post(
        f"{BASE}/", {"token": " jeton-1 ", "app_version": "0.10.0"}, format="json"
    )
    assert created.status_code == 201
    assert created.json() == {"registered": True}
    device = PushDevice.objects.get()
    assert (device.user, device.token, device.platform, device.app_version) == (
        user,
        "jeton-1",
        "android",
        "0.10.0",
    )

    again = client.post(f"{BASE}/", {"token": "jeton-1"}, format="json")
    assert again.status_code == 201
    assert PushDevice.objects.count() == 1

    removed = client.post(f"{BASE}/unregister/", {"token": "jeton-1"}, format="json")
    assert removed.json() == {"deleted": 1}
    assert not PushDevice.objects.exists()


def test_same_token_moves_to_the_last_signed_in_user(make_user):
    """Ortak tablette kullanıcı değişince bildirimler yalnız son giriş yapana gider."""
    first, second = make_user(), make_user()
    services.register_push_device(first, "tablet")
    services.register_push_device(second, "tablet")

    assert list(PushDevice.objects.values_list("user", flat=True)) == [second.pk]


def test_cannot_unregister_someone_elses_device(make_user):
    owner, other = make_user(), make_user()
    services.register_push_device(owner, "jeton")

    response = client_as(other).post(f"{BASE}/unregister/", {"token": "jeton"}, format="json")

    assert response.json() == {"deleted": 0}
    assert PushDevice.objects.filter(user=owner).exists()


def test_register_rules(make_user):
    user = make_user()
    with pytest.raises(BusinessRuleError) as empty:
        services.register_push_device(user, "   ")
    assert empty.value.code == "push_token_required"
    with pytest.raises(BusinessRuleError) as platform:
        services.register_push_device(user, "x", platform="ios")
    assert platform.value.code == "push_platform"

    response = client_as(user).post(f"{BASE}/", {"token": ""}, format="json")
    assert response.status_code == 400


def test_device_endpoints_need_sign_in():
    client = APIClient()
    assert client.post(f"{BASE}/", {"token": "x"}, format="json").status_code == 401
    assert client.post(f"{BASE}/unregister/", {"token": "x"}, format="json").status_code == 401


# --- Gönderim ------------------------------------------------------------------------------------


def test_notify_sends_title_only_to_recipients_devices(
    make_user, fcm, django_capture_on_commit_callbacks
):
    me, other = make_user(), make_user()
    services.register_push_device(me, "telefon")
    services.register_push_device(me, "tablet")
    services.register_push_device(other, "baskasi")

    with django_capture_on_commit_callbacks(execute=True):
        created = services.notify(
            [me], title="Şarj bitti", body="Kişisel ayrıntı", level=Notification.Level.WARNING
        )

    assert sorted(m.token for m in fcm.sent) == ["tablet", "telefon"]
    message = fcm.sent[0]
    assert message.title == "Şarj bitti"
    assert message.data == {"notification_id": str(created[0].pk), "task_id": ""}
    assert message.urgent is True
    assert "Kişisel ayrıntı" not in json.dumps(message.data)


def test_push_is_off_without_service_account(make_user, settings, monkeypatch):
    settings.FCM_SERVICE_ACCOUNT_FILE = ""
    fake = FakeFcm()
    monkeypatch.setattr(push, "send", fake)
    user = make_user()
    services.register_push_device(user, "telefon")
    notification = services.notify([user], title="x")[0]

    assert services.deliver_push([notification.pk]) == 0
    assert fake.sent == []


def test_stale_token_is_removed_and_other_errors_do_not_stop_delivery(make_user, fcm):
    user = make_user()
    for token in ("eski", "bozuk", "iyi"):
        services.register_push_device(user, token)
    fcm.stale.add("eski")
    fcm.broken.add("bozuk")
    notification = services.notify([user], title="x")[0]

    assert services.deliver_push([notification.pk]) == 1

    assert [m.token for m in fcm.sent] == ["iyi"]
    assert sorted(PushDevice.objects.values_list("token", flat=True)) == ["bozuk", "iyi"]


def test_read_notifications_and_inactive_users_get_nothing(make_user, fcm):
    reader, leaver = make_user(), make_user()
    services.register_push_device(reader, "okuyan")
    services.register_push_device(leaver, "ayrilan")
    read, left = services.notify([reader, leaver], title="x")
    services.mark_notifications_read(reader, [read.pk])
    leaver.is_active = False
    leaver.save(update_fields=["is_active"])

    assert services.deliver_push([read.pk, left.pk]) == 0
    assert fcm.sent == []
    assert list(PushDevice.objects.values_list("token", flat=True)) == ["okuyan"]


# --- FCM istemcisi -------------------------------------------------------------------------------


class FakeResponse(SimpleNamespace):
    status: int
    data: bytes


def _fcm_client(settings, monkeypatch, status: int, payload: dict[str, Any]) -> list[dict]:
    settings.FCM_SERVICE_ACCOUNT_FILE = FCM_FILE
    settings.FCM_PROJECT_ID = ""
    creds = SimpleNamespace(token="erisim", project_id="inncos-erp")
    monkeypatch.setattr(push, "_credentials", lambda: creds)
    calls: list[dict] = []

    def request(method: str, url: str, **kwargs: Any) -> FakeResponse:
        calls.append({"method": method, "url": url, **kwargs})
        return FakeResponse(status=status, data=json.dumps(payload).encode())

    monkeypatch.setattr(push._http, "request", request)
    return calls


def test_fcm_request_carries_title_and_data_only(settings, monkeypatch):
    calls = _fcm_client(settings, monkeypatch, 200, {"name": "x"})

    push.send(push.Message(token="t", title="Başlık", data={"notification_id": "5"}))

    (call,) = calls
    assert call["url"] == "https://fcm.googleapis.com/v1/projects/inncos-erp/messages:send"
    assert call["headers"]["Authorization"] == "Bearer erisim"
    message = json.loads(call["body"])["message"]
    assert message["token"] == "t"
    assert message["notification"] == {"title": "Başlık"}
    assert message["data"] == {"notification_id": "5"}
    assert message["android"]["priority"] == "NORMAL"


def test_fcm_unregistered_token_is_stale(settings, monkeypatch):
    _fcm_client(
        settings,
        monkeypatch,
        404,
        {"error": {"status": "NOT_FOUND", "details": [{"errorCode": "UNREGISTERED"}]}},
    )
    with pytest.raises(push.StaleToken):
        push.send(push.Message(token="t", title="x", data={}))


def test_fcm_server_error_is_not_stale(settings, monkeypatch):
    _fcm_client(settings, monkeypatch, 503, {"error": {"status": "UNAVAILABLE"}})
    with pytest.raises(RuntimeError, match="503 UNAVAILABLE"):
        push.send(push.Message(token="t", title="x", data={}))
