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

export interface MobileAppLink {
  /** 10 dakika geçerli, kişiye bağlı indirme bağlantısı (göreli yol). */
  url: string;
  expires_in: number;
  version: string;
}

/** Ortam ve uygulama sürümü; giriş gerektirmez. */
export function fetchSiteInfo(): Promise<SiteInfo> {
  return api.get<SiteInfo>("/site/");
}

export function createDownloadLink(): Promise<MobileAppLink> {
  return api.post<MobileAppLink>("/mobile-app/link/");
}
