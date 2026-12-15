// Personel modülü metinleri (web'deki frontend/src/modules/personnel/strings.ts ile aynı).
export const MONTHS = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık",
];

export const required = "Bu alan zorunlu.";

export const pe = {
  title: "Personel",
  cards: "Personel kartları",
  cardsHint: "Kimlik, görev, iletişim, mezuniyet ve özlük belgeleri",
  newEmployee: "Yeni personel",
  intro:
    "Sahadaki ve ofisteki bütün çalışanların kartları; sistemi kullanmayanlar da burada. Kişisel veridir, yalnızca yönetim ve sistem yöneticisi görür.",
  search: "Ad, sicil no, birim ya da görev ara",
  allDepartments: "Tüm birimler",
  statusActive: "Çalışanlar",
  statusLeft: "Ayrılanlar",
  statusAll: "Tümü",
  empty: "Kayıt bulunamadı.",
  count: (n: number) => `${n} kişi`,
  working: "Çalışıyor",
  left: "Ayrıldı",
  leftOn: (date: string) => `Ayrıldı · ${date}`,
  fullName: "Ad soyad",
  employeeNo: "Sicil no",
  department: "Birim",
  titleField: "Görev",
  hireDate: "İşe giriş tarihi",
  terminationDate: "İşten çıkış tarihi",
  phone: "Telefon",
  emergencyName: "Acil durumda aranacak kişi",
  emergencyPhone: "Acil durum telefonu",
  nationalId: "TC kimlik no",
  birthDate: "Doğum tarihi",
  birthPlace: "Doğum yeri",
  educationLevel: "Öğrenim durumu",
  school: "Okul",
  fieldOfStudy: "Bölüm",
  graduationYear: "Mezuniyet yılı",
  systemUser: "Sistem kullanıcısı",
  noSystemUser: "Sistemi kullanmıyor",
  accountInactive: "hesap pasif",
  sectionJob: "Görev",
  sectionIdentity: "Kimlik bilgileri",
  sectionContact: "İletişim",
  sectionEducation: "Mezuniyet",
  sectionPayroll: "Bordro",
  educationLevels: {
    PRIMARY: "İlkokul",
    MIDDLE: "Ortaokul",
    HIGH_SCHOOL: "Lise",
    ASSOCIATE: "Ön lisans",
    BACHELOR: "Lisans",
    MASTER: "Yüksek lisans",
    DOCTORATE: "Doktora",
  } as Record<string, string>,
  payrollExternal: "Bordrosu mali müşavirde",
  payrollExternalHelp:
    "Emekli (SGDP), engelli, kısmi süreli, net ücretle anlaşılmış ya da başka işyerinde de çalışan kişinin bordrosu ERP'de hesaplanmaz; aylık rakamları Bordro sekmesinde girilir. Nedenini yazmayın (sağlık bilgisi).",
  besEnrolled: "BES'e dahil",
  besHelp:
    "Otomatik katılım: her ay SGK matrahının %3'ü netten kesilir. Cayma olursa işareti kaldırın.",
  userHelp:
    "Sisteme giriş hesabı olan çalışanın kartı kullanıcısına bağlanır. Hesap Sistem > Kullanıcılar'da açılır.",
  departmentHint: "Seçin ya da yeni birim yazın",
  dateHint: "GG.AA.YYYY",
  edit: "Düzenle",
  formNew: "Yeni personel kartı",
  formEdit: (name: string) => `${name} · kartı düzenle`,
  create: "Kartı aç",
  save: "Kaydet",
  created: (name: string) => `${name} için personel kartı açıldı.`,
  saved: (name: string) => `${name} kaydedildi.`,
  nationalIdInvalid: "11 haneli bir sayı olmalı.",
  graduationYearInvalid: "Dört haneli bir yıl yazın.",
  invalidDate: (label: string) => `${label}: tarihi GG.AA.YYYY biçiminde girin.`,
  externalTitle: "Onaylanmamış aylarda bordro kaydı var",
  externalSwitched: (list: string, kept: string, others: boolean) =>
    `Kart "Bordrosu mali müşavirde" işaretlendi. Onaylanmamış bordro aylarında ERP'de girilmiş kayıtları var: ${list}.` +
    (kept
      ? ` Yeniden açılan ${kept} son onaydaki haliyle ERP'de hesaplanır; kartın işaretiyle hesaplamak için Personel > Bordro > Ay hazırlığında "Kartı izle"ye basın.`
      : "") +
    (others
      ? ` ${kept ? "Diğer aylardakileri mali müşavire" : "Mali müşavire"} bildirin; gerekmiyorsa Personel > Bordro'dan gerekçeyle kaldırın.`
      : "") +
    " Onaylı aylar onaydaki haliyle kalır.",
  accountStillActive: (username: string) =>
    `Bu kişinin sistem hesabı (${username}) hâlâ açık. Hesabı Sistem > Kullanıcılar'dan pasife alın.`,
  terminate: "İşten ayrıldı",
  terminateTitle: (name: string) => `${name} · işten ayrılış`,
  terminateIntro:
    "Kart silinmez: pasife alınır ve çıkış tarihi yazılır. Geçmiş kayıtlarda adı korunur.",
  terminateDateHelp: "Son çalışma günü (o gün dahil).",
  noteOptional: "Not (isteğe bağlı)",
  terminateRemove: "Kaydet ve günleri kaldır",
  terminated: (name: string, removed: boolean) =>
    removed
      ? `${name} için işten ayrılış kaydedildi; çıkıştan sonraki puantaj günleri kaldırıldı.`
      : `${name} için işten ayrılış kaydedildi.`,
  openAttendance: "Puantajı aç",
  reinstate: "Yeniden işe başladı",
  reinstateConfirm: (name: string) =>
    `${name} yeniden çalışıyor olarak işaretlensin mi? Çıkış tarihi silinir; eski tarih geçmişte kalır. Ayrılışta kaldırılan puantaj günleri geri gelmez.`,
  reinstated: (name: string) => `${name} yeniden çalışıyor olarak işaretlendi.`,
  confirmTitle: "Emin misiniz?",
  history: "Geçmiş",
  noHistory: "Geçmiş kaydı yok.",
  system: "Sistem",
  yes: "Evet",
  no: "Hayır",
  fields: {
    employee_no: "Sicil no",
    full_name: "Ad soyad",
    department: "Birim",
    title: "Görev",
    hire_date: "İşe giriş tarihi",
    termination_date: "İşten çıkış tarihi",
    phone: "Telefon",
    emergency_contact_name: "Acil durumda aranacak kişi",
    emergency_contact_phone: "Acil durum telefonu",
    national_id: "TC kimlik no",
    birth_date: "Doğum tarihi",
    birth_place: "Doğum yeri",
    education_level: "Öğrenim durumu",
    school: "Okul",
    field_of_study: "Bölüm",
    graduation_year: "Mezuniyet yılı",
    payroll_external: "Bordrosu mali müşavirde",
    bes_enrolled: "BES'e dahil",
    user: "Sistem kullanıcısı",
    is_active: "Çalışıyor",
  } as Record<string, string>,
  // Belgeler
  documents: "Belgeler",
  documentsIntro:
    "Kimlik fotokopisi, bordro, sözleşme ve diploma. Belgeyi yalnızca yönetim ve sistem yöneticisi açar; her açılış kartın geçmişine yazılır.",
  addDocument: "Belge ekle",
  noDocuments: "Henüz belge eklenmedi.",
  kinds: {
    ID_COPY: "Kimlik fotokopisi",
    CONTRACT: "Sözleşme",
    PAYROLL: "Bordro",
    DIPLOMA: "Diploma",
  } as Record<string, string>,
  expired: "Sona erdi",
  openEnded: "belirsiz süreli",
  uploadTitle: (name: string) => `${name} · belge ekle`,
  kind: "Belge türü",
  file: "Dosya",
  pickFile: "PDF, JPG ya da PNG seçin",
  fileHelp: (mb: number) => `Taranmış belge ya da fotoğraf; en çok ${mb} MB.`,
  period: "Dönem (YYYY-AA)",
  periodInvalid: "Ayı YYYY-AA biçiminde yazın (ör. 2026-09).",
  validFrom: "Başlangıç tarihi",
  validUntil: "Bitiş tarihi",
  validUntilHelp: "Belirsiz süreli sözleşmede boş bırakın.",
  contractDates: "Bitiş tarihi başlangıçtan önce olamaz.",
  fileTooLarge: (mb: number) => `Dosya en çok ${mb} MB olabilir.`,
  upload: "Yükle",
  uploaded: "Belge eklendi.",
  remove: "Kaldır",
  removeTitle: "Belgeyi kaldır",
  removeIntro:
    "Belge silinmez; kaldırılır ve artık açılamaz. Kaldırma, nedeniyle birlikte kartın geçmişine yazılır.",
  removeReason: "Kaldırma nedeni",
  removed: "Belge kaldırıldı.",
  open: "Aç",
};

