// Kodlama sistematiği: /api/v1/coding/ (biçim ayarları yalnız admin; öneri türün yazma rollerine).
import { api } from "./client";
import type { Paginated } from "./types";

/** Yeni kayıt için sıradaki kod (biçim etkinse). `format` biçimin örneği: "MLZ-0000000". */
export interface CodeSuggestion {
  key: string;
  active: boolean;
  code: string | null;
  format: string;
}

export async function suggestCode(key: string, type?: string): Promise<CodeSuggestion> {
  const data = await api.get<CodeSuggestion>(`/coding/suggest/${key}/`, type ? { type } : {});
  return data;
}

export type CodeKind = "master" | "document" | "lot" | "standard";
export type YearFormat = "YYYY" | "YY";
export type DateFormat = "YYYYMMDD" | "YYYYDDD" | "YYMMDD";

/** Türe göre önekli kodda (ekipman) her türün satırı. */
export interface CodeTypeOption {
  value: string;
  label: string;
  prefix: string;
  format: string;
  next: string;
  last_number: number;
}

/** Kodlama ekranındaki tür satırı. */
export interface CodeTypeRow {
  key: string;
  kind: CodeKind;
  label: string;
  configurable: boolean;
  locked: boolean;
  free: boolean;
  scanned: boolean;
  prefix: string;
  width: number;
  type_field: string;
  type_prefixes: Record<string, string>;
  year_format: string;
  date_format: string;
  is_active: boolean;
  revision: number;
  updated_at: string | null;
  updated_by: string;
  /** Biçimin örneği: "MLZ-0000000", "UE-2026-00000". */
  format: string;
  next: string;
  longest: string;
  last_number: number;
  types: CodeTypeOption[];
  samples: string[];
}

/** Biçim değerleri (verilmeyen değişmez). */
export interface CodeFormatValues {
  prefix?: string;
  width?: number;
  type_prefixes?: Record<string, string>;
  year_format?: YearFormat;
  date_format?: DateFormat;
}

/** Önizleme isteği: biçim değerleri ve yazılan sıradaki numaralar ({"MLZ": 25}); örnekteki
 * sıradaki kod ve son numara bunlara göre gelir. */
export interface CodePreviewRequest extends CodeFormatValues {
  counters?: Record<string, number>;
}

export interface CodeSchemeUpdate extends CodeFormatValues {
  is_active?: boolean;
  /** Ana veride sıradaki numara: {"MLZ": 25}. */
  counters?: Record<string, number>;
  note: string;
}

export interface CodePreview {
  valid: boolean;
  error: { code: string; detail: string } | null;
  example: CodeTypeRow | null;
}

export interface CodeSchemeRevision {
  id: number;
  key: string;
  label: string;
  revision: number;
  prefix: string;
  type_prefixes: Record<string, string>;
  width: number;
  year_format: string;
  date_format: string;
  is_active: boolean;
  counters: Record<string, number>;
  note: string;
  changed_at: string;
  changed_by_name: string;
}

export async function listCodeTypes(kind?: CodeKind): Promise<CodeTypeRow[]> {
  const data = await api.get<Paginated<CodeTypeRow>>("/coding/types/", {
    page_size: 200,
    ...(kind ? { kind } : {}),
  });
  return data.results;
}

export async function updateCodeType(key: string, body: CodeSchemeUpdate): Promise<CodeTypeRow> {
  const data = await api.put<CodeTypeRow>(`/coding/types/${key}/`, body);
  return data;
}

export async function previewCodeType(
  key: string,
  values: CodePreviewRequest,
): Promise<CodePreview> {
  const data = await api.post<CodePreview>(`/coding/types/${key}/preview/`, values);
  return data;
}

export async function listCodeRevisions(page = 1): Promise<Paginated<CodeSchemeRevision>> {
  const data = await api.get<Paginated<CodeSchemeRevision>>("/coding/revisions/", { page });
  return data;
}

// --- kod göçü ----------------------------------------------------------------------------------

export interface RecodeRow {
  id: number;
  label: string;
  old: string;
  new: string;
  action: "keep" | "change" | "problem";
  is_active: boolean;
  problem: string;
}

export interface RecodePreview {
  key: string;
  label: string;
  active: boolean;
  rows: RecodeRow[];
  change_count: number;
  keep_count: number;
  problem_count: number;
  checksum: string;
}

export interface CodeMigrationRun {
  id: number;
  key: string;
  label: string;
  kind: "apply" | "revert";
  mapping: { id: number; label: string; old: string; new: string }[];
  note: string;
  reverts: number | null;
  reverted: boolean;
  count: number;
  created_at: string;
  created_by_name: string;
}

export interface RevertPreview {
  run: number;
  key: string;
  label: string;
  rows: {
    id: number;
    label: string;
    old: string;
    new: string;
    current: string;
    action: "revert" | "skip";
  }[];
  revert_count: number;
  already_reverted: boolean;
}

export async function previewRecode(key: string): Promise<RecodePreview> {
  const data = await api.get<RecodePreview>(`/coding/recode/${key}/`);
  return data;
}

export async function applyRecode(
  key: string,
  checksum: string,
  note: string,
): Promise<CodeMigrationRun> {
  const data = await api.post<CodeMigrationRun>(`/coding/recode/${key}/apply/`, {
    checksum,
    note,
  });
  return data;
}

