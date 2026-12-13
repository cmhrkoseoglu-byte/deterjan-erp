from django.urls import include, path
from rest_framework.routers import SimpleRouter

from apps.core.api import access, coding, standards, views

app_name = "core"

router = SimpleRouter()
router.register("users", views.UserViewSet, basename="user")
router.register("audit-log", views.AuditLogViewSet, basename="audit-log")
router.register("attachments", views.AttachmentViewSet, basename="attachment")

urlpatterns = [
    path("health/", views.HealthView.as_view(), name="health"),
    path("site/", views.SiteInfoView.as_view(), name="site-info"),
    path("mobile-app/link/", views.MobileAppLinkView.as_view(), name="mobile-app-link"),
    path("mobile-app/download/", views.MobileAppDownloadView.as_view(), name="mobile-app-download"),
    path("auth/csrf/", views.CsrfView.as_view(), name="auth-csrf"),
    path("auth/login/", views.LoginView.as_view(), name="auth-login"),
    path("auth/logout/", views.LogoutView.as_view(), name="auth-logout"),
    path("auth/me/", views.MeView.as_view(), name="auth-me"),
    path("auth/me/access/", access.MyAccessView.as_view(), name="auth-me-access"),
    path("auth/security/", views.SecurityStatusView.as_view(), name="auth-security"),
    path("auth/password/", views.PasswordChangeView.as_view(), name="auth-password"),
    path("auth/otp/setup/", views.OtpSetupView.as_view(), name="auth-otp-setup"),
    path("auth/otp/confirm/", views.OtpConfirmView.as_view(), name="auth-otp-confirm"),
    path(
        "auth/otp/recovery-codes/",
        views.OtpRecoveryCodesView.as_view(),
        name="auth-otp-recovery-codes",
    ),
    path("auth/otp/disable/", views.OtpDisableView.as_view(), name="auth-otp-disable"),
    path("auth/field-device/", views.FieldDeviceView.as_view(), name="auth-field-device"),
    path("access/catalog/", access.AccessCatalogView.as_view(), name="access-catalog"),
    path("access/report/", access.AccessReportView.as_view(), name="access-report"),
    path(
        "access/report/holders/", access.AccessHoldersView.as_view(), name="access-report-holders"
    ),
    path(
        "access/report/export/",
        access.AccessReportExportView.as_view(),
        name="access-report-export",
    ),
    path("coding/types/", coding.CodeTypeListView.as_view(), name="coding-types"),
    path("coding/types/<str:key>/", coding.CodeTypeDetailView.as_view(), name="coding-type"),
    path(
        "coding/types/<str:key>/preview/",
        coding.CodeTypePreviewView.as_view(),
        name="coding-type-preview",
    ),
    path(
        "coding/types/<str:key>/revisions/",
        coding.CodeSchemeRevisionListView.as_view(),
        name="coding-type-revisions",
    ),
    path("coding/revisions/", coding.AllRevisionsListView.as_view(), name="coding-revisions"),
    path("coding/recode/<str:key>/", coding.RecodePreviewView.as_view(), name="coding-recode"),
    path(
        "coding/recode/<str:key>/apply/",
        coding.RecodeApplyView.as_view(),
        name="coding-recode-apply",
    ),
    path("coding/runs/", coding.CodeMigrationRunListView.as_view(), name="coding-runs"),
    path(
        "coding/runs/<int:run_id>/revert-preview/",
        coding.RevertPreviewView.as_view(),
        name="coding-run-revert-preview",
    ),
    path(
        "coding/runs/<int:run_id>/revert/",
        coding.RevertView.as_view(),
        name="coding-run-revert",
    ),
    path("coding/suggest/<str:key>/", coding.CodeSuggestView.as_view(), name="coding-suggest"),
    path("coding/outputs/", coding.OutputDocumentListView.as_view(), name="coding-outputs"),
    path("standards/", standards.StandardsView.as_view(), name="standards"),
    path(
        "coding/outputs/<str:key>/",
        coding.OutputDocumentDetailView.as_view(),
        name="coding-output",
    ),
    path(
        "coding/outputs/<str:key>/revisions/",
        coding.OutputRevisionCreateView.as_view(),
        name="coding-output-revisions",
    ),
    path("", include(router.urls)),
]
