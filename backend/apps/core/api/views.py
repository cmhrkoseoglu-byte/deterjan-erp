import logging
from typing import Any
from urllib.parse import urlencode

from django.conf import settings
from django.contrib.auth import password_validation
from django.db.models import Count, Exists, IntegerField, OuterRef, QuerySet, Subquery
from django.db.models.functions import Coalesce
from django.http import FileResponse, HttpRequest, HttpResponse, JsonResponse
from django.urls import reverse
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views import defaults
from django.views.csrf import csrf_failure as django_csrf_failure
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import generics, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import BaseThrottle
from rest_framework.views import APIView

from apps.core import (
    access_report,
    audit_filter,
    health,
    mobile_app,
    ratelimit,
    records,
    security,
    services,
)
from apps.core.access import AUDIT_LOG
from apps.core.api.filters import AuditLogFilter, UserFilter
from apps.core.api.serializers import (
    AccessHistoryEntrySerializer,
    AttachmentQuerySerializer,
    AttachmentRemoveSerializer,
    AttachmentSerializer,
    AttachmentUploadSerializer,
    AuditLogSerializer,
    FieldDeviceSerializer,
    HealthSerializer,
    IssuedPasswordSerializer,
    LoginSerializer,
    MeSerializer,
    MobileAppLinkSerializer,
    OtpCodeSerializer,
    OtpSetupSerializer,
    PasswordChangeSerializer,
    PasswordConfirmSerializer,
    RecoveryCodesSerializer,
    SecurityStatusSerializer,
    SiteInfoSerializer,
    UserAccessResultSerializer,
    UserAccessSerializer,
    UserAccessUpdateSerializer,
    UserCreateSerializer,
    UserSerializer,
    UserUpdateSerializer,
)
from apps.core.attachments import INLINE_TYPES
from apps.core.authentication import CsrfFailed
from apps.core.effective_access import active_overrides
from apps.core.exceptions import BusinessRuleError
from apps.core.models import AccessOverride, Attachment, AuditLog, LoginLockout, TOTPDevice, User
from apps.core.permissions import AccessAdminOnly, AdminOnly, HasAccess, Public, SignedIn
from apps.core.user_access import OverrideSpec


def _is_api(request: HttpRequest) -> bool:
    return request.path.startswith("/api/")


def csrf_failure(request: HttpRequest, reason: str = "") -> HttpResponse:
    """CSRF_FAILURE_VIEW: API'de `{"code": "csrf_failed", ...}` JSON, diğer sayfalarda Django'nun
    kendi sayfası."""
    if _is_api(request):
        return JsonResponse(
            {"code": CsrfFailed.default_code, "detail": str(CsrfFailed.default_detail)},
            status=403,
            json_dumps_params={"ensure_ascii": False},
        )
    return django_csrf_failure(request, reason)


def page_not_found(request: HttpRequest, exception: Exception) -> HttpResponse:
    """handler404: tanımsız /api/ adreslerinde JSON, diğer sayfalarda Django'nun kendi sayfası."""
    if _is_api(request):
        return JsonResponse(
            {"code": "not_found", "detail": "Bulunamadı."},
            status=404,
            json_dumps_params={"ensure_ascii": False},
        )
    return defaults.page_not_found(request, exception)


def server_error(request: HttpRequest) -> HttpResponse:
    """handler500: API'de JSON, diğer sayfalarda Django'nun kendi sayfası."""
    if _is_api(request):
        return JsonResponse(
            {"code": "server_error", "detail": "Sunucu hatası. Lütfen daha sonra tekrar deneyin."},
            status=500,
            json_dumps_params={"ensure_ascii": False},
        )
    return defaults.server_error(request)


class LoginRateThrottle(BaseThrottle):
    """Giriş denemelerini istemci IP'si başına sınırlar (`LOGIN_RATE_LIMIT`).

    IP, denetim günlüğüyle aynı şekilde nginx'in `X-Real-IP` başlığından alınır; istemcinin
    gönderdiği `X-Forwarded-For` dikkate alınmaz. Sayaç paylaşılan önbellekte (Redis) tutulur.
    """

    def allow_request(self, request: Request, view: Any) -> bool:
        return not ratelimit.login_rate_exceeded(request._request)

    def wait(self) -> float:
        return float(ratelimit.login_rate_period())


