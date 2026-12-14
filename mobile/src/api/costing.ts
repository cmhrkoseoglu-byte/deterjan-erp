// /api/v1/costing/* (lot maliyeti, gider oranları, standart maliyet, raporlar). Tipler web'deki
// frontend/src/api/costing.ts ile aynıdır; tutarlar TL, metin olarak gelir.
import { api, type FileResponse } from "./client";
import type { Paginated } from "./types";

export type CostMethod = "PURCHASE" | "PRODUCTION" | "FILLING" | "ESTIMATE";
export type CostStage = "PRODUCTION" | "FILLING";
export type RateKind = "ENERGY" | "LABOR" | "DEPRECIATION";
export type MaterialType = "RAW" | "PACKAGING" | "BULK" | "FINISHED";

export interface LotCost {
  id: number;
  lot: number;
  lot_no: string;
  material: number;
  material_code: string;
  material_name: string;
  material_type: MaterialType;
  unit: string;
  version: number;
  is_current: boolean;
  method: CostMethod;
  quantity: string;
  total_cost: string;
  unit_cost: string | null;
  finished_scrap_cost: string;
  is_estimated: boolean;
  has_missing: boolean;
  cost_date: string;
  calculated_at: string;
  calculated_by_name: string | null;
  note: string;
}

export interface LotCostLine {
  line_no: number;
  category: string;
  description: string;
  source_lot: number | null;
  source_lot_no: string | null;
  quantity: string | null;
  unit: string | null;
  unit_cost: string | null;
  amount: string;
  is_estimated: boolean;
  is_missing: boolean;
}

export interface LotCostDetail extends LotCost {
  lines: LotCostLine[];
}

export interface LotCostHistory {
  lot: number;
  lot_no: string;
  material_code: string;
  material_name: string;
  is_costable: boolean;
  versions: LotCostDetail[];
}

export interface CostRate {
  id: number;
  stage: CostStage;
  kind: RateKind;
  rate_per_kg: string;
  valid_from: string;
  note: string;
}

export interface StandardCost {
  id: number;
  material: number;
  material_code: string;
  material_name: string;
  unit: string;
  unit_cost: string;
  note: string;
  is_active: boolean;
}

export interface CostTrendRow {
  material_id: number;
  material_code: string;
  material_name: string;
  unit: string;
  month: string;
  lot_count: number;
  quantity: string;
  total_cost: string;
  unit_cost: string | null;
  has_estimated: boolean;
}

export interface BatchVarianceRow {
  lot_cost_id: number;
  lot_id: number;
  lot_no: string;
  product_code: string;
  unit: string;
  cost_date: string;
  actual_quantity: string;
  theoretical_material_cost: string;
  actual_material_cost: string;
  overhead_cost: string;
  theoretical_unit_cost: string | null;
  actual_material_unit_cost: string | null;
  variance_pct: string | null;
  is_estimated: boolean;
}

export interface ScrapCostRow {
  lot_cost_id: number;
  lot_id: number;
  lot_no: string;
  product_code: string;
  cost_date: string;
  good_units: string;
  material_scrap_cost: string;
  finished_scrap_cost: string;
  total_scrap_cost: string;
  scrap_pct: string | null;
}

export interface TopMaterialRow {
  material_id: number;
  material_code: string;
  material_name: string;
  material_type: MaterialType;
  unit: string;
  quantity: string;
  amount: string;
  average_unit_cost: string | null;
  share_pct: string | null;
  has_missing: boolean;
}

export interface StockValueRow {
  material_id: number;
  material_code: string;
  material_name: string;
  material_type: MaterialType;
  unit: string;
  quantity: string;
  value: string;
  average_unit_cost: string | null;
  uncosted_quantity: string;
}

export interface StockValue {
  total_value: string;
  by_type: { material_type: MaterialType; value: string }[];
  rows: StockValueRow[];
}

export type CostReportName =
  "stock-value" | "cost-trend" | "batch-variance" | "scrap-cost" | "top-materials";
export type CostReportParams = Record<string, string | undefined>;

export function listLotCosts(params: {
  page: number;
  search?: string;
  method?: string;
  is_estimated?: string;
}): Promise<Paginated<LotCost>> {
  return api.get("/costing/lot-costs/", { ...params, page_size: 50 });
}

export function getLotCostHistory(lotId: number): Promise<LotCostHistory> {
  return api.get(`/costing/lots/${lotId}/`);
}

export function recalculateLotCost(
  lotId: number,
  note: string,
  cascade: boolean,
): Promise<LotCostHistory> {
  return api.post(`/costing/lots/${lotId}/recalculate/`, { note, cascade });
}

export function listRates(): Promise<Paginated<CostRate>> {
  return api.get("/costing/rates/", { page_size: 500 });
}

export function createRate(
  payload: Pick<CostRate, "stage" | "kind" | "rate_per_kg" | "valid_from" | "note">,
): Promise<CostRate> {
  return api.post("/costing/rates/", payload);
}

export function listStandardCosts(page: number): Promise<Paginated<StandardCost>> {
  return api.get("/costing/standard-costs/", { page, page_size: 50 });
}

export function saveStandardCost(
  id: number | null,
  payload: { material?: number; unit_cost: string; note: string },
): Promise<StandardCost> {
  return id
    ? api.patch(`/costing/standard-costs/${id}/`, payload)
    : api.post("/costing/standard-costs/", payload);
}

export function setStandardCostActive(id: number, isActive: boolean): Promise<StandardCost> {
  return api.patch(`/costing/standard-costs/${id}/`, { is_active: isActive });
}

export function getCostReport<T>(name: CostReportName, params: CostReportParams): Promise<T> {
  return api.get(`/costing/reports/${name}/`, params);
}

export function costReportExcel(
  name: CostReportName,
  params: CostReportParams,
): Promise<FileResponse> {
  return api.file(`/costing/reports/${name}/xlsx/`, `${name}.xlsx`, params);
}

/** Bugün geçerli oranlar: her aşama ve türde başlangıcı bugünü geçmeyen en yeni oran. */
export function activeRateIds(rates: CostRate[], today: string): Set<number> {
  const best = new Map<string, CostRate>();
  for (const rate of rates) {
    if (rate.valid_from > today) continue;
    const key = `${rate.stage}-${rate.kind}`;
    const current = best.get(key);
    if (!current || rate.valid_from > current.valid_from) best.set(key, rate);
  }
  return new Set([...best.values()].map((rate) => rate.id));
}
