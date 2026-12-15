// Panolar: /api/v1/reporting/dashboards/ (rolüne açık panolar) ve /dashboards/{kod}/ (pano verisi).
// Tipler web'deki frontend/src/api/reporting.ts ile aynıdır.
import { api, type FileResponse } from "./client";
import type { Paginated } from "./types";

export type DashboardCode = "management" | "warehouse" | "lab" | "production" | "shipping";

export interface DashboardInfo {
  code: DashboardCode;
  title: string;
}

export interface StatusCount {
  status: string;
  label: string;
  count: number;
}

export interface ProductionPeriod {
  bulk: { unit: string; quantity: string; batches: number }[];
  units: number;
  runs: number | null;
}

export interface ProductionOutput {
  today: ProductionPeriod;
  week: ProductionPeriod;
}

export interface QcPending {
  sample_count: number;
  lot_count: number;
  avg_wait_hours: string | null;
  max_wait_hours: string | null;
}

/** Son 14 günün bir günü: biten şarjların çıktısı (birim bazında) ve dolumun sağlam adedi. */
export interface DailyOutput {
  date: string;
  bulk: { unit: string; quantity: string }[];
  units: number;
}

export interface ManagementDashboard {
  date: string;
  /** Yönetim onayı bekleyenler; sipariş toplamı (TL) yalnızca yönetim ve admin'e döner. */
  approvals: {
    conditional_acceptance: { count: number; oldest_wait_hours: string | null };
    purchase_orders: { count: number; total_try: string | null };
  };
  production: ProductionOutput;
  daily: DailyOutput[];
  shipping: { dispatched_today: number; late_orders: number };
  open_orders: { production: StatusCount[]; filling: StatusCount[]; sales: StatusCount[] };
  qc_pending: QcPending;
  scrap: { days: number; good_units: string; scrap_units: string; rate: string | null };
  critical_stock: {
    count: number;
    items: {
      material_id: number;
      material: string;
      stock: string;
      min_stock: string;
      unit: string;
    }[];
  };
  expiring_lots: {
    days: number;
    count: number;
    expired_count: number;
    items: {
      lot_id: number;
      lot_no: string;
      material: string;
      expiry_date: string;
      days_left: number | null;
      quantity: string;
      unit: string;
      status: string;
    }[];
  };
  tasks: {
    overdue_total: number;
    by_role: {
      role: string;
      label: string;
      open: number;
      overdue: number;
      max_delay_hours: string | null;
    }[];
  };
  maintenance: {
    days: number;
    open_work_orders: number;
    due_plans: number;
    overdue_plans: number;
    open_downtimes: number;
    downtime_minutes: number;
  };
  hse: { days: number; incidents: number; injuries: number; open_incidents: number };
  stock_value: {
    total: string;
    by_type: { material_type: string; value: string }[];
    has_uncosted: boolean;
  } | null;
}

export interface QueueOrder {
  id: number;
  number: string;
  product?: string;
  customer?: string;
  planned_date: string;
  status: string;
  status_display: string;
  priority?: number;
  late: boolean;
}

export interface WarehouseDashboard {
  date: string;
  production_prep: QueueOrder[];
  filling_prep: QueueOrder[];
  shipment_picking: QueueOrder[];
  draft_receipts: number;
  tasks: { open: number; overdue: number };
  expiring_lot_count: number;
  critical_stock_count: number;
}

export interface LabDashboard {
  date: string;
  summary: QcPending;
  by_stage: { stage: string; label: string; count: number }[];
  by_status: StatusCount[];
  queue: {
    id: number;
    number: string;
    stage: string;
    status: string;
    status_display: string;
    lot_no: string;
    material: string;
    created_at: string;
    wait_hours: string;
  }[];
  queue_truncated: boolean;
  decided_today: number;
  last_30_days: { decided: number; rejected: number; rejection_rate: string | null };
}

export interface TankStatus {
  id: number;
  code: string;
  name: string;
  type: string;
  capacity: string | null;
  capacity_unit: string;
  fill_pct: string | null;
  state: "IN_BATCH" | "FILLED" | "EMPTY";
  state_display: string;
  batch: {
    id: number;
    batch_no: string;
    order_id: number;
    order_number: string;
    product: string;
    started_at: string;
    running_hours: string;
  } | null;
  contents: {
    lot_no: string;
    material: string;
    quantity: string;
    unit: string;
    lot_status: string;
  }[];
  downtime: { reason: string; reason_display: string; started_at: string } | null;
}

