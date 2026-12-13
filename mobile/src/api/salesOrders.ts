// Satış siparişleri (salt okunur durum): /api/v1/sales/orders/. Tipler web'deki api/sales.ts ile aynı.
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

export interface SalesOrderLine {
  id: number;
  line_no: number;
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

export interface SalesOrderDetail extends SalesOrder {
  lines: SalesOrderLine[];
  totals: { currency: string; amount: string }[];
  shipments: SalesOrderShipment[];
}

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
