// Cari hesaplar: /api/v1/ledger/* (müşteri ve tedarikçi listesi, cari özeti ve yaşlandırma, ekstre,
// elle kayıt, ters kayıtla iptal, fiyatı eksik belgeler). Tipler web'deki api/ledger.ts ile aynı;
// Fiyatları görme yetkisi olmayanda tutar alanları yanıtta yoktur. Excel/PDF çıktısı A17'de.
import { api } from "./client";
import type { Paginated } from "./types";

export type LedgerSide = "customers" | "suppliers";
export type LedgerCurrency = "TRY" | "EUR" | "USD";
export type EntryKind =
  | "SALE"
  | "PURCHASE"
  | "COLLECTION"
  | "PAYMENT"
  | "RETURN_CREDIT"
  | "DEBIT_NOTE"
  | "CREDIT_NOTE"
  | "OPENING"
  | "REVERSAL";
export type PaymentMethod = "CASH" | "TRANSFER" | "CHECK" | "NOTE" | "CARD" | "OFFSET" | "OTHER";
export type AgingBucket = "not_due" | "d1_30" | "d31_60" | "d61_90" | "d90_plus";

export interface LedgerPartner {
  id: number;
  code: string;
  name: string;
  payment_term_days: number | null;
  vat_exempt: boolean;
  is_active: boolean;
}

export interface LedgerBalance {
  currency: LedgerCurrency;
  last_date: string | null;
  debit?: string;
  credit?: string;
  /** Borç − alacak: artı cari borçlu (B), eksi cari alacaklı (A). */
  balance?: string;
  overdue?: string;
  aging?: Record<AgingBucket, string>;
}

export interface PartnerRow {
  partner: LedgerPartner;
  balances: LedgerBalance[];
  missing: number;
}

export interface LedgerTotal {
  currency: LedgerCurrency;
  open: string;
  advance: string;
  overdue: string;
}

export interface PartnerList extends Paginated<PartnerRow> {
  totals?: LedgerTotal[];
}

export interface LedgerEntry {
  id: number;
  number: string;
  entry_date: string;
  kind: EntryKind;
  kind_display: string;
  currency: LedgerCurrency;
  debit?: string;
  credit?: string;
  method: PaymentMethod | "";
  method_display: string;
  reference: string;
  description: string;
  shipment: number | null;
  shipment_number: string | null;
  goods_receipt: number | null;
  goods_receipt_number: string | null;
  customer_return: number | null;
  customer_return_number: string | null;
  reversal_of: number | null;
  reversal_of_number: string | null;
  created_by_name: string;
}

export interface StatementRow {
  entry: LedgerEntry;
  balance?: string;
  due_date: string | null;
  is_reversed: boolean;
}

export interface StatementCurrency {
  currency: LedgerCurrency;
  rows: StatementRow[];
  opening?: string;
  total_debit?: string;
  total_credit?: string;
  closing?: string;
}

export interface ReturnInfo {
  id: number;
  number: string;
  return_date: string;
  status: string;
  shipment_number: string | null;
  has_credit: boolean;
}

export interface Statement {
  partner: LedgerPartner;
  currencies: StatementCurrency[];
  returns: ReturnInfo[];
}

export interface PartnerSummary {
  partner: LedgerPartner;
  balances: LedgerBalance[];
  missing: number;
}

export interface MissingPrice {
  kind: "shipment" | "goods_receipt";
  line_id: number;
  document_id: number;
  document_number: string;
  document_date: string | null;
  material_code: string;
  material_name: string;
  quantity: string;
  unit_code: string;
}

export interface ManualEntryPayload {
  kind: EntryKind;
  entry_date: string;
  currency: LedgerCurrency;
  amount: string;
  direction: "debit" | "credit" | null;
  method: PaymentMethod | "";
  reference: string;
  description: string;
  exchange_rate: string | null;
  customer_return: number | null;
}

export function listPartners(
  side: LedgerSide,
  params: { search: string; withBalance: boolean; overdue: boolean },
): Promise<PartnerList> {
  return api.get(`/ledger/${side}/`, {
    search: params.search || undefined,
    with_balance: params.withBalance || undefined,
    overdue: params.overdue || undefined,
    page_size: 50,
  });
}

export function getPartnerSummary(side: LedgerSide, id: number): Promise<PartnerSummary> {
  return api.get(`/ledger/${side}/${id}/`);
}

export function getStatement(
  side: LedgerSide,
  id: number,
  params: { dateFrom?: string; dateTo?: string },
): Promise<Statement> {
  return api.get(`/ledger/${side}/${id}/statement/`, {
    date_from: params.dateFrom,
    date_to: params.dateTo,
  });
}

export function listMissingPrices(side: LedgerSide, partner: number): Promise<MissingPrice[]> {
  return api.get(`/ledger/${side}/missing-prices/`, { partner });
}

export function postEntry(
  side: LedgerSide,
  id: number,
  payload: ManualEntryPayload,
): Promise<LedgerEntry> {
  return api.post(`/ledger/${side}/${id}/entries/`, payload);
}

export function reverseEntry(
  side: LedgerSide,
  id: number,
  entry: number,
  reason: string,
): Promise<LedgerEntry> {
  return api.post(`/ledger/${side}/${id}/reverse/`, { entry, reason });
}

export function setShipmentLinePrice(payload: {
  line: number;
  unit_price: string;
  currency: LedgerCurrency;
  note: string;
}): Promise<LedgerEntry[]> {
  return api.post("/ledger/customers/shipment-line-prices/", payload);
}

export async function getReturnSuggestion(
  customer: number,
  customerReturn: number,
): Promise<{ currency: LedgerCurrency; amount: string }[]> {
  const data = await api.get<{ suggestion: { currency: LedgerCurrency; amount: string }[] }>(
    `/ledger/customers/${customer}/return-suggestion/`,
    { customer_return: customerReturn },
  );
  return data.suggestion;
}
