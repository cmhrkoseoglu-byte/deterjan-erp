"""İmzalı Android APK'sını yayınlar (docs/plan/ANDROID-uygulama.md A9, docs/KURULUM.md §16).

    python manage.py publish_mobile_app /tmp/inncos-erp-0.11.0.apk --app-version 0.11.0 \
        --version-code 12 [--min-version 0.10.0]

En düşük sürüm verilmezse yayındaki korunur; altındaki uygulamalar yalnız "Güncelleme gerekli"
ekranını gösterir.
"""

from pathlib import Path
from typing import Any

from django.core.management.base import BaseCommand, CommandError, CommandParser

from apps.core import mobile_app
from apps.core.exceptions import BusinessRuleError


class Command(BaseCommand):
    help = "İmzalı Android APK'sını yayınlar; uygulamalar yeni sürümü buradan indirir."

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument("apk", help="APK dosyasının yolu.")
        parser.add_argument("--app-version", required=True, help="ör. 0.11.0")
        parser.add_argument("--version-code", type=int, required=True, help="ör. 12")
        parser.add_argument(
            "--min-version",
            help="Bunun altındaki uygulama güncellenmeden kullanılamaz (verilmezse korunur).",
        )

    def handle(self, *args: Any, **options: Any) -> None:
        try:
            release = mobile_app.publish_release(
                Path(options["apk"]),
                options["app_version"],
                options["version_code"],
                options["min_version"],
            )
        except BusinessRuleError as error:
            raise CommandError(error.message) from error
        self.stdout.write(
            self.style.SUCCESS(
                f"Yayınlandı: {release['version']} (kod {release['version_code']}), "
                f"en düşük sürüm {release['min_version']}, {release['size']} bayt, "
                f"sha256 {release['sha256']}"
            )
        )
