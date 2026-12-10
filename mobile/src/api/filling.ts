// Dolum: ambalaj hazırlama ve dolum hattı (parti, bulk tüketimi, ambalaj okutma, fire, bitiş).
// Kurallar sunucuda (filling.services).
import { api } from "./client";
import type { MaterialPick, PickSuggestion } from "./production";

export type FillingStatus =
  | "DRAFT"
  | "APPROVED"
  | "MATERIAL_PREP"
  | "MATERIAL_READY"
  | "IN_PROGRESS"
  | "QC_PENDING"
  | "COMPLETED"
  | "CANCELLED";

export const FILL_PREP_STATUSES: FillingStatus[] = ["APPROVED", "MATERIAL_PREP", "MATERIAL_READY"];
export const FILL_RUN_STATUSES: FillingStatus[] = ["MATERIAL_READY", "IN_PROGRESS"];

export interface FillingOrderRow {
  id: number;
  number: string;
  status: FillingStatus;
  status_display: string;
  finished_product_code: string;
  finished_product_name: string;
  unit: string;
  bulk_product_code: string;
  fill_quantity: string;
  fill_unit_code: string;
  planned_units: number;
  filling_line_code: string | null;
  filling_line_name: string | null;
  line_location_code: string | null;
  output_location_code: string;
  planned_date: string;
}

export interface FillingRequirement {
  id: number;
  sequence: number;
  material: number;
  material_code: string;
  material_name: string;
  unit: string;
  quantity_per_unit: string;
  scrap_allowance_pct: string;
  required_quantity: string;
  net_quantity: string;
  picked_quantity: string;
  to_pick: string;
  is_ready: boolean;
}

export type RunStatus = "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

export interface FillingRunRow {
  id: number;
  sequence: number;
  order: number;
  order_number: string;
  order_status: FillingStatus;
  finished_product_code: string;
  finished_product_name: string;
  status: RunStatus;
  status_display: string;
  output_lot: number | null;
  output_lot_no: string | null;
  output_lot_status_display: string | null;
  operator_name: string | null;
  started_at: string;
  finished_at: string | null;
  good_units: number | null;
  theoretical_bulk: string | null;
  actual_bulk: string | null;
  bulk_variance_pct: string | null;
  finish_note: string;
  cancel_reason: string;
}

export interface FillingOrderDetail extends FillingOrderRow {
  units_per_case: number | null;
  requirements: FillingRequirement[];
  picks: MaterialPick[];
  runs: FillingRunRow[];
  allowed_transitions: string[];
}

export interface StockRow {
  material: number;
  material_code: string;
  unit: string;
  lot: number;
  lot_no: string;
  expiry_date: string | null;
  location: number;
  location_code: string;
  quantity: string;
}

export interface PackagingLine {
  id: number;
  sequence: number;
  material: number;
  material_code: string;
  material_name: string;
  unit: string;
  quantity_per_unit: string;
}

export type ScrapKind = "BULK" | "PACKAGING" | "FINISHED";

export const SCRAP_REASONS = [
  "OVERFILL",
  "UNDERFILL",
  "LEAK",
  "LABEL_ERROR",
  "CAP_ERROR",
  "DAMAGED_PACKAGING",
  "SETUP_LOSS",
  "OTHER",
] as const;
export type ScrapReason = (typeof SCRAP_REASONS)[number];

export interface RunConsumption {
  id: number;
  kind: "BULK" | "PACKAGING";
  kind_display: string;
  material: number;
  material_code: string;
  unit: string;
  lot: number;
  lot_no: string;
  location_code: string;
  quantity: string;
  consumed_at: string;
}

export interface RunScrap {
  id: number;
  kind: ScrapKind;
  kind_display: string;
  material_code: string;
  unit: string;
  lot_no: string | null;
  quantity: string;
  reason_code: ScrapReason;
  reason_display: string;
  note: string;
  recorded_at: string;
}

export interface ScannedLot {
  id: number;
  material: number;
  material_code: string;
  material_name: string;
  lot: number;
  lot_no: string;
  scanned_at: string;
}

export interface FillingRunDetail extends FillingRunRow {
  bulk_product: number;
  bulk_product_code: string;
  bulk_unit: string;
  fill_quantity: string;
  fill_unit_code: string;
  planned_units: number;
  line_location_code: string | null;
  consumptions: RunConsumption[];
  scraps: RunScrap[];
  scanned_lots: ScannedLot[];
  packaging: PackagingLine[];
  bulk_lots: StockRow[];
  line_stock: StockRow[];
  allowed_transitions: string[];
}

export type LotRef = { lot: number } | { lot_no: string };

interface Page<T> {
  count: number;
  results: T[];
}

export function listFillingOrders(status: FillingStatus[]): Promise<Page<FillingOrderRow>> {
  return api.get("/filling/orders/", { status, page_size: 50, ordering: "planned_date" });
}

export function getFillingOrder(id: number): Promise<FillingOrderDetail> {
  return api.get(`/filling/orders/${id}/`);
}

export function packagingSuggestions(
  orderId: number,
  requirement: number,
): Promise<PickSuggestion[]> {
  return api.get(`/filling/orders/${orderId}/pick-suggestions/`, { requirement });
}

export function pickPackaging(
  orderId: number,
  body: { requirement: number; lot?: number; lot_no?: string; quantity: string },
): Promise<MaterialPick> {
  return api.post(`/filling/orders/${orderId}/picks/`, body);
}

export function markPackagingReady(orderId: number): Promise<FillingOrderDetail> {
  return api.post(`/filling/orders/${orderId}/mark-ready/`);
}

export function finishFilling(orderId: number, note: string): Promise<FillingOrderDetail> {
  return api.post(`/filling/orders/${orderId}/finish/`, { note });
}

export function startRun(order: number): Promise<FillingRunDetail> {
  return api.post("/filling/runs/", { order });
}

export function getRun(id: number): Promise<FillingRunDetail> {
  return api.get(`/filling/runs/${id}/`);
}

export function consumeBulk(
  runId: number,
  body: LotRef & { quantity: string },
): Promise<FillingRunDetail> {
  return api.post(`/filling/runs/${runId}/consume-bulk/`, body);
}

export function scanPackaging(runId: number, body: LotRef): Promise<FillingRunDetail> {
  return api.post(`/filling/runs/${runId}/scan/`, body);
}

export function recordScrap(
  runId: number,
  body: {
    kind: ScrapKind;
    reason_code: ScrapReason;
    quantity: string;
    lot?: number;
    lot_no?: string;
    note: string;
  },
): Promise<FillingRunDetail> {
  return api.post(`/filling/runs/${runId}/scrap/`, body);
}

export function finishRun(
  runId: number,
  body: { good_units: number; note: string },
): Promise<FillingRunDetail> {
  return api.post(`/filling/runs/${runId}/finish/`, body);
}

export function cancelRun(runId: number, reason: string): Promise<FillingRunDetail> {
  return api.post(`/filling/runs/${runId}/cancel/`, { reason });
}
