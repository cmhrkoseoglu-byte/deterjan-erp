// Portal talepleri (personel tarafı): /api/v1/portal/requests/. Müşterinin portaldan gönderdiği
// sipariş talebi; siparişe çevrilince taslak satış siparişi açılır. Tipler web'deki api/portal.ts.
import { api } from "./client";
import type { Paginated } from "./types";

export type RequestStatus = "SUBMITTED" | "CONVERTED" | "REJECTED" | "WITHDRAWN";

export interface RequestLine {
  line_no: number;
  product: number;
  product_code: string;
  product_name: string;
  quantity: string;
  unit: number;
  unit_code: string;
}

export interface StaffOrderRequest {
  id: number;
  number: string;
  status: RequestStatus;
  status_display: string;
  requested_delivery_date: string | null;
  customer_po_no: string;
  delivery_address: string;
  note: string;
  lines: RequestLine[];
  reject_reason: string;
  order_number: string | null;
  created_at: string;
  decided_at: string | null;
  customer: number;
  customer_code: string;
  customer_name: string;
  created_by_name: string;
  decided_by_name: string;
  /** Çevrildiği satış siparişi (taslak olsa da). */
  sales_order: number | null;
}

export function listStaffRequests(onlyOpen: boolean): Promise<Paginated<StaffOrderRequest>> {
  return api.get("/portal/requests/", {
    page_size: 100,
    status: onlyOpen ? "SUBMITTED" : undefined,
  });
}

export function getStaffRequest(id: number): Promise<StaffOrderRequest> {
  return api.get(`/portal/requests/${id}/`);
}

export function convertRequest(id: number): Promise<StaffOrderRequest> {
  return api.post(`/portal/requests/${id}/convert/`, {});
}

export function rejectRequest(id: number, reason: string): Promise<StaffOrderRequest> {
  return api.post(`/portal/requests/${id}/reject/`, { reason });
}
