// Puantaj, ücret ve bordro biçim yardımcıları (web'deki attendanceFormat.ts ve
// personnelCostFormat.ts ile aynı kurallar).
import type { AttendanceColumn, AttendanceStatus } from "../../api/attendance";
import { formatFixed, todayIso } from "../../format";
import { MONTHS } from "./strings";

export const WEEKDAYS = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
export const WEEKDAYS_SHORT = ["Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pz"];

export const STATUS_CODES: Record<AttendanceStatus, string> = {
  WORKED: "Ç",
  WEEKLY_REST: "HT",
  PUBLIC_HOLIDAY: "RT",
  ANNUAL_LEAVE: "Yİ",
  PAID_LEAVE: "Mİ",
  UNPAID_LEAVE: "Üİ",
  SICK_LEAVE: "R",
  ABSENT: "D",
};

export const STATUS_LABELS: Record<AttendanceStatus, string> = {
  WORKED: "Çalıştı",
  WEEKLY_REST: "Hafta tatili",
  PUBLIC_HOLIDAY: "Resmi tatil",
  ANNUAL_LEAVE: "Yıllık izin",
  PAID_LEAVE: "Mazeret izni (ücretli)",
  UNPAID_LEAVE: "Ücretsiz izin",
  SICK_LEAVE: "Raporlu",
  ABSENT: "Devamsız",
};

/** Hücre renkleri (web'deki Mantine açık tonlarının koyu temadaki karşılığı). */
export const STATUS_COLORS: Record<AttendanceStatus, string | null> = {
  WORKED: null,
  WEEKLY_REST: "rgba(160,160,170,0.22)",
  PUBLIC_HOLIDAY: "rgba(230,73,128,0.25)",
  ANNUAL_LEAVE: "rgba(34,139,230,0.25)",
  PAID_LEAVE: "rgba(21,170,191,0.25)",
  UNPAID_LEAVE: "rgba(250,176,5,0.25)",
  SICK_LEAVE: "rgba(253,126,20,0.28)",
  ABSENT: "rgba(250,82,82,0.28)",
};
export const SHORT_DAY_COLOR = "rgba(190,75,219,0.3)";

export function statusOption(status: AttendanceStatus): string {
  return `${STATUS_CODES[status]} · ${STATUS_LABELS[status]}`;
}

/** Takvime göre günün durumu: tam gün resmi tatil RT, hafta tatili HT, diğerleri Ç. */
export function calendarStatus(column: AttendanceColumn): AttendanceStatus {
  if (column.holiday_name && !column.half_day) return "PUBLIC_HOLIDAY";
  if (column.rest) return "WEEKLY_REST";
  return "WORKED";
}

const HOURS = /^\d{1,2}(\.\d{1,2})?$/;

/** Fazla mesai metni → "2.5"; boş "0"; geçersizse null (0-24, en çok iki ondalık). */
export function parseHours(text: string): string | null {
  const value = text.trim().replace(",", ".");
  if (!value) return "0";
  if (!HOURS.test(value) || Number(value) > 24) return null;
  return value;
}

/** "2.50" → "2,5"; sıfır boş görünür. */
export function formatHours(value: string | null | undefined): string {
  const n = Number(value ?? 0);
  if (!n) return "";
  return String(n).replace(".", ",");
}

export type WorkedHours =
  { kind: "empty" } | { kind: "invalid" } | { kind: "value"; value: string; number: number };

export function parseWorkedHours(text: string): WorkedHours {
  const value = text.trim().replace(",", ".");
  if (!value) return { kind: "empty" };
  const number = Number(value);
  if (!HOURS.test(value) || number <= 0 || number > 24) return { kind: "invalid" };
  return { kind: "value", value, number };
}

/** "9.00" → "9"; null boş. */
export function formatWorkedHours(value: string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "";
  return String(Number(value)).replace(".", ",");
}

/** "2026-10-05" → "05.10.2026 Pazartesi". */
export function dayLabel(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const weekday = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  return `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)} ${WEEKDAYS[weekday]}`;
}

export interface Month {
  year: number;
  month: number;
}

export function currentMonth(now: Date = new Date()): Month {
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

export function previousMonth(now: Date = new Date()): Month {
  return shiftMonth(currentMonth(now), -1);
}

export function shiftMonth({ year, month }: Month, delta: number): Month {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export function monthLabel({ year, month }: Month): string {
  return `${MONTHS[month - 1]} ${year}`;
}

/** "2026-09" → { year, month }; geçersizse null. */
export function parseMonth(text: string | null | undefined): Month | null {
  const match = text ? /^(\d{4})-(\d{2})$/.exec(text) : null;
  if (!match) return null;
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? { year: Number(match[1]), month } : null;
}

export function monthParam({ year, month }: Month): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** Ayın bugüne göre konumu: -1 geçmiş, 0 bu ay, 1 gelecek. */
export function compareToday(month: Month, today: string = todayIso()): number {
  const key = monthParam(month);
  const now = today.slice(0, 7);
  return key < now ? -1 : key > now ? 1 : 0;
}

/**
 * Tutar metni → "30000.5"; geçersizse null. "30.000", "30000", "30.000,50", "30000,5" kabul edilir;
 * en çok iki ondalık. `allowZero` yoksa sıfırdan büyük olmalı.
 */
export function parseMoney(text: string, allowZero = false): string | null {
  let value = text
    .trim()
    .replace(/\s/g, "")
    .replace(/(₺|TL)$/i, "");
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(value))
    value = value.replace(/\./g, "").replace(",", ".");
  else value = value.replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return null;
  const n = Number(value);
  if (allowZero ? n < 0 : n <= 0) return null;
  return value;
}

/** Para: "45000" → "45.000,00" (ya da "45.000,00 TL"); eksi işareti "−". */
export function formatMoney(value: string | number | null | undefined, currency?: "TL"): string {
  if (value === null || value === undefined || value === "") return "";
  const text = formatFixed(value, 2).replace(/^-/, "−");
  return currency ? `${text} ${currency}` : text;
}

/** Ayın ilk günü (ISO). */
export function monthStart({ year, month }: Month): string {
  return `${monthParam({ year, month })}-01`;
}