export const at = {
  title: "Puantaj",
  hint: "Aylık devam çizelgesi, izin, rapor, fazla mesai, ay onayı",
  intro:
    "Ay takvimden dolu açılır: iş günleri “Ç”, hafta tatilleri “HT”, resmi tatiller “RT”. Yalnızca izin, rapor, devamsızlık, fazla mesai ve günlük çalışma saatinden farklı günleri girin. Ay bitince onaylayın; onaylı ay değiştirilemez.",
  prevMonth: "Önceki ay",
  nextMonth: "Sonraki ay",
  approvedBadge: (number: string) => `Onaylandı · ${number}`,
  approvedBy: (name: string, when: string) => `Onaylayan: ${name} · ${when}`,
  open: "Açık",
  openNumbered: (number: string) => `Açık · ${number}`,
  dailyHoursNotSet: "Günlük çalışma saati belirlenmedi",
  dailyHoursNotStored: "Onayda günlük çalışma saati kayıtlı değil",
  dailyHours: (h: string) => `Günlük çalışma saati: ${h}`,
  range: "Aralık gir",
  excel: "Excel",
  reopen: "Yeniden aç",
  reopenLocked: (number: string) =>
    `Bu ayın bordrosu onaylı (${number}): puantajı açmadan önce Personel > Bordro'dan bordroyu gerekçeyle yeniden açın.`,
  approve: "Ayı onayla",
  notFinished: "Ay bitmeden onaylanamaz.",
  noRows: "Bu ayda işte olan personel yok.",
  legendShort: "YG yarım gün çalıştı",
  legendHalf: "½ yarım gün tatil",
  halfWorkedTip: "Öğleden sonra da çalıştı (yarım gün tatil)",
  shortDayTip: "Yarım gün çalıştı",
  workedTip: (h: string) => `Çalışılan saat: ${h}`,
  overtimeTip: (h: string) => `Fazla mesai (saat): ${h}`,
  totals: {
    full: "Ç",
    short: "YG",
    missing: "Eksik",
    overtime: "FM",
  },
  missingHelp: "Eksik gün: ücretsiz izin + rapor + devamsız",
  overtimeHelp: "Fazla mesai toplamı (saat)",
  dayTitle: (name: string, day: string) => `${name} · ${day}`,
  holiday: (name: string, half: boolean) =>
    half ? `Resmi tatil: ${name} (yarım gün)` : `Resmi tatil: ${name}`,
  byCalendar: (label: string) => `Takvime göre: ${label}`,
  status: "Durum",
  workedHours: "Çalışılan saat",
  workedOnlyWorked: "Çalışılan saat yalnızca çalışılan güne (Ç) girilir.",
  workedNoDaily: "Günlük çalışma saati belirlenmedi (Personel > Tatil takvimi).",
  workedHoursHelp: (h: string) =>
    `Bu gün için çalışma saati: ${h}. Boş bırakırsanız tam gün sayılır; fazla mesaiyi buraya yazmayın.`,
  workedHoursHalfHolidayHelp: (h: string) =>
    `Bu gün yarım gün tatil; çalışma saati ${h}. Boş bırakırsanız tam gün sayılır.`,
  shortNotDay: "Saat kaydedilir, gün Ç kalır; ücret kesilmez.",
  shortDeducted: "Gün YG olarak kaydedilecek; bordroda yarım günlük ücret kesilir.",
  shortHoliday: "Gün YG olarak kaydedilecek; takvimde tatil olduğu için bordroda ücret kesilmez.",
  shortDay: "Yarım gün çalıştı (YG)",
  shortDayHelp:
    "Çalışılan saat bu günün çalışma saatinin altındaysa işaretli gelir. Yarım gün saymayacaksanız işareti kaldırın; saat kayıtlı kalır. Bordroda yarım gün çalışılan her gün için günlük ücretin yarısı kesilir (hafta tatili ya da tam gün tatile Ç yazılan günde kesilmez).",
  overtime: "Fazla mesai (saat)",
  overtimeFieldHelp: "Yalnızca çalışılan, hafta tatili ve resmi tatil günlerine girilir.",
  halfWorked: "Öğleden sonra da çalıştı (yarım gün tatil)",
  halfHolidayWorkedHelp:
    "Yalnızca çalışılan güne (Ç) girilir; bordroda yarım günlük ilave ücret ödenir. Tabloda Ç½ görünür.",
  workedHoursInvalid:
    "Çalışılan saat 0'dan büyük, en çok 24 olabilir; en çok iki ondalık (ör. 4,5).",
  workedHoursTooMany: (h: string) => `En çok ${h} yazılabilir; fazlasını fazla mesaiye yazın.`,
  workedHoursTooManyHalfHoliday: (h: string) =>
    `En çok ${h} yazılabilir; öğleden sonra da çalışıldıysa saati boş bırakıp “Öğleden sonra da çalıştı”yı işaretleyin.`,
  workedHoursWithHalfHoliday:
    "“Öğleden sonra da çalıştı” işaretliyken çalışılan saat günün çalışma saatinin altında olamaz.",
  overtimeInvalid: "0 ile 24 arasında bir sayı yazın (ör. 2,5).",
  overtimeWithShort: "Çalışılan saat günün çalışma saatinin altındayken fazla mesai girilmez.",
  daySaved: "Gün kaydedildi.",
  scope: "Kimler",
  scopePerson: "Kişi",
  scopeDepartment: "Birim",
  scopeAll: "Herkes",
  person: "Personel",
  start: "Başlangıç",
  end: "Bitiş",
  endBeforeStart: "Bitiş başlangıçtan önce olamaz.",
  rangeRule:
    "Yıllık izin, mazeret izni ve devamsızlık hafta tatili ve resmi tatil günlerine yazılmaz; rapor ve ücretsiz izin her güne yazılır. Kişinin işte olmadığı günler atlanır. Aralık girişi saat taşımaz; başka duruma geçen günün saati ve yarım gün işareti silinir.",
  apply: "Uygula",
  rangeNone: "Değişen gün yok.",
  rangeUpdated: (n: number) => `${n} gün güncellendi.`,
  confirmApprove: (label: string, h: string) =>
    `${label} puantajı onaylansın mı? Değiştirilmemiş günler takvimdeki haliyle yazılır ve ay kilitlenir; düzeltme için ay gerekçeyle yeniden açılır. Bu ay işten ayrılan varsa önce çıkışını kaydedin.` +
    (h ? ` Ay günlük ${h} saatle onaylanacak.` : ""),
  approved: (label: string) => `${label} puantajı onaylandı.`,
  reopenTitle: (label: string) => `${label} · yeniden aç`,
  reopenIntro:
    "Onaylı puantaj düzeltme için açılır; günler onaydaki haliyle kalır. Gerekçe geçmişe yazılır.",
  reason: "Gerekçe",
  reopened: (label: string) => `${label} puantajı yeniden açıldı.`,
  cancel: "Vazgeç",
  save: "Kaydet",
  // Tatil takvimi
  holidaysTitle: "Tatil takvimi",
  holidaysHint: "Resmi tatiller, hafta tatili günleri, günlük çalışma saati",
  prevYear: "Önceki yıl",
  nextYear: "Sonraki yıl",
  holidaysIntro:
    "Resmi tatiller puantaja “RT” olarak dolu gelir; yarım gün tatil “Ç” açılır ve işaretli görünür. Sabit tatilleri düğmeyle ekleyin; Ramazan ve Kurban Bayramı günlerini (arifeler yarım gün) her yıl girin.",
  addFixed: "Yılın sabit tatillerini ekle",
  fixedAdded: (n: number) =>
    n === 0 ? "Eklenecek sabit tatil yok; hepsi zaten takvimde." : `${n} sabit tatil eklendi.`,
  addHoliday: "Tatil ekle",
  editHoliday: "Tatili düzenle",
  date: "Tarih",
  name: "Ad",
  halfDayBadge: "yarım gün",
  halfDayField: "Yarım gün (ör. arife)",
  noHolidays: "Bu yıl için tatil girilmemiş.",
  edit: "Düzenle",
  remove: "Kaldır",
  holidaySaved: "Tatil kaydedildi.",
  holidayYear: (year: number) => `Tarih ${year} yılı içinde olmalı.`,
  confirmRemoveHoliday: (date: string, name: string) => `${date} ${name} takvimden kaldırılsın mı?`,
  holidayRemoved: "Tatil kaldırıldı.",
  settings: "Puantaj ayarları",
  restDays: "Varsayılan hafta tatili günleri",
  restDaysHelp:
    "Ay açılırken bu günler “HT” gelir. Açık aylarda değiştirilmemiş günler yeni ayara göre hesaplanır; onaylı aylar değişmez.",
  dailyHoursField: "Günlük çalışma saati",
  dailyHoursHelp:
    "Saat girilmeyen çalışılan günler bu saatle sayılır (mola hariç); yarım gün tatilde yarısı beklenir. Değiştirirseniz hiç onaylanmamış ayların saat girilmemiş günleri de yeni değerle sayılır; bir kez onaylanmış ay, yeniden açılsa da onaydaki değeri korur. Önce biten ayı onaylayın, sonra değeri değiştirin.",
  restDaysInvalid: "En az bir, en çok altı gün seçin.",
  dailyHoursInvalid:
    "Günlük çalışma saati 0'dan büyük, en çok 24 olmalı; en çok iki ondalıklı bir sayı yazın (ör. 7,5).",
  dailyHoursRequired: "Günlük çalışma saati boş bırakılamaz.",
  settingsSaved: "Puantaj ayarları kaydedildi.",
};

