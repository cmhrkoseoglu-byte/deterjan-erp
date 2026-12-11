// Emir listesi (üretim ve dolum): hazırlamada onaylı/hazırlanan, hatta hazır/devam eden emirler.
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { errorMessage, isUnauthenticated } from "../../api/client";
import { listOrders, type OrderRow, type OrderStatus } from "../../api/production";
import { Screen } from "../../components/Screen";
import { Card, Empty, Notice } from "../../components/ui";
import { formatDate, formatQuantity } from "../../format";
import { t } from "../../strings";
import { colors, radius } from "../../theme";

/** Listede bir emir kartı: numara, durum, ürün ve ek satırlar. */
export interface OrderCard {
  id: number;
  number: string;
  status_display: string;
  title: string;
  lines: string[];
}

export function productionCard(order: OrderRow): OrderCard {
  return {
    id: order.id,
    number: order.number,
    status_display: order.status_display,
    title: `${order.product_code} · ${order.product_name}`,
    lines: [
      t.pr.orderLine(
        formatQuantity(order.planned_quantity),
        order.unit_code,
        formatDate(order.planned_date),
      ),
      ...(order.equipment_code ? [t.pr.tank(order.equipment_code)] : []),
    ],
  };
}

export function loadProductionOrders(statuses: OrderStatus[]) {
  return () => listOrders(statuses).then((page) => page.results.map(productionCard));
}

export function OrderList({
  title,
  subtitle,
  load,
  onOpen,
  onBack,
  onSessionLost,
  testID,
  emptyText = t.pr.noOrders,
}: {
  title: string;
  subtitle: string;
  /** Kararlı bir başvuru olmalı (her çizimde yeniden yüklememek için). */
  load: () => Promise<OrderCard[]>;
  onOpen: (id: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
  testID: string;
  emptyText?: string;
}) {
  const [rows, setRows] = useState<OrderCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const fetchRows = useCallback(() => {
    load()
      .then((data) => {
        setRows(data);
        setError("");
      })
      .catch((err: unknown) => {
        if (isUnauthenticated(err)) onSessionLost(err);
        else setError(errorMessage(err));
      })
      .finally(() => setLoading(false));
  }, [load, onSessionLost]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  return (
    <Screen
      title={title}
      subtitle={subtitle}
      onBack={onBack}
      refreshing={loading}
      onRefresh={() => {
        setLoading(true);
        fetchRows();
      }}
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {!loading && !error && rows.length === 0 ? (
        <Empty icon="file-tray-outline" text={emptyText} />
      ) : null}
      {rows.map((order) => (
        <Pressable
          key={order.id}
          accessibilityRole="button"
          onPress={() => onOpen(order.id)}
          testID={`${testID}-${order.id}`}
        >
          <Card style={styles.row}>
            <View style={styles.flex}>
              <View style={styles.top}>
                <Text style={styles.number}>{order.number}</Text>
                <View style={styles.chip}>
                  <Text style={styles.chipText}>{order.status_display}</Text>
                </View>
              </View>
              <Text style={styles.title}>{order.title}</Text>
              {order.lines.map((line) => (
                <Text key={line} style={styles.muted}>
                  {line}
                </Text>
              ))}
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.muted} />
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

export const orderStyles = StyleSheet.create({
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.glass,
  },
  chipText: { color: colors.text, fontSize: 12, fontWeight: "600" },
});

const styles = StyleSheet.create({
  ...orderStyles,
  flex: { flex: 1, gap: 4 },
  row: { flexDirection: "row", alignItems: "center" },
  top: { flexDirection: "row", alignItems: "center", gap: 8 },
  number: { color: colors.accent, fontSize: 14, fontWeight: "700" },
  title: { color: colors.text, fontSize: 17, fontWeight: "600" },
  muted: { color: colors.muted, fontSize: 14 },
});
