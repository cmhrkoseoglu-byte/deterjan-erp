// Yardım kılavuzları (web'deki frontend/src/modules/help/guides/index.ts'in aynısı). Metinler
// guides.generated.ts'tedir (scripts/sync-guides.mjs).
import { GUIDE_SOURCES } from "./guides.generated";

export interface Guide {
  slug: string;
  title: string;
  /** Bu rollerdeki kullanıcıya "Rolünüzün kılavuzları" altında gösterilir. */
  roles: readonly string[];
  content: string;
}

const ALL_ROLES = [
  "admin",
  "yonetim",
  "planlama",
  "depo",
  "uretim",
  "laboratuvar",
  "dolum",
  "sevkiyat",
  "satin_alma",
];

const guide = (slug: string, title: string, roles: readonly string[], file = slug): Guide => ({
  slug,
  title,
  roles,
  content: GUIDE_SOURCES[file] ?? "",
});

export const GUIDES: Guide[] = [
  guide("genel", "Başlarken", ALL_ROLES),
  guide("depo", "Depo", ["depo"]),
  guide("planlama", "Planlama", ["planlama"]),
  guide("uretim", "Üretim (tablet)", ["uretim"]),
  guide("laboratuvar", "Laboratuvar", ["laboratuvar"]),
  guide("dolum", "Dolum (tablet)", ["dolum"]),
  guide("sevkiyat", "Sevkiyat", ["sevkiyat"]),
  guide("satin-alma", "Satın alma", ["satin_alma"]),
  guide("yonetim", "Yönetim", ["yonetim"]),
  guide("admin", "Sistem yöneticisi", ["admin"]),
  guide("gecis", "Canlıya geçiş ve sayım günü", ["admin", "yonetim", "planlama", "depo"]),
];

/** Kullanıcının rollerine göre kılavuzlar: önce kendi rolününkiler, sonra diğerleri. */
export function splitGuides(roles: readonly string[]): { mine: Guide[]; others: Guide[] } {
  const mine = GUIDES.filter((g) => g.roles.some((role) => roles.includes(role)));
  return { mine, others: GUIDES.filter((g) => !mine.includes(g)) };
}