# Giriş gerektirmeyen uçların şemadaki kimlik doğrulaması: drf-spectacular bunu yalnız `AllowAny`
# izninden çıkarır, `Public` işaretinde açıkça yazılır (şema bugünkü gibi kalır). Oturumla ya da
# oturumsuz çağrılabilir; kimlik doğrulaması olmayan uçta yalnız oturumsuz.
OPTIONAL_AUTH: Any = [{"cookieAuth": []}, {}]
NO_AUTH: Any = [{}]
logger = logging.getLogger(__name__)


class HealthView(APIView):
    """Servis sağlık durumu. Kimlik doğrulama gerektirmez (izleme araçları için)."""

    authentication_classes: list = []
    permission_classes = [Public("izleme araçlarının sağlık denetimi")]

    @extend_schema(responses={200: HealthSerializer, 503: HealthSerializer}, auth=NO_AUTH)
    def get(self, request: Request) -> Response:
        checks = {
            "db": "ok" if health.check_database() else "error",
            "redis": "ok" if health.check_redis() else "error",
        }
        healthy = all(value == "ok" for value in checks.values())
        body = {"status": "ok" if healthy else "error", **checks}
        return Response(
            body, status=status.HTTP_200_OK if healthy else status.HTTP_503_SERVICE_UNAVAILABLE
        )


class SiteInfoView(APIView):
    """Ortam bilgisi (giriş gerektirmez): SPA eğitim ortamı şeridini buna göre gösterir."""

    authentication_classes: list = []
    permission_classes = [Public("giriş ekranından önce okunan ortam bilgisi")]

    @extend_schema(responses={200: SiteInfoSerializer}, auth=NO_AUTH)
    def get(self, request: Request) -> Response:
        return Response(
            {
                "training_mode": bool(settings.TRAINING_MODE),
                "mobile_app": mobile_app.site_info(),
            }
        )


class MobileAppLinkView(APIView):
    """Android uygulamasını indirmek için 10 dakikalık bağlantı (uygulama ve web kullanır)."""

    permission_classes = [SignedIn("personelin kendi indirme bağlantısı")]

    @extend_schema(request=None, responses={200: MobileAppLinkSerializer})
    def post(self, request: Request) -> Response:
        release = mobile_app.current_release()
        token = mobile_app.download_token(_actor(request))
        url = reverse("core:mobile-app-download") + "?" + urlencode({"token": token})
        return Response(
            {
                "url": url,
                "expires_in": mobile_app.DOWNLOAD_MAX_AGE,
                "version": release["version"] if release else "",
            }
        )


class MobileAppDownloadView(APIView):
    """İmzalı bağlantıyla APK'yı verir: telefonun tarayıcısı oturumsuz açar, jeton kişiye bağlı
    ve 10 dakika geçerlidir."""

    authentication_classes: list = []
    permission_classes = [Public("imzalı, 10 dakikalık indirme bağlantısı")]

    @extend_schema(
        parameters=[OpenApiParameter("token", str, required=True)],
        responses={(200, "application/vnd.android.package-archive"): OpenApiTypes.BINARY},
        auth=NO_AUTH,
    )
    def get(self, request: Request) -> FileResponse:
        user = mobile_app.user_for_token(request.query_params.get("token", ""))
        if user is None:
            raise NotFound("İndirme bağlantısının süresi dolmuş ya da geçersiz.")
        release = mobile_app.current_release()
        if release is None:
            raise NotFound("Yayınlanmış uygulama yok.")
        handle = (mobile_app.release_dir() / release["file"]).open("rb")
        logger.info("Android uygulaması indirildi: %s, kullanıcı %s", release["version"], user.pk)
        response = FileResponse(
            handle,
            as_attachment=True,
            filename=release["file"],
            content_type="application/vnd.android.package-archive",
        )
        response["X-Content-Type-Options"] = "nosniff"
        response["Cache-Control"] = "no-store"
        return response


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfView(APIView):
    """SPA açılışında çağrılır; `csrftoken` çerezini ayarlar."""

    permission_classes = [Public("girişten önce CSRF çerezini ayarlar")]

    @extend_schema(responses={204: None}, auth=OPTIONAL_AUTH)
    def get(self, request: Request) -> Response:
        return Response(status=status.HTTP_204_NO_CONTENT)


