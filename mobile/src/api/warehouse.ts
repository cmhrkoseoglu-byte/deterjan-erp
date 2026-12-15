// Depo işlemleri: mal kabul, transfer, sayım düzeltme ve bunların seçim listeleri (ana veriler).
// Yazma kuralları ve yetki sunucuda (inventory.services); uygulama yalnız taslağı gönderir.
import { api } from "./client";
import type { MaterialType } from "./inventory";
import type { Paginated } from "./types";

export type DocumentStatus = "DRAFT" | "POSTED" | "CANCELLED";

interface DocumentBase {
  id: number;
  number: string;
  status: DocumentStatus;
  status_display: string;
  cancel_reason: string;
  posted_at: string | null;
  created_at: string;
  created_by_name: string | null;
  note: string;
  line_count?: number | null;
}

// --- ana veri seçimleri ----------------------------------------------------------------------

export interface SupplierOption {
  id: number;
  code: string;
  name: string;
}

export interface MaterialOption {
  id: number;
  code: string;
  name: string;
  material_type: MaterialType;
  base_unit: number;
  base_unit_code: string;
  requires_incoming_qc?: boolean;
}

export interface UnitOption {
  id: number;
  code: string;
  name: string;
}

export interface LocationOption {
  id: number;
  code: string;
  name: string;
  warehouse_code: string;
  location_type: "STORAGE" | "QUARANTINE" | "PRODUCTION" | "SHIPPING" | "TANK";
  location_type_display?: string;
}

const PICK_SIZE = 30;

export function searchSuppliers(search: string): Promise<Paginated<SupplierOption>> {
  return api.get("/masterdata/suppliers/", { search, is_active: true, page_size: PICK_SIZE });
}

/** Mal kabule girebilen malzemeler: hammadde ve ambalaj. */
export function searchReceivableMaterials(search: string): Promise<Paginated<MaterialOption>> {
  return api.get("/masterdata/materials/", {
    search,
    is_active: true,
    material_type__in: "RAW,PACKAGING",
    page_size: PICK_SIZE,
  });
}

export function searchUnits(search: string): Promise<Paginated<UnitOption>> {
  return api.get("/masterdata/units/", { search, is_active: true, page_size: PICK_SIZE });
}

export function searchLocations(
  search: string,
  types?: LocationOption["location_type"][],
): Promise<Paginated<LocationOption>> {
  return api.get("/masterdata/locations/", {
    search,
    is_active: true,
    location_type__in: types?.join(","),
    page_size: PICK_SIZE,
  });
}

// --- mal kabul -------------------------------------------------------------------------------

export interface ReceiptLine {
  id?: number;
  line_no?: number;
  material: number;
  material_code?: string;
  material_name?: string;
  requires_incoming_qc?: boolean;
  quantity: string;
  unit: number;
  unit_code?: string;
  supplier_lot_no: string;
  manufactured_at: string | null;
  expiry_date: string | null;
  base_quantity?: string | null;
  base_unit_code?: string;
  created_lot?: number | null;
  created_lot_no?: string | null;
  created_lot_status?: string | null;
}

export interface GoodsReceipt extends DocumentBase {
  supplier: number;
  supplier_code: string;
  supplier_name: string;
  receipt_date: string;
  delivery_note_no: string;
  quarantine_location: number | null;
  quarantine_location_code: string | null;
  storage_location: number | null;
  storage_location_code: string | null;
}

export interface GoodsReceiptDetail extends GoodsReceipt {
  lines: ReceiptLine[];
}

export interface GoodsReceiptPayload {
  supplier: number | null;
  receipt_date: string;
  delivery_note_no: string;
  quarantine_location: number | null;
  storage_location: number | null;
  note: string;
  /** Fiyat alanları gönderilmez: fiyat ve ek masraf web'de girilir. */
  lines: Omit<ReceiptLine, "material_code" | "material_name" | "unit_code">[];
}

export function listDraftReceipts(): Promise<Paginated<GoodsReceipt>> {
  return api.get("/inventory/goods-receipts/", { status: "DRAFT", page_size: 50 });
}

export function listReceipts(search: string): Promise<Paginated<GoodsReceipt>> {
  return api.get("/inventory/goods-receipts/", { search: search || undefined, page_size: 50 });
}

export function getReceipt(id: number): Promise<GoodsReceiptDetail> {
  return api.get(`/inventory/goods-receipts/${id}/`);
}

export function saveReceipt(
  id: number | null,
  payload: GoodsReceiptPayload,
): Promise<GoodsReceiptDetail> {
  return id
    ? api.patch(`/inventory/goods-receipts/${id}/`, payload)
    : api.post("/inventory/goods-receipts/", payload);
}

export function postReceipt(id: number): Promise<GoodsReceiptDetail> {
  return api.post(`/inventory/goods-receipts/${id}/post/`);
}

export function cancelReceipt(id: number, reason: string): Promise<GoodsReceiptDetail> {
  return api.post(`/inventory/goods-receipts/${id}/cancel/`, { reason });
}

// --- transfer --------------------------------------------------------------------------------

export function transferLot(payload: {
  lot: number;
  from_location: number;
  to_location: number;
  quantity: string;
  note: string;
}): Promise<unknown[]> {
  return api.post("/inventory/transfers/", payload);
}

// --- sayım düzeltme --------------------------------------------------------------------------

export interface CountLine {
  id?: number;
  line_no?: number;
  lot: number;
  lot_no?: string;
  material_code?: string;
  material_name?: string;
  unit?: string;
  location: number;
  location_code?: string;
  system_quantity?: string | null;
  counted_quantity: string;
  difference?: string | null;
  reason: string;
}

export interface StockCount extends DocumentBase {
  adjustment_date: string;
}

export interface StockCountDetail extends StockCount {
  lines: CountLine[];
}

export interface StockCountPayload {
  adjustment_date: string;
  note: string;
  lines: Pick<CountLine, "id" | "lot" | "location" | "counted_quantity" | "reason">[];
}

export function listDraftCounts(): Promise<Paginated<StockCount>> {
  return api.get("/inventory/adjustments/", { status: "DRAFT", page_size: 50 });
}

export function listCounts(search: string): Promise<Paginated<StockCount>> {
  return api.get("/inventory/adjustments/", { search: search || undefined, page_size: 50 });
}

export function getCount(id: number): Promise<StockCountDetail> {
  return api.get(`/inventory/adjustments/${id}/`);
}

export function saveCount(
  id: number | null,
  payload: StockCountPayload,
): Promise<StockCountDetail> {
  return id
    ? api.patch(`/inventory/adjustments/${id}/`, payload)
    : api.post("/inventory/adjustments/", payload);
}

export function postCount(id: number): Promise<StockCountDetail> {
  return api.post(`/inventory/adjustments/${id}/post/`);
}

export function cancelCount(id: number, reason: string): Promise<StockCountDetail> {
  return api.post(`/inventory/adjustments/${id}/cancel/`, { reason });
}
