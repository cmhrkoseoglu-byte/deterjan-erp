// Sistem ekranı metinleri (web'deki frontend/src/modules/system/strings.ts; "Bu cihaz" metinleri
// uygulamaya göre: saha işareti bu uygulamanın çerezindedir).
export const sy = {
  title: "Sistem",
  tabs: {
    status: "Sistem durumu",
    users: "Kullanıcılar",
    roles: "Rol yetkileri",
    coding: "Kodlama sistematiği",
    device: "Bu cihaz",
  },
  refresh: "Yenile",
  asOf: (text: string) => `${text} itibarıyla`,
  // Sistem durumu
  statusHelp:
    "Gece yedeği her gece 02:00'de alınır, geri yükleme testi her pazar 04:00'te otomatik yapılır. Sorun olursa sistem yöneticilerine bildirim gider.",
  checkStatus: { ok: "Normal", error: "Sorun", unknown: "Bilinmiyor" },
  since: (text: string) => `${text} itibarıyla`,
  disks: "Disk kullanımı",
  diskDetail: (free: string, total: string) => `Boş: ${free} / ${total}`,
  load: "Sunucu yükü (15 dk)",
  loadDetail: (cpus: number) => `${cpus} işlemci`,
  queue: "Bekleyen arka plan işi",
  unknown: "Bilinmiyor",
  runs: "Son yedekler ve geri yükleme testleri",
  noRuns: "Henüz yedek ya da geri yükleme testi kaydı yok.",
  runDate: "Tarih",
  runKind: "Tür",
  runStatus: "Durum",
  runRows: "Satır",
  runSize: "Boyut",
  runSizeDetail: (db: string, media: string, files: string) =>
    `Veritabanı ${db} · Ekler ${media} (${files} dosya)`,
  runOffsite: "Ayrı konum",
  runMessage: "Mesaj",
  mismatches: (n: number) => `${n} tabloda satır sayısı tutmadı`,
  mismatch: (table: string, expected: string, actual: string) =>
    `${table}: beklenen ${expected}, bulunan ${actual}`,
  // Kullanıcılar
  usersNote:
    "Yeni çalışana buradan hesap açın: sistem geçici şifre üretir, çalışan ilk girişte kendi şifresini belirler. Kullanıcılar silinmez; ayrılan çalışanı pasife alın. Rolleri ve yetkileri kişinin Yetkiler sayfasından, gerekçe yazarak değiştirin.",
  accessButton: "Yetkiler",
  personalBadge: (n: number) => `Kişiye özel: ${n}`,
  personalTooltip: (granted: number, revoked: number) =>
    [
      granted > 0 ? `${granted} yetki eklendi` : "",
      revoked > 0 ? `${revoked} yetki kaldırıldı` : "",
    ]
      .filter(Boolean)
      .join(", "),
  filterRole: "Rol",
  filterState: "Durum",
  stateAll: "Tümü",
  stateActive: "Etkin",
  stateInactive: "Pasif",
  filterPersonal: "Yalnız kişiye özel yetkisi olanlar",
  allRoles: "Tüm roller",
  clearRoleFilter: "Rol süzgecini temizle",
  newUser: "Yeni kullanıcı",
  edit: "Düzenle",
  moreActions: (name: string) => `${name}: diğer işlemler`,
  you: "Siz",
  tempPassword: "Geçici şifre",
  search: "Ara (kullanıcı adı, ad, e-posta)",
  noUsers: "Kullanıcı bulunamadı.",
  user: "Kullanıcı",
  roles: "Roller",
  state: "Durum",
  lastLogin: "Son giriş",
  never: "Hiç giriş yapmadı",
  inactive: "Pasif",
  locked: "Kilitli",
  superuser: "Süper kullanıcı",
  otpOn: "2FA açık",
  otpOff: "2FA yok",
  unlock: "Kilidi aç",
  resetOtp: "2FA sıfırla",
  confirmUnlock: (name: string) =>
    `${name} kullanıcısının hesap kilidi açılsın mı? Kullanıcı hemen yeniden giriş deneyebilir.`,
  confirmResetOtp: (name: string) =>
    `${name} kullanıcısının iki aşamalı doğrulaması sıfırlansın mı? Telefonunu kaybeden kullanıcı bir sonraki girişte yeniden kurar.`,
  unlocked: (name: string) => `${name} kullanıcısının kilidi açıldı.`,
  otpReset: (name: string) => `${name} kullanıcısının iki aşamalı doğrulaması sıfırlandı.`,
  resetPassword: "Şifre sıfırla",
  confirmResetPassword: (name: string) =>
    `${name} kullanıcısının şifresi sıfırlansın mı? Yeni geçici şifre bir kez gösterilir; kullanıcının açık oturumu kapanır ve girişte kendi şifresini belirler.`,
  passwordReset: (name: string) => `${name} kullanıcısının şifresi sıfırlandı.`,
  deactivate: "Pasife al",
  activate: "Etkinleştir",
  confirmDeactivate: (name: string) =>
    `${name} pasife alınsın mı? Kullanıcı giriş yapamaz, açık oturumu kapanır. Kayıtları ve geçmişi silinmez; istediğinizde yeniden etkinleştirebilirsiniz.`,
  confirmActivate: (name: string) =>
    `${name} yeniden etkinleştirilsin mi? Kullanıcı eski şifresiyle giriş yapabilir; hatırlamıyorsa şifresini sıfırlayın.`,
  deactivated: (name: string) => `${name} pasife alındı.`,
  activated: (name: string) => `${name} yeniden etkinleştirildi.`,
  // Kullanıcı formu
  formNewTitle: "Yeni kullanıcı",
  formEditTitle: (name: string) => `${name}: bilgileri düzenle`,
  username: "Kullanıcı adı",
  usernameHelp:
    "Girişte kullanılır, sonradan değiştirilemez. Küçük harf, rakam, nokta, alt çizgi ve tire; Türkçe karakter olmadan (ör. ahmet.yilmaz).",
  usernameInvalid: "Kullanıcı adı kurala uymuyor (ör. ahmet.yilmaz).",
  fullName: "Ad soyad",
  phone: "Telefon",
  email: "E-posta",
  emailInvalid: "Geçerli bir e-posta adresi girin.",
  roleField: "Roller",
  rolesHelp:
    "Kullanıcı yalnızca rollerinin ekranlarında işlem yapar; birden fazla rol seçilebilir.",
  noRoleWarning: "Rol seçmediniz: kullanıcı sistemde işlem yapamaz.",
  changeRolesLink: "Rolleri ve yetkileri değiştir",
  noRoles: "Rolü yok",
  required: "Gerekli",
  createAccount: "Hesabı aç",
  save: "Kaydet",
  cancel: "Vazgeç",
  saved: (name: string) => `${name} kullanıcısının bilgileri kaydedildi.`,
  // Rol yetkileri (salt okunur; plan §6.2)
  roleAccessIntro:
    "Rollerin varsayılan yetki paketleri. Paketler yeni sürümle değişir; kişiye özel değişiklikler Kullanıcılar › Yetkiler'den yapılır. Bir harfe basınca o yetkiyi taşıyan kişiler listelenir.",
  roleSelect: "Rol",
  roleSelectAll: "Bütün roller",
  exportExcel: "Excel'e aktar",
  sectionColumn: "Bölüm",
  levelLetters: { view: "G", change: "D", approve: "O", read: "Okur" } as Record<string, string>,
  legend:
    "G: Görür · D: Değiştirir · O: Onaylar · Okur: kayıtları okur. Soluk harf: rolü olan herkese açık.",
  anyRoleHint: "Rolü olan herkes",
  whoHasTitle: (text: string) => `Kimde var? ${text}`,
  whoHasCell: (holder: string, text: string) => `${holder}: ${text} — kimde var?`,
  whoHasEmpty: "Bu yetkiyi taşıyan etkin kullanıcı yok.",
  holderColumn: "Kullanıcı",
  sourceColumn: "Kaynak",
  sources: {
    everyone: "Herkese açık",
    any_role: "Rolü olan herkese açık",
    granted: "Kişiye özel eklendi",
    implied: "Değiştirir ya da Onaylar ile gelir",
    admin: "Sistem yöneticisi",
    revoked: "Rolde var ama kaldırıldı",
  } as Record<string, string>,
  fromRoleSource: (roles: string) => `Rolden (${roles})`,
  segregation: "Görev ayrılığı",
  // Geçici şifre
  tempTitle: "Geçici şifre",
  tempIntro: (name: string, username: string) =>
    `${name} (kullanıcı adı: ${username}) için geçici şifre:`,
  tempWarning:
    "Bu şifre bir daha gösterilmez. Çalışana yüz yüze ya da güvenli bir yoldan iletin; ilk girişte kendi şifresini belirleyecek.",
  copy: "Kopyala",
  copied: "Kopyalandı",
  tempDone: "Şifreyi ilettim, kapat",
  // Bu cihaz
  deviceTitle: "Saha tableti",
  deviceIsField: "Bu cihaz saha tableti olarak işaretli.",
  deviceNotField: "Bu cihaz saha tableti olarak işaretli değil.",
  deviceHelp: (minutes: number) =>
    `Saha tabletinde (üretim, dolum, depo, sevkiyat) kim giriş yaparsa yapsın oturum ${minutes} dakika işlem yapılmayınca kapanır. Bu işareti her cihazda bir kez, o cihazın uygulamasından (ya da tarayıcısından) açın.`,
  deviceSwitch: "Bu cihaz saha tableti",
  deviceCurrentIdle: (minutes: number) =>
    `Bu cihazda şu anki hareketsizlik süresi: ${minutes} dakika`,
  deviceMarked: "Bu cihaz saha tableti olarak işaretlendi.",
  deviceUnmarked: "Saha tableti işareti kaldırıldı.",
} as const;

