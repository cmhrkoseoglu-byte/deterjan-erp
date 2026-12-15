// Panolar: rolüne açık panolar (sunucu listesi) arasında seçim; veri dakikada bir yenilenir
// (web'deki Panolar ve raporlar > Panolar ile aynı).
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  getDashboard,
  listDashboards,
  type DashboardCode,
  type DashboardData,
} from "../../api/reporting";
import type { CurrentUser } from "../../api/types";
import { Screen } from "../../components/Screen";
import { Chip, Empty, Notice } from "../../components/ui";
import { formatDateTime } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import {
  LabView,
  ManagementView,
  ProductionView,
  ShippingView,
  WarehouseView,
} from "./DashboardViews";

const REFRESH_MS = 60_000;

export function DashboardsScreen({
  user,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const list = useLoad(listDashboards, onSessionLost);
  const [selected, setSelected] = useState<DashboardCode | null>(null);
  const dashboards = list.data ?? [];
  const code = selected ?? dashboards[0]?.code ?? null;
  const load = useMemo(() => (code ? () => getDashboard(code) : null), [code]);
  const board = useLoad(load, onSessionLost, REFRESH_MS);

  return (
    <Screen
      title={t.mg.dashboards}
      subtitle={t.mg.title}
      onBack={onBack}
      refreshing={list.loading || board.loading}
      onRefresh={() => (code ? board.reload() : list.reload())}
    >
      {list.error ? <Notice tone="error">{list.error}</Notice> : null}
      {list.data && dashboards.length === 0 ? (
        <Empty icon="bar-chart-outline" text={t.mg.noDashboard} />
      ) : null}
      {dashboards.length > 1 ? (
        <View style={styles.chips}>
          {dashboards.map((d) => (
            <Chip
              key={d.code}
              label={d.title}
              selected={d.code === code}
              onPress={() => setSelected(d.code)}
              testID={`dashboard-${d.code}`}
            />
          ))}
        </View>
      ) : null}
      {board.loadedAt ? (
        <Text style={styles.muted}>{t.mg.asOf(formatDateTime(board.loadedAt.toISOString()))}</Text>
      ) : null}
      {board.error ? <Notice tone="error">{board.error}</Notice> : null}
      {code && board.data ? <Body code={code} data={board.data} user={user} /> : null}
    </Screen>
  );
}

function Body({
  code,
  data,
  user,
}: {
  code: DashboardCode;
  data: DashboardData[DashboardCode];
  user: CurrentUser;
}) {
  // Kod değişince eski panonun verisi bir an kalabilir: verinin biçimi koda uymuyorsa çizilmez.
  switch (code) {
    case "management":
      return "approvals" in data ? <ManagementView data={data} user={user} /> : null;
    case "warehouse":
      return "production_prep" in data ? <WarehouseView data={data} /> : null;
    case "lab":
      return "by_stage" in data ? <LabView data={data} /> : null;
    case "production":
      return "tanks" in data ? <ProductionView data={data} /> : null;
    case "shipping":
      return "status_counts" in data ? <ShippingView data={data} /> : null;
  }
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  muted: { color: colors.muted, fontSize: 13 },
});
