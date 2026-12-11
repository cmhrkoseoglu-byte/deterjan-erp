"""İş akışı arka plan işleri (Celery)."""

from celery import shared_task

from apps.workflow import services


@shared_task(name="workflow.send_push", ignore_result=True)
def send_push(notification_ids: list[int]) -> None:
    """Bildirimleri alıcıların kayıtlı cihazlarına anlık bildirim olarak gönderir."""
    services.deliver_push(notification_ids)
