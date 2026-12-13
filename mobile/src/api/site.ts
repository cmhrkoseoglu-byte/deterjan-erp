import { api } from "./client";

export interface MobileAppVersion {
  latest_version: string;
  latest_version_code: number;
  /** Bunun altındaki uygulama güncellenmeden kullanılamaz. */
  min_version: string;
}

export interface SiteInfo {
  training_mode: boolean;
  /** Yayındaki Android uygulaması; yayınlanmamışsa null. */
  mobile_app: MobileAppVersion | null;
}

/** Ortam ve uygulama sürümü; giriş gerektirmez. */
export function fetchSiteInfo(): Promise<SiteInfo> {
  return api.get<SiteInfo>("/site/");
}

/** Yayındaki APK; herkese açık (giriş gerekmez). */
export const DOWNLOAD_PATH = "/api/v1/mobile-app/download/";
