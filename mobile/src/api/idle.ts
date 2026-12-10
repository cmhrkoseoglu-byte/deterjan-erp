// Kullanıcının kaç saniyedir işlem yapmadığı (web'deki api/idle.ts ile aynı sözleşme): her istek
// bunu `X-ERP-Idle-Seconds` başlığıyla bildirir; arka plandaki yenilemeler oturumu açık tutmaz.
export const IDLE_HEADER = "X-ERP-Idle-Seconds";

let lastActivity = Date.now();

/** Dokunma, yazma gibi kullanıcı işlemlerinde çağrılır. */
export function markActivity(now: number = Date.now()): void {
  lastActivity = now;
}

export function idleSeconds(now: number = Date.now()): number {
  return Math.max(0, Math.floor((now - lastActivity) / 1000));
}