export const wt = {
  title: "Ücretler",
  hint: "Brüt aylık ücret, zam, ücret geçmişi",
  intro:
    "Çalışan personelin brüt aylık ücreti. Zam yeni geçerlilik tarihiyle eklenir, eski ücret geçmişte kalır; yanlış kayıt silinmez, gerekçeyle kaldırılır. Ücretleri yalnızca yönetim ve sistem yöneticisi görür; personel maliyeti bu ücretlerden hesaplanır.",
  showFormer: "Ayrılanları da göster",
  exit: (date: string) => `Çıkış · ${date}`,
  current: "Güncel brüt (TL)",
  validFrom: "Geçerlilik başlangıcı",
  future: "Gelecek tarihli",
  missing: "Girilmedi",
  add: "Ücret ekle",
  history: (n: number) => `Geçmiş (${n})`,
  empty: "Kayıt bulunamadı.",
  addTitle: (name: string) => `${name} · ücret ekle`,
  currentHint: (money: string, date: string) => `Güncel ücret ${money} (${date} itibarıyla).`,
  firstWageHint: (hasHireDate: boolean) =>
    hasHireDate
      ? "İlk ücret: başlangıç varsayılan olarak işe giriş tarihidir. Daha geç bir tarih seçerseniz işe girişten o tarihe kadarki günler hesapta ücret eksik görünür."
      : "İlk ücret: kartta işe giriş tarihi olmadığı için başlangıç varsayılan olarak geçen ayın 1'idir. Hesabını göreceğiniz ilk ayın 1'inden sonra olmamalı; yoksa o ay ücret eksik görünür.",
  gross: "Brüt aylık (TL)",
  willSave: (money: string) => `${money} olarak kaydedilir.`,
  invalidMoney: "Geçerli bir tutar girin (en çok 2 ondalık).",
  note: "Not",
  saved: "Ücret kaydedildi.",
  historyTitle: (name: string) => `${name} · ücret geçmişi`,
  enteredBy: "Giren",
  removeIntro:
    "Kayıt silinmez; kaldırılır ve hesaba girmez. Kaldırma nedeniyle birlikte denetim günlüğüne yazılır.",
  removeReason: "Kaldırma nedeni",
  removed: "Ücret kaydı kaldırıldı.",
};

