"""Firebase Cloud Messaging (HTTP v1) ile anlık bildirim gönderimi.

Hizmet hesabı dosyası `FCM_SERVICE_ACCOUNT_FILE` ayarıyla verilir (depoya girmez); boşsa anlık
bildirim kapalıdır ve hiçbir şey gönderilmez. Bildirimde yalnız başlık gider (KVKK: metin ve kişisel
veri gönderilmez); uygulama dokununca bildirim listesini ya da görevi açar.
"""

import json
import logging
import threading
import time
from dataclasses import dataclass
from typing import Any

import urllib3
from django.conf import settings

logger = logging.getLogger(__name__)

SCOPE = "https://www.googleapis.com/auth/firebase.messaging"
SEND_URL = "https://fcm.googleapis.com/v1/projects/{project}/messages:send"
# Firebase'in jetonun artık geçersiz olduğunu bildirdiği hata durumları (cihaz silinir).
STALE_ERRORS = frozenset({"UNREGISTERED", "INVALID_ARGUMENT", "NOT_FOUND", "SENDER_ID_MISMATCH"})
TIMEOUT = urllib3.Timeout(connect=5.0, read=10.0)

_http = urllib3.PoolManager()
_lock = threading.Lock()
_cache: dict[str, Any] = {}


def enabled() -> bool:
    return bool(getattr(settings, "FCM_SERVICE_ACCOUNT_FILE", ""))


@dataclass(frozen=True)
class Message:
    token: str
    title: str
    data: dict[str, str]
    urgent: bool = False


class StaleToken(Exception):
    """Jeton geçersiz: cihaz kaydı silinmeli."""


def _credentials() -> Any:
    """Hizmet hesabı kimliği (bir kez okunur); erişim jetonu süresi dolunca yenilenir."""
    from google.auth.transport.urllib3 import Request
    from google.oauth2 import service_account

    with _lock:
        creds = _cache.get("creds")
        if creds is None:
            creds = service_account.Credentials.from_service_account_file(
                settings.FCM_SERVICE_ACCOUNT_FILE, scopes=[SCOPE]
            )
            _cache["creds"] = creds
        if not creds.valid or (creds.expiry and creds.expiry.timestamp() - time.time() < 300):
            creds.refresh(Request(_http))
        return creds


def _project_id(creds: Any) -> str:
    return str(getattr(settings, "FCM_PROJECT_ID", "") or creds.project_id)


def send(message: Message) -> None:
    """Tek cihaza gönderir. Geçersiz jetonda `StaleToken`, öteki hatalarda `RuntimeError`."""
    creds = _credentials()
    body = {
        "message": {
            "token": message.token,
            "notification": {"title": message.title},
            "data": message.data,
            "android": {
                "priority": "HIGH" if message.urgent else "NORMAL",
                "notification": {"channel_id": "bildirimler"},
            },
        }
    }
    response = _http.request(
        "POST",
        SEND_URL.format(project=_project_id(creds)),
        body=json.dumps(body).encode(),
        headers={
            "Authorization": f"Bearer {creds.token}",
            "Content-Type": "application/json; charset=utf-8",
        },
        timeout=TIMEOUT,
        retries=False,
    )
    if response.status == 200:
        return
    status = _error_status(response.data)
    if response.status in (400, 404) and status in STALE_ERRORS:
        raise StaleToken(status)
    raise RuntimeError(f"FCM {response.status} {status}")


def _error_status(raw: bytes) -> str:
    try:
        error = json.loads(raw or b"{}").get("error", {})
    except ValueError:
        return ""
    for detail in error.get("details", []):
        code = detail.get("errorCode")
        if code:
            return str(code)
    return str(error.get("status", ""))
