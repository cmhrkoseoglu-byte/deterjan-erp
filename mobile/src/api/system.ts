// Sistem (yalnız admin; web'deki api/ops.ts, users.ts, portal.ts hesap kısmı, access.ts rapor kısmı).
import { api } from "./client";
import type { Paginated } from "./types";

// --- sistem durumu --------------------------------------------------------------------------

export type CheckStatus = "ok" | "error" | "unknown";

export interface StatusCheck {
  check: string;
  label: string;
  status: CheckStatus;
  title: string;
  detail: string;
  since: string | null;
}

export interface DiskUsage {
  path: string;
  total_bytes: number;
  free_bytes: number;
  used_pct: number;
}

export interface RowMismatch {
  table: string;
  expected: number;
  actual: number;
}

export interface BackupRun {
  id: number;
  kind: "backup" | "restore_test";
  kind_display: string;
  run_id: string;
  source_run_id: string;
  started_at: string;
  finished_at: string;
  status: "ok" | "failed";
  status_display: string;
  message: string;
  database_bytes: number;
  media_bytes: number;
  media_files: number;
  tables: number;
  rows: number;
  offsite: "ok" | "failed" | "disabled";
  offsite_display: string;
  offsite_message: string;
  mismatches: RowMismatch[];
}

export interface SystemStatus {
  checks: StatusCheck[];
  disks: DiskUsage[];
  load_15: number | null;
  cpu_count: number | null;
  queue_length: number | null;
  runs: BackupRun[];
}

export function getSystemStatus(): Promise<SystemStatus> {
  return api.get<SystemStatus>("/ops/status/");
}

// --- kullanıcılar ---------------------------------------------------------------------------

export const ROLES = [
  "admin",
  "yonetim",
  "planlama",
  "depo",
  "uretim",
  "laboratuvar",
  "dolum",
  "sevkiyat",
  "satin_alma",
] as const;

export interface UserRecord {
  id: number;
  username: string;
  full_name: string;
  email: string;
  phone: string;
  roles: string[];
  is_active: boolean;
  is_superuser: boolean;
  must_change_password: boolean;
  last_login: string | null;
  date_joined: string;
  is_locked: boolean;
  otp_enabled: boolean;
  personal_counts: { granted: number; revoked: number };
}

export interface NewUser {
  username: string;
  full_name: string;
  email: string;
  phone: string;
  roles: string[];
}

export interface UserFilters {
  search?: string;
  role?: string;
  active?: "true" | "false" | "";
  personal?: boolean;
}

export interface IssuedPassword {
  user: { full_name: string; username: string };
  temporary_password: string;
}

export function listUsers(filters: UserFilters = {}): Promise<Paginated<UserRecord>> {
  return api.get<Paginated<UserRecord>>("/users/", {
    page_size: 200,
    search: filters.search || undefined,
    role: filters.role || undefined,
    is_active: filters.active || undefined,
    has_personal: filters.personal ? "true" : undefined,
  });
}

/** Hata kodları: invalid_username, username_taken, full_name_required, validation_error. */
export function createUser(
  payload: NewUser,
): Promise<{ user: UserRecord; temporary_password: string }> {
  return api.post("/users/", payload);
}

export function updateUser(
  id: number,
  changes: { full_name: string; phone: string; email: string },
): Promise<UserRecord> {
  return api.patch<UserRecord>(`/users/${id}/`, changes);
}

/** Hata kodları: cannot_deactivate_self, last_admin. */
export function setUserActive(id: number, active: boolean): Promise<UserRecord> {
  return api.post<UserRecord>(`/users/${id}/${active ? "activate" : "deactivate"}/`);
}

/** Hata kodları: use_security_page, user_inactive. */
export function resetUserPassword(
  id: number,
): Promise<{ user: UserRecord; temporary_password: string }> {
  return api.post(`/users/${id}/reset-password/`);
}

export function unlockUser(id: number): Promise<UserRecord> {
  return api.post<UserRecord>(`/users/${id}/unlock/`);
}

export function resetUserOtp(id: number): Promise<UserRecord> {
  return api.post<UserRecord>(`/users/${id}/reset-otp/`);
}

// --- portal hesapları -----------------------------------------------------------------------

export type PortalKind = "customer" | "supplier";

export interface PortalAccount {
  id: number;
  kind: PortalKind;
  username: string;
  full_name: string;
  email: string;
  phone: string;
  is_active: boolean;
  last_login: string | null;
  password_change_required: boolean;
  firm_id: number;
  firm_code: string;
  firm_name: string;
  firm_is_active: boolean;
  created_at: string;
}

export interface PortalAccountPayload {
  username: string;
  full_name: string;
  email?: string;
  phone?: string;
  customer?: number | null;
  supplier?: number | null;
}

export interface IssuedAccountPassword {
  account: PortalAccount;
  temporary_password: string;
}

export function listPortalAccounts(params: {
  page?: number;
  search?: string;
  kind?: PortalKind | "";
}): Promise<Paginated<PortalAccount>> {
  return api.get<Paginated<PortalAccount>>("/portal/accounts/", {
    page: params.page,
    search: params.search || undefined,
    kind: params.kind || undefined,
  });
}

export function createPortalAccount(payload: PortalAccountPayload): Promise<IssuedAccountPassword> {
  return api.post<IssuedAccountPassword>("/portal/accounts/", payload);
}

export function resetPortalPassword(id: number): Promise<IssuedAccountPassword> {
  return api.post<IssuedAccountPassword>(`/portal/accounts/${id}/reset-password/`);
}

export function setPortalAccountActive(id: number, active: boolean): Promise<PortalAccount> {
  return api.post<PortalAccount>(`/portal/accounts/${id}/${active ? "activate" : "deactivate"}/`);
}

export function unlockPortalAccount(id: number): Promise<PortalAccount> {
  return api.post<PortalAccount>(`/portal/accounts/${id}/unlock/`);
}

// --- rol yetkileri (kimde var?) ---------------------------------------------------------------

export type AccessLevel = "read" | "view" | "change" | "approve";
export type HolderSource =
  "everyone" | "any_role" | "role" | "granted" | "implied" | "admin" | "revoked";

export interface AccessHolder {
  user: { id: number; username: string; full_name: string; roles: string[] };
  source: HolderSource;
  roles: string[];
  segregation: string[];
}

export interface AccessHolders {
  key: string;
  level: AccessLevel;
  holders: AccessHolder[];
}

export function getAccessHolders(key: string, level: AccessLevel): Promise<AccessHolders> {
  return api.get<AccessHolders>("/access/report/holders/", { key, level });
}

export function accessReportExcel() {
  return api.file("/access/report/export/", "yetkiler.xlsx");
}

// --- bu cihaz -------------------------------------------------------------------------------

export function setFieldDevice(enabled: boolean): Promise<{ enabled: boolean }> {
  return api.post<{ enabled: boolean }>("/auth/field-device/", { enabled });
}
