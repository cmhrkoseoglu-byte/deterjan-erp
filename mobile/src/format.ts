// Tarih biçimi: 10.12.2026 14:05 (cihaz saat diliminde; sunucu ISO 8601 + ofset gönderir).
function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Tarih (saatsiz): "2027-03-31" → "31.03.2027". */
export function formatDate(iso: string | null | undefined): string {
  const match = iso ? /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) : null;
  return match ? `${match[3]}.${match[2]}.${match[1]}` : "";
}

/** Ondalık miktar metni: "1250.5000" → "1.250,5" (sondaki sıfırlar atılır, Türkçe ayraçlar). */
export function formatQuantity(value: string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "";
  const [rawInt, rawFrac = ""] = value.split(".");
  const negative = rawInt.startsWith("-");
  const digits = negative ? rawInt.slice(1) : rawInt;
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const frac = rawFrac.replace(/0+$/, "");
  return `${negative ? "-" : ""}${grouped}${frac ? `,${frac}` : ""}`;
}

/** Bugün, cihaz saatine göre ISO tarih ("2026-12-10"). */
export function todayIso(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** "31.03.2027" (ya da 31/03/2027, 31-03-2027) → "2027-03-31"; geçersizse null. */
export function parseDate(text: string): string | null {
  const match = /^\s*(\d{1,2})[./-](\d{1,2})[./-](\d{4})\s*$/.exec(text);
  if (!match) return null;
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Kullanıcının yazdığı miktar ("1.250,5" ya da "1250.5") → sunucu metni "1250.5"; geçersizse
 * null. Virgül ondalık ayracıdır; virgül varken noktalar binlik ayracı sayılır. */
export function parseQuantity(text: string): string | null {
  let value = text.trim().replace(/\s/g, "");
  if (!value) return null;
  if (value.includes(",")) value = value.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(value)) return null;
  return value.replace(/^0+(?=\d)/, "");
}

/** Sunucu miktarı ("12.5000") → düzenleme alanı metni ("12,5"), binlik ayracı yok. */
export function editableQuantity(value: string | null | undefined): string {
  if (!value) return "";
  const [whole, frac = ""] = value.split(".");
  const trimmed = frac.replace(/0+$/, "");
  return trimmed ? `${whole},${trimmed}` : whole;
}
