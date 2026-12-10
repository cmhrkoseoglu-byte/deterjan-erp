// Sunucu adresi APK'ya gömülüdür (karar 2026-12-10): app.json > expo.extra.serverUrl.
// Adres değişince yeni sürüm derlenip dağıtılır; kullanıcı başka sunucuya bağlanamaz.
import Constants from "expo-constants";

const extra = (Constants.expoConfig?.extra ?? {}) as { serverUrl?: string };

export const SERVER_URL = (extra.serverUrl ?? "https://136-144-201-99.sslip.io").replace(
  /\/+$/,
  "",
);
export const API_BASE = `${SERVER_URL}/api/v1`;
export const APP_VERSION = Constants.expoConfig?.version ?? "0.0.0";
