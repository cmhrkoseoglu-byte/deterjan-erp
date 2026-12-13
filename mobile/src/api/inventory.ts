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
