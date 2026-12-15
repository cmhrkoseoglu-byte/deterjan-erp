// Satış siparişleri: /api/v1/sales/orders/ (liste, giriş, onay, rezervasyon, sevkiyat planı).
// Tipler web'deki api/sales.ts ile aynı; kurallar sunucuda (sales.services).
import { api } from "./client";
import type { Paginated } from "./types";

export type SalesOrderStatus =
  "DRAFT" | "CONFIRMED" | "PARTIALLY_SHIPPED" | "SHIPPED" | "CLOSED" | "CANCELLED";

export interface SalesOrder {
  id: number;
  number: string;
  status: SalesOrderStatus;
  status_display: string;
  customer: number;
  customer_code: string;
  customer_name: string;
  order_date: string;
  requested_delivery_date: string | null;
  promised_date: string | null;
  delivery_address: string;
  customer_po_no: string;
  notes: string;
  line_count: number | null;
  has_shortage: boolean | null;
  confirmed_at: string | null;
  confirmed_by_name: string | null;
  closed_at: string | null;
  cancel_reason: string;
  cancelled_at: string | null;
  created_at: string;
  created_by_name: string | null;
}

export type Currency = "TRY" | "EUR" | "USD";

export interface SalesOrderLine {
  id: number;
  line_no: number;
  product?: number;
  unit?: number;
  note?: string;
  /** Yeni sevkiyata alınabilecek miktar (temel birim). */
  plannable_quantity?: string | null;
  product_code: string;
  product_name: string;
  quantity: string;
  unit_code: string;
  base_quantity?: string;
  base_unit_code?: string;
  unit_price?: string | null;
  currency?: string;
  line_total?: string | null;
  reserved_quantity?: string | null;
  shipped_quantity?: string | null;
  shortage_quantity?: string | null;
  planned_quantity?: string | null;
}

export interface SalesOrderShipment {
  id: number;
  number: string;
  status: string;
  status_display: string;
  planned_date: string;
  vehicle_plate: string;
  dispatched_at: string | null;
}

export interface Reservation {
  id: number;
  line: number | null;
  line_no: number | null;
  lot: number;
  lot_no: string;
  expiry_date: string | null;
  location: number;
  location_code: string;
  /** Sevk alanındaki (SHIPPING) rezervasyon okutulmuş maldır; siparişten bırakılamaz. */
  location_type: string;
  quantity: string;
  unit: string;
  status: "ACTIVE" | "CONSUMED" | "RELEASED";
  status_display: string;
}

export interface SalesOrderDetail extends SalesOrder {
  lines: SalesOrderLine[];
  totals: { currency: string; amount: string }[];
  shipments: SalesOrderShipment[];
  reservations?: Reservation[];
  min_remaining_shelf_life_days?: number | null;
  is_editable?: boolean;
}

export interface SalesOrderLinePayload {
  id?: number;
  product: number;
  quantity: string;
  unit: number;
  unit_price: string | null;
  currency: Currency | "";
  note: string;
}

export interface SalesOrderPayload {
  customer: number | null;
  order_date: string;
  requested_delivery_date: string | null;
  promised_date: string | null;
  delivery_address: string;
  customer_po_no: string;
  notes: string;
  lines: SalesOrderLinePayload[];
}

export interface ReservationCandidate {
  lot: number;
  lot_no: string;
  expiry_date: string | null;
  location: number;
  location_code: string;
  quantity: string;
  reserved_quantity: string;
  available_quantity: string;
  unit: string;
  meets_shelf_life: boolean;
}

export interface CustomerOption {
  id: number;
  code: string;
  name: string;
}

export interface ProductOption {
  id: number;
  code: string;
  name: string;
  base_unit: number;
  base_unit_code?: string;
}

export interface ShipmentHeaderPayload {
  planned_date: string;
  vehicle_plate: string;
  driver_name: string;
  /** Boş bırakılırsa gönderilmez: kayıtlı numara değişmez. */
  driver_id_no?: string;
  carrier: string;
  notes: string;
}

/** Rezervasyonu ve termini değiştirilebilen, sevkiyat planlanabilen durumlar. */
export const RESERVABLE_STATUSES: SalesOrderStatus[] = ["CONFIRMED", "PARTIALLY_SHIPPED"];

/** Açık siparişler: onaylı ve kısmen sevk edilmiş. */
export const OPEN_ORDER_STATUSES: SalesOrderStatus[] = ["CONFIRMED", "PARTIALLY_SHIPPED"];

export function listSalesOrders(params: {
  statuses: SalesOrderStatus[];
  search?: string;
  hasShortage?: boolean;
}): Promise<Paginated<SalesOrder>> {
  return api.get("/sales/orders/", {
    status: params.statuses,
    search: params.search || undefined,
    has_shortage: params.hasShortage ? true : undefined,
    page_size: 50,
  });
}

export function getSalesOrder(id: number): Promise<SalesOrderDetail> {
  return api.get(`/sales/orders/${id}/`);
}