# DRF, giriş yapmamış istekte CSRF kontrolü yapmaz; giriş formu CSRF saldırısına karşı
# (login CSRF) burada açıkça korunur.
@method_decorator(csrf_protect, name="dispatch")
class LoginView(APIView):
    permission_classes = [Public("giriş formu")]
    throttle_classes = [LoginRateThrottle]

    @extend_schema(
        request=LoginSerializer,
        responses={200: MeSerializer, 400: OpenApiResponse(description="invalid_credentials")},
        auth=OPTIONAL_AUTH,
    )
    def post(self, request: Request) -> Response:
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = services.login_user(
            request._request,
            serializer.validated_data["username"],
            serializer.validated_data["password"],
            serializer.validated_data.get("otp_code", ""),
        )
        return Response(MeSerializer(user, context={"request": request}).data)


class LogoutView(APIView):
    permission_classes = [Public("çıkış; oturumu düşmüş istemci de çağırır")]

    @extend_schema(request=None, responses={204: None}, auth=OPTIONAL_AUTH)
    def post(self, request: Request) -> Response:
        services.logout_user(request._request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(generics.RetrieveAPIView):
    serializer_class = MeSerializer
    permission_classes = [SignedIn("kişinin kendi hesabı")]

    def get_object(self) -> User:
        return self.request.user  # type: ignore[return-value]


def _actor(request: Request) -> User:
    return request.user  # type: ignore[return-value]


class SecurityStatusView(APIView):
    """Kendi güvenlik durumum: 2FA, kalan kurtarma kodu, saha tableti, şifre kuralları."""

    permission_classes = [SignedIn("kişinin kendi güvenlik durumu")]

    @extend_schema(responses=SecurityStatusSerializer)
    def get(self, request: Request) -> Response:
        user = _actor(request)
        body = {
            "otp_enabled": security.otp_enabled(user),
            "otp_required": security.otp_required_for(user),
            "recovery_codes_remaining": security.remaining_recovery_codes(user),
            "field_device": security.is_field_device(request._request),
            "idle_timeout_seconds": security.idle_timeout_seconds(request._request),
            "password_help": password_validation.password_validators_help_texts(),
        }
        return Response(SecurityStatusSerializer(body).data)


class OtpSetupView(APIView):
    """2FA kurulumunu başlatır: QR kod (SVG) ve elle girilecek anahtar."""

    permission_classes = [SignedIn("kişinin kendi iki aşamalı doğrulaması")]

    @extend_schema(request=None, responses=OtpSetupSerializer)
    def post(self, request: Request) -> Response:
        setup = security.start_otp_setup(_actor(request))
        return Response(
            OtpSetupSerializer(
                {"secret": setup.secret, "uri": setup.uri, "qr_svg": setup.qr_svg}
            ).data
        )


class OtpConfirmView(APIView):
    """Uygulamadaki ilk kodla kurulumu tamamlar; kurtarma kodları yalnızca bu yanıtta görünür."""

    permission_classes = [SignedIn("kişinin kendi iki aşamalı doğrulaması")]

    @extend_schema(request=OtpCodeSerializer, responses=RecoveryCodesSerializer)
    def post(self, request: Request) -> Response:
        body = OtpCodeSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        codes = security.confirm_otp_setup(_actor(request), body.validated_data["code"])
        return Response(RecoveryCodesSerializer({"recovery_codes": codes}).data)


class OtpRecoveryCodesView(APIView):
    """Geçerli bir doğrulama koduyla yeni kurtarma kodları (eskiler geçersiz olur)."""

    permission_classes = [SignedIn("kişinin kendi iki aşamalı doğrulaması")]

    @extend_schema(request=OtpCodeSerializer, responses=RecoveryCodesSerializer)
    def post(self, request: Request) -> Response:
        body = OtpCodeSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        codes = security.regenerate_recovery_codes(_actor(request), body.validated_data["code"])
        return Response(RecoveryCodesSerializer({"recovery_codes": codes}).data)


class OtpDisableView(APIView):
    """Kendi 2FA'mı kapatırım (şifreyle; zorunlu rolde kapatılamaz)."""

    permission_classes = [SignedIn("kişinin kendi iki aşamalı doğrulaması")]

    @extend_schema(request=PasswordConfirmSerializer, responses={204: None})
    def post(self, request: Request) -> Response:
        body = PasswordConfirmSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        security.disable_otp(_actor(request), body.validated_data["password"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class PasswordChangeView(APIView):
    """Kendi şifremi değiştiririm. Şifre politikası uygulanır; oturum açık kalır."""

    permission_classes = [SignedIn("kişinin kendi şifresi")]

    @extend_schema(request=PasswordChangeSerializer, responses={204: None})
    def post(self, request: Request) -> Response:
        body = PasswordChangeSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        security.change_password(
            request._request,
            _actor(request),
            body.validated_data["old_password"],
            body.validated_data["new_password"],
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class FieldDeviceView(APIView):
    """Bu tarayıcıyı saha tableti olarak işaretler ya da işareti kaldırır (yalnızca admin).
    İşaret imzalı bir çerezdir; tablette kim giriş yaparsa yapsın kısa hareketsizlik süresi
    geçerlidir."""

    permission_classes = [AdminOnly]

    @extend_schema(request=FieldDeviceSerializer, responses=FieldDeviceSerializer)
    def post(self, request: Request) -> Response:
        body = FieldDeviceSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        enabled = body.validated_data["enabled"]
        response = Response(FieldDeviceSerializer({"enabled": enabled}).data)
        security.set_field_device(_actor(request), response, enabled)
        return response


def _personal_count(effect: str) -> Coalesce:
    """Kullanıcının etkin kişiye özel ayar sayısı (alt sorgu: rol süzgecinin birleşimi sayıyı
    çoğaltmaz)."""
    rows = (
        active_overrides()
        .filter(user=OuterRef("pk"), effect=effect)
        .order_by()
        .values("user")
        .annotate(n=Count("pk"))
        .values("n")
    )
    return Coalesce(Subquery(rows, output_field=IntegerField()), 0)


ROLES_ON_ACCESS_PAGE = (
    "Roller Sistem › Kullanıcılar › Yetkiler ekranında, gerekçe yazılarak değiştirilir."
)
ACCESS_ERRORS = (
    "access_changed, cannot_edit_own_access, admin_has_all_access, unknown_role, role_not_seeded, "
    "cannot_remove_own_admin, last_admin, access_duplicate, unknown_access, "
    "open_records_revoke_only, access_not_grantable, access_locked, access_requires_role, "
    "access_conflict, access_requires, access_note_required, validation_error"
)


class UserViewSet(viewsets.ReadOnlyModelViewSet):
    """Kullanıcı yönetimi (yalnızca admin): liste, yeni kullanıcı (geçici şifreyle), bilgi
    güncelleme, pasife alma / etkinleştirme, şifre sıfırlama, kilit açma, 2FA sıfırlama; roller ve
    kişiye özel yetkiler (`access/`) ile geçmişi (`access/history/`).
    Kullanıcı silinmez (pasife alınır); kullanıcıda `PUT` yoktur, güncelleme `PATCH` ile."""

    serializer_class = UserSerializer
    permission_classes = [AdminOnly]
    filterset_class = UserFilter
    search_fields = ["username", "full_name", "email"]
    ordering_fields = ["username", "full_name", "date_joined", "last_login"]
    ordering = ["username"]

    def get_queryset(self) -> QuerySet[User]:
        locked = LoginLockout.objects.filter(
            username=OuterRef("username"), locked_until__gt=timezone.now()
        )
        otp = TOTPDevice.objects.filter(user=OuterRef("pk"), confirmed_at__isnull=False)
        # Portal hesapları (müşteri ve tedarikçi yetkilileri) /api/v1/portal/accounts/ altında
        # yönetilir; çalışan listesinde ve rol/yetki ekranlarında görünmez.
        staff = User.objects.filter(account_type=User.AccountType.STAFF)
        return staff.prefetch_related("groups").annotate(
            is_locked_now=Exists(locked),
            has_otp=Exists(otp),
            granted_count=_personal_count(AccessOverride.Effect.GRANT),
            revoked_count=_personal_count(AccessOverride.Effect.REVOKE),
        )

    @extend_schema(request=None, responses=UserSerializer)
    @action(detail=True, methods=["post"])
    def unlock(self, request: Request, pk: str | None = None) -> Response:
        user = self.get_object()
        security.unlock_user(_actor(request), user)
        return Response(self.get_serializer(self.get_queryset().get(pk=user.pk)).data)

    @extend_schema(request=None, responses=UserSerializer)
    @action(detail=True, methods=["post"], url_path="reset-otp")
    def reset_otp(self, request: Request, pk: str | None = None) -> Response:
        user = self.get_object()
        security.reset_otp(_actor(request), user)
        return Response(self.get_serializer(self.get_queryset().get(pk=user.pk)).data)

    def _fresh(self, user: User) -> Any:
        return self.get_serializer(self.get_queryset().get(pk=user.pk)).data

    def _issued(self, user: User, password: str, status_code: int) -> Response:
        """Geçici şifreli yanıt: tarayıcı ya da ara sunucu önbelleğine yazılmaz."""
        response = Response(
            {"user": self._fresh(user), "temporary_password": password}, status=status_code
        )
        response["Cache-Control"] = "no-store"
        return response

    @extend_schema(request=UserCreateSerializer, responses={201: IssuedPasswordSerializer})
    def create(self, request: Request) -> Response:
        body = UserCreateSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        user, password = services.create_user(_actor(request), **body.validated_data)
        return self._issued(user, password, status.HTTP_201_CREATED)

    @extend_schema(
        request=UserUpdateSerializer,
        responses={200: UserSerializer, 400: OpenApiResponse(description="roles_on_access_page")},
    )
    def partial_update(self, request: Request, pk: str | None = None) -> Response:
        """Bilgi güncelleme. Roller burada değişmez: Yetkiler ekranında gerekçeyle değişir
        (`PUT access/`); rol gönderen eski istemci `roles_on_access_page` alır."""
        user = self.get_object()
        if "roles" in request.data:
            raise BusinessRuleError("roles_on_access_page", ROLES_ON_ACCESS_PAGE)
        body = UserUpdateSerializer(data=request.data, partial=True)
        body.is_valid(raise_exception=True)
        services.update_user(_actor(request), user, **body.validated_data)
        return Response(self._fresh(user))

    @extend_schema(methods=["GET"], responses=UserAccessSerializer)
    @extend_schema(
        methods=["PUT"],
        request=UserAccessUpdateSerializer,
        responses={
            200: UserAccessResultSerializer,
            400: OpenApiResponse(description=ACCESS_ERRORS),
        },
    )
    @action(
        detail=True, methods=["get", "put"], url_path="access", permission_classes=[AccessAdminOnly]
    )
    def access(self, request: Request, pk: str | None = None) -> Response:
        """Kişinin yetki matrisi (GET) ve kaydı (PUT): roller ve istenen etkin kişiye özel
        ayarların tam listesi, gerekçe ve sürüm belirteciyle. `dry_run` yazmadan özeti ve
        uyarıları döner. Hesap kişi etkinmiş gibi yapılır."""
        user = self.get_object()
        if request.method == "GET":
            body = access_report.matrix(User.objects.get(pk=user.pk), _actor(request))
            return Response(UserAccessSerializer(body).data)
        data = UserAccessUpdateSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        values = data.validated_data
        options: dict[str, Any] = {
            "version": values["version"],
            "overrides": [OverrideSpec(**item) for item in values["overrides"]],
            "note": values["note"],
            "dry_run": values["dry_run"],
        }
        if "roles" in values:
            options["roles"] = values["roles"]
        plan = services.set_user_access(_actor(request), user, **options)
        saved = plan.changed and not values["dry_run"]
        fresh = (
            access_report.matrix(User.objects.get(pk=user.pk), _actor(request)) if saved else None
        )
        result = access_report.save_result(plan, dry_run=values["dry_run"], fresh=fresh)
        return Response(UserAccessResultSerializer(result).data)

    @extend_schema(responses=AccessHistoryEntrySerializer(many=True), filters=False)
    @action(
        detail=True,
        methods=["get"],
        url_path="access/history",
        permission_classes=[AccessAdminOnly],
    )
    def access_history(self, request: Request, pk: str | None = None) -> Response:
        """Kişinin rol ve kişiye özel yetki geçmişi (yeniden eskiye, sayfalı): tarih, değiştiren,
        gerekçe, roller önce/sonra ve eklenen, kaldırılan, biten (nedeniyle) satırlar."""
        user = self.get_object()
        page = self.paginate_queryset(access_report.history_entries(user))
        assert page is not None
        items = access_report.history_items(page)
        return self.get_paginated_response(AccessHistoryEntrySerializer(items, many=True).data)

    @extend_schema(request=None, responses=UserSerializer)
    @action(detail=True, methods=["post"])
    def deactivate(self, request: Request, pk: str | None = None) -> Response:
        user = self.get_object()
        services.set_user_active(_actor(request), user, False)
        return Response(self._fresh(user))

    @extend_schema(request=None, responses=UserSerializer)
    @action(detail=True, methods=["post"])
    def activate(self, request: Request, pk: str | None = None) -> Response:
        user = self.get_object()
        services.set_user_active(_actor(request), user, True)
        return Response(self._fresh(user))

    @extend_schema(request=None, responses=IssuedPasswordSerializer)
    @action(detail=True, methods=["post"], url_path="reset-password")
    def reset_password(self, request: Request, pk: str | None = None) -> Response:
        user = self.get_object()
        password = services.reset_user_password(_actor(request), user)
        return self._issued(user, password, status.HTTP_200_OK)


class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    """Denetim günlüğü (Denetim günlüğü: Görür). Salt okunur.

    Kayıtlar ve alanlar kişinin yetkisine göre kayıt defteriyle süzülür (plan §5.6,
    `core.audit_filter`): gizli kayıt listede, sayımda ve ayrıntıda yoktur (404); gizli not
    aramada eşleşmez.
    """

    serializer_class = AuditLogSerializer
    # Tek kural bütün metotlara (karşılanmayan metot dahil): okuyamayana 403, okuyana 405.
    permission_classes = [HasAccess(AUDIT_LOG)]
    filterset_class = AuditLogFilter
    search_fields = ["object_repr", audit_filter.NOTE]
    ordering_fields = ["timestamp"]
    ordering = ["-timestamp", "-id"]

    def _audit_view(self) -> audit_filter.AuditView:
        view = getattr(self, "_audit_view_cache", None)
        if view is None:
            view = audit_filter.view_for(self.request.user)
            self._audit_view_cache = view
        return view

    def get_queryset(self) -> QuerySet[AuditLog]:
        entries = AuditLog.objects.select_related("actor", "content_type")
        if getattr(self, "swagger_fake_view", False):
            return entries.none()
        return audit_filter.visible_entries(self._audit_view(), entries)

    def get_serializer(self, *args: Any, **kwargs: Any) -> Any:
        if args and args[0] is not None:
            shown = args[0] if isinstance(args[0], list | tuple) else [args[0]]
            audit_filter.mask_entries(self._audit_view(), shown)
        return super().get_serializer(*args, **kwargs)


class AttachmentViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Kayda bağlı dosya ekleri (lot, mal kabul, numune, yorum).

    Liste `?content_type=inventory.lot&object_id=5` ister. Yükleme `multipart/form-data`.
    Dosyalar açık `/media` yolundan değil, giriş yapmış kullanıcıya `download` ucundan verilir.
    Ekler silinmez; `remove` ile kaldırılır (yükleyen ya da admin). Eki yalnızca bağlı olduğu kaydı
    kendi ekranında görebilen görür (`core.records`); göremeyene ek yokmuş gibi davranılır.
    """

    serializer_class = AttachmentSerializer
    permission_classes = [SignedIn("ek, bağlı olduğu kaydın kuralını izler (core.records)")]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    pagination_class = None

    def get_queryset(self) -> QuerySet[Attachment]:
        return Attachment.objects.select_related("content_type", "created_by", "removed_by")

    def get_object(self) -> Attachment:
        """Tek ek (okuma, indirme, kaldırma): kaydını göremeyene ek yokmuş gibi."""
        attachment: Attachment = super().get_object()
        if not records.can_view(self.request.user, attachment.related_object):
            raise NotFound("Ek bulunamadı.")
        return attachment

    @extend_schema(parameters=[AttachmentQuerySerializer])
    def list(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        query = AttachmentQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        content_type, target = services.attachment_target(
            query.validated_data["content_type"],
            query.validated_data["object_id"],
            request.user,  # type: ignore[arg-type]
        )
        queryset = self.get_queryset().filter(content_type=content_type, object_id=target.pk)
        if not query.validated_data["include_removed"]:
            queryset = queryset.filter(is_active=True)
        return Response(self.get_serializer(queryset, many=True).data)

    @extend_schema(
        request={"multipart/form-data": AttachmentUploadSerializer},
        responses={201: AttachmentSerializer},
    )
    def create(self, request: Request) -> Response:
        body = AttachmentUploadSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        data = body.validated_data
        attachment = services.add_attachment(
            request.user,  # type: ignore[arg-type]
            target_type=data["content_type"],
            object_id=data["object_id"],
            file=data["file"],
            kind=data["kind"],
            note=data.get("note", ""),
        )
        return Response(self.get_serializer(attachment).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=AttachmentRemoveSerializer, responses=AttachmentSerializer)
    @action(detail=True, methods=["post"])
    def remove(self, request: Request, pk: str | None = None) -> Response:
        body = AttachmentRemoveSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        attachment = services.remove_attachment(
            request.user,  # type: ignore[arg-type]
            self.get_object(),
            body.validated_data.get("reason", ""),
        )
        return Response(self.get_serializer(attachment).data)

    @extend_schema(responses={(200, "application/octet-stream"): OpenApiTypes.BINARY})
    @action(detail=True, methods=["get"])
    def download(self, request: Request, pk: str | None = None) -> FileResponse:
        """Dosyayı verir: PDF ve resimler tarayıcıda açılır, diğerleri indirilir.
        `?download=1` her zaman indirir. Kaldırılmış ek yalnızca admin'e verilir."""
        attachment = self.get_object()
        user: User = request.user  # type: ignore[assignment]
        if not attachment.is_active and not user.is_admin:
            raise NotFound("Ek kaldırılmış.")
        try:
            handle = attachment.file.open("rb")
        except FileNotFoundError:
            raise NotFound("Dosya bulunamadı.") from None
        inline = (
            attachment.mime_type in INLINE_TYPES and request.query_params.get("download") != "1"
        )
        response = FileResponse(
            handle,
            as_attachment=not inline,
            filename=attachment.original_name,
            content_type=attachment.mime_type or "application/octet-stream",
        )
        response["X-Content-Type-Options"] = "nosniff"
        response["Content-Security-Policy"] = (
            "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'"
        )
        return response