/** Ön bordro metinleri (Personel > Bordro; docs/DECISIONS.md "Personel bordrosu"). */
export const py = {
  intro:
    "Ön bordro: brüt ücret, puantaj ve bordro parametrelerinden ayın bordrosu ve işverene maliyeti. SGK ve vergi bildirimi yerine geçmez; ilk aylarda mali müşavirin bordrosuyla karşılaştırın.",
  previousMonth: "Önceki ay",
  nextMonth: "Sonraki ay",
  attendanceApproved: (number: string) => `Puantaj onaylı · ${number}`,
  attendanceOpen: "Puantaj açık (taslak)",
  attendanceOpenHint:
    "Ayın puantajı onaylanmadı: girilmemiş günler takvimden sayıldı, rakamlar değişebilir.",
  openAttendance: "Puantajı aç",
  parametersSaved: (since: string) => `Parametreler kayıtlı · ${since}`,
  parametersDefault: "Parametreler kaydedilmedi",
  parametersFallback: "Parametreler yok (tahmin)",
  parametersDefaultHint: (year: number) =>
    `Bu ay için geçerli kayıtlı parametre seti yok; hesap ${year} yasal değerleriyle yapıldı. Değerleri mali müşavirle kontrol edip bu aydan (ya da Ocak'tan) geçerli bir set kaydedin (özellikle teşvik puanı).`,
  parametersFallbackHint: (year: number, used: number) =>
    `${year} yılı için bordro parametreleri yok; ${used} değerleriyle tahmin edildi. Yeni yılın değerlerini mali müşavirden alıp girin.`,
  parameters: "Parametreler",
  openParameters: "Parametreleri gir",
  employerCostPdf: "İşveren maliyeti (PDF)",
  excel: "Excel",
  missingWages: (n: number) =>
    `${n} kişinin ücreti ayın tamamı ya da bir bölümü için girilmemiş; bu günler sıfır sayıldı.`,
  goToWages: "Ücretleri aç",
  externalMissing: (n: number) =>
    `Bordrosu mali müşavirde olan ${n} kişinin bu ay rakamları girilmedi; işverene maliyete katılmadı.`,
  totalCost: "Toplam işverene maliyet",
  grossTotal: "Brüt toplam",
  employerSgk: "SGK işveren (teşvik sonrası)",
  employerUnemployment: "İşsizlik işveren",
  employerRate: "Etkin işveren oranı",
  empty: "Bu ay işte olan personel yok.",
  employerCostTitle: "İşveren maliyeti",
  employerCostHint:
    "İşverene maliyet = brüt toplam + SGK işveren payı (teşvik sonrası) + işsizlik işveren payı + alt sınır farkı. Ücret SGK alt sınırının altındaysa farkın primini işçi payı dahil işveren öder (5510 s. Kanun m.82). Asgari ücret desteği düşülmez.",
  col: {
    employeeNo: "Sicil no",
    fullName: "Ad soyad",
    department: "Birim",
    sgkDays: "SGK gün",
    grossTotal: "Brüt toplam",
    sgkBase: "SGK matrahı",
    employerSgk: (rate: string) => `SGK işveren (%${rate})`,
    incentive: (points: string) => `Teşvik (${points} puan)`,
    employerUnemployment: (rate: string) => `İşsizlik işveren (%${rate})`,
    floorGap: "Alt sınır farkı",
    employerCost: "İşverene maliyet",
    share: "Maliyet / brüt",
  },
  totals: "Genel toplam",
  warning: {
    missing_wage: "Ücret eksik",
    below_minimum_wage: "Asgari ücretin altında",
    external_missing: "Rakam girilmedi",
    exit_in_month: "Ay içinde çıkış",
    pay_without_sgk_days: "SGK günü yok",
  } as Record<string, string>,
  warningHelp: {
    below_minimum_wage:
      'Aylık brüt ücret asgari ücretin altında (İş Kanunu m.39); ücreti kontrol edin. Brüt SGK alt sınırının altında kalırsa matrah alt sınıra çıkarılır ("Alt sınır" etiketi).',
    exit_in_month: "Kıdem, ihbar ve kullanılmamış izin ücreti hesaplanmaz; mali müşavire bildirin.",
  } as Record<string, string>,
  floorApplied: "Alt sınır",
  ceilingApplied: "Tavan",
  external: "Bordrosu mali müşavirde",
  enterFigures: "Rakamları gir",
  editFigures: "Rakamları düzelt",
  figuresTitle: (name: string) => `${name} · mali müşavir bordrosu`,
  figuresIntro: (period: string) =>
    `${period} için mali müşavirin bordrosundaki brüt toplamı ve işverene maliyeti girin. İşveren maliyeti tablosu ve personel maliyeti bu rakamları kullanır.`,
  figureGross: "Brüt toplam (TL)",
  figureCost: "İşverene maliyet (TL)",
  figureNote: "Not",
  figureNoteHelp:
    "Kısa açıklama (ör. hangi bordrodan alındığı). Özel durumun nedenini (emeklilik, engellilik gibi) yazmayın: engellilik sağlık verisidir ve not denetim günlüğünden silinmez.",
  figureCostBelowGross: "İşverene maliyet brüt toplamdan az olamaz.",
  invalidAmount: "Geçerli bir tutar girin (en çok 2 ondalık).",
  figuresSaved: "Rakamlar kaydedildi.",
  cancel: "Vazgeç",
  save: "Kaydet",
  // Parametreler penceresi
  parametersTitle: "Bordro parametreleri",
  parametersIntro:
    "Bir yılın yasal değerleri; seçilen aydan geçerli olur (yıl içinde değişirse o aydan yeni set açın). Değerler yalnızca kendi yılına uygulanır. Kaydetmeden önce mali müşavirle kontrol edin.",
  setLabel: (since: string) => `${since} itibarıyla`,
  newSet: "Yeni set",
  editing: "Set",
  validFrom: "Geçerlilik (ay)",
  fillLegal: (year: number) => `${year} yasal değerleriyle doldur`,
  fillNearest: (used: number) => `En yakın yılın (${used}) değerleriyle doldur`,
  legalUnknown: (year: number, used: number) =>
    `${year} yılının yasal değerleri sistemde yok; ${used} değerleri dolduruldu. Yeni yılın değerlerini mali müşavirden alıp girin; ${used} değerleriyle kaydetmeyin.`,
  yearUnknown: (year: number) =>
    `${year} yılının yasal değerleri sistemde yok. Yeni yılın değerlerini mali müşavirden alıp girin.`,
  groupWage: "Asgari ücret ve SGK sınırları",
  groupRates: "Prim oranları",
  groupTax: "Vergiler",
  minimumWage: "Asgari ücret (aylık brüt, TL)",
  ceilingMultiplier: "SGK üst sınır çarpanı",
  employeeSgkRate: "SGK işçi payı (%)",
  employeeUnemploymentRate: "İşsizlik işçi payı (%)",
  employerSgkRate: "SGK işveren payı (%)",
  employerUnemploymentRate: "İşsizlik işveren payı (%)",
  incentivePoints: "SGK işveren teşviki",
  incentiveOptions: [
    { value: "5", label: "5 puan (imalat işyeri, NACE C)" },
    { value: "2", label: "2 puan (diğer sektörler)" },
    { value: "0", label: "Teşvik yok (şartlar sağlanmıyor)" },
  ],
  incentiveHelp:
    "5510 s. Kanun m.81/ı: bildirge ve ödeme zamanında, prim borcu yoksa. İmalatta 5 puan 2026 sonuna kadar.",
  stampTax: "Damga vergisi (binde)",
  bracket: (n: number) => `${n}. dilim üst sınırı (TL)`,
  rate: (n: number) => `${n}. dilim oranı (%)`,
  besRate: "BES katkı payı (%)",
  mealExemptionDaily: "Nakit yemek SGK istisnası (günlük TL)",
  mealExemptionHelp:
    "Nakit yemek ödemesinin fiilen çalışılan gün × bu tutara kadarki kısmı SGK matrahına girmez (gelir ve damga vergisine tabidir). Mali müşavirden alıp girin; girilene kadar 0.",
  source: "Kaynak",
  note: "Not",
  derived: (floor: string, ceiling: string, rate: string) =>
    `Günlük SGK alt / üst sınır ${floor} / ${ceiling} TL · etkin işveren oranı %${rate}`,
  checkedAndSave: "Mali müşavirle kontrol ettim, kaydet",
  parametersSaved_: "Parametreler kaydedildi.",
  removeSet: "Seti kaldır",
  removeSetIntro:
    "Set silinmez; kaldırılır. O ay ve sonrası aynı yılın bir önceki setiyle, yoksa o yılın yasal değerleriyle hesaplanır; yılın yasal değerleri sistemde yoksa en yakın yılın değerleriyle tahmin edilir (kırmızı uyarıyla). Başka yılın kayıtlı seti kullanılmaz.",
  removeReason: "Kaldırma nedeni",
  setRemoved: "Parametre seti kaldırıldı.",
  invalidNumber: "Geçerli bir sayı girin.",
  invalidRate: "0 ile 100 arasında, en çok 2 ondalık (ör. 21,75).",
  invalidStampTax: "0 ile 100 arasında, en çok 3 ondalık (ör. 7,59).",
  invalidMultiplier: "En az 1, en çok 2 ondalık (ör. 9).",
  updatedBy: (name: string, when: string) => `Son değişiklik: ${name} · ${when}`,
};

