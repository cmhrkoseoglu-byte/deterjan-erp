// Kalite kontrol: numuneler (/quality/samples/), sonuç girişi, karar ve onaylı spesifikasyon arama.
// Tipler web'deki api/quality.ts ile aynı; sınır ve sonuçlar metin gelir ("7.5000").
import type { DecisionType, QualityDecision } from "./approvals";
import { api } from "./client";
import type { Paginated } from "./types";

export type { ApprovalStatus, DecisionType, QualityDecision } from "./approvals";

export type SampleStage = "INCOMING" | "IN_PROCESS" | "FINAL" | "RETURN";
export type SampleStatus = "PENDING" | "IN_TEST" | "AWAITING_APPROVAL" | "DECIDED" | "CANCELLED";
export type ResultType = "NUMERIC" | "PASS_FAIL" | "TEXT";

export const STAGES: SampleStage[] = ["INCOMING", "IN_PROCESS", "FINAL", "RETURN"];
export const SAMPLE_STATUSES: SampleStatus[] = [
  "PENDING",
  "IN_TEST",
  "AWAITING_APPROVAL",
  "DECIDED",
  "CANCELLED",
];
export const OPEN_SAMPLE_STATUSES: SampleStatus[] = ["PENDING", "IN_TEST", "AWAITING_APPROVAL"];
/** Kararla lotu serbest bırakan / reddeden / yeniden işlemeye ayıran kararlar. */
export const DECISIONS: DecisionType[] = ["RELEASE", "CONDITIONAL_RELEASE", "REWORK", "REJECT"];
/** Şarj sırası (ara) kontrolde yalnızca uygun / uygun değil kaydedilir; lot değişmez. */
export const IN_PROCESS_DECISIONS: DecisionType[] = ["RELEASE", "REJECT"];

export interface SpecLine {
  id: number;
  specification: number;
  sequence: number;
  test: number;
  test_code: string;
  test_name: string;
  result_type: ResultType;
  unit: string;
  decimal_places: number;
  min_value: string | null;
  max_value: string | null;
  target_value: string | null;
  text_expected: string | null;
  is_mandatory: boolean;
}

export interface Sample {
  id: number;
  number: string;
  status: SampleStatus;
  status_display: string;
  lot: number;
  lot_no: string;
  lot_status: string;
  material: number;
  material_code: string;
  material_name: string;
  material_type: string;
  stage: SampleStage;
  stage_display: string;
  origin_display: string;
  specification: number | null;
  specification_label: string | null;
  taken_by_name: string | null;
  taken_at: string | null;
  note: string;
  decided_at: string | null;
  created_at: string;
  waiting_minutes: number | null;
}

export interface TestResult {
  id: number;
  spec_line: number;
  test_code: string;
  numeric_value: string | null;
  text_value: string;
  passed: boolean | null;
  is_within_spec: boolean;
  measured_by_name: string | null;
  measured_at: string;
  instrument: string;
  note: string;
}

export interface SampleLine {
  line: SpecLine;
  current: TestResult | null;
  history: TestResult[];
}

export interface SampleDetail extends Sample {
  lines: SampleLine[];
  decisions: QualityDecision[];
  missing_tests: string[];
  out_of_spec_tests: string[];
  default_release_location: number | null;
  allowed_transitions: SampleStatus[];
  cancel_reason: string;
  coa_available: boolean;
}

export interface ResultInput {
  spec_line: number;
  numeric_value: string | null;
  text_value: string;
  passed: boolean | null;
  instrument: string;
  note: string;
}

export interface SpecificationOption {
  id: number;
  version_no: number;
}

const PAGE_SIZE = 50;

/** Laboratuvar kuyruğu: kararı verilmemiş numuneler, en eski önce. */
export function sampleQueue(stage: SampleStage | null): Promise<Paginated<Sample>> {
  return api.get("/quality/samples/queue/", { stage: stage ?? undefined, page_size: PAGE_SIZE });
}

export function listSamples(params: {
  search?: string;
  stage?: SampleStage | null;
  status?: SampleStatus | null;
  lot?: number;
}): Promise<Paginated<Sample>> {
  return api.get("/quality/samples/", {
    search: params.search || undefined,
    stage: params.stage ?? undefined,
    status: params.status ?? undefined,
    lot: params.lot,
    page_size: params.lot ? 100 : PAGE_SIZE,
  });
}

export function getSample(id: number): Promise<SampleDetail> {
  return api.get(`/quality/samples/${id}/`);
}

export function createSample(payload: {
  lot: number;
  stage: SampleStage;
  note: string;
}): Promise<SampleDetail> {
  return api.post("/quality/samples/", payload);
}

/** Malzemenin bu aşamadaki onaylı spesifikasyonu (en fazla bir tane olur). */
export async function approvedSpecification(
  material: number,
  stage: SampleStage,
): Promise<SpecificationOption | null> {
  const page = await api.get<Paginated<SpecificationOption>>("/quality/specifications/", {
    material,
    sample_stage: stage,
    status: "APPROVED",
  });
  return page.results[0] ?? null;
}

export function assignSpecification(id: number, specification: number): Promise<SampleDetail> {
  return api.post(`/quality/samples/${id}/assign-specification/`, { specification });
}

export function recordResult(id: number, input: ResultInput): Promise<SampleDetail> {
  return api.post(`/quality/samples/${id}/results/`, input);
}

export function decide(
  id: number,
  payload: { decision: DecisionType; reason: string; release_location: number | null },
): Promise<SampleDetail> {
  return api.post(`/quality/samples/${id}/decide/`, payload);
}

export function cancelSample(id: number, reason: string): Promise<SampleDetail> {
  return api.post(`/quality/samples/${id}/cancel/`, { reason });
}
