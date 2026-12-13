// Satış siparişleri (durum takibi, salt okunur): açık / tümü, yalnız eksikli, arama; ayrıntıda
// satırların rezerve / planlanan / sevk edilen / eksik miktarı ve sevkiyatlar. Sipariş girişi ve
// onayı web'dedir (A13).
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import {
  getSalesOrder,
  listSalesOrders,
  OPEN_ORDER_STATUSES,
  type SalesOrder,
  type SalesOrderStatus,
} from "../../api/salesOrders";
import { Screen } from "../../components/Screen";
import { Card, Chip, Empty, Notice } from "../../components/ui";
import { formatDate, formatDateTime, formatFixed, formatQuantity } from "../../format";
import { t } from "../../strings";
import { colors, radius } from "../../theme";
import { useLoad } from "../../useLoad";

const m = t.mg;

const ALL_STATUSES: SalesOrderStatus[] = [];

function Badge({ text, danger }: { text: string; danger?: boolean }) {
  return (
    <View style={[styles.badge, danger && styles.badgeDanger]}>
      <Text style={[styles.badgeText, danger && styles.danger]}>{text}</Text>
    </View>
  );
}

export function SalesOrdersScreen({
  onOpen,
  onBack,
  onSessionLost,
}: {
  onOpen: (id: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [shortage, setShortage] = useState(false);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const load = useMemo(
    () => () =>
      listSalesOrders({
        statuses: onlyOpen ? OPEN_ORDER_STATUSES : ALL_STATUSES,
        search,
        hasShortage: shortage,
      }),
    [onlyOpen, search, shortage],
  );
  const orders = useLoad(load, onSessionLost);
  const rows = orders.data?.results ?? [];

  return (
    <Screen
      title={m.salesOrders}
      subtitle={m.title}
      onBack={onBack}
      refreshing={orders.loading}
      onRefresh={orders.reload}
    >
      <View style={styles.chips}>
        <Chip
          label={m.open}
          selected={onlyOpen}
          onPress={() => setOnlyOpen(true)}
          testID="so-open"
        />
        <Chip
          label={m.all}
          selected={!onlyOpen}
          onPress={() => setOnlyOpen(false)}
          testID="so-all"
        />
        <Chip
          label={m.onlyShortage}
          selected={shortage}
          onPress={() => setShortage((v) => !v)}
          testID="so-shortage"
        />
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={m.searchOrders}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        autoCorrect={false}
        style={styles.input}
        accessibilityLabel={m.searchOrders}
        testID="so-search"
      />
      {orders.error ? <Notice tone="error">{orders.error}</Notice> : null}
      {orders.data && rows.length === 0 ? (
        <Empty icon="document-outline" text={m.noOrders} />
      ) : null}
      {rows.map((order) => (
        <OrderCard key={order.id} order={order} onOpen={() => onOpen(order.id)} />
      ))}
      {orders.data && orders.data.count > rows.length ? (
        <Text style={styles.muted}>{m.more(orders.data.count - rows.length)}</Text>
      ) : null}
    </Screen>
  );
}

function dates(order: SalesOrder) {
  return m.orderDates(
    formatDate(order.order_date),
    formatDate(order.requested_delivery_date),
    formatDate(order.promised_date),
  );
}

function OrderCard({ order, onOpen }: { order: SalesOrder; onOpen: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onOpen}
      testID={`so-${order.id}`}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      <Card style={styles.card}>
        <View style={styles.rowTop}>
          <Text style={styles.title}>{order.number}</Text>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </View>
        <Text style={styles.body}>{`${order.customer_code} - ${order.customer_name}`}</Text>
        <Text style={styles.muted}>{dates(order)}</Text>
        <View style={styles.chips}>
          <Badge text={m.orderStatus[order.status] ?? order.status_display} />
          {order.has_shortage ? <Badge text={m.shortageBadge} danger /> : null}
        </View>
      </Card>
    </Pressable>
  );
}

export function SalesOrderScreen({
  id,
  onBack,
  onSessionLost,
}: {
  id: number;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const load = useCallback(() => getSalesOrder(id), [id]);
  const order = useLoad(load, onSessionLost);
  const doc = order.data;
  return (
    <Screen
      title={doc?.number ?? m.salesOrders}
      subtitle={doc ? (m.orderStatus[doc.status] ?? doc.status_display) : m.title}
      onBack={onBack}
      refreshing={order.loading}
      onRefresh={order.reload}
    >
      {order.error ? <Notice tone="error">{order.error}</Notice> : null}
      {doc ? (
        <>
          <Card style={styles.card} testID="so-header">
            <Text style={styles.title}>{`${doc.customer_code} - ${doc.customer_name}`}</Text>
            <Text style={styles.muted}>{dates(doc)}</Text>
            {doc.customer_po_no ? (
              <Text style={styles.muted}>{m.customerPo(doc.customer_po_no)}</Text>
            ) : null}
            {doc.delivery_address ? (
              <Text style={styles.muted}>{m.address(doc.delivery_address)}</Text>
            ) : null}
            {doc.notes ? <Text style={styles.muted}>{m.notes(doc.notes)}</Text> : null}
            {doc.cancel_reason ? (
              <Text style={[styles.muted, styles.danger]}>{m.cancelReason(doc.cancel_reason)}</Text>
            ) : null}
            {doc.has_shortage ? (
              <View style={styles.chips}>
                <Badge text={m.shortageBadge} danger />
              </View>
            ) : null}
          </Card>
          <Text style={styles.heading}>{m.linesTitle}</Text>
          {doc.lines.map((line) => {
            const unit = line.base_unit_code ?? line.unit_code;
            const q = (value: string | null | undefined) => formatQuantity(value ?? "0") || "0";
            return (
              <Card key={line.id} style={styles.card} testID={`so-line-${line.id}`}>
                <Text style={styles.body}>{`${line.product_code} - ${line.product_name}`}</Text>
                <Text style={styles.muted}>
                  {m.lineQty(formatQuantity(line.quantity), line.unit_code)}
                </Text>
                <Text style={styles.muted}>
                  {`${m.lineProgress(q(line.reserved_quantity), q(line.planned_quantity), q(line.shipped_quantity))} ${unit}`}
                </Text>
                {Number(line.shortage_quantity ?? 0) > 0 ? (
                  <Text style={[styles.muted, styles.danger]}>
                    {m.lineShortage(`${q(line.shortage_quantity)} ${unit}`)}
                  </Text>
                ) : null}
                {line.line_total ? (
                  <Text style={styles.muted}>
                    {`${formatFixed(line.line_total, 2)} ${line.currency ?? ""}`.trim()}
                  </Text>
                ) : null}
              </Card>
            );
          })}
          {doc.totals.length ? (
            <Card style={styles.card}>
              <Text style={styles.heading}>{m.totalsTitle}</Text>
              {doc.totals.map((total) => (
                <Text key={total.currency} style={styles.body}>
                  {`${formatFixed(total.amount, 2)} ${total.currency}`}
                </Text>
              ))}
            </Card>
          ) : null}
          <Text style={styles.heading}>{m.shipmentsTitleOrder}</Text>
          {doc.shipments.length === 0 ? <Text style={styles.muted}>{m.none}</Text> : null}
          {doc.shipments.map((s) => (
            <Card key={s.id} style={styles.card} testID={`so-shipment-${s.id}`}>
              <View style={styles.rowTop}>
                <Text style={styles.title}>{s.number}</Text>
                <Badge text={s.status_display} />
              </View>
              <Text style={styles.muted}>
                {m.shipmentInfo(
                  s.dispatched_at ? formatDateTime(s.dispatched_at) : formatDate(s.planned_date),
                  s.vehicle_plate,
                )}
              </Text>
            </Card>
          ))}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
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
  card: { gap: 4 },
  rowTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  heading: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 4 },
  title: { color: colors.text, fontSize: 17, fontWeight: "700" },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  danger: { color: colors.danger },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHigh,
  },
  badgeDanger: { backgroundColor: colors.dangerBg },
  badgeText: { color: colors.text, fontSize: 12, fontWeight: "600" },
  pressed: { opacity: 0.75 },
});