/** Brütten nete ön bordro metinleri (3. adım: bordro tablosu, döküm, devir, ek ödeme ve kesinti). */
export const pn = {
  viewPayroll: "Bordro",
  viewEmployerCost: "İşveren maliyeti",
  viewItems: "Ek ödeme ve kesintiler",
  registerPdf: "Bordro listesi (PDF)",
  openings: "Devirler",
  beforeStart: (start: string) =>
    `Brütten nete bordro ${start} ayından başlar; önceki aylar mali müşavirdedir. Bu ayın işveren maliyeti hesaplanır.`,
  // Ay hazırlığı
  checklistTitle: "Ay hazırlığı",
  checkAttendanceOk: (number: string) => `Puantaj onaylı (${number})`,
  checkParametersOk: "Bordro parametreleri kayıtlı",
  checkOpeningsOk: "Devirler tamam",
  checkOpeningsMissing: (n: number, month: string) =>
    `${n} kişinin ${month} devri girilmedi: gelir vergisi düşük, net yüksek hesaplanır`,
  checkNegative: (n: number) => `${n} kişide kesintiler netten fazla`,
  checkCarry: (n: number) =>
    `${n} kişide kümülatif eksik: önceki bir ayda ücret eksik, parametre tahmini ya da devir eski parametrelerle kaydedilmiş`,
  checkOrphans: (n: number) => `Bu ay işte olmayan kişilere girilmiş ${n} kalem`,
  checkStaleOpenings: (n: number, month: string) =>
    `${n} kişinin ${month} devri kaydedildikten sonra parametreler değişti: devri yeniden kaydedin`,
  staleOpeningAction: "Devri yeniden kaydet",
  futureOpeningLater: "ay gelince girilir",
  checkExternalItems: (n: number) =>
    `Bordrosu mali müşavirde olan kişilere girilmiş ${n} kalem (ERP bordrosunda hesaplanmaz)`,
  onlyWarnings: "Yalnızca uyarılı kişiler",
  // Bordro tablosu
  col: {
    employeeNo: "Sicil no",
    fullName: "Ad soyad",
    department: "Birim",
    sgkDays: "SGK gün",
    salary: "Normal ücret",
    shortDay: "YG kesintisi",
    overtime: "Fazla mesai ve tatil",
    extras: "Ek ödeme",
    gross: "Brüt toplam",
    employeeSgk: "SGK işçi",
    employeeUnemployment: "İşsizlik işçi",
    incomeTax: "Gelir vergisi",
    stampTax: "Damga vergisi",
    net: "Net ücret",
    bes: "BES",
    deductions: "Diğer kesintiler (BES ayrı)",
    payable: "Ödenecek (ele geçen)",
  },
  totals: "Toplam (ERP)",
  externalLine: (n: number, gross: string, cost: string) =>
    `Bordrosu mali müşavirde olan ${n} kişi: brüt ${gross} · işverene maliyet ${cost} (yukarıdaki toplamlara katılmadı).`,
  statPeople: "Kişi (ERP / mali müşavirde)",
  statGross: "Brüt toplam (ERP)",
  statNet: "Net ücret",
  statPayable: "Ödenecek",
  statIncomeTax: "Gelir vergisi",
  statStampTax: "Damga vergisi",
  warningCount: (n: number) => `${n} uyarı`,
  openBreakdown: (name: string) => `Döküm: ${name}`,
  emptyComputed: "Bu ay ERP'de hesaplanan kişi yok.",
  // Uyarılar (bordro)
  warning: {
    opening_missing: "Devir eksik",
    carry_incomplete: "Zincir eksik",
    negative_payable: "Kesinti netten fazla",
    ceiling_with_bonus: "Tavanı aşan prim",
  } as Record<string, string>,
  warningHelp: {
    opening_missing:
      "Giriş ayının devri girilmedi: gelir vergisi kümülatifsiz hesaplandı (düşük), net yüksek. Mali müşavirin bir önceki ay bordrosundaki kümülatif matrahı girin.",
    carry_incomplete:
      'Önceki bir ayda ücret eksik, parametreler tahmini ya da devir kaydedildikten sonra parametreler değişti: kümülatif matrah eksik olabilir. Dökümdeki zincir tablosuna bakın. Parametreleri değişen devri Ay hazırlığındaki "Devri yeniden kaydet" bağlantısıyla ya da dökümün Devir sekmesinde "Devri düzelt" ile değiştirmeden yeniden kaydedin; tahmini parametrede önce yılın parametrelerini kaydedin.',
    negative_payable:
      "Kesintiler (BES dahil) netten fazla: ödenecek negatif. Kesintiyi azaltın, kalanını sonraki aya girin; bu haliyle onaylanmaz.",
    ceiling_with_bonus:
      "Prim ya da ikramiyeyle SGK tavanı aşıldı: aşan kısım izleyen iki aya devreder (5510 m.80); bu devri ERP hesaplamaz, mali müşavirle kontrol edin.",
  } as Record<string, string>,
  // Döküm
  drawerTitle: (name: string, period: string) => `${name} · ${period}`,
  previous: "Önceki kişi",
  next: "Sonraki kişi",
  tabCalc: "Hesap",
  tabItems: "Ek ödeme ve kesinti",
  tabOpening: "Devir",
  sectionDays: "Günler",
  sectionEarnings: "Kazançlar",
  sectionSgk: "SGK",
  sectionIncomeTax: "Gelir vergisi",
  sectionStamp: "Damga vergisi",
  sectionDeductions: "Netten kesintiler",
  sectionEmployer: "İşveren",
  sectionChain: "Kümülatif nasıl kuruldu",
  employedDays: "İşte olunan gün",
  paidDays: "Ücretli gün (30 gün usulü)",
  sgkDaysFull: "SGK gün (tam ay 30)",
  sgkDaysPartial: (employed: number, unpaid: number) =>
    `SGK gün (${employed} işte olunan − ${unpaid} eksik, en çok 30)`,
  workedDays: "Fiilen çalışılan gün",
  shortDays: "Yarım gün çalışılan (YG)",
  sickDays: "Rapor",
  unpaidLeaveDays: "Ücretsiz izin",
  absentDays: "Devamsızlık",
  monthlyWage: "Aylık brüt ücret",
  normalSalary: "Normal ücret",
  shortDayDeduction: (n: number) => `Yarım gün kesintisi (${n} gün × günlük ücretin yarısı)`,
  overtimeWorked: (hours: string) => `Fazla mesai iş günü (${hours} sa × saat ücreti × 1,5)`,
  overtimeRest: (hours: string) => `Fazla mesai hafta tatili (${hours} sa × 1,5)`,
  holidayPay: (days: number, half: number, extra: string) =>
    `Resmî tatil (${days} gün, ${half} yarım gün, 7,5 saati aşan ${extra} sa)`,
  grossTotal: "Brüt toplam",
  mealExemption: "Nakit yemek SGK istisnası",
  sgkGross: "SGK'ya tabi brüt",
  sgkBase: "SGK matrahı",
  floorApplied: "alt sınıra çıkarıldı",
  ceilingApplied: "tavanla kesildi",
  employeeSgk: (rate: string) => `SGK işçi payı (%${rate})`,
  employeeUnemployment: (rate: string) => `İşsizlik işçi payı (%${rate})`,
  floorGap: "Alt sınır farkı (işveren öder)",
  taxBase: "GV matrahı (brüt − SGK − işsizlik)",
  cumulativeBefore: "Kümülatif GV matrahı (önceki aylar)",
  cumulativeAfter: "Kümülatif GV matrahı (bu ay dahil)",
  incomeTaxComputed: "Hesaplanan gelir vergisi",
  exemptionBefore: "Asgari ücret istisna matrahı (önceki aylar)",
  exemptionAdded: "Asgari ücret istisna matrahı (bu ay)",
  incomeTaxExemption: "Asgari ücret GV istisnası",
  incomeTax: "Kesilen gelir vergisi",
  bracketCrossed: "Bu ay vergi dilimi değişti.",
  stampComputed: (rate: string) => `Hesaplanan damga vergisi (binde ${rate})`,
  stampExemption: "Asgari ücret DV istisnası",
  stampTax: "Kesilen damga vergisi",
  netPay: "Net ücret",
  besDeduction: (rate: string) => `BES (SGK matrahının %${rate})`,
  payable: "Ödenecek (ele geçen)",
  employerSgk: (rate: string) => `SGK işveren payı (%${rate})`,
  incentive: (points: string) => `Teşvik (−${points} puan)`,
  employerUnemployment: (rate: string) => `İşsizlik işveren payı (%${rate})`,
  employerCost: "İşverene maliyet",
  chainMonth: "Ay",
  chainSource: "Kaynak",
  chainTaxBase: "GV matrahı",
  chainExemption: "İstisna matrahı",
  chainOpening: (month: string) => `Devir (${month} öncesi)`,
  chainErp: "ERP hesabı",
  chainExternal: "Mali müşavirde (zincir kopar)",
  chainFlags: {
    missing_wage: "ücret eksik",
    fallback_parameters: "parametre tahmini",
    opening_stale: "parametreler değişti: devri yeniden kaydedin",
  } as Record<string, string>,
  chainEmpty: "Yılın ilk ERP ayı: kümülatif sıfırdan başlar.",
  externalDrawer:
    "Bu kişinin bordrosu mali müşavirde; ERP'de hesaplanmaz. İşveren maliyeti için mali müşavirin rakamları kullanılır.",
  // Kalemler
  addItem: "Kalem ekle",
  bulkAdd: "Toplu ekle",
  copyPrevious: "Geçen aydan kopyala",
  showRemoved: "Kaldırılanları göster",
  itemsEmpty: "Bu ay girilmiş ek ödeme ya da kesinti yok.",
  itemPerson: "Kişi",
  itemCategory: "Kalem",
  itemDescription: "Açıklama",
  itemAmount: "Tutar (TL)",
  itemEnteredBy: "Giren",
  itemRemovedBy: "Kaldıran",
  itemRemovedReason: (name: string, when: string, reason: string) =>
    `Kaldırıldı: ${name} · ${when} · ${reason}`,
  groupExtra: "Ek ödeme (brüt; SGK'ya ve vergiye tabi)",
  groupDeduction: "Kesinti (netten)",
  descriptionRequired: "Diğer kalemde açıklama yazın (pusulada görünür).",
  garnishmentHelp:
    "Dosya numarası yazılabilir; alacaklının ya da nafaka alanın adını yazmayın: açıklama denetim günlüğünden silinmez.",
  mealHelp: (limit: string) =>
    `Nakit yemek: fiilen çalışılan gün × günlük ${limit} TL'ye kadarki kısmı SGK'ya girmez; gelir ve damga vergisine tabidir.`,
  mealNoLimit:
    "Nakit yemek için günlük SGK istisna sınırı girilmedi (0 TL): yemeğin tamamı SGK'ya tabi hesaplanır. Sınırı mali müşavirden alıp Parametreler'e girin.",
  mealNoLimitShort: "günlük sınır girilmedi",
  futureItemsHint:
    "Ek ödeme ve kesinti, birlikte ödendiği ücretin bordro ayı gelince girilir; gelecek aya girilemez.",
  futureOpeningsHint:
    "Devir, bir önceki ayın kümülatifi o ay bitince belli olduğu için ay gelince girilir; gelecek aya girilemez.",
  itemAction: (action: string, label: string, amount: string) => `${action}: ${label} · ${amount}`,
  descriptionHelp:
    "Kısa açıklama (ör. Ekim primi). Kişisel bilgi yazmayın: açıklama denetim günlüğünden silinmez.",
  laterMonthsHint:
    "Bu değişiklik sonraki ayların kümülatif matrahını ve gelir vergisini de değiştirir.",
  itemSaved: "Kalem kaydedildi.",
  itemsSaved: (n: number) => `${n} kalem eklendi.`,
  itemRemoved: "Kalem kaldırıldı.",
  editItem: "Düzelt",
  removeItem: "Kaldır",
  itemTitleNew: "Ek ödeme ya da kesinti",
  itemTitleEdit: (name: string) => `${name} · kalemi düzelt`,
  itemKindLocked: "Tür (ek ödeme ya da kesinti) değiştirilemez; gerekirse kaldırıp yenisini girin.",
  removeItemTitle: "Kalemi kaldır",
  removeItemIntro:
    "Kalem silinmez; kaldırılır ve hesaba girmez. Kaldırma nedeni kartın geçmişine ve denetim günlüğüne yazılır: dosya numarası ya da kişi adı yazmayın.",
  removeReason: "Kaldırma nedeni",
  bulkTitle: "Toplu ekle",
  bulkIntro:
    "Aynı kalemi seçili kişilere ekler. Biri kaydedilemezse hiçbiri kaydedilmez; hatalar aşağıda yazılır.",
  bulkPeople: "Kişiler",
  selectAll: "Hepsini seç",
  copyTitle: (from: string) => `${from} kalemlerini kopyala`,
  copyIntro:
    "Geçen ayın kalemleri işaretli gelir, bu ayda zaten olanlar işaretsiz; gözden geçirip bu aya ekleyin. Bu ay bordrosu ERP'de hesaplanmayan kişilerin kalemleri seçilemez.",
  copyEmpty: "Geçen ay kalem yok.",
  copyUnavailable: "bu ay hesaplanmıyor",
  copyPresent: "bu ayda var",
  copyExisting: (n: number) =>
    `Bu ayda zaten olan ${n} kalem (aynı kişi, kalem, tutar ve açıklama) işaretsiz geldi; iki kez eklemeyin.`,
  copyAdd: (n: number) => `${n} kalemi ekle`,
  rowError: (name: string, detail: string) => `${name}: ${detail}`,
  categoryTotals: "Kalem toplamları",
  orphanAlert: (n: number) =>
    `Bu ay işte olmayan kişilere girilmiş ${n} kalem var; hesaba girmez. Gerekçeyle kaldırın; kalem kişinin çalıştığı bir aya aitse o aya yeniden girin.`,
  itemNotEmployed: "bu ay işte değil",
  itemExternal: "bordrosu mali müşavirde",
  externalItemsAlert: (n: number) =>
    `Bordrosu mali müşavirde olan kişilere girilmiş ${n} kalem var; ERP bordrosunda hesaplanmaz. Mali müşavire bildirin ya da gerekçeyle kaldırın.`,
  // Devir
  openingTitle: (month: string, previous: string) => `${month} devri — ${previous} sonu kümülatif`,
  openingIntro: (previous: string) =>
    `Mali müşavirin ${previous} bordrosundaki kümülatif gelir vergisi matrahını (${previous} dahil) ve asgari ücret istisnasının bu işyerinde uygulandığı ay sayısını girin; boş bıraktığınız satırlar kaydedilmez. Excel'den yapıştırabilirsiniz: yalnızca tutar sütunu ekrandaki sırayla dolar; sicil no sütunuyla birlikte yapıştırırsanız satırlar sicil no ile eşleşir. Tutarın sağındaki sütun istisna ay sayısı olarak alınır.`,
  openingTaxBase: (previous: string) => `Kümülatif GV matrahı (${previous} dahil)`,
  openingMonths: "İstisna ay",
  openingNote: "Not",
  openingSuggestion: (months: number, base: string) => `Öneri: ${months} ay (${base} TL)`,
  openingHire: (date: string) => `İşe giriş ${date}`,
  openingHireUnknown: "İşe giriş tarihi yok: Ocak'tan sayıldı",
  openingMonthsHelp:
    "Bu işyerinde ücret alınan aylar; ay ortasındaki giriş ayı tam sayılır, tamamı ücretsiz geçen ay sayılmaz.",
  openingPlausible: (expected: string) => `Olası hata: beklenen yaklaşık ${expected} TL`,
  openingBelowExemption: "Kümülatif matrah asgari ücret istisna matrahından az: kontrol edin.",
  openingUnreadable: (n: number) => `${n} satırda tutar okunamadı: düzeltin ya da boşaltın.`,
  openingPasteUnmatched: (list: string) =>
    `Sicil no'su bu listede olmayan satırlar yapıştırılmadı: ${list}.`,
  openingPasteSicil: (n: number) => `${n} değer sicil no ile eşleştirildi.`,
  openingPasteNoAmount: (list: string) => `Tutarı bulunamayan satırlar yapıştırılmadı: ${list}.`,
  openingPasteRepeated: (list: string) =>
    `Birden fazla satırda farklı değerle geçen sicil no'lar yapıştırılmadı: ${list}.`,
  openingPasteAmbiguous:
    "Tutar sütunu belirlenemedi: sicil no'dan sonra birden çok sayı sütunu var (ör. TC kimlik no, gün). Yalnızca sicil no, ad soyad, tutar ve istisna ay sütunlarını kopyalayın; hiçbir kutu doldurulmadı.",
  openingPastePosition: (n: number) =>
    `${n} değer ekrandaki sırayla yerleştirildi; kişileri kontrol edin.`,
  openingEntered: "Girildi",
  openingSaved: (n: number) => `${n} devir kaydedildi.`,
  openingFilterNeeded: "Yalnızca girilmeyenler",
  openingCount: (done: number, all: number) => `${done}/${all} girildi`,
  openingEveryone: "Herkes (mali müşavirle eşitleme)",
  openingOverride:
    "Seçili kişiler bir önceki ay ERP'de hesaplandı: devir o ayların ERP hesabının yerine geçer. Onaylıyorum.",
  openingNoCandidates: "Bu ay devri gereken kişi yok.",
  openingMonth: "Devir ayı",
  openingResultTax: "Bu ay gelir vergisi",
  removeOpening: "Devri kaldır",
  removeOpeningIntro:
    "Devir silinmez; kaldırılır. Zincir bir önceki devirden ya da yılın ilk ERP ayından yeniden kurulur.",
  openingRemoved: "Devir kaldırıldı.",
  openingNone: "Bu kişi için devir girilmedi.",
  openingUsed: (month: string) => `Kullanılan devir: ${month} öncesi`,
  openingEnter: "Devir gir",
  openingEdit: "Devri düzelt",
  openingReanchor: "Bu aydan devir gir (mali müşavirle eşitleme)",
  invalidMonths: (max: number) => `0 ile ${max} arasında olmalı.`,
  // Mali müşavir rakamı
  removeFigures: "Rakamları kaldır",
  removeFiguresIntro:
    "Rakamlar silinmez; kaldırılır. O ay kişinin kartındaki işarete göre yeniden hesaplanır.",
  figuresRemoved: "Rakamlar kaldırıldı.",
  enteredAt: (name: string, when: string) => `${name} · ${when}`,
  cancel: "Vazgeç",
  save: "Kaydet",
};

