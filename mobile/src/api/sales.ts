// Sevkiyat: toplama ve yükleme (depo), sevk onayı (sevkiyat). Lot, rezervasyon, raf ömrü ve durum
// kuralları sunucuda (sales.services).
import { api } from "./client";

export type ShipmentStatus = "PLANNED" | "PICKING" | "LOADED" | "DISPATCHED" | "CANCELLED";

export const SHIPMENT_STATUSES: ShipmentStatus[] = ["PLANNED", "PICKING", "LOADED"];

export interface ShipmentRow {
  id: number;
  number: string;
  status: ShipmentStatus;
  status_display: string;
  sales_order: number;
  order_number: string;
  customer_code: string;
  customer_name: string;
  planned_date: string;
  loading_location_code: string | null;
  vehicle_plate: string;
  driver_name: string;
  carrier: string;
  notes: string;
  driver_id_no_masked?: string;
  cancel_reason?: string;
  loaded_by_name?: string | null;
  loaded_at?: string | null;
  dispatched_by_name?: string | null;
  dispatched_at?: string | null;
}

/** Sevk edilmemiş, iptal edilebilen ve başlığı düzenlenebilen durumlar. */
export const OPEN_SHIPMENT_STATUSES: ShipmentStatus[] = ["PLANNED", "PICKING", "LOADED"];

/** Sevkiyat başlığı; `driver_id_no` boş bırakılırsa gönderilmez (kayıtlı numara değişmez). */
export interface ShipmentHeaderPayload {
  planned_date: string;
  vehicle_plate: string;
  driver_name: string;
  driver_id_no?: string;
  carrier: string;
  notes: string;
}

export interface ShipmentLine {
  id: number;
  line_no: number;
  product: number;
  product_code: string;
  product_name: string;
  quantity: string;
  unit: string;
  picked_quantity: string | null;
}

export interface ShipmentPick {
  id: number;
  line: number;
  line_no: number;
  product_code: string;
  lot: number;
  lot_no: string;
  expiry_date: string | null;
  quantity: string;
  from_location_code: string;
  to_location_code: string;
  picked_by_name: string | null;
  picked_at: string;
  deviation_reason: string;
  returned_at: string | null;
  is_shipped: boolean;
}

export interface ShipmentDetail extends ShipmentRow {
  delivery_address: string;
  min_remaining_shelf_life_days: number | null;
  lines: ShipmentLine[];
  picks: ShipmentPick[];
}

export interface SuggestionRow {
  lot: number;
  lot_no: string;
  expiry_date: string | null;
  location: number;
  location_code: string;
  quantity: string;
  reserved_quantity: string;
  reserved: boolean;
  meets_shelf_life: boolean;
}

export interface LineSuggestion {
  line: number;
  line_no: number;
  product_code: string;
  product_name: string;
  unit: string;
  quantity: string;
  picked_quantity: string;
  remaining_quantity: string;
  suggestions: SuggestionRow[];
}

export interface PickPayload {
  lot?: number;
  lot_no?: string;
  quantity: string;
  reason?: string;
}

export interface VehiclePayload {
  vehicle_plate: string;
  driver_name: string;
  carrier: string;
}

interface Page<T> {
  count: number;
  results: T[];
}

export function listShipments(status: ShipmentStatus[]): Promise<Page<ShipmentRow>> {
  return api.get("/sales/shipments/", { status, page_size: 50, ordering: "planned_date" });
}

export function getShipment(id: number): Promise<ShipmentDetail> {
  return api.get(`/sales/shipments/${id}/`);
}

export function shipmentSuggestions(id: number): Promise<LineSuggestion[]> {
  return api.get(`/sales/shipments/${id}/suggestions/`);
}

export function pickShipmentLot(id: number, body: PickPayload): Promise<ShipmentDetail> {
  return api.post(`/sales/shipments/${id}/pick/`, body);
}

export function undoShipmentPick(id: number, pick: number, note: string): Promise<ShipmentDetail> {
  return api.post(`/sales/shipments/${id}/undo-pick/`, { pick, note });
}

export function loadShipment(id: number, note: string): Promise<ShipmentDetail> {
  return api.post(`/sales/shipments/${id}/load/`, { note });
}

export function updateVehicle(id: number, body: VehiclePayload): Promise<ShipmentDetail> {
  return api.patch(`/sales/shipments/${id}/`, body);
}

export function dispatchShipment(id: number, note: string): Promise<ShipmentDetail> {
  return api.post(`/sales/shipments/${id}/dispatch/`, { note });
}

/** Sevkiyatlar sekmesi: durum süzgeci ve arama (sevkiyat no, sipariş, müşteri, plaka). */
export function searchShipments(params: {
  statuses: ShipmentStatus[];
  search?: string;
}): Promise<Page<ShipmentRow>> {
  return api.get("/sales/shipments/", {
    status: params.statuses,
    search: params.search || undefined,
    page_size: 50,
    ordering: "-planned_date",
  });
}

export function updateShipment(id: number, body: ShipmentHeaderPayload): Promise<ShipmentDetail> {
  return api.patch(`/sales/shipments/${id}/`, body);
}

export function cancelShipment(id: number, reason: string): Promise<ShipmentDetail> {
  return api.post(`/sales/shipments/${id}/cancel/`, { reason });
}
