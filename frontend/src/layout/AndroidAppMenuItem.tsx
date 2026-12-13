import { Menu } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconBrandAndroid } from "@tabler/icons-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { getErrorMessage } from "../api/client";
import { createMobileAppLink, fetchSiteInfo } from "../api/site";
import { tr } from "../i18n/tr";

/**
 * Kullanıcı menüsünde "Android uygulamasını indir": yayınlanmış sürüm varsa görünür. Sunucu
 * kişiye bağlı, 10 dakikalık bir bağlantı verir; tarayıcı APK'yı indirir.
 */
export function AndroidAppMenuItem() {
  const { data } = useQuery({
    queryKey: ["site-info"],
    queryFn: fetchSiteInfo,
    staleTime: Infinity,
    retry: false,
  });
  const download = useMutation({
    mutationFn: createMobileAppLink,
    onSuccess: (link) => window.location.assign(link.url),
    onError: (err) => notifications.show({ color: "red", message: getErrorMessage(err) }),
  });
  const app = data?.mobile_app;
  if (!app) return null;
  return (
    <Menu.Item
      leftSection={<IconBrandAndroid size={18} />}
      onClick={() => download.mutate()}
      disabled={download.isPending}
      py="sm"
    >
      {tr.layout.androidApp(app.latest_version)}
    </Menu.Item>
  );
}
