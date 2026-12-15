// /api/v1/personnel/payroll/* (ön bordro, bordro parametreleri, mali müşavir rakamları, devir, ek
// ödeme ve kesintiler, çıktılar) ve /api/v1/costing/personnel-costs/* (personel maliyeti). Ücret ve
// kesinti bilgisi kişisel veridir (docs/KVKK.md). Tipler web'deki frontend/src/api/payroll.ts ile
// aynıdır.
import { ApiError, api, type FileResponse } from "./client";
import type { Paginated } from "./types";

const BASE = "/personnel/payroll";

export type PayrollWarning =
  | "missing_wage"
  | "below_minimum_wage"
  | "external_missing"
  | "exit_in_month"
  | "pay_without_sgk_days"
  | "opening_missing"
  | "carry_incomplete"
  | "negative_payable"
  | "ceiling_with_bonus";

export type PayrollItemKind = "EXTRA" | "DEDUCTION";
export type PayrollItemCategory =
  | "PREMIUM"
  | "BONUS"
  | "TRAVEL"
  | "MEAL"
  | "OTHER_EXTRA"
  | "ADVANCE"
  | "GARNISHMENT"
  | "OTHER_DEDUCTION";

export const EXTRA_CATEGORIES: PayrollItemCategory[] = [
  "PREMIUM",
  "BONUS",
  "TRAVEL",
  "MEAL",
  "OTHER_EXTRA",
];
export const DEDUCTION_CATEGORIES: PayrollItemCategory[] = [
  "ADVANCE",
  "GARNISHMENT",
  "OTHER_DEDUCTION",
];
/** Açıklaması zorunlu kategoriler (pusulada ne olduğu yazsın). */
export const DESCRIBED_CATEGORIES: PayrollItemCategory[] = ["OTHER_EXTRA", "OTHER_DEDUCTION"];

export function itemKind(category: PayrollItemCategory): PayrollItemKind {
  return EXTRA_CATEGORIES.includes(category) ? "EXTRA" : "DEDUCTION";
}

export interface PayrollEmployee {
  id: number;
  employee_no: string;
  full_name: string;
  department: string;
  title: string;
  hire_date: string | null;
  termination_date: string | null;
  is_active: boolean;
  payroll_external: boolean;
  bes_enrolled: boolean;
}

/** Hesaptaki kalem (motor): `kind` kalemin kategorisidir. */
export interface PayrollItem {
  kind: string;
  description: string;
  amount: string;
}

/** Ek ödeme ya da kesinti kaydı. */
export interface PayrollItemRecord {
  id: number;
  employee: number;
  employee_name: string;
  year: number;
  month: number;
  kind: PayrollItemKind;
  category: PayrollItemCategory;
  category_label: string;
  description: string;
  amount: string;
  is_active: boolean;
  created_at: string;
  created_by_name: string | null;
  updated_at: string;
  updated_by_name: string | null;
  removed_at: string | null;
  removed_by_name: string | null;
  removal_reason: string;
}

/** Devir: `month` ayından önceki kümülatif GV matrahı ve asgari ücret istisna matrahı. */
export interface PayrollOpening {
  id: number;
  employee: number;
  employee_name: string;
  year: number;
  month: number;
  tax_base: string;
  exemption_months: number;
  exemption_base: string;
  note: string;
  is_active: boolean;
  created_at: string;
  created_by_name: string | null;
  updated_at: string;
  updated_by_name: string | null;
  removed_at: string | null;
  removed_by_name: string | null;
  removal_reason: string;
}

/** Ay başı kümülatifin halkası. */
export interface CarryMonth {
  month: number;
  /** opening: devir (tutarlar o aydan önceki kümülatif); approved: onaylı bordro (tutarlar o ayın
   * sonundaki kümülatif); erp: o ayın eklenenleri; external: mali müşavirdeydi (zincir kopar);
   * missing: kartına göre işteydi ama bordroda satırı yok (zincir kopar). */
  kind: "opening" | "approved" | "erp" | "external" | "missing";
  tax_base: string;
  exemption_base: string;
  flags: string[];
}

