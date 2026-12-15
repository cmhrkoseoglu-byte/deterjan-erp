// İSG ve çevre: /api/v1/hse/* (olay bildirimi ve incelemesi, GBF arşivi ve eksik raporu, tehlike
// bilgisi, H/P ifadeleri, depolama limitleri, atık ve lisanslı firmalar, özet, ayarlar).
// Tipler web'deki api/hse.ts ile aynı. GBF dosyası yükleme ve Excel çıktısı web'de kalır.
import { api } from "./client";
import type { Paginated } from "./types";

export type HazardClass =
  "GHS01" | "GHS02" | "GHS03" | "GHS04" | "GHS05" | "GHS06" | "GHS07" | "GHS08" | "GHS09";
export type SignalWord = "DANGER" | "WARNING";
export type StatementKind = "H" | "P" | "EUH";
export type SdsState = "OK" | "MISSING" | "NO_FILE" | "EXPIRED" | "OUTDATED";
export type IncidentStatus = "OPEN" | "INVESTIGATING" | "CLOSED" | "CANCELLED";
export type IncidentType = "WORK_ACCIDENT" | "NEAR_MISS" | "ENVIRONMENTAL" | "FIRE" | "OTHER";
export type Severity = "LOW" | "MEDIUM" | "HIGH";

export const HAZARD_CLASSES: HazardClass[] = [
  "GHS01",
  "GHS02",
  "GHS03",
  "GHS04",
  "GHS05",
  "GHS06",
  "GHS07",
  "GHS08",
  "GHS09",
];
export const INCIDENT_TYPES: IncidentType[] = [
  "WORK_ACCIDENT",
  "NEAR_MISS",
  "ENVIRONMENTAL",
  "FIRE",
  "OTHER",
];
export const SEVERITIES: Severity[] = ["LOW", "MEDIUM", "HIGH"];
export const STATEMENT_KINDS: StatementKind[] = ["H", "P", "EUH"];
export const OPEN_INCIDENT_STATUSES: IncidentStatus[] = ["OPEN", "INVESTIGATING"];

export interface HazardStatement {
  id: number;
  code: string;
  kind: StatementKind;
  kind_display: string;
  text: string;
  is_active: boolean;
}

export interface MaterialHazard {
  id: number | null;
  material: number;
  material_code: string;
  material_name: string;
  is_hazardous: boolean;
  pictograms: HazardClass[];
  pictogram_labels: string[];
  signal_word: SignalWord | "";
  signal_word_display: string;
  statements: number[];
  statement_rows: { id: number; code: string; kind: StatementKind; text: string }[];
  note: string;
}

export interface MaterialHazardPayload {
  pictograms: HazardClass[];
  signal_word: SignalWord | "";
  statements: number[];
  note: string;
}

export interface SafetyDataSheet {
  id: number;
  material: number;
  material_code: string;
  material_name: string;
  supplier: number | null;
  supplier_name: string | null;
  revision_no: string;
  revision_date: string;
  valid_until: string | null;
  language: string;
  note: string;
  is_current: boolean;
  file_count: number;
}

export interface SdsPayload {
  material: number;
  supplier: number | null;
  revision_no: string;
  revision_date: string;
  valid_until: string | null;
  language: string;
  note: string;
}

export interface SdsGap {
  material_id: number;
  material_code: string;
  material_name: string;
  material_type_display: string;
  is_hazardous: boolean;
  status: SdsState;
  status_display: string;
  revision_no: string;
  revision_date: string | null;
  valid_until: string | null;
}

export interface StorageLimit {
  id: number;
  location: number;
  location_code: string;
  location_name: string;
  hazard_class: HazardClass;
  hazard_class_display: string;
  max_kg: string;
  note: string;
  is_active: boolean;
}

export interface StorageLimitPayload {
  location: number;
  hazard_class: HazardClass;
  max_kg: string;
  note: string;
}

export interface StorageUtilisation {
  limit_id: number;
  location_code: string;
  location_name: string;
  hazard_class_display: string;
  limit_kg: string;
  quantity_kg: string;
  pct: string;
  exceeded: boolean;
}

export interface WasteContractor {
  id: number;
  name: string;
  license_no: string;
  license_valid_until: string;
  license_expired: boolean;
  phone: string;
  note: string;
  is_active: boolean;
}

export interface WasteContractorPayload {
  name: string;
  license_no: string;
  license_valid_until: string;
  phone: string;
  note: string;
}

