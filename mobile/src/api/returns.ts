// Müşteri iadeleri: /api/v1/returns/ (taslak, teslim alma, iptal, imha). Tipler web'deki
// api/returns.ts ile aynı; karantina, numune ve QC kararına göre sonuç sunucuda (returns.services).
import { api } from "./client";
import type { LotStatus, LotRow } from "./inventory";
import type { Paginated } from "./types";

export type ReturnStatus = "DRAFT" | "RECEIVED" | "CLOSED" | "CANCELLED";
export type ReturnDisposition = "PENDING" | "RESTOCK" | "REWORK" | "SCRAP";

export interface ReturnLine {
  id: number;
  line_no: number;
  product: number;
  product_code: string;
  product_name: string;
  lot: number;
  lot_no: string;
  lot_status?: LotStatus;
  lot_status_display?: string;
  expiry_date?: string | null;
  quantity: string;
  unit: number;
  unit_code: string;
  sample?: number | null;
  sample_number?: string | null;
  disposition?: ReturnDisposition;
  disposition_display?: string;
  is_scrapped?: boolean;
}

export interface CustomerReturn {
  id: number;
  number: string;
  status: ReturnStatus;
  status_display: string;
  cancel_reason: string;
  received_at: string | null;
  received_by_name: string | null;
  closed_at: string | null;
  customer: number;
  customer_code: string;
  customer_name: string;
  shipment: number | null;
  shipment_number: string | null;
  return_date: string;
  reason: string;
  quarantine_location: number;
  quarantine_location_code: string;
  note: string;
  line_count: number | null;
}

export interface CustomerReturnDetail extends CustomerReturn {
  lines: ReturnLine[];
}

export interface ReturnLinePayload {
  id?: number;
  product: number;
  lot: number;
  quantity: string;
  unit: number;
}

export interface ReturnPayload {
  customer: number | null;
  shipment: number | null;
  return_date: string;
  reason: string;
  quarantine_location: number | null;
  note: string;
  lines: ReturnLinePayload[];
}

export interface DispatchedShipment {
  id: number;
  number: string;
  order_number: string;
  planned_date: string;
}

export function listReturns(params: {
  search: string;
  status: ReturnStatus | null;
}): Promise<Paginated<CustomerReturn>> {
  return api.get("/returns/", {
    search: params.search || undefined,
    status: params.status ?? undefined,
    page_size: 50,
  });
}

export function getReturn(id: number): Promise<CustomerReturnDetail> {
  return api.get(`/returns/${id}/`);
}

export function saveReturn(
  id: number | null,
  payload: ReturnPayload,
): Promise<CustomerReturnDetail> {
  return id === null ? api.post("/returns/", payload) : api.patch(`/returns/${id}/`, payload);
}

export function receiveReturn(id: number): Promise<CustomerReturnDetail> {
  return api.post(`/returns/${id}/receive/`, {});
}

export function cancelReturn(id: number, reason: string): Promise<CustomerReturnDetail> {
  return api.post(`/returns/${id}/cancel/`, { reason });
}

export function scrapReturnLine(
  id: number,
  lineId: number,
  note: string,
): Promise<CustomerReturnDetail> {
  return api.post(`/returns/${id}/lines/${lineId}/scrap/`, { note });
}

/** Müşterinin sevk edilmiş sevkiyatları (en yeni önce; sunucu aramayı desteklemez). */
export function listDispatchedShipments(customer: number): Promise<Paginated<DispatchedShipment>> {
  return api.get("/returns/shipments/", { customer, page_size: 100 });
}

/** Ürünün lotları (en yeni önce). */
export function searchProductLots(product: number, search: string): Promise<Paginated<LotRow>> {
  return api.get("/inventory/lots/", {
    material: product,
    search: search || undefined,
    page_size: 50,
  });
}
