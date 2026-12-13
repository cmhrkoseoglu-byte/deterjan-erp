import { api } from "./client";

export interface MobileAppVersion {
  latest_version: string;
  latest_version_code: number;
  /** Bunun altındaki uygulama güncellenmeden kullanılamaz. */
  min_version: string;
}

export interface SiteInfo {
  /** Eğitim ortamı: demo veri; her ekranda uyarı şeridi gösterilir. */
  training_mode: boolean;
  /** Yayındaki Android uygulaması; yayınlanmamışsa null. */
  mobile_app: MobileAppVersion | null;
}

/** Ortam bilgisi; giriş gerektirmez. */
export async function fetchSiteInfo(): Promise<SiteInfo> {
  const { data } = await api.get<SiteInfo>("/site/");
  return data;
}

export interface MobileAppLink {
  /** 10 dakika geçerli, kişiye bağlı indirme bağlantısı (göreli yol). */
  url: string;
  expires_in: number;
  version: string;
}

export async function createMobileAppLink(): Promise<MobileAppLink> {
  const { data } = await api.post<MobileAppLink>("/mobile-app/link/");
  return data;
}
