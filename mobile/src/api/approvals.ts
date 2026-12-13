// Yönetim onayları: şartlı kabul kararları (/quality/decisions/) ve yönetim onayındaki satın alma
// siparişleri (/purchasing/orders/). Tipler web'deki api/quality.ts ve api/purchasing.ts ile aynı.
import { api } from "./client";
import type { Paginated } from "./types";

export type DecisionType = "RELEASE" | "CONDITIONAL_RELEASE" | "REWORK" | "REJECT";
export type ApprovalStatus = "NOT_REQUIRED" | "PENDING" | "APPROVED" | "REFUSED";

export interface QualityDecision {
  id: number;
  sample: number;
  sample_number: string;
  lot_no: string;
  material_code: string;
  material_name: string;
  decision: DecisionType;
  decision_display: string;
  reason: string;
  decided_by_name: string | null;
  decided_at: string;
  release_location: number | null;
  release_location_code: string | null;
  approval_status: ApprovalStatus;
  approval_status_display: string;
  approved_by_name: string | null;
  approved_at: string | null;
  approval_note: string;
}

export function listPendingDecisions(): Promise<Paginated<QualityDecision>> {
  return api.get("/quality/decisions/", { approval_status: "PENDING", page_size: 200 });
}

/** Onay ya da ret; ret notu zorunludur (sunucu da denetler). */
export function reviewDecision(
  id: number,
  approve: boolean,
  note: string,
): Promise<QualityDecision> {
  return api.post(`/quality/decisions/${id}/review/`, { approve, note });
}

export type PurchaseOrderStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "SENT"
  | "PARTIALLY_RECEIVED"
  | "RECEIVED"
  | "CANCELLED";

export interface PurchaseOrder {
  id: number;
  number: string;
  status: PurchaseOrderStatus;
  status_display: string;
  supplier: number;
  supplier_code: string;
  supplier_name: string;
  order_date: string;
  currency: string;
  exchange_rate?: string;
  notes: string;
  /** Fiyatlar yalnız Fiyatları görür'e gelir. */
  total?: string;
  total_try?: string;
  expected_date: string | null;
  approval_total_try?: string | null;
  approval_limit_try?: string | null;
  created_at: string;
  created_by_name: string | null;
}

export interface PurchaseOrderLine {
  id: number;
  line_no: number;
  material_code: string;
  material_name: string;
  quantity: string;
  unit_code: string;
  unit_price?: string;
  line_total?: string | null;
  expected_date: string;
  note?: string;
}

export interface PurchaseOrderDetail extends PurchaseOrder {
  lines: PurchaseOrderLine[];
  can_approve: boolean;
}

export function listPendingPurchaseOrders(): Promise<Paginated<PurchaseOrder>> {
  return api.get("/purchasing/orders/", { status: "PENDING_APPROVAL", page_size: 200 });
}

export function getPurchaseOrder(id: number): Promise<PurchaseOrderDetail> {
  return api.get(`/purchasing/orders/${id}/`);
}

export function approvePurchaseOrder(id: number): Promise<PurchaseOrderDetail> {
  return api.post(`/purchasing/orders/${id}/approve/`, {});
}

/** Gerekçeyle taslağa geri gönderme (Limit üstü sipariş onayı: Onaylar). */
export function returnPurchaseOrder(id: number, note: string): Promise<PurchaseOrderDetail> {
  return api.post(`/purchasing/orders/${id}/return-to-draft/`, { note });
}