// Bordro onayı (4. adım; docs/DECISIONS.md "4. adım kararları"): onay, kilit, yeniden açma,
// ödeme tarihi, ücret pusulası, onay geçmişi ve onaydaki işaretler.
export const pa = {
  statusApproved: (number: string, payment: string) =>
    `Bordro onaylı · ${number} · ödeme ${payment}`,
  statusDraft: "Bordro taslak",
  approve: "Bordroyu onayla",
  approveTitle: (label: string) => `${label} bordrosunu onayla`,
  approveIntro:
    "Onaylanınca ayın satırları (kişi bilgisi, kalemler, kümülatif, parametreler) saklanır ve ay kilitlenir: kalem, devir, mali müşavir rakamı, onaylı aya düşen ücret, parametreler ve puantaj değiştirilemez. Düzeltme için bordro gerekçeyle yeniden açılır.",
  blockingTitle: "Onayı engelleyenler",
  acknowledgeTitle: "Okuyup işaretleyin",
  noticeTitle: "Bilgi",
  acknowledge: "Okudum",
  people: (names: string[], rest: number) =>
    rest > 0 ? `${names.join(", ")} ve ${rest} kişi daha` : names.join(", "),
  paymentDate: "Ödeme tarihi",
  paymentDateHelp: "Ücretin ödendiği (ödeneceği) gün; pusulada ve listelerde yazar.",
  paymentDateLate: "Ödeme tarihi ay sonundan 20 günden fazla sonra: doğru mu?",
  paymentDateRange: (first: string, last: string) => `${first} ile ${last} arasında olmalı.`,
  approveConfirm: "Onayla ve kilitle",
  approved: (label: string, number: string) => `${label} bordrosu onaylandı (${number}).`,
  totalsPeople: (computed: number, external: number) =>
    `${computed} kişi ERP'de, ${external} kişi mali müşavirde`,
  readyLine: "Bordro onaya hazır",
  notReadyLine: (n: number) => `Onayı engelleyen ${n} konu var (onay penceresinde kişileriyle)`,
  previousOpenLine: (label: string) => `${label} bordrosu onaylanmadı: aylar sırayla onaylanır`,
  openPrevious: "O aya git",
  lockedLine: (number: string) =>
    `Bordro onaylı (${number}): ay kilitli, satırlar onaydaki haliyle; değiştirmek için gerekçeyle yeniden açın.`,
  locked: "Bordro onaylı: değiştirmek için önce bordroyu yeniden açın.",
  reopen: "Yeniden aç",
  reopenTitle: (label: string) => `${label} bordrosunu yeniden aç`,
  reopenIntro:
    'Onay ve satırları saklanır (geçersiz olarak). Ay yeniden canlı hesaplanır; onaydaki kişiler onaydaki "Bordrosu mali müşavirde" ve "BES\'e dahil" işaretleriyle hesaplanır. Gerekçe kayda geçer.',
  reopenReason: "Yeniden açma gerekçesi",
  reopened: (label: string) => `${label} bordrosu yeniden açıldı.`,
  reopenOnlyLatest: "Yalnızca en son onaylı ay yeniden açılır (aylar sondan başa).",
  paymentFix: "Ödeme tarihini düzelt",
  paymentFixTitle: (label: string) => `${label} · ödeme tarihi`,
  paymentFixIntro:
    "Tutarlar değişmez, ay kilitli kalır; eski ve yeni tarih gerekçeyle denetim günlüğüne yazılır.",
  paymentFixReason: "Gerekçe",
  paymentFixed: "Ödeme tarihi düzeltildi.",
  payslips: "Ücret pusulaları (PDF)",
  payslip: "Ücret pusulası (PDF)",
  payslipHint:
    "Ücret hesap pusulası bilgi amaçlı iç belgedir (imza satırı yok); resmî pusula mali müşavirin bordrosudur.",
  history: "Onay geçmişi",
  historyTitle: (label: string) => `${label} · onay geçmişi`,
  historyLine: (sequence: number, name: string, when: string, payment: string) =>
    `${sequence}. onay · ${name} · ${when} · ödeme ${payment}`,
  historyTotals: (net: string, payable: string, cost: string) =>
    `Net ${net} · ödenecek ${payable} · işverene maliyet ${cost}`,
  historyReopened: (name: string, when: string, reason: string) =>
    `Yeniden açıldı: ${name} · ${when} · ${reason}`,
  historyCurrent: "geçerli",
  historySuperseded: "geçersiz",
  gate: {
    before_start: "Başlangıç ayından önce bordro onaylanmaz",
    attendance_open: "Puantaj onaylanmadı",
    previous_month_open: "Bir önceki ayın bordrosu onaylanmadı (aylar sırayla onaylanır)",
    parameters_not_saved: "Bu yılın bordro parametreleri kaydedilmedi",
    no_employees: "Bu ay bordroda kişi yok",
    orphan_items: "O ay işte olmayan kişiye girilmiş kalem",
    external_items: "Mali müşavirdeki kişiye ERP'de girilmiş kalem (hesaplanmaz; listede yazar)",
  } as Record<string, string>,
  cardChangesTitle: "Kartı onaydan sonra değişen kişiler",
  cardChangesHint:
    'Yeniden açılan ayda bu kişiler son onaydaki işaretlerle hesaplanır; "Kartı izle" seçilen kişi kartın bugünkü işaretleriyle hesaplanır (seçim kayda geçer).',
  flags: (external: boolean, bes: boolean) =>
    `${external ? "mali müşavirde" : "ERP'de"}, ${bes ? "BES'e dahil" : "BES yok"}`,
  cardChange: (name: string, approved: string, card: string) =>
    `${name}: onayda ${approved}; kartta ${card}`,
  follow: "Kartı izle",
  unfollow: "Onaydakine dön",
  followingBadge: "kartı izliyor",
  followed: (name: string) => `${name} kartın bugünkü işaretleriyle hesaplanacak.`,
  unfollowed: (name: string) => `${name} son onaydaki işaretlerle hesaplanacak.`,
  parametersLocked:
    "Bordrosu onaylı ayların parametreleri değiştirilemez; önce o ayların bordrosu yeniden açılır (sondan başa). Not ve kaynak düzeltilebilir.",
  externalSwitchedTitle: "Onaylanmamış aylarda bordro kaydı var",
  /** `kept`: yeniden açılıp kişinin onaydaki haliyle ERP'de kaldığı aylar; `others`: diğer
   * aylarda da kayıt var. */
  externalSwitched: (list: string, kept: string, others: boolean) =>
    `Kart "Bordrosu mali müşavirde" işaretlendi. Onaylanmamış bordro aylarında ERP'de girilmiş kayıtları var: ${list}.` +
    (kept
      ? ` Yeniden açılan ${kept} son onaydaki haliyle ERP'de hesaplanır; kartın işaretiyle hesaplamak için Personel > Bordro > Ay hazırlığında "Kartı izle"ye basın.`
      : "") +
    (others
      ? ` ${kept ? "Diğer aylardakileri mali müşavire" : "Mali müşavire"} bildirin; gerekmiyorsa Personel > Bordro'dan gerekçeyle kaldırın.`
      : "") +
    " Onaylı aylar onaydaki haliyle kalır.",
  figureKeepsExternal:
    "O aya mali müşavir rakamı girilmiş: rakam kaldırılana kadar mali müşavirde kalır.",
  attendanceLocked: (number: string) =>
    `Bu ayın bordrosu onaylı (${number}): puantajı açmadan önce Personel > Bordro'dan bordroyu gerekçeyle yeniden açın.`,
  chainApproved: "Onaylı bordro (ay sonu kümülatifi)",
  chainMissing: "Bordroda satırı yok (kümülatif bilinmiyor; devir gerekir)",
  cardChangesApproveHint:
    'Kartı izlenmeyen kişi son onaydaki işaretlerle, "kartı izliyor" olan kartın bugünkü işaretleriyle saklanır. Değiştirmek için onaydan önce Ay hazırlığında "Kartı izle" ya da "Onaydakine dön"e basın.',
  storedAs: (flags: string) => `Onayda saklanacak: ${flags}`,
  outputLink: (label: string, sequence: number, superseded: boolean) =>
    `${label}: ${sequence}. onay${superseded ? " (geçersiz)" : ""}`,
};