/** Portal hesapları (web'deki PortalAccountsPanel metinleri). */
export const pa = {
  note: "Müşteri ve tedarikçi yetkilileri portalda yalnız kendi firmalarının siparişlerini, sevkiyat ya da teslimatlarını ve cari hesabını görür. Hesabı yalnız sistem yöneticisi açar; ilk şifre geçicidir, kişi ilk girişte kendi şifresini belirler.",
  search: "Kullanıcı, ad ya da firma ara",
  newAccount: "Yeni portal hesabı",
  all: "Hepsi",
  customer: "Müşteri",
  supplier: "Tedarikçi",
  account: "Hesap",
  firm: "Firma",
  kind: "Tür",
  state: "Durum",
  lastLogin: "Son giriş",
  never: "Hiç girmedi",
  active: "Etkin",
  inactive: "Pasif",
  firmInactive: "Firma pasif",
  mustChange: "Geçici şifre",
  none: "Portal hesabı yok.",
  username: "Kullanıcı adı",
  usernameHint: "Küçük harf, rakam, nokta, alt çizgi ya da tire",
  fullName: "Ad soyad",
  email: "E-posta",
  phone: "Telefon",
  create: "Hesabı aç",
  cancel: "Vazgeç",
  resetPassword: "Şifre sıfırla",
  unlock: "Kilidi aç",
  deactivate: "Pasife al",
  activate: "Etkinleştir",
  confirmReset: (name: string) =>
    `${name} için yeni geçici şifre üretilsin mi? Kişi bir sonraki girişte kendi şifresini belirler.`,
  confirmDeactivate: (name: string) =>
    `${name} pasife alınsın mı? Portala giremez; yeniden etkinleştirilebilir.`,
  done: "İşlem tamamlandı.",
};

/** Uygulamaya özgü ek metinler. */
export const sx = {
  hints: {
    status: "Kontroller, disk, sunucu yükü, yedekler ve geri yükleme testleri",
    users: "Çalışan hesapları ve müşteri / tedarikçi portal hesapları",
    roles: "Rollerin varsayılan yetki paketleri; kimde var?",
    coding: "Kod biçimleri, GS1, çıktılar ve yeniden kodlama",
    device: "Bu cihazı saha tableti olarak işaretle",
  },
  staff: "Çalışanlar",
  portal: "Portal hesapları",
  confirmTitle: "Emin misiniz?",
  copyHint: "Şifreye uzun basarak kopyalayabilirsiniz.",
  excelHint: "Excel paylaşım penceresiyle açılır.",
  more: "Diğer işlemler",
};