export interface WasteRecord {
  id: number;
  number: string;
  status: "RECORDED" | "CANCELLED";
  status_display: string;
  waste_code: string;
  description: string;
  is_hazardous: boolean;
  quantity_kg: string;
  contractor: number;
  contractor_name: string;
  contractor_license_no: string;
  delivered_on: string;
  document_no: string;
  note: string;
  cancel_reason: string;
  created_by_name: string | null;
}

export interface WasteRecordPayload {
  waste_code: string;
  description: string;
  is_hazardous: boolean;
  quantity_kg: string;
  contractor: number;
  delivered_on: string;
  document_no: string;
  note: string;
}

export interface Incident {
  id: number;
  number: string;
  status: IncidentStatus;
  status_display: string;
  incident_type: IncidentType;
  incident_type_display: string;
  occurred_at: string;
  place: string;
  location_code: string | null;
  equipment_code: string | null;
  description: string;
  injury: boolean;
  injured_person: string;
  severity: Severity;
  severity_display: string;
  root_cause: string;
  corrective_action: string;
  action_owner: string;
  action_due: string | null;
  closed_note: string;
  cancel_reason: string;
  created_at: string;
  created_by_name: string | null;
  allowed_transitions: IncidentStatus[];
}

export interface IncidentPayload {
  incident_type: IncidentType;
  occurred_at: string;
  place: string;
  location: number | null;
  equipment: number | null;
  description: string;
  injury: boolean;
  injured_person: string;
  severity: Severity;
}

export interface InvestigationPayload {
  severity: Severity;
  root_cause: string;
  corrective_action: string;
  action_owner: string;
  action_due: string | null;
}

export interface HseSummary {
  incidents: {
    total: number;
    injury_count: number;
    open_count: number;
    by_type: { code: string; label: string; count: number }[];
    by_severity: { code: string; label: string; count: number }[];
  };
  waste: {
    waste_code: string;
    description: string;
    is_hazardous: boolean;
    count: number;
    quantity_kg: string;
  }[];
}

export interface HseSettings {
  sds_max_age_months: number;
}

export interface Option {
  id: number;
  code: string;
  name: string;
}

const PAGE = 50;
const toggle = <T>(path: string, id: number, active: boolean): Promise<T> =>
  api.post(`/hse/${path}/${id}/${active ? "activate" : "deactivate"}/`);

// --- olaylar ---

export function listIncidents(params: {
  search: string;
  statuses: IncidentStatus[];
  type: IncidentType | null;
}): Promise<Paginated<Incident>> {
  return api.get("/hse/incidents/", {
    search: params.search || undefined,
    status: params.statuses.length ? params.statuses : undefined,
    incident_type: params.type ?? undefined,
    page_size: PAGE,
  });
}

export function getIncident(id: number): Promise<Incident> {
  return api.get(`/hse/incidents/${id}/`);
}

export function reportIncident(payload: IncidentPayload): Promise<Incident> {
  return api.post("/hse/incidents/", payload);
}

export const startInvestigation = (id: number, payload: InvestigationPayload) =>
  api.post<Incident>(`/hse/incidents/${id}/investigate/`, payload);
export const saveInvestigation = (id: number, payload: InvestigationPayload) =>
  api.post<Incident>(`/hse/incidents/${id}/investigation/`, payload);
export const closeIncident = (
  id: number,
  payload: InvestigationPayload & { closed_note: string },
) => api.post<Incident>(`/hse/incidents/${id}/close/`, payload);
export const cancelIncident = (id: number, reason: string) =>
  api.post<Incident>(`/hse/incidents/${id}/cancel/`, { reason });

// --- GBF ---

export function listSds(params: {
  search: string;
  onlyCurrent: boolean;
}): Promise<Paginated<SafetyDataSheet>> {
  return api.get("/hse/sds/", {
    search: params.search || undefined,
    current: params.onlyCurrent ? true : undefined,
    page_size: PAGE,
  });
}

export function saveSds(id: number | null, payload: SdsPayload): Promise<SafetyDataSheet> {
  if (id === null) return api.post("/hse/sds/", payload);
  const { material: _material, ...rest } = payload;
  return api.patch(`/hse/sds/${id}/`, rest);
}

export function getSdsGaps(): Promise<SdsGap[]> {
  return api.get("/hse/sds-gaps/");
}

// --- tehlike bilgisi ve ifadeler ---

export function listMaterialHazards(params: {
  search: string;
  pictogram: HazardClass | null;
}): Promise<Paginated<MaterialHazard>> {
  return api.get("/hse/material-hazards/", {
    search: params.search || undefined,
    pictogram: params.pictogram ?? undefined,
    page_size: PAGE,
  });
}