export function saveSalesOrder(
  id: number | null,
  payload: SalesOrderPayload,
): Promise<SalesOrderDetail> {
  return id === null
    ? api.post("/sales/orders/", payload)
    : api.patch(`/sales/orders/${id}/`, payload);
}

function action(id: number, name: string, body: object = {}): Promise<SalesOrderDetail> {
  return api.post(`/sales/orders/${id}/${name}/`, body);
}

export const confirmSalesOrder = (id: number, promisedDate: string) =>
  action(id, "confirm", { note: "", promised_date: promisedDate });
export const changePromisedDate = (id: number, promisedDate: string, reason: string) =>
  action(id, "promised-date", { promised_date: promisedDate, reason });
export const cancelSalesOrder = (id: number, reason: string) => action(id, "cancel", { reason });
export const closeSalesOrder = (id: number) => action(id, "close", { note: "" });
export const reserveShortages = (id: number) => action(id, "reserve-shortages");
export const reserveLot = (
  id: number,
  body: { line: number; lot: number; location: number; quantity: string },
) => action(id, "reserve", body);
export const releaseReservation = (id: number, reservation: number) =>
  action(id, "release", { reservation, note: "" });

export function listCandidates(id: number, line: number): Promise<ReservationCandidate[]> {
  return api.get(`/sales/orders/${id}/candidates/`, { line });
}

/** Siparişten sevkiyat planlar; satır başına miktar azaltılabilir (D-10). */
export function planShipment(
  payload: ShipmentHeaderPayload & {
    sales_order: number;
    lines: { order_line: number; quantity: string }[];
  },
): Promise<{ id: number; number: string }> {
  return api.post("/sales/shipments/", payload);
}

export function searchCustomers(search: string): Promise<Paginated<CustomerOption>> {
  return api.get("/masterdata/customers/", { search, is_active: true, page_size: 30 });
}

/** Siparişe girebilen mamuller, temel birimleriyle. */
export function searchProducts(search: string): Promise<Paginated<ProductOption>> {
  return api.get("/masterdata/materials/", {
    search,
    is_active: true,
    material_type: "FINISHED",
    page_size: 30,
  });
}

// --- Müşteri sipariş takibi (/sales/tracking/*) ve müşteri kartı --------------------------------

export interface TrackingLine {
  id: number;
  line_no: number;
  product_code: string;
  product_name: string;
  quantity: string;
  unit_code: string;
  base_unit_code: string;
  shipped_quantity: string | null;
  planned_quantity: string | null;
  remaining_quantity: string;
  shipped_in_unit: string;
}

export interface TrackedOrder {
  id: number;
  number: string;
  status: SalesOrderStatus;
  status_display: string;
  order_date: string;
  promised_date: string | null;
  /** Termin, yoksa istenen teslim tarihi. */
  due_date: string | null;
  days_late: number | null;
  is_late: boolean;
  customer_po_no: string;
  lines: TrackingLine[];
  shipments: {
    id: number;
    number: string;
    status_display: string;
    planned_date: string;
    dispatched_at: string | null;
  }[];
  totals: { currency: string; amount: string }[];
}

export interface CustomerTracking {
  id: number;
  code: string;
  name: string;
  open_orders: number;
  late_orders: number;
  due_soon: number;
  oldest_due_date: string | null;
  max_days_late: number | null;
}

export interface CustomerCard {
  id: number;
  code: string;
  name: string;
  tax_number?: string;
  contact_person?: string;
  phone?: string;
  email?: string;
  address?: string;
  min_remaining_shelf_life_days?: number | null;
}

export interface ShippedLot {
  id: number;
  shipment_number: string;
  order_number: string;
  dispatched_at: string | null;
  product_code: string;
  product_name: string;
  lot: number;
  lot_no: string;
  expiry_date: string | null;
  quantity: string;
}

export function listCustomerTracking(params: {
  search: string;
  late: boolean;
}): Promise<Paginated<CustomerTracking>> {
  return api.get("/sales/tracking/customers/", {
    search: params.search || undefined,
    late: params.late || undefined,
    page_size: 50,
  });
}

export function listTrackedOrders(params: {
  customer: number;
  late: boolean;
  dueBefore?: string;
  includeFinished: boolean;
}): Promise<Paginated<TrackedOrder>> {
  return api.get("/sales/tracking/orders/", {
    customer: params.customer,
    late: params.late || undefined,
    due_before: params.dueBefore,
    include_finished: params.includeFinished || undefined,
    page_size: 100,
  });
}

export function getCustomer(id: number): Promise<CustomerCard> {
  return api.get(`/masterdata/customers/${id}/`);
}

/** Müşteriye sevk edilen lotlar (en yeni önce), sayfa sayfa. */
export function listShippedLots(customer: number, page: number): Promise<Paginated<ShippedLot>> {
  return api.get("/sales/shipped-lots/", { customer, page, page_size: 50 });
}
