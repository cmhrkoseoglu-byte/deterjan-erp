import { useQuery } from "@tanstack/react-query";
import { fetchSiteInfo, type MobileAppVersion } from "../../api/site";

/** Yayındaki Android uygulaması; yayınlanmamışsa null (giriş sayfası ve kullanıcı menüsü). */
export function useMobileApp(): MobileAppVersion | null {
  const { data } = useQuery({
    queryKey: ["site-info"],
    queryFn: fetchSiteInfo,
    staleTime: Infinity,
    retry: false,
  });
  return data?.mobile_app ?? null;
}