/** Bordro satırının kalemleri (TL, kuruşa yuvarlanmış). */
export interface PayrollLine {
  employed_days: number;
  /** Fiilen çalışılan gün (Ç, fazla mesaili hafta tatili ve resmî tatil). */
  worked_days: number;
  paid_days: number;
  unpaid_days: number;
  sick_days: number;
  unpaid_leave_days: number;
  absent_days: number;
  sgk_days: number;
  monthly_wage: string | null;
  missing_wage: boolean;
  salary: string;
  /** Kesintiye giren yarım gün çalışılan (YG) gün; hafta tatili ya da tam gün tatile Ç yazılan
   * günün YG'si sayılmaz. */
  short_days: number;
  /** Yarım gün kesintisi: yarım gün çalışılan her gün için günlük ücretin yarısı (aylık brüt / 60). */
  short_day_deduction: string;
  overtime_worked_hours: string;
  overtime_worked_pay: string;
  overtime_rest_hours: string;
  overtime_rest_pay: string;
  holiday_days: number;
  holiday_half_days: number;
  holiday_hours: string;
  holiday_extra_hours: string;
  holiday_pay: string;
  extras: PayrollItem[];
  extras_total: string;
  gross_total: string;
  /** Nakit yemeğin SGK matrahına girmeyen kısmı. */
  meal_exemption: string;
  /** SGK'ya tabi brüt (brüt − yemek istisnası). */
  sgk_gross: string;
  sgk_base: string;
  floor_applied: boolean;
  ceiling_applied: boolean;
  employee_sgk: string;
  employee_unemployment: string;
  // Brütten nete kalemler: başlangıç ayından önce boş (bordro mali müşavirde).
  tax_base: string | null;
  cumulative_tax_base_before: string | null;
  cumulative_tax_base_after: string | null;
  income_tax_computed: string | null;
  income_tax_exemption: string | null;
  income_tax: string | null;
  exemption_base_before: string | null;
  exemption_base_added: string | null;
  stamp_tax_computed: string | null;
  stamp_tax_exemption: string | null;
  stamp_tax: string | null;
  net_pay: string | null;
  bes_deduction: string | null;
  deductions: PayrollItem[];
  deductions_total: string | null;
  payable: string | null;
  employer_sgk_gross: string;
  incentive: string;
  employer_sgk: string;
  employer_unemployment: string;
  floor_gap: string;
  employer_cost: string;
}

export interface ExternalFigure {
  id: number;
  employee: number;
  year: number;
  month: number;
  gross_total: string;
  employer_cost: string;
  note: string;
  updated_at: string;
  updated_by_name: string | null;
}

export interface PayrollRow {
  employee: PayrollEmployee;
  /** Bordrosu mali müşavirde: tutarlar `figure`'dan gelir (girilmemişse boş). */
  external: boolean;
  figure: ExternalFigure | null;
  warnings: PayrollWarning[];
  line: PayrollLine;
  gross_total: string;
  employer_cost: string;
  /** Ayın ek ödeme ve kesintileri. */
  items: PayrollItemRecord[];
  /** Zincirin çapası olan devir (bu ay ya da önceki bir ay). */
  opening: PayrollOpening | null;
  /** Kişinin bu yıl bu aya kadarki etkin devirleri (ay sırasıyla). */
  openings: PayrollOpening[];
  /** Devrin beklendiği giriş ayı (zincir buradan başlar); brütten nete hesap yoksa boş. */
  entry_month: number | null;
  /** Giriş ayının devri girilmedi. */
  opening_needed: boolean;
  /** Giriş ayı devri için asgari ücret istisnası ay önerisi ve matrahı. */
  suggestion_months: number;
  suggestion_base: string;
  /** Ay başı kümülatifin kuruluşu. */
  carry_months: CarryMonth[];
}

export interface PayrollValues {
  minimum_wage: string;
  daily_floor: string;
  daily_ceiling: string;
  ceiling_multiplier: string;
  employee_sgk_rate: string;
  employee_unemployment_rate: string;
  employer_sgk_rate: string;
  employer_unemployment_rate: string;
  incentive_points: string;
  /** SGK işveren − teşvik + işsizlik işveren. */
  employer_rate: string;
  stamp_tax_per_mille: string;
  tax_brackets: string[];
  tax_rates: string[];
  exemption_base: string;
  bes_rate: string;
  /** Nakit yemek SGK istisnası (günlük TL). */
  meal_exemption_daily: string;
}

