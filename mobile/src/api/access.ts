// Kişiye özel yetkiler (web'deki api/access.ts'in kişi ekranı kısmı; alan adları backend'le aynı).
import type { AccessLevel } from "../screens/system/access.gen";
import { api } from "./client";
import type { Paginated } from "./types";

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
export type Role = (typeof ROLES)[number];

export type Effect = "grant" | "revoke";
/** Kişiye özel ayarın bitiş nedeni. */
export type EndReason = "reset" | "replaced" | "ineffective" | "role_removed" | "admin" | "retired";
/** Kişiye özel ayar: bölüm, düzey, ekleme ya da kaldırma. */
export interface OverrideSpec {
  key: string;
  level: AccessLevel;
  effect: Effect;
}
/** Hücre: bölüm ve düzey. */
export interface Cell {
  key: string;
  level: AccessLevel;
}
/** `me.access` biçiminde yetki harfleri, ör. `{"production.prep": "rvc"}`. */
export type Letters = Record<string, string>;

/** Etkin kişiye özel ayar (Yetkiler ekranı). Not ve değiştiren yalnız admine döner. */
export interface SavedOverride extends OverrideSpec {
  id: number;
  note: string;
  created_at: string;
  created_by_name: string | null;
  /** `false`: bölüm ya da düzey katalogdan kaldırılmış; kaydedince "katalogdan kaldırıldı" diye biter. */
  known: boolean;
  /** Etkisiz: rol zaten veriyor ya da rol zaten vermiyor (plan §5.2). */
  ineffective: boolean;
}

/** `GET /users/{id}/access/`: kişinin rolleri, rol varsayılanı, geçerli yetkisi ve ayarları. */
export interface UserAccess {
  user: {
    id: number;
    username: string;
    full_name: string;
    is_active: boolean;
    is_superuser: boolean;
    otp_enabled: boolean;
  };
  roles: Role[];
  is_admin: boolean;
  is_self: boolean;
  /** Eşzamanlı değişiklik denetimi: kaydederken geri gönderilir (`access_changed`). */
  version: string;
  catalog_hash: string;
  /** Yalnız rollerle (kişi etkinmiş gibi). */
  default: Letters;
  /** Kişiye özel ayarlarla (kişi etkinmiş gibi). */
  effective: Letters;
  overrides: SavedOverride[];
  /** Modül → "Açık kayıtlar" kapatılınca etkilenebilecek öteki ekranlar. */
  open_records_effects: Record<string, string[]>;
}

/** `PUT /users/{id}/access/` gövdesi: `overrides` istenen etkin ayarların tamamıdır. */
export interface AccessSaveInput {
  version: string;
  dry_run?: boolean;
  note?: string;
  /** Verilmezse roller değişmez. */
  roles?: Role[];
  overrides: OverrideSpec[];
}

export type AccessWarningCode =
  | "coverage_gap"
  | "task_not_routed"
  | "no_role_no_tasks"
  | "segregation"
  | "kvkk_role_removed"
  | "admin_granted"
  | "user_inactive"
  | "sensitive_without_otp"
  | "open_records_closed"
  | "dependent_dropped"
  | "override_ineffective";

export interface AccessWarning {
  code: AccessWarningCode;
  text: string;
}

/** Ön izleme (`dry_run`) ve kayıt yanıtı. */
export interface AccessSaveResult {
  dry_run: boolean;
  changed: boolean;
  saved: boolean;
  roles: { before: Role[]; after: Role[] };
  overrides: {
    created: OverrideSpec[];
    ended: (OverrideSpec & { id: number; reason: EndReason })[];
  };
  access: { before: Letters; after: Letters; granted: Cell[]; removed: Cell[] };
  warnings: AccessWarning[];
  /** Kaydedilince ekranın yeni hâli (yeni `version` ile); ön izlemede `null`. */
  matrix: UserAccess | null;
}

/** Geçmiş satırı: eklenen, kaldırılan ya da biten ayar. */
export interface AccessHistoryLine {
  kind: "granted" | "revoked" | "ended";
  key: string;
  level: AccessLevel;
  effect?: Effect;
  reason?: EndReason;
  reason_label?: string;
}

/** `GET /users/{id}/access/history/`: rol ve kişiye özel yetki değişiklikleri, yeniden eskiye. */
export interface AccessHistoryEntry {
  id: number;
  timestamp: string;
  actor_name: string | null;
  note: string;
  roles: { before: Role[]; after: Role[] } | null;
  lines: AccessHistoryLine[];
}

export const HISTORY_PAGE_SIZE = 50;

export function fetchUserAccess(id: number): Promise<UserAccess> {
  return api.get<UserAccess>(`/users/${id}/access/`);
}

/**
 * Hata kodları: access_changed (sayfa yenilenir), cannot_edit_own_access, admin_has_all_access,
 * unknown_role, role_not_seeded, cannot_remove_own_admin, last_admin, access_duplicate,
 * unknown_access, open_records_revoke_only, access_not_grantable, access_locked,
 * access_requires_role, access_conflict, access_requires, access_note_required.
 */
export function saveUserAccess(id: number, input: AccessSaveInput): Promise<AccessSaveResult> {
  return api.put<AccessSaveResult>(`/users/${id}/access/`, input);
}

export function fetchUserAccessHistory(
  id: number,
  page: number,
): Promise<Paginated<AccessHistoryEntry>> {
  return api.get<Paginated<AccessHistoryEntry>>(`/users/${id}/access/history/`, {
    page: page > 1 ? page : undefined,
  });
}
