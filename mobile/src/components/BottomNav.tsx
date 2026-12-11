// Altta yüzen hap menü (uygulamanın ana gezintisi).
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../strings";
import { colors, radius } from "../theme";
import { IconButton, type IconName } from "./ui";

export type Tab = "home" | "tasks" | "scan" | "notifications" | "account";

const ITEMS: { tab: Tab; icon: IconName; activeIcon: IconName; label: string }[] = [
  { tab: "home", icon: "home-outline", activeIcon: "home", label: t.nav.home },
  { tab: "tasks", icon: "clipboard-outline", activeIcon: "clipboard", label: t.nav.tasks },
  { tab: "scan", icon: "barcode-outline", activeIcon: "barcode", label: t.nav.scan },
  {
    tab: "notifications",
    icon: "notifications-outline",
    activeIcon: "notifications",
    label: t.nav.notifications,
  },
  { tab: "account", icon: "person-outline", activeIcon: "person", label: t.nav.account },
];

export function BottomNav({
  active,
  unread,
  onSelect,
}: {
  active: Tab;
  unread: number;
  onSelect: (tab: Tab) => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { bottom: insets.bottom + 16 }]} pointerEvents="box-none">
      <View style={styles.nav} accessibilityRole="tablist">
        {ITEMS.map((item) => (
          <IconButton
            key={item.tab}
            icon={active === item.tab ? item.activeIcon : item.icon}
            label={item.label}
            active={active === item.tab}
            badge={item.tab === "notifications" ? unread : undefined}
            onPress={() => onSelect(item.tab)}
            testID={`nav-${item.tab}`}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  nav: {
    flexDirection: "row",
    gap: 10,
    padding: 8,
    borderRadius: radius.pill,
    backgroundColor: "rgba(28,28,30,0.94)",
    borderWidth: 1,
    borderColor: colors.border,
  },
});