/** Hesapta kullanılan parametrelerin kaynağı. */
export type ParametersOrigin = "saved" | "legal_default" | "fallback";

export interface PayrollParametersInfo {
  origin: ParametersOrigin;
  /** Değerlerin ait olduğu yıl (tahminde başka yıl olabilir). */
  year: number;
  record: number | null;
  valid_from: string | null;
  values: PayrollValues;
}

export interface PayrollTotals {
  employee_count: number;
  external_count: number;
  /** Mali müşavirde hesaplananların rakamları dahil. */
  gross_total: string;
  /** Mali müşavirde hesaplananların rakamları dahil. */
  employer_cost: string;
  /** Yalnızca ERP'de hesaplanan satırlar. */
  computed_gross_total: string;
  computed_employer_cost: string;
  salary: string;
  short_day_deduction: string;
  overtime_worked_pay: string;
  overtime_rest_pay: string;
  holiday_pay: string;
  extras_total: string;
  sgk_base: string;
  employee_sgk: string;
  employee_unemployment: string;
  income_tax: string | null;
  stamp_tax: string | null;
  net_pay: string | null;
  bes_deduction: string | null;
  deductions_total: string | null;
  payable: string | null;
  employer_sgk_gross: string;
  incentive: string;
  employer_sgk: string;
  employer_unemployment: string;
  floor_gap: string;
}

/** Onay denetiminin kişisi. */
export interface GatePerson {
  id: number;
  full_name: string;
}

/** Onay denetimi: block onayı engeller, acknowledge "okudum" ister, notice yalnızca bilgidir. */
export interface PayrollGate {
  code: string;
  level: "block" | "acknowledge" | "notice";
  employees: GatePerson[];
}

/** Bordronun bir onayı (geçmiş dahil). */
export interface PayrollApproval {
  sequence: number;
  approved_at: string;
  approved_by_name: string | null;
  payment_date: string;
  attendance_number: string;
  engine_version: string;
  employee_count: number;
  external_count: number;
  gross_total: string;
  employer_cost: string;
  net_pay: string;
  payable: string;
  income_tax: string;
  stamp_tax: string;
  reopened_at: string | null;
  reopened_by_name: string | null;
  reopen_reason: string;
}

/** Yeniden açılan ayda kartı son onaydakinden farklı kişi (onaydaki işaretlerle hesaplanır;
 * `following` ise kartın bugünkü işaretleriyle). */
export interface CardChange {
  employee: number;
  full_name: string;
  approved_external: boolean;
  approved_bes: boolean;
  card_external: boolean;
  card_bes: boolean;
  following: boolean;
  /** Onayda saklanacak hal (girilmiş mali müşavir rakamı kişiyi mali müşavirde tutar). */
  stored_external: boolean;
  stored_bes: boolean;
  /** İşaretler ERP derken o aya girilmiş mali müşavir rakamı kişiyi mali müşavirde tutuyor. */
  figure_keeps_external: boolean;
}

/** Ayın bordro durumu. Açık ayda onay denetimleri ve hesabın özeti (birim süzgeçliyken boş). */
export interface PayrollState {
  run: number | null;
  number: string;
  status: "OPEN" | "APPROVED";
  status_display: string;
  approved: boolean;
  /** Geçerli onay (onaylıyken). */
  approval: PayrollApproval | null;
  /** Ayın onayları, eskiden yeniye (yeniden açılanlar dahil). */
  history: PayrollApproval[];
  /** Bir önceki bordro ayı onaylanmadı (aylar sırayla onaylanır). */
  previous_open: boolean;
  /** En son onaylı ay: yeniden açılabilir. */
  can_reopen: boolean;
  gates: PayrollGate[] | null;
  fingerprint: string | null;
  card_changes: CardChange[];
}

/** Aylık bordro kaydı (BR-) ve geçerli onayı. */
export interface PayrollRun {
  id: number;
  number: string;
  year: number;
  month: number;
  status: "OPEN" | "APPROVED";
  status_display: string;
  current: PayrollApproval | null;
}