export interface ProductionDashboard {
  date: string;
  tanks: TankStatus[];
  order_counts: StatusCount[];
  orders: {
    id: number;
    number: string;
    product: string;
    equipment: string;
    planned_date: string;
    status: string;
    status_display: string;
    priority: number;
  }[];
  output: ProductionOutput;
}

export interface ShippingDashboard {
  date: string;
  status_counts: StatusCount[];
  dispatched_today: number;
  today: {
    id: number;
    number: string;
    customer: string;
    order_number: string;
    status: string;
    status_display: string;
    vehicle_plate: string;
  }[];
  waiting_orders: number;
  shortage_orders: number;
  late_orders: {
    id: number;
    number: string;
    customer: string;
    requested_delivery_date: string;
    days_late: number | null;
    status_display: string;
  }[];
}

export interface DashboardData {
  management: ManagementDashboard;
  warehouse: WarehouseDashboard;
  lab: LabDashboard;
  production: ProductionDashboard;
  shipping: ShippingDashboard;
}

export function listDashboards(): Promise<DashboardInfo[]> {
  return api.get<DashboardInfo[]>("/reporting/dashboards/");
}

export function getDashboard<C extends DashboardCode>(code: C): Promise<DashboardData[C]> {
  return api.get<DashboardData[C]>(`/reporting/dashboards/${code}/`);
}

// --- raporlar (web'deki Raporlar ve İndirmeler sekmeleri) -------------------------------------

export type ColumnKind =
  "text" | "number" | "money" | "percent" | "duration" | "date" | "datetime" | "boolean";
export type ReportParams = Record<string, string | undefined>;
export type FileFormat = "xlsx" | "pdf";
export type JobStatus = "QUEUED" | "RUNNING" | "DONE" | "FAILED" | "EXPIRED";
export type ReportValue = string | number | boolean | null;

export interface ReportInfo {
  code: string;
  title: string;
  description: string;
  filters: string[];
  default_days: number | null;
}

export interface ReportColumn {
  key: string;
  label: string;
  kind: ColumnKind;
}

export interface ReportPage {
  code: string;
  columns: ReportColumn[];
  summary: { key: string; label: string; kind: ColumnKind; value: ReportValue }[];
  count: number;
  sync_limit: number;
  results: Record<string, ReportValue>[];
}

export interface ReportJob {
  id: number;
  title: string;
  file_format: FileFormat;
  file_format_display: string;
  status: JobStatus;
  status_display: string;
  file_name: string;
  row_count: number | null;
  error: string;
  created_at: string;
  expires_at: string | null;
  can_download: boolean;
  download_required?: unknown[];
}

/** Boş değerler ve ekranın kendi etiketleri (`<ad>__label`) sunucuya gitmez. */
const cleanParams = (params: ReportParams): ReportParams =>
  Object.fromEntries(
    Object.entries(params).filter(
      ([key, value]) => value !== undefined && value !== "" && !key.endsWith("__label"),
    ),
  );

export function listReports(): Promise<ReportInfo[]> {
  return api.get("/reporting/reports/");
}

export function getReport(code: string, params: ReportParams, page: number): Promise<ReportPage> {
  return api.get(`/reporting/reports/${code}/`, { ...cleanParams(params), page, page_size: 50 });
}

/** Excel / PDF: küçük rapor dosya olarak döner; büyüğü arka planda hazırlanır (202, iş kaydı). */
export function exportReport(
  code: string,
  fileFormat: FileFormat,
  params: ReportParams,
): Promise<FileResponse> {
  return api.postFile(`/reporting/reports/${code}/export/`, `${code}.${fileFormat}`, {
    file_format: fileFormat,
    ...cleanParams(params),
  });
}

export function listJobs(page: number): Promise<Paginated<ReportJob>> {
  return api.get("/reporting/jobs/", { page });
}

export function downloadJob(job: ReportJob): Promise<FileResponse> {
  return api.file(
    `/reporting/jobs/${job.id}/download/`,
    job.file_name || `rapor.${job.file_format}`,
  );
}
