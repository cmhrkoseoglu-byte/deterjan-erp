// Üretim: malzeme hazırlama (depo) ve şarj/tartım (üretim). Durum geçişleri ve tolerans,
// terazi, lot kuralları sunucuda (production.services).
import { api } from "./client";

export type OrderStatus =
  | "DRAFT"
  | "APPROVED"
  | "MATERIAL_PREP"
  | "MATERIAL_READY"
  | "IN_PRODUCTION"
  | "QC_PENDING"
  | "COMPLETED"
  | "CANCELLED";

export interface OrderRow {
  id: number;
  number: string;
  status: OrderStatus;
  status_display: string;
  product_code: string;
  product_name: string;
  base_unit: string;
  planned_quantity: string;
  unit_code: string;
  planned_base_quantity: string;
  planned_date: string;
  equipment: number | null;
  equipment_code: string | null;
  equipment_name: string | null;
  production_location_code: string | null;
  priority: number;
  priority_display: string;
}

export interface RequirementRow {
  id: number;
  sequence: number;
  material: number;
  material_code: string;
  material_name: string;
  unit: string;
  required_quantity: string;
  tolerance_pct: string;
  is_water: boolean;
  is_hazardous: boolean;
  is_picked: boolean;
  lot: number | null;
  lot_no: string | null;
  instruction: string;
  picked_quantity: string;
  consumed_quantity: string;
  to_pick: string;
  is_ready: boolean;
}

export interface MaterialPick {
  id: number;
  requirement: number;
  material_code: string;
  unit: string;
  lot: number;
  lot_no: string;
  quantity: string;
  from_location_code: string;
  to_location_code: string;
  picked_by_name: string | null;
  picked_at: string;
  returned_at: string | null;
}

export type BatchStatus = "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

export interface BatchRow {
  id: number;
  batch_no: string;
  sequence: number;
  order: number;
  order_number: string;
  product_code: string;
  product_name: string;
  unit: string;
  equipment: number | null;
  equipment_code: string | null;
  status: BatchStatus;
  status_display: string;
  planned_quantity: string;
  actual_output_quantity: string | null;
  yield_pct: string | null;
  output_lot_no: string | null;
  output_lot_status_display: string | null;
  started_at: string;
}

export interface OrderDetail extends OrderRow {
  requirements: RequirementRow[];
  picks: MaterialPick[];
  batches: BatchRow[];
  allowed_transitions: string[];
  remaining_quantity: string;
  suggested_batch_quantity: string;
}

export interface PickSuggestion {
  id: number;
  lot: number;
  lot_no: string;
  expiry_date: string | null;
  location: number;
  location_code: string;
  quantity: string;
  available_quantity?: string;
  unit: string;
}

export interface ConsumableLot {
  lot: number;
  lot_no: string;
  expiry_date: string | null;
  location: number;
  location_code: string;
  quantity: string;
}

export interface BatchLine {
  requirement: number;
  sequence: number;
  material: number;
  material_code: string;
  material_name: string;
  unit: string;
  tolerance_pct: string;
  is_water: boolean;
  lot: number | null;
  lot_no: string | null;
  instruction: string;
  planned_quantity: string;
  consumed_quantity: string;
  deviation_pct: string;
  state: "pending" | "under" | "ok" | "over";
  available: ConsumableLot[];
}

export interface Consumption {
  id: number;
  requirement: number;
  material_code: string;
  unit: string;
  lot_no: string;
  location_code: string;
  actual_quantity: string;
  deviation_pct: string | null;
  deviation_note: string;
  weighed_by_name: string | null;
  weighed_at: string;
  scale_code: string | null;
}

export interface BatchDetail extends BatchRow {
  lines: BatchLine[];
  consumptions: Consumption[];
  allowed_transitions: string[];
  finish_note: string;
  cancel_reason: string;
}

export interface ScaleStatus {
  equipment: number;
  equipment_code: string;
  equipment_name: string;
  status: "OK" | "DUE_SOON" | "OVERDUE" | "NONE" | string;
  label: string;
  next_due_date: string | null;
  days_left: number | null;
  is_down: boolean;
}

interface Page<T> {
  count: number;
  results: T[];
}

export const PREP_STATUSES: OrderStatus[] = ["APPROVED", "MATERIAL_PREP"];
export const BATCH_STATUSES: OrderStatus[] = ["MATERIAL_READY", "IN_PRODUCTION"];

export function listOrders(status: OrderStatus[]): Promise<Page<OrderRow>> {
  return api.get("/production/orders/", { status, page_size: 50, ordering: "planned_date" });
}

export function getOrder(id: number): Promise<OrderDetail> {
  return api.get(`/production/orders/${id}/`);
}

export function pickSuggestions(orderId: number, requirement: number): Promise<PickSuggestion[]> {
  return api.get(`/production/orders/${orderId}/pick-suggestions/`, { requirement });
}

/** Lot okutarak hazırlama: `lot_no` okutulan ham metin (GS1 dahil), ya da önerilen lotun kimliği. */
export function pickLot(
  orderId: number,
  body: { requirement: number; lot?: number; lot_no?: string; quantity: string; note?: string },
): Promise<MaterialPick> {
  return api.post(`/production/orders/${orderId}/picks/`, body);
}

export function markReady(orderId: number): Promise<OrderDetail> {
  return api.post(`/production/orders/${orderId}/mark-ready/`);
}

export function startBatch(body: {
  order: number;
  planned_quantity?: string;
}): Promise<BatchDetail> {
  return api.post("/production/batches/", body);
}

export function getBatch(id: number): Promise<BatchDetail> {
  return api.get(`/production/batches/${id}/`);
}

export function consume(
  batchId: number,
  body: {
    requirement: number;
    lot?: number;
    lot_no?: string;
    quantity: string;
    note: string;
    scale: number | null;
  },
): Promise<BatchDetail> {
  return api.post(`/production/batches/${batchId}/consume/`, body);
}

export function finishBatch(
  batchId: number,
  body: { output_quantity: string; note: string },
): Promise<BatchDetail> {
  return api.post(`/production/batches/${batchId}/finish/`, body);
}

export function cancelBatch(batchId: number, reason: string): Promise<BatchDetail> {
  return api.post(`/production/batches/${batchId}/cancel/`, { reason });
}

export function scaleStatuses(): Promise<ScaleStatus[]> {
  return api.get("/maintenance/calibration/");
}

/** Süresi geçmiş ya da duruştaki teraziyle tartım reddedilir (web'deki kural). */
export function scaleBlocked(row: ScaleStatus): boolean {
  return row.status === "OVERDUE" || row.is_down;
}