export interface PayrollMonth {
  year: number;
  month: number;
  period_label: string;
  attendance_status: "OPEN" | "APPROVED";
  attendance_number: string;
  attendance_approved: boolean;
  attendance_finished: boolean;
  /** Brütten nete hesaplandı mı (başlangıç ayından önce hayır; net alanları boş). */
  net: boolean;
  net_available: boolean;
  /** Brütten nete bordronun ilk ayı ("2026-10"). */
  start: string;
  parameters: PayrollParametersInfo;
  rows: PayrollRow[];
  /** Bu ay işte olmayan kişilere girilmiş kalemler. */
  orphan_items: PayrollItemRecord[];
  totals: PayrollTotals;
  /** Bordro durumu: onaylı ayda satırlar onayda saklananlardır ve ay kilitlidir. */
  payroll: PayrollState;
}

/** Parametre setinin girilen değerleri (tutarlar ve oranlar metin, nokta ondalıklı). */
export interface ParameterSetValues {
  minimum_wage: string;
  ceiling_multiplier: string;
  employee_sgk_rate: string;
  employee_unemployment_rate: string;
  employer_sgk_rate: string;
  employer_unemployment_rate: string;
  incentive_points: string;
  stamp_tax_per_mille: string;
  tax_bracket_1: string;
  tax_bracket_2: string;
  tax_bracket_3: string;
  tax_bracket_4: string;
  tax_rate_1: string;
  tax_rate_2: string;
  tax_rate_3: string;
  tax_rate_4: string;
  tax_rate_5: string;
  bes_rate: string;
  meal_exemption_daily: string;
}

export interface ParameterSet extends ParameterSetValues {
  id: number;
  valid_from: string;
  source: string;
  note: string;
  year: number;
  /** Setten hesaplanan değerler (günlük sınırlar, etkin işveren oranı, istisna matrahı). */
  derived: PayrollValues;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  updated_by_name: string | null;
}

export type ParameterSetInput = ParameterSetValues & {
  /** "2026-01" ya da tarih; ayın ilk gününe çekilir. */
  valid_from: string;
  source: string;
  note: string;
};

export interface ParameterDefaults {
  year: number;
  /** Yılın yasal değerleri biliniyor mu? Bilinmiyorsa en yakın yılın değerleri döner. */
  known: boolean;
  values_year: number;
  legal_source: string;
  values: PayrollValues;
}

const monthPath = (year: number, month: number) => `${BASE}/${year}/${month}`;
const pad = (month: number) => String(month).padStart(2, "0");

export function getPayrollMonth(year: number, month: number): Promise<PayrollMonth> {
  return api.get(`${monthPath(year, month)}/`);
}

export type PayrollOutput = "register" | "employer-cost" | "xlsx" | "payslips";

/** Bordro çıktısı; `approval` verilirse o onayın saklı satırları (yeniden açılmışsa "GEÇERSİZ"). */
export function payrollOutput(
  year: number,
  month: number,
  kind: PayrollOutput,
  options: { employee?: number; approval?: number } = {},
): Promise<FileResponse> {
  const path = {
    register: "register.pdf",
    "employer-cost": "employer-cost.pdf",
    xlsx: "xlsx/",
    payslips: "payslips.pdf",
  }[kind];
  const name = {
    register: "bordro-listesi",
    "employer-cost": "isveren-maliyeti",
    xlsx: "bordro",
    payslips: "ucret-pusulalari",
  }[kind];
  return api.file(
    `${monthPath(year, month)}/${path}`,
    `${name}-${year}-${pad(month)}.${kind === "xlsx" ? "xlsx" : "pdf"}`,
    { employee: options.employee, approval: options.approval },
  );
}

/** Onayın reddindeki denetimler (400 `payroll_not_ready`, `acknowledgement_required`). */
export function getGateErrors(error: unknown): PayrollGate[] {
  if (!(error instanceof ApiError)) return [];
  const data = error.data as { gates?: PayrollGate[] } | null;
  return Array.isArray(data?.gates) ? data.gates : [];
}

export function approvePayroll(
  year: number,
  month: number,
  payload: { payment_date: string; fingerprint: string; acknowledged: string[] },
): Promise<PayrollRun> {
  return api.post(`${monthPath(year, month)}/approve/`, payload);
}

export function reopenPayroll(year: number, month: number, reason: string): Promise<PayrollRun> {
  return api.post(`${monthPath(year, month)}/reopen/`, { reason });
}

