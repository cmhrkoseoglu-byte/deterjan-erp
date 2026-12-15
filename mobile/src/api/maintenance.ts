// Bakım: /api/v1/maintenance/* (iş emri, arıza, temizlik, duruş, plan, kalibrasyon, temizliksiz
// geçiş, ayarlar). Tipler web'deki api/maintenance.ts ile aynı.
import { api } from "./client";
import type { Paginated } from "./types";

export type MaintenanceKind = "PERIODIC" | "CLEANING" | "CALIBRATION" | "REPAIR";
export type PlanKind = Exclude<MaintenanceKind, "REPAIR">;
export type WorkOrderStatus = "OPEN" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
export type CalibrationResult = "PASSED" | "FAILED";
export type DowntimeReason =
  | "BREAKDOWN"
  | "PLANNED_MAINTENANCE"
  | "CLEANING"
  | "CALIBRATION"
  | "NO_MATERIAL"
  | "NO_OPERATOR"
  | "OTHER";
export type CalibrationState = "OK" | "DUE_SOON" | "OVERDUE" | "NO_PLAN";

export const WORK_KINDS: MaintenanceKind[] = ["PERIODIC", "CLEANING", "CALIBRATION", "REPAIR"];
export const PLAN_KINDS: PlanKind[] = ["PERIODIC", "CLEANING", "CALIBRATION"];
export const DOWNTIME_REASONS: DowntimeReason[] = [
  "BREAKDOWN",
  "PLANNED_MAINTENANCE",
  "CLEANING",
  "CALIBRATION",
  "NO_MATERIAL",
  "NO_OPERATOR",
  "OTHER",
];
export const OPEN_WORK_STATUSES: WorkOrderStatus[] = ["OPEN", "IN_PROGRESS"];
/** Bakım iş emirlerini yürüten birimler (web'deki seçenekler). */
export const MAINTENANCE_ROLES = ["uretim", "dolum", "laboratuvar", "planlama", "yonetim"];

export interface MaintenancePlan {
  id: number;
  equipment: number;
  equipment_code: string;
  equipment_name: string;
  kind: PlanKind;
  kind_display: string;
  title: string;
  interval_days: number | null;
  interval_runs: number | null;
  checklist: string[];
  responsible_role: string;
  responsible_role_display: string;
  next_due_date: string | null;
  last_done_at: string | null;
  note: string;
  is_active: boolean;
  runs_done: number | null;
  is_due: boolean;
  is_overdue: boolean;
}

export interface PlanPayload {
  equipment: number;
  kind: PlanKind;
  title: string;
  interval_days: number | null;
  interval_runs: number | null;
  checklist: string[];
  responsible_role: string;
  next_due_date: string | null;
  note: string;
}

export interface ChecklistRow {
  item: string;
  done: boolean;
  note: string;
}

export interface WorkOrderPart {
  id: number;
  material: number | null;
  material_code: string | null;
  lot_no: string | null;
  location_code: string | null;
  description: string;
  quantity: string;
  unit_text: string;
  movement: number | null;
}

export interface WorkOrder {
  id: number;
  number: string;
  status: WorkOrderStatus;
  status_display: string;
  equipment: number;
  equipment_code: string;
  equipment_name: string;
  plan: number | null;
  plan_title: string | null;
  source_display: string;
  kind: MaintenanceKind;
  kind_display: string;
  title: string;
  description: string;
  responsible_role: string;
  responsible_role_display: string;
  due_date: string | null;
  checklist_rows: ChecklistRow[];
  previous_product_code: string | null;
  started_at: string | null;
  started_by_name: string | null;
  completed_at: string | null;
  completed_by_name: string | null;
  work_done: string;
  duration_minutes: number | null;
  calibration_result: CalibrationResult | "";
  calibration_result_display: string;
  certificate_no: string;
  cancel_reason: string;
  created_at: string;
  created_by_name: string | null;
  parts: WorkOrderPart[];
  downtime_minutes: number | null;
}

export interface WorkOrderPayload {
  equipment: number;
  kind: MaintenanceKind;
  title: string;
  description: string;
  responsible_role: string;
  due_date: string | null;
  checklist: string[];
}

export interface CompletePayload {
  work_done: string;
  duration_minutes: number | null;
  checklist: { done: boolean; note: string }[];
  calibration_result: CalibrationResult | "";
  certificate_no: string;
}

export interface PartPayload {
  material: number | null;
  lot: number | null;
  location: number | null;
  description: string;
  quantity: string;
  unit_text: string;
}

export interface Downtime {
  id: number;
  equipment: number;
  equipment_code: string;
  equipment_name: string;
  reason: DowntimeReason;
  reason_display: string;
  started_at: string;
  ended_at: string | null;
  note: string;
  end_note: string;
  work_order: number | null;
  work_order_number: string | null;
  created_by_name: string | null;
  ended_by_name: string | null;
  minutes: number | null;
}

export interface DowntimeSummaryRow {
  equipment_id: number;
  equipment_code: string;
  equipment_name: string;
  reason: DowntimeReason;
  reason_display: string;
  count: number;
  minutes: number;
}

export interface CalibrationStatus {
  equipment: number;
  equipment_code: string;
  equipment_name: string;
  status: CalibrationState;
  label: string;
  next_due_date: string | null;
  days_left: number | null;
  is_down: boolean;
}

export interface ChangeoverRule {
  id: number;
  from_product: number;
  from_product_code: string;
  from_product_name: string;
  to_product: number;
  to_product_code: string;
  to_product_name: string;
  note: string;
  is_active: boolean;
}

export interface MaintenanceSettings {
  calibration_warning_days: number;
  plan_lead_days: number;
}

