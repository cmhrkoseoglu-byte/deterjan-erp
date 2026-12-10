// Arayüz yetki yardımcısı: `me.access` (bölüm → "rvca" harfleri) yalnız düğme göstermek içindir;
// asıl denetim sunucudadır (CLAUDE.md §4.12). Admin her bölüme sahip sayılır.
import type { CurrentUser } from "./api/types";

const LETTERS = { view: "v", change: "c", approve: "a" } as const;

export function isAdmin(user: CurrentUser): boolean {
  return user.is_admin || user.is_superuser || user.roles.includes("admin");
}

export function can(user: CurrentUser, key: string, level: keyof typeof LETTERS = "view"): boolean {
  if (isAdmin(user)) return true;
  const letters = user.access?.[key] ?? "";
  return level === "view" ? /[rv]/.test(letters) : letters.includes(LETTERS[level]);
}
