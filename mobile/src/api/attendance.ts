// /api/v1/personnel/attendance/* (puantaj, tatil takvimi, puantaj ayarları) ve
// /api/v1/personnel/wages/* (ücretler). Tipler web'deki frontend/src/api/attendance.ts ve wages.ts
// ile aynıdır.
import { api, type FileResponse } from "./client";

export type AttendanceStatus =
  | "WORKED"
  | "WEEKLY_REST"
  | "PUBLIC_HOLIDAY"
  | "ANNUAL_LEAVE"
  | "PAID_LEAVE"
  | "UNPAID_LEAVE"
  | "SICK_LEAVE"
  | "ABSENT";

export const STATUSES: AttendanceStatus[] = [
  "WORKED",
  "WEEKLY_REST",
  "PUBLIC_HOLIDAY",
  "ANNUAL_LEAVE",
  "PAID_LEAVE",
  "UNPAID_LEAVE",
  "SICK_LEAVE",
  "ABSENT",
];

export const OVERTIME_STATUSES: AttendanceStatus[] = ["WORKED", "WEEKLY_REST", "PUBLIC_HOLIDAY"];

export interface AttendanceColumn {
  date: string;
  weekday: number;
  rest: boolean;
  holiday_name: string;
  half_day: boolean;
  expected_hours: string | null;
}

export interface AttendanceCell {
  date: string;
  status: AttendanceStatus | "";
  code: string;
  overtime_hours: string;
  holiday_half_worked: boolean;
  worked_hours: string | null;
  short_day: boolean;
  note: string;
  explicit: boolean;
  editable: boolean;
}

export interface AttendanceTotals {
  days: Record<AttendanceStatus, number>;
  short_days: number;
  full_days: number;
  missing_days: number;
  overtime: Record<"WORKED" | "WEEKLY_REST" | "PUBLIC_HOLIDAY", string>;
  overtime_total: string;
}

export interface AttendanceEmployee {
  id: number;
  employee_no: string;
  full_name: string;
  department: string;
  is_active: boolean;
}

export interface AttendanceRow {
  employee: AttendanceEmployee;
  cells: AttendanceCell[];
  totals: AttendanceTotals;
}

export interface AttendanceMonthRecord {
  id: number;
  number: string;
  year: number;
  month: number;
  status: "OPEN" | "APPROVED";
  status_display: string;
  approved_at: string | null;
  approved_by_name: string | null;
}

export interface AttendanceGrid {
  year: number;
  month: number;
  period_label: string;
  status: "OPEN" | "APPROVED";
  finished: boolean;
  month_record: AttendanceMonthRecord | null;
  payroll: { number: string; status: "OPEN" | "APPROVED" } | null;
  daily_hours: string | null;
  days: AttendanceColumn[];
  rows: AttendanceRow[];
}

export interface DayInput {
  employee: number;
  date: string;
  status: AttendanceStatus;
  worked_hours: string | null;
  short_day: boolean;
  overtime_hours?: string;
  holiday_half_worked?: boolean;
  note?: string;
}

export interface RangeInput {
  employee?: number | null;
  department?: string;
  start: string;
  end: string;
  status: AttendanceStatus;
  note?: string;
}

export interface PublicHoliday {
  id: number;
  date: string;
  name: string;
  half_day: boolean;
}

export interface AttendanceSettings {
  rest_weekdays: number[];
  daily_hours: string | null;
  updated_at: string | null;
}

const BASE = "/personnel/attendance";

export function getAttendance(
  year: number,
  month: number,
  department?: string,
): Promise<AttendanceGrid> {
  return api.get(`${BASE}/${year}/${month}/`, department ? { department } : undefined);
}

export function saveDay(input: DayInput): Promise<unknown> {
  return api.post(`${BASE}/days/`, input);
}

export function saveRange(input: RangeInput): Promise<{ updated: number }> {
  return api.post(`${BASE}/ranges/`, input);
}

export function approveMonth(year: number, month: number): Promise<AttendanceMonthRecord> {
  return api.post(`${BASE}/${year}/${month}/approve/`);
}

export function reopenMonth(
  year: number,
  month: number,
  reason: string,
): Promise<AttendanceMonthRecord> {
  return api.post(`${BASE}/${year}/${month}/reopen/`, { reason });
}

export function attendanceExcel(
  year: number,
  month: number,
  department?: string,
): Promise<FileResponse> {
  return api.file(
    `${BASE}/${year}/${month}/export/`,
    `puantaj-${year}-${String(month).padStart(2, "0")}.xlsx`,
    department ? { department } : undefined,
  );
}

export function listHolidays(year: number): Promise<PublicHoliday[]> {
  return api.get(`${BASE}/holidays/`, { year });
}

export function saveHoliday(
  id: number | null,
  input: { date: string; name: string; half_day: boolean },
): Promise<PublicHoliday> {
  return id ? api.patch(`${BASE}/holidays/${id}/`, input) : api.post(`${BASE}/holidays/`, input);
}

export function removeHoliday(id: number): Promise<unknown> {
  return api.post(`${BASE}/holidays/${id}/remove/`);
}

export function addFixedHolidays(year: number): Promise<PublicHoliday[]> {
  return api.post(`${BASE}/holidays/fixed/`, { year });
}

export function getAttendanceSettings(): Promise<AttendanceSettings> {
  return api.get(`${BASE}/settings/`);
}

export function saveAttendanceSettings(input: {
  rest_weekdays: number[];
  daily_hours?: string;
}): Promise<AttendanceSettings> {
  return api.patch(`${BASE}/settings/`, input);
}

// --- ücretler ---

export interface WageEmployee {
  id: number;
  employee_no: string;
  full_name: string;
  department: string;
  hire_date: string | null;
  termination_date: string | null;
  is_active: boolean;
}

export interface EmployeeWage {
  id: number;
  employee: number;
  employee_name: string;
  gross_monthly: string;
  valid_from: string;
  note: string;
  is_active: boolean;
  removal_reason: string;
  created_at: string;
  created_by_name: string | null;
}

export interface WageSummaryRow {
  employee: WageEmployee;
  current_wage: string | null;
  current_valid_from: string | null;
  history: EmployeeWage[];
}

export function listWages(includeFormer: boolean): Promise<WageSummaryRow[]> {
  return api.get("/personnel/wages/summary/", includeFormer ? { include_former: true } : undefined);
}

export function addWage(input: {
  employee: number;
  gross_monthly: string;
  valid_from: string;
  note: string;
}): Promise<EmployeeWage> {
  return api.post("/personnel/wages/", input);
}

export function removeWage(id: number, reason: string): Promise<EmployeeWage> {
  return api.post(`/personnel/wages/${id}/remove/`, { reason });
}
