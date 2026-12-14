// Reçeteler: /api/v1/recipes/* (reçete, sürüm, satır, proses adımı, onay, kopya, ölçekleme).
// Tipler web'deki api/recipes.ts ile aynı. Excel'den içe aktarma web'de kalır.
import { api } from "./client";
import type { Paginated } from "./types";

export type VersionStatus = "DRAFT" | "APPROVED" | "OBSOLETE";

export interface Recipe {
  id: number;
  code: string;
  name: string;
  product: number;
  product_code: string;
  product_name: string;
  notes: string;
  approved_version: { id: number; version_no: number } | null;
  latest_version_no: number | null;
  is_active: boolean;
  former_codes?: string[];
}

export interface RecipeLine {
  id: number;
  version: number;
  sequence: number;
  material: number;
  material_code: string;
  material_name: string;
  quantity: string;
  unit: number;
  unit_code: string;
  tolerance_pct: string;
  instruction: string;
  is_water: boolean;
}

export interface RecipeStep {
  id: number;
  version: number;
  sequence: number;
  description: string;
  duration_min: number | null;
  temperature_c: string | null;
  mixer_rpm: number | null;
}

export interface RecipeVersion {
  id: number;
  recipe: number;
  recipe_code: string;
  recipe_name: string;
  product: number;
  version_no: number;
  status: VersionStatus;
  status_display: string;
  batch_size: string;
  batch_unit: number;
  batch_unit_code: string;
  change_note: string;
  copied_from: number | null;
  copied_from_no: number | null;
  approved_by_name: string | null;
  approved_at: string | null;
  created_at: string;
  created_by_name: string | null;
}

export interface RecipeVersionDetail extends RecipeVersion {
  lines: RecipeLine[];
  steps: RecipeStep[];
  can_edit: boolean;
  can_approve: boolean;
}

export interface ScaledRequirement {
  sequence: number;
  line: number;
  material: number;
  material_code: string;
  material_name: string;
  quantity: string;
  unit: number;
  unit_code: string;
  tolerance_pct: string;
  is_water: boolean;
}

export interface LinePayload {
  sequence: number | null;
  material: number;
  quantity: string;
  unit: number;
  tolerance_pct: string | null;
  instruction: string;
  is_water: boolean;
}

export interface StepPayload {
  sequence: number | null;
  description: string;
  duration_min: number | null;
  temperature_c: string | null;
  mixer_rpm: number | null;
}

export function listRecipes(search: string): Promise<Paginated<Recipe>> {
  return api.get("/recipes/recipes/", { search: search || undefined, page_size: 50 });
}

export function getRecipe(id: number): Promise<Recipe> {
  return api.get(`/recipes/recipes/${id}/`);
}

export function saveRecipe(id: number | null, payload: Record<string, unknown>): Promise<Recipe> {
  return id === null
    ? api.post("/recipes/recipes/", payload)
    : api.patch(`/recipes/recipes/${id}/`, payload);
}

export function setRecipeActive(id: number, active: boolean): Promise<Recipe> {
  return api.post(`/recipes/recipes/${id}/${active ? "activate" : "deactivate"}/`);
}

export function listVersions(recipe: number): Promise<RecipeVersion[]> {
  return api.get(`/recipes/recipes/${recipe}/versions/`);
}

export function createVersion(
  recipe: number,
  payload: { batch_size: string; batch_unit: number; change_note: string },
): Promise<RecipeVersionDetail> {
  return api.post(`/recipes/recipes/${recipe}/versions/`, payload);
}

export function getVersion(id: number): Promise<RecipeVersionDetail> {
  return api.get(`/recipes/versions/${id}/`);
}

export function updateVersion(
  id: number,
  payload: { batch_size: string; batch_unit: number; change_note: string },
): Promise<RecipeVersionDetail> {
  return api.patch(`/recipes/versions/${id}/`, payload);
}

export function copyVersion(id: number, note: string): Promise<RecipeVersionDetail> {
  return api.post(`/recipes/versions/${id}/copy/`, { note });
}

export function approveVersion(id: number, note: string): Promise<RecipeVersionDetail> {
  return api.post(`/recipes/versions/${id}/approve/`, { note });
}

export function scaleVersion(id: number, qty: string, unit: number): Promise<ScaledRequirement[]> {
  return api.get(`/recipes/versions/${id}/scale/`, { qty, unit });
}

export function saveLine(version: number, id: number | null, payload: LinePayload) {
  return id === null
    ? api.post<RecipeLine>(`/recipes/versions/${version}/lines/`, payload)
    : api.patch<RecipeLine>(`/recipes/lines/${id}/`, payload);
}

export function removeLine(id: number): Promise<void> {
  return api.delete(`/recipes/lines/${id}/`);
}

export function saveStep(version: number, id: number | null, payload: StepPayload) {
  return id === null
    ? api.post<RecipeStep>(`/recipes/versions/${version}/steps/`, payload)
    : api.patch<RecipeStep>(`/recipes/steps/${id}/`, payload);
}

export function removeStep(id: number): Promise<void> {
  return api.delete(`/recipes/steps/${id}/`);
}

export type LineChange = "added" | "removed" | "changed" | "same";

export interface ComparedLine {
  key: string;
  material_code: string;
  material_name: string;
  left: RecipeLine | null;
  right: RecipeLine | null;
  change: LineChange;
}

/** Ondalığın karşılaştırma anahtarı ("12.5000" ve "12.5" aynı). */
const numberKey = (value: string | null) => {
  const text = (value ?? "").trim();
  if (!text.includes(".")) return text.replace(/^0+(?=\d)/, "") || "0";
  return (
    text
      .replace(/0+$/, "")
      .replace(/\.$/, "")
      .replace(/^0+(?=\d)/, "") || "0"
  );
};

function keyed(lines: readonly RecipeLine[]): Map<string, RecipeLine> {
  // Aynı malzeme sürümde birden fazla satırda olabilir (ör. iki aşamada eklenen su).
  const seen = new Map<number, number>();
  const result = new Map<string, RecipeLine>();
  for (const line of [...lines].sort((a, b) => a.sequence - b.sequence)) {
    const index = seen.get(line.material) ?? 0;
    seen.set(line.material, index + 1);
    result.set(`${line.material}#${index}`, line);
  }
  return result;
}

function same(a: RecipeLine, b: RecipeLine): boolean {
  return (
    numberKey(a.quantity) === numberKey(b.quantity) &&
    a.unit === b.unit &&
    numberKey(a.tolerance_pct) === numberKey(b.tolerance_pct) &&
    a.is_water === b.is_water &&
    a.instruction.trim() === b.instruction.trim()
  );
}

/** İki sürümün satırlarını malzeme bazında eşleştirir (web'deki compare.ts ile aynı). */
export function compareLines(
  left: readonly RecipeLine[],
  right: readonly RecipeLine[],
): ComparedLine[] {
  const a = keyed(left);
  const b = keyed(right);
  const keys = [...a.keys(), ...[...b.keys()].filter((key) => !a.has(key))];
  return keys.map((key) => {
    const l = a.get(key) ?? null;
    const r = b.get(key) ?? null;
    const any = (l ?? r)!;
    let change: LineChange = "same";
    if (!l) change = "added";
    else if (!r) change = "removed";
    else if (!same(l, r)) change = "changed";
    return {
      key,
      material_code: any.material_code,
      material_name: any.material_name,
      left: l,
      right: r,
      change,
    };
  });
}
