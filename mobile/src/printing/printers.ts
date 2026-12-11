// Etiket yazıcısı: liste (Ana veriler > Yazıcılar), cihazda hatırlanan seçim, ZPL'in sunucudan
// alınıp cihazdan gönderilmesi. `printer` parametresiyle sunucu ZPL'i yazıcının dpi'ı ile çizer ve
// baskıyı denetim günlüğüne yazar.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api, ApiError } from "../api/client";
import type { Paginated } from "../api/types";
import { t } from "../strings";
import { sendZpl } from "./tcp";

export interface Printer {
  id: number;
  code: string;
  name: string;
  printer_type: string;
  host: string;
  port: number;
  dpi: number;
  location_code: string | null;
  is_active: boolean;
}

const KEY = "etiket.yazici";

export function listPrinters(search = ""): Promise<Paginated<Printer>> {
  return api.get("/masterdata/printers/", {
    is_active: true,
    printer_type: "ZPL",
    search: search || undefined,
    page_size: 50,
  });
}

export async function rememberedPrinter(): Promise<Printer | null> {
  const text = await AsyncStorage.getItem(KEY).catch(() => null);
  if (!text) return null;
  try {
    return JSON.parse(text) as Printer;
  } catch {
    return null;
  }
}

export function rememberPrinter(printer: Printer | null): Promise<void> {
  return printer
    ? AsyncStorage.setItem(KEY, JSON.stringify(printer))
    : AsyncStorage.removeItem(KEY);
}

/** Etiket uç noktası (`/inventory/lots/5/label/` gibi) ve ek parametreler. */
export interface LabelRequest {
  path: string;
  params?: Record<string, string | number>;
}

/** ZPL'deki etiket sayısı (`^XA` başlangıçları). */
export function countLabels(zpl: string): number {
  return zpl.split("^XA").length - 1;
}

/** Etiketi sunucudan ZPL olarak alır ve yazıcıya cihazdan gönderir; gönderilen etiket sayısı. */
export async function printLabel(
  printer: Printer,
  label: LabelRequest,
  copies: number,
): Promise<number> {
  const zpl = await api.text(label.path, {
    ...label.params,
    output: "zpl",
    copies,
    printer: printer.id,
  });
  await send(printer, zpl);
  return countLabels(zpl);
}

/** Deneme etiketi: cihazda üretilir (sunucuya gitmez), yazıcı ve bağlantı bilgisini basar. */
export function testLabelZpl(printer: Printer, now: Date = new Date()): string {
  const clean = (text: string) => text.replace(/[\^~]/g, " ");
  const stamp = now.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" });
  return [
    "^XA",
    "^CI28",
    "^FO40,40^A0N,48,48^FDDeneme etiketi^FS",
    `^FO40,110^A0N,32,32^FD${clean(`${printer.code} - ${printer.name}`)}^FS`,
    `^FO40,160^A0N,28,28^FD${clean(`${printer.host}:${printer.port} · ${printer.dpi} dpi`)}^FS`,
    `^FO40,205^A0N,28,28^FD${clean(stamp)}^FS`,
    "^FO40,250^A0N,28,28^FDINNCOS ERP Android^FS",
    "^XZ",
  ].join("\n");
}

export async function printTest(printer: Printer): Promise<void> {
  await send(printer, testLabelZpl(printer));
}

async function send(printer: Printer, zpl: string): Promise<void> {
  try {
    await sendZpl(printer.host, printer.port, zpl);
  } catch {
    throw new ApiError(0, "printer_unreachable", t.print.unreachable(printer));
  }
}