/** Personel maliyeti metinleri (web'deki costing/strings.ts `kt` içindeki personel bölümü). */
export const kp = {
  title: "Personel maliyeti",
  hint: "Ayın işveren maliyeti, aşamalara göre işçilik (TL/kg)",
  stageProduction: "Üretim (bulk)",
  stageFilling: "Dolum (mamul)",
  // Personel maliyeti
  personnelLead:
    "Personel > Bordro'daki ön bordro hesabından (brüt ücret, puantaj, ek ödemeler, bordro parametreleri) ayın işveren maliyeti ve aşamalara göre gerçekleşen işçilik (TL/kg).",
  rulesShow: "Hesap kuralları",
  rulesHide: "Kuralları gizle",
  rules: [
    "Tam ay 30 gün sayılır; ay içinde giren ya da ayrılan işte olduğu takvim günü kadar ücret alır. Hiç ücretli günü olmayan ay ücretsizdir.",
    "Ücretsiz izin, devamsızlık ve rapor günleri günlük ücretle (brüt / 30) düşülür; yıllık ve mazeret izni ücretlidir.",
    "Puantajda yarım gün çalışılan (YG) her gün için günlük ücretin yarısı (brüt / 60) düşülür; Brüt ücret sütunu bu kesinti düşülmüş haldedir. Hafta tatili ya da tam gün tatile Ç yazılan günde kesilmez; SGK günü değişmez.",
    "Ay içinde zam varsa her gün o gün geçerli ücretle hesaplanır.",
    "Fazla mesai saat ücreti brüt / 225: iş günü ve hafta tatilinde 1,5 kat. Resmi tatilde çalışana bir günlük ilave ücret (brüt / 30), 7,5 saati aşan saatler 1,5 kat; yarım gün tatilde öğleden sonra çalışana yarım gün.",
    "İşveren payı SGK matrahı üzerinden: SGK işveren payı − teşvik + işsizlik işveren payı (2026'da imalatta %18,75). Matrah günlük alt (asgari ücret) ve üst sınır arasındadır; ücret alt sınırın altındaysa farkın primini işçi payı dahil işveren öder. Oranlar Personel > Bordro > Parametreler'de, ücretler Personel > Ücretler'de.",
    "Gerçekleşen işçilik = aşamanın personel maliyeti / o ay üretilen kg (üretimde biten şarjların çıktısı, dolumda dolan bulk; fire hariç).",
    "Bordrosu mali müşavirde olan kişide brüt ve maliyet Personel > Bordro'da girilen aylık rakamlardır.",
    "Ek ödemeler (prim, ikramiye, nakit yol ve yemek) Personel > Bordro'da girilir; brüte eklenir, işveren payıyla maliyete girer ve ayrı sütunda görünür. Tek seferlik bir ödeme o ayın gerçekleşen işçiliğini yükseltir: oran olarak eklemeden önce kontrol edin. Kesintiler (avans, icra) ve gelir vergisi maliyeti değiştirmez.",
    "Bordrosu onaylı ayın (Ekim 2026'dan) kişi satırları ve birimleri onayda saklanır, sonradan değişmez. Diğer aylar saklanmaz: ücret, puantaj (YG işareti dahil), ek ödeme, kişinin birimi ya da işe giriş ve çıkış tarihi ya da bordro parametreleri değişirse yeniden hesaplanır (tahmin). Birim eşleştirmesi bugünkü haliyledir; eklenmiş işçilik oranları değişmez.",
  ],
  previousMonth: "Önceki ay",
  nextMonth: "Sonraki ay",
  attendanceApproved: (number: string) => `Puantaj onaylı · ${number}`,
  attendanceOpen: "Puantaj açık (taslak)",
  attendanceOpenHint:
    "Ayın puantajı onaylanmadı: tutarlar taslaktır, girilmemiş günler takvimden sayılır. İşçilik oranı önerisi puantaj onaylanınca eklenebilir.",
  missingWages: (n: number) =>
    `${n} kişinin ücreti ayın tamamı ya da bir bölümü için girilmemiş; bu günler sıfır sayıldı.`,
  goToWages: "Ücretleri aç",
  figuresMissingHint: (n: number) =>
    `Bordrosu mali müşavirde olan ${n} kişinin bu ay rakamları girilmedi; maliyeti sıfır sayıldı.`,
  enterFigures: "Rakamları gir",
  totalPersonnelCost: "Toplam personel maliyeti",
  grossSalary: "Brüt ücret",
  overtimePay: "Fazla mesai",
  extrasTotal: "Ek ödeme",
  employerShare: (rate: string) => `İşveren payı (%${rate})`,
  stageCosts: "Aşamalara göre",
  employeeCosts: "Kişilere göre",
  stageGeneral: "Genel gider",
  employeeCount: "Kişi",
  cost: "Maliyet (TL)",
  producedKg: "Üretilen (kg)",
  unconverted: (n: number) =>
    `${n} malzemede yoğunluk girilmediği için bu malzemelerin üretimi kg'a çevrilemedi ve hesaba girmedi.`,
  actualLabor: "Gerçekleşen işçilik (TL/kg)",
  currentLabor: "Geçerli işçilik oranı (TL/kg)",
  useAsRate: "Oran olarak ekle",
  needsApproval: "Önce ayın puantajını onaylayın.",
  needsPayroll:
    "Önce ayın bordrosunu onaylayın (Personel > Bordro): Ekim 2026'dan işçilik oranı onaylı bordrodan eklenir; onaysız ayın maliyeti tahmindir.",
  payrollApproved: (number: string) => `Bordro onaylı · ${number}`,
  payrollOpen: "Bordro onaylanmadı (tahmin)",
  payrollOpenHint:
    "Bu ayın bordrosu onaylanmadı: maliyet bugünkü ücret, kart ve parametrelerle hesaplanan tahmindir. İşçilik oranı bordro onaylanınca eklenebilir.",
  noStageCost: "Bu aşamada personel maliyeti yok.",
  noProduction: "Bu ay bu aşamada üretim yok.",
  noKg: "Üretim kg'a çevrilemedi: malzemede yoğunluk girilmemiş.",
  rateMissingWages: (n: number) =>
    `Bu aşamada ${n} kişinin ücreti ya da mali müşavir rakamları eksik; eksik kısım sıfır sayıldığı için oran olması gerekenden düşük çıkar.`,
  rateUnconverted: (n: number) =>
    `${n} malzemenin üretimi kg'a çevrilemedi; kg eksik olduğu için oran olması gerekenden yüksek çıkar.`,
  laborRateEffect:
    "Lot maliyetinde şarjın ya da partinin bittiği gün geçerli oran kullanılır: oran, bu tarihte ya da sonra biten lotlara uygulanır. Bunlardan maliyeti önceden hesaplanmış olanlar lot sayfasında Yeniden hesapla ile güncellenir; daha önce biten lotlar eski oranla kalır.",
  laborRateTitle: (stage: string) => `${stage} · işçilik oranı`,
  laborRateIntro: (period: string, cost: string, kg: string) =>
    `${period} personel maliyeti ${cost}, üretilen ${kg} kg. Bu tutardan yeni işçilik oranı açılır; eski oranlar kalır, lot maliyetinde şarjın ya da partinin bittiği gün geçerli oran kullanılır.`,
  laborRateAdded: "İşçilik oranı eklendi.",
  employeeNo: "Sicil no",
  fullName: "Ad soyad",
  department: "Birim",
  grossMonthly: "Brüt aylık (TL)",
  paidDays: "Ücretli gün",
  unpaidDays: "Ücretsiz gün",
  overtimeHours: "FM saat",
  grossTotal: "Brüt toplam (TL)",
  employerShareShort: "İşveren payı (TL)",
  missingWage: "Ücret eksik",
  payrollExternal: "Bordrosu mali müşavirde",
  figuresMissing: "Rakam girilmedi",
  parametersSaved: (year: number) => `Bordro parametreleri kayıtlı (${year})`,
  parametersDefault: "Bordro parametreleri kaydedilmedi",
  parametersFallback: (year: number) => `Bordro parametreleri yok (${year} ile tahmin)`,
  openPayroll: "Bordroyu aç",
  leftOn: (date: string) => `Çıkış · ${date}`,
  // Personel maliyeti ayarları (ücretler Personel > Ücretler'de)
  costCenters: "Birimlerin maliyet aşaması",
  costCentersHint:
    "Birimdeki personelin maliyeti seçilen aşamanın işçiliğine yazılır; eşleştirilmemiş birim genel giderdir. Birimler personel kartlarından gelir. Kişinin bugünkü birimi bütün aylara uygulanır: eşleştirme ya da birim değişirse geçmiş ayların dağılımı da değişir.",
  costCenterSaved: "Birim eşleştirmesi kaydedildi.",
};
