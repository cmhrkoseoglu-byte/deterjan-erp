// Sürüm denetimi ve güncelleme (docs/plan/ANDROID-uygulama.md A9). Sunucu `/site/` yanıtında son
// ve en düşük sürümü söyler; uygulama açılışta ve öne gelince (en çok 10 dakikada bir) bakar.
// İndirme: sunucudan kişiye bağlı 10 dakikalık bağlantı alınır ve telefonun tarayıcısında açılır;
// APK'yı tarayıcı indirir, kurulumu Android sorar (uygulamaya ek izin gerekmez).
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AppState, Linking } from "react-native";
import { errorMessage } from "./api/client";
import { createDownloadLink, fetchSiteInfo, type MobileAppVersion } from "./api/site";
import { APP_VERSION, SERVER_URL } from "./config";

export const CHECK_INTERVAL_MS = 10 * 60 * 1000;

export type UpdateStatus = "current" | "available" | "required";

/** "1.2.3" → [1, 2, 3]; biçim dışı parça 0 sayılır. */
function parts(version: string): number[] {
  return version.split(".").map((part) => Number.parseInt(part, 10) || 0);
}

export function compareVersions(a: string, b: string): number {
  const left = parts(a);
  const right = parts(b);
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff < 0 ? -1 : 1;
  }
  return 0;
}

export function updateStatus(current: string, info: MobileAppVersion | null): UpdateStatus {
  if (!info) return "current";
  if (compareVersions(current, info.min_version) < 0) return "required";
  if (compareVersions(current, info.latest_version) < 0) return "available";
  return "current";
}

interface UpdateState {
  status: UpdateStatus;
  latest: string | null;
  downloading: boolean;
  error: string;
  /** İndirme bağlantısını alıp tarayıcıda açar (giriş gerektirir). */
  download: () => Promise<void>;
}

const UpdateContext = createContext<UpdateState>({
  status: "current",
  latest: null,
  downloading: false,
  error: "",
  download: async () => undefined,
});

export function UpdateProvider({
  children,
  appVersion = APP_VERSION,
}: {
  children: ReactNode;
  appVersion?: string;
}) {
  const [info, setInfo] = useState<MobileAppVersion | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const lastCheck = useRef(0);

  const check = useCallback(() => {
    lastCheck.current = Date.now();
    // Ağ yoksa sessizce geçilir; bir sonraki öne gelişte yeniden bakılır.
    fetchSiteInfo().then(
      (site) => setInfo(site.mobile_app),
      () => undefined,
    );
  }, []);

  useEffect(() => {
    check();
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active" && Date.now() - lastCheck.current >= CHECK_INTERVAL_MS) check();
    });
    return () => sub.remove();
  }, [check]);

  const download = useCallback(async () => {
    setDownloading(true);
    setError("");
    try {
      const link = await createDownloadLink();
      await Linking.openURL(`${SERVER_URL}${link.url}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setDownloading(false);
    }
  }, []);

  return (
    <UpdateContext.Provider
      value={{
        status: updateStatus(appVersion, info),
        latest: info?.latest_version ?? null,
        downloading,
        error,
        download,
      }}
    >
      {children}
    </UpdateContext.Provider>
  );
}

export function useUpdate(): UpdateState {
  return useContext(UpdateContext);
}