export function getMaterialHazard(material: number): Promise<MaterialHazard> {
  return api.get(`/hse/materials/${material}/hazard/`);
}

export function saveMaterialHazard(
  material: number,
  payload: MaterialHazardPayload,
): Promise<MaterialHazard> {
  return api.put(`/hse/materials/${material}/hazard/`, payload);
}

export function listStatements(params: {
  search: string;
  kind: StatementKind | null;
  showInactive: boolean;
  pageSize?: number;
}): Promise<Paginated<HazardStatement>> {
  return api.get("/hse/hazard-statements/", {
    search: params.search || undefined,
    kind: params.kind ?? undefined,
    is_active: params.showInactive ? undefined : true,
    page_size: params.pageSize ?? PAGE,
  });
}

export function createStatement(payload: {
  code: string;
  kind: StatementKind;
  text: string;
}): Promise<HazardStatement> {
  return api.post("/hse/hazard-statements/", payload);
}

export function updateStatement(id: number, text: string): Promise<HazardStatement> {
  return api.patch(`/hse/hazard-statements/${id}/`, { text });
}

export const setStatementActive = (id: number, active: boolean) =>
  toggle<HazardStatement>("hazard-statements", id, active);

// --- depolama ---

export function listStorageLimits(showInactive: boolean): Promise<Paginated<StorageLimit>> {
  return api.get("/hse/storage-limits/", {
    is_active: showInactive ? undefined : true,
    page_size: 200,
  });
}

export function saveStorageLimit(
  id: number | null,
  payload: StorageLimitPayload,
): Promise<StorageLimit> {
  return id === null
    ? api.post("/hse/storage-limits/", payload)
    : api.patch(`/hse/storage-limits/${id}/`, payload);
}

export const setStorageLimitActive = (id: number, active: boolean) =>
  toggle<StorageLimit>("storage-limits", id, active);

export function getStorageUtilisation(): Promise<StorageUtilisation[]> {
  return api.get("/hse/storage-utilisation/");
}

// --- atık ---

export function listWasteRecords(params: {
  onlyHazardous: boolean;
}): Promise<Paginated<WasteRecord>> {
  return api.get("/hse/waste-records/", {
    is_hazardous: params.onlyHazardous ? true : undefined,
    page_size: PAGE,
  });
}

export function createWasteRecord(payload: WasteRecordPayload): Promise<WasteRecord> {
  return api.post("/hse/waste-records/", payload);
}

export function cancelWasteRecord(id: number, reason: string): Promise<WasteRecord> {
  return api.post(`/hse/waste-records/${id}/cancel/`, { reason });
}

export function listContractors(showInactive: boolean): Promise<Paginated<WasteContractor>> {
  return api.get("/hse/waste-contractors/", {
    is_active: showInactive ? undefined : true,
    page_size: 200,
  });
}

export function saveContractor(
  id: number | null,
  payload: WasteContractorPayload,
): Promise<WasteContractor> {
  return id === null
    ? api.post("/hse/waste-contractors/", payload)
    : api.patch(`/hse/waste-contractors/${id}/`, payload);
}

export const setContractorActive = (id: number, active: boolean) =>
  toggle<WasteContractor>("waste-contractors", id, active);

// --- özet ve ayar ---

export function getHseSummary(params: { dateFrom?: string; dateTo?: string }): Promise<HseSummary> {
  return api.get("/hse/summary/", { date_from: params.dateFrom, date_to: params.dateTo });
}

export function getHseSettings(): Promise<HseSettings> {
  return api.get("/hse/settings/");
}

export function saveHseSettings(payload: HseSettings): Promise<HseSettings> {
  return api.patch("/hse/settings/", payload);
}

// --- seçenekler ---

export function searchMaterials(search: string): Promise<Paginated<Option>> {
  return api.get("/masterdata/materials/", { search, is_active: true, page_size: 50 });
}

export function searchSuppliers(search: string): Promise<Paginated<Option>> {
  return api.get("/masterdata/suppliers/", { search, is_active: true, page_size: 50 });
}

export function searchLocations(search: string): Promise<Paginated<Option>> {
  return api.get("/masterdata/locations/", { search, is_active: true, page_size: 50 });
}

export function searchEquipment(search: string): Promise<Paginated<Option>> {
  return api.get("/masterdata/equipment/", { search, is_active: true, page_size: 50 });
}
