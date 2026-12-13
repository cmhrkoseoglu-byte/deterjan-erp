import { Menu } from "@mantine/core";
import { IconBrandAndroid } from "@tabler/icons-react";
import { MOBILE_APP_DOWNLOAD_URL } from "../api/site";
import { useMobileApp } from "../components/site/useMobileApp";
import { tr } from "../i18n/tr";

/** Kullanıcı menüsünde "Android uygulamasını indir": yayınlanmış sürüm varsa görünür. */
export function AndroidAppMenuItem() {
  const app = useMobileApp();
  if (!app) return null;
  return (
    <Menu.Item
      component="a"
      href={MOBILE_APP_DOWNLOAD_URL}
      download
      leftSection={<IconBrandAndroid size={18} />}
      py="sm"
    >
      {tr.layout.androidApp(app.latest_version)}
    </Menu.Item>
  );
}
