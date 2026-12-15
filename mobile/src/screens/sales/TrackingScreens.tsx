// Müşteri sipariş takibi (web'deki Sevkiyat > Sipariş takibi ve Müşteriler sekmeleri): açık
// siparişi olan müşteriler (geciken süzgeci, arama); müşteride kart, takipteki siparişler (vade,
// gecikme, satır ilerlemesi, sevkiyatlar) ve sevk edilen lotlar. Cari bakiye cari ekranındadır.
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  getCustomer,
  listCustomerTracking,
  listShippedLots,
  listTrackedOrders,
  type ShippedLot,
  type TrackedOrder,
} from "../../api/salesOrders";
import type { CurrentUser } from "../../api/types";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Empty, Notice } from "../../components/ui";
import { formatDate, formatDateTime, formatFixed, formatQuantity, todayIso } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { listStyles } from "../filling/FillOrdersScreen";
import { Badge } from "../quality/badges";

const k = t.trk;
const DUE_SOON_DAYS = 7;

/** `YYYY-MM-DD` tarihine gün ekler. */
export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function TrackingScreen({
  onOpen,
  onBack,
  onSessionLost,
}: {
  onOpen: (customerId: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [late, setLate] = useState(false);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const load = useMemo(() => () => listCustomerTracking({ search, late }), [search, late]);
  const customers = useLoad(load, onSessionLost);
  const rows = customers.data?.results ?? [];

  return (
    <Screen
      title={k.title}
      subtitle={t.sh.title}
      onBack={onBack}
      refreshing={customers.loading}
      onRefresh={customers.reload}
    >
      <Text style={styles.muted}>{k.intro}</Text>
      <View style={styles.chips}>
        <Chip
          label={k.onlyLate}
          selected={late}
          onPress={() => setLate((v) => !v)}
          testID="trk-late"
        />
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={k.search}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        autoCorrect={false}
        style={listStyles.input}
        accessibilityLabel={k.search}
        testID="trk-search"
      />
      {customers.error ? <Notice tone="error">{customers.error}</Notice> : null}
      {customers.data && rows.length === 0 ? (
        <Empty icon="people-outline" text={k.noCustomers} />
      ) : null}
      {rows.map((row) => (
        <Pressable
          key={row.id}
          accessibilityRole="button"
          onPress={() => onOpen(row.id)}
          testID={`trk-${row.id}`}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <Card style={styles.card}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text style={styles.title}>{`${row.code} - ${row.name}`}</Text>
                <Text style={styles.muted}>
                  {k.counts(row.open_orders, row.late_orders, row.due_soon)}
                </Text>
                {row.max_days_late ? (
                  <Text style={[styles.muted, styles.danger]}>{k.maxLate(row.max_days_late)}</Text>
                ) : row.oldest_due_date ? (
                  <Text style={styles.muted}>{k.oldestDue(formatDate(row.oldest_due_date))}</Text>
                ) : null}
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </View>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

export function CustomerTrackingScreen({
  id,
  user,
  onOpenOrder,
  onBack,
  onSessionLost,
}: {
  id: number;
  user: CurrentUser;
  onOpenOrder: (orderId: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [late, setLate] = useState(false);
  const [dueThisWeek, setDueThisWeek] = useState(false);
  const [includeFinished, setIncludeFinished] = useState(false);
  const [expanded, setExpanded] = useState<number[]>([]);
  const loadCustomer = useCallback(() => getCustomer(id), [id]);
  const customer = useLoad(loadCustomer, onSessionLost);
  const loadOrders = useMemo(
    () => () =>
      listTrackedOrders({
        customer: id,
        late,
        dueBefore: dueThisWeek ? addDays(todayIso(), DUE_SOON_DAYS) : undefined,
        includeFinished,
      }),
    [id, late, dueThisWeek, includeFinished],
  );
  const orders = useLoad(loadOrders, onSessionLost);
  const rows = orders.data?.results ?? [];
  const card = customer.data;
  const toggle = (orderId: number) =>
    setExpanded((ids) =>
      ids.includes(orderId) ? ids.filter((item) => item !== orderId) : [...ids, orderId],
    );

  return (
    <Screen
      title={card?.name ?? k.customerCard}
      subtitle={k.title}
      onBack={onBack}
      refreshing={orders.loading}
      onRefresh={() => {
        customer.reload();
        orders.reload();
      }}
    >
      {customer.error ? <Notice tone="error">{customer.error}</Notice> : null}
      {card ? (
        <Card style={styles.card} testID="trk-card">
          <Text style={styles.title}>{k.customerCard}</Text>
          <Text style={styles.muted}>{k.code(card.code)}</Text>
          {card.tax_number ? (
            <Text style={styles.muted}>{k.taxNumber(card.tax_number)}</Text>
          ) : null}
          {card.contact_person ? (
            <Text style={styles.muted}>{k.contact(card.contact_person)}</Text>
          ) : null}
          {card.phone ? <Text style={styles.muted}>{k.phone(card.phone)}</Text> : null}
          {card.email ? <Text style={styles.muted}>{k.email(card.email)}</Text> : null}
          {card.address ? <Text style={styles.muted}>{k.address(card.address)}</Text> : null}
          {card.min_remaining_shelf_life_days ? (
            <Text style={styles.muted}>{k.shelfLife(card.min_remaining_shelf_life_days)}</Text>
          ) : null}
        </Card>
      ) : null}

      <Text style={styles.heading}>{k.orders}</Text>
      <View style={styles.chips}>
        <Chip
          label={k.onlyLate}
          selected={late}
          onPress={() => setLate((v) => !v)}
          testID="trko-late"
        />
        <Chip
          label={k.dueThisWeek}
          selected={dueThisWeek}
          onPress={() => setDueThisWeek((v) => !v)}
          testID="trko-week"
        />
        <Chip
          label={k.includeFinished}
          selected={includeFinished}
          onPress={() => setIncludeFinished((v) => !v)}
          testID="trko-finished"
        />
      </View>
      {orders.error ? <Notice tone="error">{orders.error}</Notice> : null}
      {orders.data && rows.length === 0 ? <Text style={styles.muted}>{k.noOrders}</Text> : null}
      {rows.map((order) => (
        <TrackedOrderCard
          key={order.id}
          order={order}
          expanded={expanded.includes(order.id)}
          onToggle={() => toggle(order.id)}
          onOpen={() => onOpenOrder(order.id)}
        />
      ))}

      {can(user, "sales.shipped_lots") ? (
        <ShippedLots customer={id} onSessionLost={onSessionLost} />
      ) : null}
    </Screen>
  );
}

function TrackedOrderCard({
  order,
  expanded,
  onToggle,
  onOpen,
}: {
  order: TrackedOrder;
  expanded: boolean;
  onToggle: () => void;
  onOpen: () => void;
}) {
  return (
    <Card style={[styles.card, order.is_late && styles.lateCard]} testID={`trko-${order.id}`}>
      <View style={styles.badges}>
        <Text style={styles.number}>{order.number}</Text>
        <Badge text={order.status_display} tone="neutral" />
        {order.is_late && order.days_late ? (
          <Badge text={k.daysLate(order.days_late)} tone="danger" />
        ) : null}
      </View>
      <Text style={styles.muted}>
        {order.due_date ? k.due(formatDate(order.due_date)) : k.noDueDate}
        {order.customer_po_no ? ` · ${order.customer_po_no}` : ""}
        {order.totals.length
          ? ` · ${order.totals.map((total) => `${formatFixed(total.amount, 2)} ${total.currency}`).join(" + ")}`
          : ""}
      </Text>
      {order.lines.map((line) => (
        <Text key={line.id} style={styles.body}>
          {`${line.product_code}: ${k.lineProgress(formatQuantity(line.shipped_in_unit) || "0", formatQuantity(line.quantity), line.unit_code)}`}
        </Text>
      ))}
      {expanded ? (
        <View style={styles.detail} testID={`trko-lines-${order.id}`}>
          {order.lines.map((line) => (
            <Text key={line.id} style={styles.muted}>
              {`${line.product_code} - ${line.product_name}: ${k.lineDetail(
                formatQuantity(line.planned_quantity ?? "0") || "0",
                formatQuantity(line.remaining_quantity) || "0",
                line.base_unit_code,
              )}`}
            </Text>
          ))}
          <Text style={styles.body}>{k.shipments}</Text>
          {order.shipments.length === 0 ? <Text style={styles.muted}>{t.mg.none}</Text> : null}
          {order.shipments.map((shipment) => (
            <Text key={shipment.id} style={styles.muted}>
              {`${shipment.number} · ${shipment.status_display} · ${formatDate(
                shipment.dispatched_at ?? shipment.planned_date,
              )}`}
            </Text>
          ))}
        </View>
      ) : null}
      <View style={styles.actions}>
        <Button
          title={expanded ? k.hideLines : k.showLines}
          variant="secondary"
          onPress={onToggle}
          testID={`trko-toggle-${order.id}`}
        />
        <Button
          title={k.openOrder}
          variant="secondary"
          onPress={onOpen}
          testID={`trko-open-${order.id}`}
        />
      </View>
    </Card>
  );
}

function ShippedLots({
  customer,
  onSessionLost,
}: {
  customer: number;
  onSessionLost: (error: unknown) => void;
}) {
  const [rows, setRows] = useState<ShippedLot[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    listShippedLots(customer, page)
      .then((data) => {
        if (!alive) return;
        setRows((current) => (page === 1 ? data.results : [...current, ...data.results]));
        setHasMore(Boolean(data.next));
        setLoaded(true);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        if (isUnauthenticated(err)) onSessionLost(err);
        else setError(errorMessage(err));
      });
    return () => {
      alive = false;
    };
  }, [customer, page, onSessionLost]);

  return (
    <>
      <Text style={styles.heading}>{k.shippedLots}</Text>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {loaded && rows.length === 0 ? <Text style={styles.muted}>{k.noShippedLots}</Text> : null}
      {rows.map((row) => (
        <Card key={row.id} style={styles.card} testID={`trk-lot-${row.id}`}>
          <Text style={styles.body}>{`${row.lot_no} · ${row.shipment_number}`}</Text>
          <Text style={styles.muted}>
            {k.shippedLotLine(
              row.product_code,
              formatQuantity(row.quantity),
              row.dispatched_at ? formatDateTime(row.dispatched_at) : row.order_number,
            )}
          </Text>
        </Card>
      ))}
      {hasMore ? (
        <Button
          title={k.more}
          variant="secondary"
          onPress={() => setPage((value) => value + 1)}
          testID="trk-lots-more"
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  flex: { flex: 1, gap: 4 },
  card: { gap: 4 },
  lateCard: { borderColor: colors.danger },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  badges: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  detail: { gap: 4, paddingTop: 4 },
  number: { color: colors.accent, fontSize: 15, fontWeight: "700" },
  title: { color: colors.text, fontSize: 16, fontWeight: "600" },
  heading: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 4 },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  danger: { color: colors.danger },
  pressed: { opacity: 0.75 },
});
