// Barkod okutma ve lot sorgulama: /api/v1/inventory/scan/ (web'deki ScanInput ile aynı çözümleme)
// ve /api/v1/inventory/lots/{id}/ (lot kartı, lokasyon bakiyeleri).
import { api } from "./client";
import type { Paginated } from "./types";

export type LotStatus = "QUARANTINE" | "RELEASED" | "REJECTED" | "BLOCKED";
export type MaterialType = "RAW" | "PACKAGING" | "BULK" | "FINISHED";

export interface ScanLot {
  id: number;
  lot_no: string;
  material: number;
  material_code: string;
  material_name: string;
  material_type: MaterialType;
  is_hazardous?: boolean;
  unit: string;
  status: LotStatus;
  status_display: string;
  expiry_date: string | null;
  is_expired: boolean;
}

export interface ScanResult {
  kind: "lot" | "location" | "material" | "pallet";
  code: string;
  lots: ScanLot[];
  material: {
    id: number;
    code: string;
    name: string;
    material_type: MaterialType;
    base_unit_code?: string;
  } | null;
  location: { id: number; code: string; name: string; warehouse_code: string } | null;
  pallet: { id: number; sscc: string; case_count: number } | null;
  gs1: Record<string, string>;
  /** Kayıt eski koduyla bulunduysa okutulan eski kod (etiket yenilenmeli). */
  former_code?: string;
  /** "KOLI": koli GTIN'i okutuldu; diğer kodlarda "". */
  unit?: string;
  /** Koli GTIN'inde 1 koli = kaç temel birim (ondalık metin). */
  units_per_case?: string | null;
  warnings?: string[];
}

export interface LotBalance {
  location: number;
  location_code: string;
  location_name: string;
  location_type: string;
  quantity: string;
}

export interface LotDetail extends ScanLot {
  supplier_name: string | null;
  supplier_lot_no: string;
  manufactured_at: string | null;
  source_display: string;
  total_quantity: string | null;
  balances: LotBalance[];
  /** Lot ayrıntısında (web'deki lot sayfası) kullanılan alanlar. */
  source?: string;
  released_by_name?: string | null;
  released_at?: string | null;
  status_note?: string;
  allowed_transitions?: LotStatus[];
  receipt?: { model: string; id: number; number: string } | null;
}

/** Lot listesi satırı (/inventory/lots/). */
export interface LotRow extends ScanLot {
  source_display: string;
  total_quantity: string | null;
}

export interface StockBalance {
  id: number;
  material_code: string;
  material_name: string;
  is_hazardous?: boolean;
  lot: number;
  lot_no: string;
  lot_status: LotStatus;
  lot_status_display: string;
  expiry_date: string | null;
  location_code: string;
  location_name: string;
  quantity: string;
  reserved_quantity?: string | null;
  available_quantity?: string | null;
  unit: string;
}

export interface StockMovement {
  id: number;
  movement_type: string;
  movement_type_display: string;
  location_code: string;
  quantity: string;
  unit: string;
  document_number: string;
  is_reversed: boolean;
  note: string;
  created_at: string;
  created_by_name: string | null;
}

const PAGE_SIZE = 50;

export function listLots(params: {
  search: string;
  status: LotStatus | null;
  withStock: boolean;
}): Promise<Paginated<LotRow>> {
  return api.get("/inventory/lots/", {
    search: params.search || undefined,
    status: params.status ?? undefined,
    has_stock: params.withStock ? true : undefined,
    page_size: PAGE_SIZE,
  });
}

export function listBalances(params: {
  search: string;
  status: LotStatus | null;
}): Promise<Paginated<StockBalance>> {
  return api.get("/inventory/balances/", {
    search: params.search || undefined,
    lot_status: params.status ?? undefined,
    page_size: PAGE_SIZE,
  });
}

export function listLotMovements(lot: number): Promise<Paginated<StockMovement>> {
  return api.get("/inventory/movements/", { lot, page_size: 200 });
}

/** Ters kayıt (CLAUDE.md §4.1): hareket silinmez, gerekçeyle ters hareket yazılır. */
export function reverseMovement(id: number, reason: string): Promise<StockMovement[]> {
  return api.post(`/inventory/movements/${id}/reverse/`, { reason });
}

/** Kalite kararı dışında elle serbest bırakma (Karar D-5): yetkili, gerekçe zorunlu. */
export function releaseLot(
  id: number,
  note: string,
  toLocation: number | null,
): Promise<LotDetail> {
  return api.post(`/inventory/lots/${id}/release/`, { note, to_location: toLocation });
}

export function blockLot(id: number, note: string): Promise<LotDetail> {
  return api.post(`/inventory/lots/${id}/block/`, { note });
}

export function scanCode(code: string): Promise<ScanResult> {
  return api.get<ScanResult>("/inventory/scan/", { code });
}

export function fetchLot(id: number): Promise<LotDetail> {
  return api.get<LotDetail>(`/inventory/lots/${id}/`);
}

/** Lot arama (lot no ya da malzeme; web'deki izlenebilirlik lot seçicisi ile aynı). */
export function searchLots(search: string): Promise<Paginated<ScanLot>> {
  return api.get<Paginated<ScanLot>>("/inventory/lots/", { search, page_size: 20 });
}
