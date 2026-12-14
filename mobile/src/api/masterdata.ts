// Ana veriler: /api/v1/masterdata/* (kartlar, birimler, yazıcılar, firma bilgileri, etiket
// ayarları), kod önerisi (/coding/suggest/) ve GTIN önerileri. Web'deki api/masterdata.ts ile aynı
// uçlar. Excel'den içe aktarma web'de kalır.
import { api, ApiError } from "./client";
import type { Paginated } from "./types";

export type MasterEndpoint =
  | "materials"
  | "suppliers"
  | "customers"
  | "warehouses"
  | "locations"
  | "equipment"
  | "categories"
  | "conversions"
  | "units"
  | "printers";

/** Ana veri kaydı: alanlar türe göre değişir. */
export type MasterRecord = Record<string, unknown> & {
  id: number;
  is_active: boolean;
  code?: string;
  name?: string;
  former_codes?: string[];
};

export function listRecords(
  endpoint: MasterEndpoint,
  params: Record<string, string | number | boolean | undefined>,
): Promise<Paginated<MasterRecord>> {
  return api.get(`/masterdata/${endpoint}/`, { page_size: 50, ...params });
}

export function saveRecord(
  endpoint: MasterEndpoint,
  id: number | null,
  payload: Record<string, unknown>,
): Promise<MasterRecord> {
  return id === null
    ? api.post(`/masterdata/${endpoint}/`, payload)
    : api.patch(`/masterdata/${endpoint}/${id}/`, payload);
}

export function setRecordActive(
  endpoint: MasterEndpoint,
  id: number,
  active: boolean,
): Promise<MasterRecord> {
  return api.post(`/masterdata/${endpoint}/${id}/${active ? "activate" : "deactivate"}/`);
}

/** Seçim listeleri (birim, kategori, malzeme …): aktif kayıtlarda arama. */
export function searchRecords(
  endpoint: MasterEndpoint,
  search: string,
  params: Record<string, string> = {},
): Promise<Paginated<MasterRecord>> {
  return api.get(`/masterdata/${endpoint}/`, { search, is_active: true, page_size: 50, ...params });
}

/** Yeni kayıt için sıradaki kod (biçim etkinse `active`). */
export interface CodeSuggestion {
  key: string;
  active: boolean;
  code: string | null;
  format: string;
}

export function suggestCode(key: string, type?: string): Promise<CodeSuggestion> {
  return api.get(`/coding/suggest/${key}/`, { type: type || undefined });
}

export interface GtinSuggestion {
  active?: boolean;
  gtin: string | null;
  reason: string;
}

export function suggestGtin(): Promise<GtinSuggestion> {
  return api.get("/masterdata/gtin-suggestion/");
}

export function suggestCaseGtin(material: number): Promise<GtinSuggestion> {
  return api.get(`/masterdata/materials/${material}/case-gtin-suggestion/`);
}

export function testPrinter(id: number): Promise<{ printer: string }> {
  return api.post(`/masterdata/printers/${id}/test/`);
}

export interface CompanyProfile {
  legal_name: string;
  address: string;
  tax_office: string;
  tax_number: string;
  trade_registry_no: string;
  mersis_no: string;
}

export function getCompanyProfile(): Promise<CompanyProfile> {
  return api.get("/masterdata/company/");
}

export function saveCompanyProfile(input: CompanyProfile): Promise<CompanyProfile> {
  return api.put("/masterdata/company/", input);
}

export interface LabelSettings {
  company_name: string;
  gs1_company_prefix: string;
  sscc_extension_digit: number;
  next_sscc_serial: number;
  default_printer: number | null;
  default_printer_code: string | null;
  sscc_enabled: boolean;
}

export function getLabelSettings(): Promise<LabelSettings> {
  return api.get("/masterdata/label-settings/");
}

export function saveLabelSettings(input: {
  company_name: string;
  default_printer: number | null;
}): Promise<LabelSettings> {
  return api.put("/masterdata/label-settings/", input);
}

/**
 * Sunucunun alan hataları (`validation_error`): alan adı → mesaj. Alan adı bilinmiyorsa
 * `labels` içinde yoksa anahtar olduğu gibi kalır.
 */
export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  const data = error.data as { errors?: Record<string, unknown> } | null;
  const result: Record<string, string> = {};
  for (const [name, messages] of Object.entries(data?.errors ?? {})) {
    result[name] = Array.isArray(messages) ? messages.join(" ") : String(messages);
  }
  return result;
}
