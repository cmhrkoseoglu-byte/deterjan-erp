// Kullanıcıya görünen metinler (Türkçe).
export const t = {
  appName: "Inncos ERP",
  common: {
    unexpectedError: "Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.",
    networkError: "Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.",
    loading: "Yükleniyor…",
    retry: "Tekrar dene",
  },
  login: {
    title: "Giriş",
    subtitle: "Hammaddeden sevkiyata üretim takibi",
    username: "Kullanıcı adı",
    password: "Şifre",
    otp: "Doğrulama kodu",
    otpHelp: "Doğrulayıcı uygulamadaki 6 haneli kodu ya da bir kurtarma kodunu girin.",
    submit: "Giriş yap",
    submitting: "Giriş yapılıyor…",
    required: "Kullanıcı adı ve şifre gerekli.",
    otpRequired: "Doğrulama kodu gerekli.",
    sessionExpired: "Uzun süre işlem yapılmadığı için oturum kapandı. Yeniden giriş yapın.",
    staffOnly:
      "Bu uygulama yalnız çalışan hesaplarıyla kullanılır. Müşteri ve tedarikçi portalı tarayıcıdan açılır.",
  },
  home: {
    welcome: "Tekrar hoş geldiniz",
    summaryTitle: "Bildirimler",
    open: "Aç",
    seeAll: "Tümü",
    details: "Ayrıntılar",
    roles: "Roller",
    noRole: "Rol atanmamış",
    unread: (count: number) =>
      count === 0 ? "Okunmamış bildirim yok" : `${count} okunmamış bildirim`,
    tasks: "Açık görevlerim",
    rolesTitle: "Rollerim",
    noTasks: "Size ya da rolünüze açık görev yok.",
    moreTasks: (count: number) => `ve ${count} görev daha (web ekranlarından görülür)`,
    web: "Web ekranları",
    notifications: "Bildirimler",
    logout: "Çıkış",
    home: "Ana sayfa",
    version: (version: string) => `Sürüm ${version}`,
    blockedPassword:
      "Yöneticinin verdiği geçici şifreyle girdiniz. Devam etmeden önce web ekranlarından kendi şifrenizi belirleyin.",
    blockedOtp:
      "Rolünüz iki aşamalı doğrulama istiyor. Web ekranlarından Güvenlik sayfasında kurun, sonra yenileyin.",
    openSecurity: "Güvenlik sayfasını aç",
  },
  web: {
    back: "Uygulamaya dön",
    title: "Web ekranları",
    external: "Bu bağlantı uygulama dışında, tarayıcıda açılır.",
    error: "Sayfa açılamadı.",
  },
  roles: {
    admin: "Sistem yöneticisi",
    yonetim: "Yönetim",
    planlama: "Planlama",
    depo: "Depo",
    uretim: "Üretim",
    laboratuvar: "Laboratuvar",
    dolum: "Dolum",
    sevkiyat: "Sevkiyat",
    satin_alma: "Satın alma",
  } as Record<string, string>,
};

export function roleLabel(role: string): string {
  return t.roles[role] ?? role;
}
