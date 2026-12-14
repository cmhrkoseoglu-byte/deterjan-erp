// Satın alma: /api/v1/purchasing/* (talep, öneri, sipariş, beklenen teslimat, tedarikçi performansı,
// ayarlar). Tipler web'deki api/purchasing.ts ile aynı; depo rolünde tutar alanları yanıtta yoktur.
import { api } from "./client";
import type { Paginated } from "./types";

export type PurchaseCurrency = "TRY" | "EUR" | "USD";
export type PurchaseOrderStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "SENT"
  | "PARTIALLY_RECEIVED"
  | "RECEIVED"
  | "CANCELLED";
export type PurchaseRequestStatus = "OPEN" | "ORDERED" | "CANCELLED";

export interface PurchaseRequest {
  id: number;
  number: string;
  status: PurchaseRequestStatus;
  status_display: string;
  source: "MANUAL" | "AUTO";
  source_display: string;
  material: number;
  material_code: string;
  material_name: string;
  unit_code: string;
  quantity: string;
  need_date: string;
  reason: string;
  order_id: number | null;
  order_number: string | null;
  cancel_reason: string;
  created_by: number | null;
  created_by_name: string | null;
}

export interface PurchaseRequestPayload {
  material: number;
  quantity: string;
  need_date: string;
  reason: string;
}

export interface PurchaseOrderLine {
  id: number;
  line_no: number;
  material: number;
  material_code: string;
  material_name: string;
  quantity: string;
  unit: number;
  unit_code: string;
  base_quantity?: string;
  base_unit_code?: string;
  unit_price?: string;
  line_total?: string | null;
  expected_date: string;
  note?: string;
  requests?: number[];
  request_numbers?: string[];
  received_quantity?: string | null;
  pending_quantity?: string | null;
}

export interface PurchaseOrder {
  id: number;
  number: string;
  status: PurchaseOrderStatus;
  status_display: string;
  supplier: number;
  supplier_code: string;
  supplier_name: string;
  supplier_email: string;
  order_date: string;
  currency: PurchaseCurrency;
  exchange_rate?: string;
  notes: string;
  total?: string;
  total_try?: string;
  expected_date: string | null;
  approved_at: string | null;
  approved_by_name: string | null;
  sent_at: string | null;
  sent_by_name: string | null;
  sent_to: string;
  closed_note: string;
  cancel_reason: string;
}

export interface PurchaseOrderDetail extends PurchaseOrder {
  lines: PurchaseOrderLine[];
  can_approve: boolean;
  receipts: { id: number; number: string; status: string; receipt_date: string }[];
}

export interface PurchaseOrderLinePayload {
  id?: number;
  material: number;
  quantity: string;
  unit: number;
  unit_price: string;
  expected_date: string;
  note: string;
  requests: number[];
}

export interface PurchaseOrderPayload {
  supplier: number | null;
  order_date: string;
  currency: PurchaseCurrency;
  exchange_rate: string;
  notes: string;
  lines: PurchaseOrderLinePayload[];
}

export interface ReceivePayload {
  receipt_date: string;
  delivery_note_no: string;
  quarantine_location: number | null;
  storage_location: number | null;
  note: string;
  lines: {
    order_line: number;
    quantity: string;
    supplier_lot_no: string;
    manufactured_at: string | null;
    expiry_date: string | null;
  }[];
}

export interface ExpectedDelivery {
  order_line: number;
  order_id: number;
  order_number: string;
  supplier_name: string;
  material_code: string;
  material_name: string;
  base_unit_code: string;
  base_quantity: string;
  received_quantity: string;
  pending_quantity: string;
  expected_date: string;
  is_late: boolean;
}

export interface Suggestion {
  material: number;
  material_code: string;
  material_name: string;
  unit_code: string;
  demand: string;
  min_stock: string;
  free_stock: string;
  open_orders: string;
  open_requests: string;
  suggested: string;
  need_date: string;
  sources: { order_number: string; planned_date: string; quantity: string }[];
}

export interface SupplierPerformance {
  supplier: number;
  supplier_code: string;
  supplier_name: string;
  due_lines: number;
  on_time_lines: number;
  on_time_rate: string | null;
  received_lots: number;
  rejected_lots: number;
  reject_rate: string | null;
}

export interface PurchasingSettings {
  approval_limit_try: string | null;
  over_receipt_tolerance_pct: string;
  updated_at: string;
  updated_by_name: string | null;
}