export function setPaymentDate(
  year: number,
  month: number,
  payload: { payment_date: string; reason: string },
): Promise<PayrollRun> {
  return api.post(`${monthPath(year, month)}/payment-date/`, payload);
}

export function setFollowCard(
  year: number,
  month: number,
  payload: { employee: number; follow: boolean },
): Promise<PayrollRun> {
  return api.post(`${monthPath(year, month)}/follow-card/`, payload);
}

export function setExternalFigure(
  year: number,
  month: number,
  payload: { employee: number; gross_total: string; employer_cost: string; note: string },
): Promise<ExternalFigure> {
  return api.post(`${monthPath(year, month)}/external/`, payload);
}

export function removeExternalFigure(id: number, reason: string): Promise<ExternalFigure> {
  return api.post(`${BASE}/external/${id}/remove/`, { reason });
}

export function listParameterSets(): Promise<ParameterSet[]> {
  return api.get(`${BASE}/parameters/`);
}

export function getParameterDefaults(year: number): Promise<ParameterDefaults> {
  return api.get(`${BASE}/parameters/defaults/`, { year });
}

export function saveParameterSet(
  id: number | null,
  payload: ParameterSetInput,
): Promise<ParameterSet> {
  return id === null
    ? api.post(`${BASE}/parameters/`, payload)
    : api.patch(`${BASE}/parameters/${id}/`, payload);
}

export function removeParameterSet(id: number, reason: string): Promise<ParameterSet> {
  return api.post(`${BASE}/parameters/${id}/remove/`, { reason });
}

/** Toplu kaydın satır hatası (hiçbir satır kaydedilmedi). */
export interface BatchErrorRow {
  index: number;
  employee: number | null;
  code: string;
  detail: string;
}

/** Toplu kaydın reddindeki satır hataları; başka bir hataysa boş. */
export function getBatchErrors(error: unknown): BatchErrorRow[] {
  if (!(error instanceof ApiError)) return [];
  const data = error.data as { code?: string; rows?: BatchErrorRow[] } | null;
  return data?.code === "batch_rejected" && Array.isArray(data.rows) ? data.rows : [];
}

export interface PayrollItemInput {
  employee: number;
  category: PayrollItemCategory;
  description: string;
  amount: string;
}

export function listPayrollItems(params: {
  year?: number;
  month?: number;
  employee?: number;
  is_active?: boolean;
  page?: number;
  page_size?: number;
}): Promise<Paginated<PayrollItemRecord>> {
  return api.get(`${BASE}/items/`, params);
}

export function addPayrollItem(
  year: number,
  month: number,
  payload: PayrollItemInput,
): Promise<PayrollItemRecord> {
  return api.post(`${BASE}/items/`, { ...payload, year, month });
}

export function addPayrollItems(
  year: number,
  month: number,
  items: PayrollItemInput[],
): Promise<PayrollItemRecord[]> {
  return api.post(`${BASE}/items/batch/`, { year, month, items });
}

export function updatePayrollItem(
  id: number,
  payload: Partial<Pick<PayrollItemInput, "category" | "description" | "amount">>,
): Promise<PayrollItemRecord> {
  return api.patch(`${BASE}/items/${id}/`, payload);
}

export function removePayrollItem(id: number, reason: string): Promise<PayrollItemRecord> {
  return api.post(`${BASE}/items/${id}/remove/`, { reason });
}

export interface OpeningInput {
  employee: number;
  tax_base: string;
  exemption_months: number;
  note: string;
  /** Kişi önceki ay ERP'de hesaplandıysa devrin o ayların yerine geçtiği onayı. */
  confirm_override: boolean;
}

export function saveOpening(
  year: number,
  month: number,
  payload: OpeningInput,
): Promise<PayrollOpening> {
  return api.post(`${BASE}/openings/`, { ...payload, year, month });
}

export function saveOpenings(
  year: number,
  month: number,
  rows: OpeningInput[],
): Promise<PayrollOpening[]> {
  return api.post(`${BASE}/openings/batch/`, { year, month, rows });
}

export function removeOpening(id: number, reason: string): Promise<PayrollOpening> {
  return api.post(`${BASE}/openings/${id}/remove/`, { reason });
}
