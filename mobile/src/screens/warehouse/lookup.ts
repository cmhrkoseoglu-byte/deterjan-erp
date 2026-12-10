// Okutulan kodu lot ya da lokasyona çevirir (transfer ve sayımda ortak).
import { scanCode, type ScanLot, type ScanResult } from "../../api/inventory";
import { t } from "../../strings";

export class ScanMismatch extends Error {}

/** Lot barkodu: aynı numarada birden çok lot olabilir (seçim gerekir). */
export async function scanLots(code: string): Promise<ScanLot[]> {
  const found = await scanCode(code);
  if (found.kind !== "lot" || found.lots.length === 0) throw new ScanMismatch(t.wh.notLot);
  return found.lots;
}

export async function scanLocation(code: string): Promise<NonNullable<ScanResult["location"]>> {
  const found = await scanCode(code);
  if (found.kind !== "location" || !found.location) throw new ScanMismatch(t.wh.notLocation);
  return found.location;
}
