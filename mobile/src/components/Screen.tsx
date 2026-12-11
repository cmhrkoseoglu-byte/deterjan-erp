// Ekran iskeleti: yeşil ışıma, durum çubuğu boşluğu, aşağı çekip yenileme, alttaki menü payı.
import type { ReactNode } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../theme";
import { t } from "../strings";
import { Glow, IconButton } from "./ui";

export function Screen({
  title,
  subtitle,
  right,
  refreshing,
  onRefresh,
  withNav = true,
  onBack,
  children,
}: {
  title?: string;
  subtitle?: string;
  /** Başlığın sağındaki düğmeler. */
  right?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Altta yüzen menü var mı (içerik altına boşluk bırakılır)? */
  withNav?: boolean;
  /** Alt sayfa: başlığın solunda geri düğmesi. */
  onBack?: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.flex}>
      <Glow />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.container,
          { paddingTop: insets.top + 20, paddingBottom: withNav ? 120 : 32 },
        ]}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={Boolean(refreshing)}
              onRefresh={onRefresh}
              colors={[colors.accent]}
              progressBackgroundColor={colors.surface}
            />
          ) : undefined
        }
      >
        {title ? (
          <View style={styles.header}>
            {onBack ? (
              <IconButton icon="arrow-back" label={t.common.back} onPress={onBack} testID="back" />
            ) : null}
            <View style={styles.flex}>
              {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
              <Text style={styles.title} accessibilityRole="header">
                {title}
              </Text>
            </View>
            {right}
          </View>
        ) : null}
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { paddingHorizontal: 20, gap: 16, width: "100%", maxWidth: 720, alignSelf: "center" },
  header: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8 },
  subtitle: { fontSize: 14, color: "rgba(255,255,255,0.8)" },
  title: { fontSize: 28, fontWeight: "600", color: colors.text },
});