export async function listRecodeRuns(page = 1): Promise<Paginated<CodeMigrationRun>> {
  const data = await api.get<Paginated<CodeMigrationRun>>("/coding/runs/", { page });
  return data;
}

export async function previewRevert(runId: number): Promise<RevertPreview> {
  const data = await api.get<RevertPreview>(`/coding/runs/${runId}/revert-preview/`);
  return data;
}

export async function revertRecode(runId: number, note: string): Promise<CodeMigrationRun> {
  const data = await api.post<CodeMigrationRun>(`/coding/runs/${runId}/revert/`, { note });
  return data;
}

// --- çıktı doküman kodları (ISO 9001 md. 7.5) ----------------------------------------------------

export interface OutputRevision {
  id: number;
  revision_no: number;
  /** Yürürlük tarihi (YYYY-MM-DD). */
  revision_date: string;
  /** Revizyon girildiğindeki doküman no ve ilk yayın tarihi: bu revizyonla basılan belgeye
   * bunlar basılır (yeniden basımda da). */
  doc_code: string;
  first_issue_date: string | null;
  change_note: string;
  approved_by_name: string;
  approved_on: string;
  template_version: number;
  created_at: string;
  created_by_name: string;
}

/** Basılı çıktı (PDF, Excel) ve doküman kontrol bilgisi. */
export interface OutputDocumentRow {
  key: string;
  label: string;
  group: string;
  formats: string[];
  /** Yasal belge (irsaliye): bandı açmadan önce mali müşavire danışılır. */
  legal: boolean;
  suggested_code: string;
  doc_code: string;
  first_issue_date: string | null;
  /** Revizyonu var: doküman no ve ilk yayın tarihi artık yalnız yeni revizyonla değişir. */
  doc_locked: boolean;
  /** Bant çıktıya basılıyor mu? */
  is_active: boolean;
  revision_no: number | null;
  revision_date: string | null;
  template_version: number;
  /** Şablon son revizyondan sonra değişti; yeni revizyon girilmeli. */
  template_changed: boolean;
  /** En yeniden eskiye. */
  revisions: OutputRevision[];
}

/**
 * Verilmeyen alan değişmez; not zorunlu. Revizyonu olan çıktıda (`doc_locked`) doküman no ve ilk
 * yayın tarihi değişmez (`output_doc_locked`); yeni revizyonla değişir.
 */
export interface OutputDocumentUpdate {
  doc_code?: string;
  first_issue_date?: string;
  is_active?: boolean;
  note: string;
}

/**
 * Yeni revizyon. Doküman no ve ilk yayın tarihi verilirse çıktıda da değişir ve revizyonda
 * saklanır; ilk revizyon ikisi olmadan eklenmez (`revision_needs_doc`).
 */
export interface OutputRevisionCreate {
  revision_date: string;
  change_note: string;
  approved_by_name: string;
  approved_on: string;
  /** Yalnızca ilk revizyonda: kalite sistemindeki güncel revizyon no (verilmezse 00). */
  revision_no?: number;
  doc_code?: string;
  first_issue_date?: string;
}

export async function listOutputs(): Promise<OutputDocumentRow[]> {
  const data = await api.get<Paginated<OutputDocumentRow>>("/coding/outputs/", { page_size: 200 });
  return data.results;
}

export async function updateOutput(
  key: string,
  body: OutputDocumentUpdate,
): Promise<OutputDocumentRow> {
  const data = await api.patch<OutputDocumentRow>(`/coding/outputs/${key}/`, body);
  return data;
}

export async function addOutputRevision(
  key: string,
  body: OutputRevisionCreate,
): Promise<OutputDocumentRow> {
  const data = await api.post<OutputDocumentRow>(`/coding/outputs/${key}/revisions/`, body);
  return data;
}

// --- GS1 (web'deki api/labels.ts GS1 kısmı) ------------------------------------------------------

export interface Gs1Settings {
  /** GS1 firma öneki (6-12 rakam); boşsa SSCC ve GTIN önerisi kapalı. */
  company_prefix: string;
  /** SSCC uzantı hanesi (0-9). */
  extension_digit: number;
  /** Salt okunur: önek ya da uzantı değişince o önekle basılmış en büyük seri no + 1. */
  next_sscc_serial: number;
  /** GTIN önerisinde sıradaki ürün referansı; boşsa öneri kapalı. */
  next_item_reference: number | null;
  sscc_enabled: boolean;
  gtin_suggestion_enabled: boolean;
  /** Ürün referansının hane sayısı: 12 - önek uzunluğu (önek yoksa null). */
  item_reference_digits: number | null;
  updated_at: string | null;
  updated_by_name: string;
}

/**
 * GS1 ayarı değişikliği: verilmeyen alan değişmez, not zorunlu. Hata kodları: note_required,
 * invalid_gs1_prefix, invalid_extension_digit, invalid_item_reference.
 */
export interface Gs1SettingsUpdate {
  company_prefix?: string;
  extension_digit?: number;
  next_item_reference?: number | null;
  note: string;
}

export function getGs1Settings(): Promise<Gs1Settings> {
  return api.get<Gs1Settings>("/masterdata/gs1-settings/");
}

export function updateGs1Settings(body: Gs1SettingsUpdate): Promise<Gs1Settings> {
  return api.patch<Gs1Settings>("/masterdata/gs1-settings/", body);
}
