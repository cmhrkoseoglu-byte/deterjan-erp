// Üretim emirleri (web'deki Üretim > Üretim emirleri sekmesi): durum ve arama süzgeci, yeni emir.
import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { can } from "../../access";
import { searchOrders, type OrderStatus } from "../../api/production";
import type { CurrentUser } from "../../api/types";
import { Screen } from "../../components/Screen";
import { Button, Card, Empty, Notice } from "../../components/ui";
import { formatDate, formatQuantity } from "../../format";
import { t } from "../../strings";
import { colors, radius } from "../../theme";
import { useLoad } from "../../useLoad";
import { Badge } from "../quality/badges";
import { ChipRow } from "../quality/ChipRow";

const s = t.po;
const STATUSES = Object.keys(s.orderStatus) as OrderStatus[];

export function OrderStatusBadge({ status, label }: { status: OrderStatus; label?: string }) {
  const tone =
    status === "CANCELLED"
      ? "danger"
      : status === "DRAFT" || status === "QC_PENDING"
        ? "warning"
        : status === "COMPLETED"
          ? "neutral"
          : "accent";
  return <Badge text={label ?? s.orderStatus[status] ?? status} tone={tone} />;
}

export function OrdersScreen({
  user,
  onOpen,
  onNew,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onOpen: (id: number) => void;
  onNew: () => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [status, setStatus] = useState<OrderStatus | null>(null);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const load = useMemo(() => () => searchOrders({ status, search }), [status, search]);
  const orders = useLoad(load, onSessionLost);
  const rows = orders.data?.results ?? [];

  return (
    <Screen
      title={s.orders}
      subtitle={t.pr.title}
      onBack={onBack}
      refreshing={orders.loading}
      onRefresh={orders.reload}
    >
      {can(user, "production.orders", "change") ? (
        <Button title={s.newOrder} icon="add" onPress={onNew} testID="po-new" />
      ) : null}
      <ChipRow
        all={s.allStatuses}
        values={STATUSES}
        labels={s.orderStatus}
        value={status}
        onChange={setStatus}
        testID="po-status"
      />
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={s.search}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        autoCorrect={false}
        style={styles.input}
        accessibilityLabel={s.search}
        testID="po-search"
      />
      {orders.error ? <Notice tone="error">{orders.error}</Notice> : null}
      {orders.data && rows.length === 0 ? <Empty icon="flask-outline" text={t.st.noRows} /> : null}
      {rows.map((row) => (
        <Pressable
          key={row.id}
          accessibilityRole="button"
          onPress={() => onOpen(row.id)}
          testID={`po-${row.id}`}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <Card style={styles.card}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <View style={styles.badges}>
                  <Text style={styles.number}>{row.number}</Text>
                  <OrderStatusBadge status={row.status} label={row.status_display} />
                </View>
                <Text style={styles.title}>{`${row.product_code} - ${row.product_name}`}</Text>
                <Text style={styles.muted}>
                  {t.pr.orderLine(
                    formatQuantity(row.planned_quantity),
                    row.unit_code,
                    formatDate(row.planned_date),
                  )}
                  {row.equipment_code ? ` · ${row.equipment_code}` : ""}
                  {` · ${s.priority[row.priority] ?? row.priority_display}`}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </View>
          </Card>
        </Pressable>
      ))}
      {orders.data && orders.data.count > rows.length ? (
        <Text style={styles.muted}>{t.st.more(orders.data.count - rows.length)}</Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  card: { gap: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  badges: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  number: { color: colors.accent, fontSize: 15, fontWeight: "700" },
  title: { color: colors.text, fontSize: 16, fontWeight: "600" },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  input: {
    height: 52,
    borderRadius: radius.field,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: 20,
  },
  pressed: { opacity: 0.75 },
});