export interface EquipmentOption {
  id: number;
  code: string;
  name: string;
}

export interface PartBalance {
  id: number;
  material: number;
  lot: number;
  lot_no: string;
  location: number;
  location_code: string;
  quantity: string;
  unit: string;
}

const PAGE = 50;

// --- iş emri ---

export function listWorkOrders(params: {
  search: string;
  statuses: WorkOrderStatus[];
}): Promise<Paginated<WorkOrder>> {
  return api.get("/maintenance/work-orders/", {
    search: params.search || undefined,
    status: params.statuses.length ? params.statuses : undefined,
    page_size: PAGE,
  });
}

export function getWorkOrder(id: number): Promise<WorkOrder> {
  return api.get(`/maintenance/work-orders/${id}/`);
}

export function createWorkOrder(payload: WorkOrderPayload): Promise<WorkOrder> {
  return api.post("/maintenance/work-orders/", payload);
}

function orderAction(id: number, name: string, body: object = {}): Promise<WorkOrder> {
  return api.post(`/maintenance/work-orders/${id}/${name}/`, body);
}

export const startWorkOrder = (id: number) => orderAction(id, "start");
export const completeWorkOrder = (id: number, payload: CompletePayload) =>
  orderAction(id, "complete", payload);
export const cancelWorkOrder = (id: number, reason: string) =>
  orderAction(id, "cancel", { reason });
export const addWorkOrderPart = (id: number, payload: PartPayload) =>
  orderAction(id, "parts", payload);

export function reportBreakdown(payload: {
  equipment: number;
  description: string;
  stop_equipment: boolean;
}): Promise<WorkOrder> {
  return api.post("/maintenance/breakdowns/", payload);
}

export function recordCleaning(payload: {
  equipment: number;
  work_done: string;
  checklist: string[];
  duration_minutes: number | null;
}): Promise<WorkOrder> {
  return api.post("/maintenance/cleanings/", payload);
}

// --- duruş ---

export function listDowntimes(params: {
  isOpen?: boolean;
  dateFrom?: string;
  dateTo?: string;
}): Promise<Paginated<Downtime>> {
  return api.get("/maintenance/downtimes/", {
    is_open: params.isOpen,
    date_from: params.dateFrom,
    date_to: params.dateTo,
    page_size: PAGE,
  });
}

export function startDowntime(payload: {
  equipment: number;
  reason: DowntimeReason;
  started_at?: string;
  note: string;
}): Promise<Downtime> {
  return api.post("/maintenance/downtimes/", payload);
}

export function endDowntime(id: number, note: string): Promise<Downtime> {
  return api.post(`/maintenance/downtimes/${id}/end/`, { note });
}

export function getDowntimeSummary(params: {
  dateFrom: string;
  dateTo: string;
}): Promise<DowntimeSummaryRow[]> {
  return api.get("/maintenance/downtime-summary/", {
    date_from: params.dateFrom,
    date_to: params.dateTo,
  });
}

// --- plan ---

export function listPlans(params: {
  search: string;
  showInactive: boolean;
}): Promise<Paginated<MaintenancePlan>> {
  return api.get("/maintenance/plans/", {
    search: params.search || undefined,
    is_active: params.showInactive ? undefined : true,
    page_size: PAGE,
  });
}

export function savePlan(id: number | null, payload: PlanPayload): Promise<MaintenancePlan> {
  return id === null
    ? api.post("/maintenance/plans/", payload)
    : api.patch(`/maintenance/plans/${id}/`, payload);
}

export function setPlanActive(id: number, active: boolean): Promise<MaintenancePlan> {
  return api.post(`/maintenance/plans/${id}/${active ? "activate" : "deactivate"}/`);
}

// --- kalibrasyon, geçiş, ayar ---

export function getCalibrationStatus(): Promise<CalibrationStatus[]> {
  return api.get("/maintenance/calibration/");
}

export function listChangeoverRules(): Promise<Paginated<ChangeoverRule>> {
  return api.get("/maintenance/changeover-rules/", { page_size: 500 });
}

export function createChangeoverRule(payload: {
  from_product: number;
  to_product: number;
  note: string;
}): Promise<ChangeoverRule> {
  return api.post("/maintenance/changeover-rules/", payload);
}

export function setChangeoverRuleActive(id: number, active: boolean): Promise<ChangeoverRule> {
  return api.post(`/maintenance/changeover-rules/${id}/${active ? "activate" : "deactivate"}/`);
}

export function getMaintenanceSettings(): Promise<MaintenanceSettings> {
  return api.get("/maintenance/settings/");
}

export function saveMaintenanceSettings(
  payload: MaintenanceSettings,
): Promise<MaintenanceSettings> {
  return api.patch("/maintenance/settings/", payload);
}

// --- seçenekler ---

export function searchEquipment(search: string): Promise<Paginated<EquipmentOption>> {
  return api.get("/masterdata/equipment/", { search, is_active: true, page_size: 50 });
}

export function searchBulkProducts(search: string): Promise<Paginated<EquipmentOption>> {
  return api.get("/masterdata/materials/", {
    search,
    is_active: true,
    material_type: "BULK",
    page_size: 50,
  });
}

/** Parça için stok kalemleri (aktif malzemeler). */
export function searchStockMaterials(
  search: string,
): Promise<Paginated<EquipmentOption & { base_unit_code: string }>> {
  return api.get("/masterdata/materials/", { search, is_active: true, page_size: 50 });
}

/** Malzemenin serbest (RELEASED) lot/lokasyon bakiyeleri. */
export function listPartBalances(material: number): Promise<Paginated<PartBalance>> {
  return api.get("/inventory/balances/", {
    material,
    lot_status: "RELEASED",
    page_size: 200,
  });
}
