// Üretim: malzeme hazırlama (depo) ve şarj/tartım (üretim). Durum geçişleri ve tolerans,
// terazi, lot kuralları sunucuda (production.services).
import { api } from "./client";
import type { Paginated } from "./types";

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

export interface ReworkAddition {
  id?: number;
  material: number;
  material_code?: string;
  material_name?: string;
  quantity: string;
  unit: number;
  unit_code?: string;
  tolerance_pct: string;
  is_water: boolean;
  instruction: string;
}

export interface OrderDetail extends OrderRow {
  requirements: RequirementRow[];
  picks: MaterialPick[];
  batches: BatchRow[];
  allowed_transitions: string[];
  remaining_quantity: string;
  suggested_batch_quantity: string;
  // Emir yönetimi (web'deki emir sayfası) alanları.
  product?: number;
  recipe_version?: number | null;
  recipe_id?: number | null;
  recipe_code?: string | null;
  version_no?: number | null;
  rework_lot?: number | null;
  rework_lot_no?: string | null;
  additions?: ReworkAddition[];
  unit?: number;
  production_location?: number | null;
  notes?: string;
  approved_by_name?: string | null;
  approved_at?: string | null;
  completed_at?: string | null;
  cancel_reason?: string;
}

export type Priority = 1 | 2 | 3 | 4;

export interface OrderPayload {
  recipe_version: number | null;
  rework_lot?: number | null;
  additions?: ReworkAddition[];
  planned_quantity: string;
  unit: number | null;
  planned_date: string;
  equipment: number | null;
  production_location?: number | null;
  priority: Priority;
  notes: string;
}

export interface RecipeOption {
  id: number;
  code: string;
  name: string;
  product: number;
  product_code: string;
  product_name: string;
  approved_version: { id: number; version_no: number } | null;
}

export interface TankOption {
  id: number;
  code: string;
  name: string;
  capacity: string | null;
  capacity_unit_code: string | null;
}

export interface TankCheck {
  required: boolean;
  previous_product_code: string | null;
  is_down: boolean;
  downtime_reason: string | null;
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

/** Tüm emirler (web'deki Üretim emirleri sekmesi): durum ve arama süzgeçli, yeniden eskiye. */
export function searchOrders(params: {
  status: OrderStatus | null;
  search: string;
}): Promise<Paginated<OrderRow>> {
  return api.get("/production/orders/", {
    status: params.status ?? undefined,
    search: params.search || undefined,
    page_size: 50,
  });
}

export function saveOrder(id: number | null, payload: OrderPayload): Promise<OrderDetail> {
  return id === null
    ? api.post("/production/orders/", payload)
    : api.patch(`/production/orders/${id}/`, payload);
}

export function approveOrder(id: number): Promise<OrderDetail> {
  return api.post(`/production/orders/${id}/approve/`, {});
}

export function cancelOrder(id: number, reason: string): Promise<OrderDetail> {
  return api.post(`/production/orders/${id}/cancel/`, { reason });
}

/** Onaylı sürümü olan etkin reçeteler (emir formu seçicisi). */
export function searchRecipes(search: string, product?: number): Promise<Paginated<RecipeOption>> {
  return api.get("/recipes/recipes/", { search, is_active: true, product, page_size: 30 });
}

export function searchTanks(search: string): Promise<Paginated<TankOption>> {
  return api.get("/masterdata/equipment/", {
    search,
    is_active: true,
    equipment_type: "MIXING_TANK",
    page_size: 50,
  });
}

/** Tankta bu ürüne geçmeden temizlik gerekiyor mu (Karar D-14), tank duruşta mı. */
export function tankCheck(equipment: number, product: number): Promise<TankCheck> {
  return api.get("/maintenance/cleaning-check/", { equipment, product });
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
  equipment?: number | null;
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
