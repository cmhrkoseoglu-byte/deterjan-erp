// Sevkiyatlar (web'deki Sevkiyat > Sevkiyatlar sekmesi): açık / tüm durumlar, arama. Sevkiyat
// siparişten planlanır (Satış siparişleri > sipariş > Sevkiyat planla).
import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { OPEN_SHIPMENT_STATUSES, searchShipments, type ShipmentStatus } from "../../api/sales";
import { Screen } from "../../components/Screen";
import { Card, Chip, Empty, Notice } from "../../components/ui";
import { formatDate } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { listStyles } from "../filling/FillOrdersScreen";
import { Badge } from "../quality/badges";

const ALL: ShipmentStatus[] = [];

export function ShipmentsScreen({
  onOpen,
  onBack,
  onSessionLost,
}: {
  onOpen: (id: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const load = useMemo(
    () => () => searchShipments({ statuses: onlyOpen ? OPEN_SHIPMENT_STATUSES : ALL, search }),
    [onlyOpen, search],
  );
  const shipments = useLoad(load, onSessionLost);
  const rows = shipments.data?.results ?? [];

  return (
    <Screen
      title={t.sh.shipments}
      subtitle={t.sh.title}
      onBack={onBack}
      refreshing={shipments.loading}
      onRefresh={shipments.reload}
    >
      <View style={styles.chips}>
        <Chip
          label={t.sh.openOnly}
          selected={onlyOpen}
          onPress={() => setOnlyOpen(true)}
          testID="shl-open"
        />
        <Chip
          label={t.sh.all}
          selected={!onlyOpen}
          onPress={() => setOnlyOpen(false)}
          testID="shl-all"
        />
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={t.sh.searchShipments}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        autoCorrect={false}
        style={listStyles.input}
        accessibilityLabel={t.sh.searchShipments}
        testID="shl-search"
      />
      {shipments.error ? <Notice tone="error">{shipments.error}</Notice> : null}
      {shipments.data && rows.length === 0 ? <Empty icon="car-outline" text={t.sh.noRows} /> : null}
      {rows.map((row) => (
        <Pressable
          key={row.id}
          accessibilityRole="button"
          onPress={() => onOpen(row.id)}
          testID={`shl-${row.id}`}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <Card style={styles.card}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <View style={styles.badges}>
                  <Text style={styles.number}>{row.number}</Text>
                  <Badge
                    text={row.status_display}
                    tone={
                      row.status === "CANCELLED"
                        ? "danger"
                        : row.status === "DISPATCHED"
                          ? "neutral"
                          : "accent"
                    }
                  />
                </View>
                <Text style={styles.title}>{`${row.customer_code} - ${row.customer_name}`}</Text>
                <Text style={styles.muted}>
                  {t.sh.orderLine(row.order_number, formatDate(row.planned_date))}
                </Text>
                {row.vehicle_plate ? (
                  <Text style={styles.muted}>
                    {t.sh.vehicle(row.vehicle_plate, row.driver_name)}
                  </Text>
                ) : null}
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </View>
          </Card>
        </Pressable>
      ))}
      {shipments.data && shipments.data.count > rows.length ? (
        <Text style={styles.muted}>{t.st.more(shipments.data.count - rows.length)}</Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  flex: { flex: 1, gap: 4 },
  card: { gap: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  badges: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  number: { color: colors.accent, fontSize: 15, fontWeight: "700" },
  title: { color: colors.text, fontSize: 16, fontWeight: "600" },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  pressed: { opacity: 0.75 },
});