export interface PurchasableMaterial {
  id: number;
  code: string;
  name: string;
  base_unit: number;
  base_unit_code?: string;
}

export interface SupplierOption {
  id: number;
  code: string;
  name: string;
}

// --- talep ---

export function listPurchaseRequests(params: {
  search: string;
  status: PurchaseRequestStatus | null;
}): Promise<Paginated<PurchaseRequest>> {
  return api.get("/purchasing/requests/", {
    search: params.search || undefined,
    status: params.status ?? undefined,
    page_size: 50,
  });
}

/** Bir malzemenin açık talepleri (sipariş satırına bağlanır). */
export function listOpenRequests(material: number): Promise<Paginated<PurchaseRequest>> {
  return api.get("/purchasing/requests/", { status: "OPEN", material, page_size: 100 });
}

export function savePurchaseRequest(
  id: number | null,
  payload: PurchaseRequestPayload,
): Promise<PurchaseRequest> {
  return id === null
    ? api.post("/purchasing/requests/", payload)
    : api.patch(`/purchasing/requests/${id}/`, payload);
}

export function cancelPurchaseRequest(id: number, reason: string): Promise<PurchaseRequest> {
  return api.post(`/purchasing/requests/${id}/cancel/`, { reason });
}

// --- sipariş ---

export function listPurchaseOrders(params: {
  search: string;
  status: PurchaseOrderStatus | null;
}): Promise<Paginated<PurchaseOrder>> {
  return api.get("/purchasing/orders/", {
    search: params.search || undefined,
    status: params.status ?? undefined,
    page_size: 50,
  });
}

export function getPurchaseOrderDetail(id: number): Promise<PurchaseOrderDetail> {
  return api.get(`/purchasing/orders/${id}/`);
}

export function savePurchaseOrder(
  id: number | null,
  payload: PurchaseOrderPayload,
): Promise<PurchaseOrderDetail> {
  return id === null
    ? api.post("/purchasing/orders/", payload)
    : api.patch(`/purchasing/orders/${id}/`, payload);
}

function action(id: number, name: string, body: object = {}): Promise<PurchaseOrderDetail> {
  return api.post(`/purchasing/orders/${id}/${name}/`, body);
}

export const submitPurchaseOrder = (id: number) => action(id, "submit");
export const approveOrder = (id: number) => action(id, "approve");
export const returnOrderToDraft = (id: number, note: string) =>
  action(id, "return-to-draft", { note });
export const sendPurchaseOrder = (id: number, email: string) => action(id, "send", { email });
export const cancelPurchaseOrder = (id: number, reason: string) => action(id, "cancel", { reason });
export const closePurchaseOrder = (id: number, note: string) => action(id, "close", { note });

export function receivePurchaseOrder(
  id: number,
  payload: ReceivePayload,
): Promise<{ id: number; number: string }> {
  return api.post(`/purchasing/orders/${id}/receive/`, payload);
}

// --- okuma ---

export function listExpectedDeliveries(): Promise<ExpectedDelivery[]> {
  return api.get("/purchasing/expected-deliveries/");
}

export function listSuggestions(): Promise<Suggestion[]> {
  return api.get("/purchasing/suggestions/");
}

export function getSupplierPerformance(params: {
  dateFrom?: string;
  dateTo?: string;
}): Promise<SupplierPerformance[]> {
  return api.get("/purchasing/supplier-performance/", {
    date_from: params.dateFrom,
    date_to: params.dateTo,
  });
}

export function getPurchasingSettings(): Promise<PurchasingSettings> {
  return api.get("/purchasing/settings/");
}

export function savePurchasingSettings(payload: {
  approval_limit_try: string | null;
  over_receipt_tolerance_pct: string;
}): Promise<PurchasingSettings> {
  return api.patch("/purchasing/settings/", payload);
}

// --- seçenekler ---

/** Satın alınabilen malzemeler: hammadde ve ambalaj. */
export function searchPurchasableMaterials(
  search: string,
): Promise<Paginated<PurchasableMaterial>> {
  return api.get("/masterdata/materials/", {
    search,
    is_active: true,
    material_type__in: "RAW,PACKAGING",
    page_size: 30,
  });
}

export function searchSupplierOptions(search: string): Promise<Paginated<SupplierOption>> {
  return api.get("/masterdata/suppliers/", { search, is_active: true, page_size: 30 });
}
