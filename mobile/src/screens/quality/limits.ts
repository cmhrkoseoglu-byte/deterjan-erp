// Spesifikasyon sınırı ve sonuç metinleri (web'deki modules/quality/limits.ts ile aynı kurallar).
import type { SpecLine, TestResult } from "../../api/quality";
import { formatFixed, parseQuantity } from "../../format";
import { t } from "../../strings";

const q = t.qc;

/** Sunucu ondalığı ("6.5000") testin ondalık hanesiyle: "6,50". */
function fixed(value: string | null, places: number): string {
  return value === null ? "" : formatFixed(value, places);
}

/** Sınır metni: "6,00 – 8,00 pH", "≥ 12", "≤ 50" ya da beklenen değer. */
export function limitText(line: SpecLine): string {
  if (line.result_type !== "NUMERIC") {
    if (line.text_expected) return line.text_expected;
    return line.result_type === "PASS_FAIL" ? q.pass : "";
  }
  const low = fixed(line.min_value, line.decimal_places);
  const high = fixed(line.max_value, line.decimal_places);
  const unit = line.unit ? ` ${line.unit}` : "";
  if (low && high) return `${low} – ${high}${unit}`;
  if (low) return `≥ ${low}${unit}`;
  return high ? `≤ ${high}${unit}` : "";
}

/** Sonuç metni (test türüne göre). */
export function resultText(line: SpecLine, result: TestResult): string {
  if (line.result_type === "NUMERIC") {
    const unit = line.unit ? ` ${line.unit}` : "";
    return `${fixed(result.numeric_value, line.decimal_places)}${unit}`;
  }
  if (line.result_type === "PASS_FAIL") return result.passed ? q.pass : q.fail;
  return result.text_value;
}

/** Yazılan sayı ("-1,5", "7.25") → sunucu metni ("-1.5"); geçersizse null. Eksi değer olabilir. */
export function parseSigned(text: string): string | null {
  const clean = text.trim();
  const negative = clean.startsWith("-");
  const value = parseQuantity(negative ? clean.slice(1) : clean);
  if (value === null) return null;
  return negative && Number(value) !== 0 ? `-${value}` : value;
}

/**
 * Girilmekte olan sayısal değer sınırların dışında mı? Kaydetmeden önce kırmızı göstermek
 * içindir; asıl değerlendirme sunucudadır. Boş ya da sayı olmayan girişte `null`.
 */
export function numericOutOfSpec(line: SpecLine, input: string): boolean | null {
  if (line.result_type !== "NUMERIC" || !input.trim()) return null;
  const parsed = parseSigned(input);
  if (parsed === null) return null;
  const value = Number(parsed);
  if (line.min_value !== null && value < Number(line.min_value)) return true;
  if (line.max_value !== null && value > Number(line.max_value)) return true;
  return false;
}
