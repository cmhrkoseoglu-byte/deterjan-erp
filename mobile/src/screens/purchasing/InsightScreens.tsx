// Satın alma: beklenen teslimatlar, tedarikçi performansı ve ayarlar (web'deki ilgili sekmeler).
import Ionicons from "@expo/vector-icons/Ionicons";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  getPurchasingSettings,
  getSupplierPerformance,
  listExpectedDeliveries,
  savePurchasingSettings,
  type PurchasingSettings,
} from "../../api/purchasing";
import type { CurrentUser } from "../../api/types";
import { Screen } from "../../components/Screen";
import { Button, Card, Empty, Field, Notice, Success } from "../../components/ui";
import {
  editableQuantity,
  formatDate,
  formatDateTime,
  formatFixed,
  formatQuantity,
  parseDate,
  parseQuantity,
} from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { Badge } from "../quality/badges";

const p = t.pur;

export function DeliveriesScreen({
  user,
  onOpenOrder,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onOpenOrder: (id: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const deliveries = useLoad(listExpectedDeliveries, onSessionLost);
  const rows = deliveries.data ?? [];
  const openOrder = can(user, "purchasing.orders");
  return (
    <Screen
      title={p.deliveries}
      subtitle={p.title}
      onBack={onBack}
      refreshing={deliveries.loading}
      onRefresh={deliveries.reload}
    >
      <Text style={styles.muted}>{p.deliveriesIntro}</Text>
      {deliveries.error ? <Notice tone="error">{deliveries.error}</Notice> : null}
      {deliveries.data && rows.length === 0 ? (
        <Empty icon="cube-outline" text={p.noDeliveries} />
      ) : null}
      {rows.map((row) => (
        <Pressable
          key={row.order_line}
          accessibilityRole={openOrder ? "button" : undefined}
          disabled={!openOrder}
          onPress={() => onOpenOrder(row.order_id)}
          testID={`pd-${row.order_line}`}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <Card style={[styles.card, row.is_late && styles.late]}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <View style={styles.badges}>
                  <Text style={styles.number}>{row.order_number}</Text>
                  {row.is_late ? <Badge text={p.late} tone="danger" /> : null}
                </View>
                <Text style={styles.title}>{row.supplier_name}</Text>
                <Text style={styles.body}>{`${row.material_code} - ${row.material_name}`}</Text>
                <Text style={styles.muted}>
                  {p.deliveryLine(
                    formatDate(row.expected_date),
                    formatQuantity(row.base_quantity),
                    formatQuantity(row.received_quantity) || "0",
                    formatQuantity(row.pending_quantity) || "0",
                    row.base_unit_code,
                  )}
                </Text>
              </View>
              {openOrder ? (
                <Ionicons name="chevron-forward" size={20} color={colors.muted} />
              ) : null}
            </View>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

/** Varsayılan aralık: son 90 gün. */
function defaultRange(): { from: string; to: string } {
  const to = new Date();
  const from = new Date(to.getTime() - 90 * 86_400_000);
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  return { from: formatDate(iso(from)), to: formatDate(iso(to)) };
}

const rate = (value: string | null) => (value === null ? "-" : formatFixed(value, 1));

export function PerformanceScreen({
  onBack,
  onSessionLost,
}: {
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [initial] = useState(defaultRange);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [range, setRange] = useState({
    dateFrom: parseDate(initial.from) ?? undefined,
    dateTo: parseDate(initial.to) ?? undefined,
  });
  const [error, setError] = useState("");
  const load = useMemo(() => () => getSupplierPerformance(range), [range]);
  const performance = useLoad(load, onSessionLost);
  const rows = performance.data ?? [];
  return (
    <Screen
      title={p.performance}
      subtitle={p.title}
      onBack={onBack}
      refreshing={performance.loading}
      onRefresh={performance.reload}
    >
      <Text style={styles.muted}>{p.performanceIntro}</Text>
      <Field
        label={p.dateFrom}
        value={from}
        onChangeText={setFrom}
        keyboardType="numbers-and-punctuation"
        testID="perf-from"
      />
      <Field
        label={p.dateTo}
        value={to}
        onChangeText={setTo}
        keyboardType="numbers-and-punctuation"
        testID="perf-to"
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={p.apply}
        variant="secondary"
        onPress={() => {
          const dateFrom = from.trim() ? parseDate(from) : undefined;
          const dateTo = to.trim() ? parseDate(to) : undefined;
          if (dateFrom === null) return setError(t.so.invalidDate(p.dateFrom));
          if (dateTo === null) return setError(t.so.invalidDate(p.dateTo));
          setError("");
          setRange({ dateFrom, dateTo });
        }}
        testID="perf-apply"
      />
      {performance.error ? <Notice tone="error">{performance.error}</Notice> : null}
      {performance.data && rows.length === 0 ? (
        <Empty icon="stats-chart-outline" text={p.noPerformance} />
      ) : null}
      {rows.map((row) => (
        <Card key={row.supplier} style={styles.card} testID={`perf-${row.supplier}`}>
          <Text style={styles.title}>{`${row.supplier_code} - ${row.supplier_name}`}</Text>
          <Text style={styles.muted}>
            {p.onTime(row.on_time_lines, row.due_lines, rate(row.on_time_rate))}
          </Text>
          <Text style={styles.muted}>
            {p.rejects(row.rejected_lots, row.received_lots, rate(row.reject_rate))}
          </Text>
        </Card>
      ))}
    </Screen>
  );
}

export function PurchasingSettingsScreen({
  user,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const settings = useLoad(getPurchasingSettings, onSessionLost);
  const [done, setDone] = useState("");
  const data = settings.data;
  return (
    <Screen
      title={p.settings}
      subtitle={p.title}
      onBack={onBack}
      refreshing={settings.loading}
      onRefresh={settings.reload}
    >
      {settings.error ? <Notice tone="error">{settings.error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {data ? (
        <SettingsForm
          key={data.updated_at}
          data={data}
          editable={can(user, "purchasing.settings", "change")}
          onSaved={() => {
            setDone(p.settingsSaved);
            settings.reload();
          }}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

function SettingsForm({
  data,
  editable,
  onSaved,
  onSessionLost,
}: {
  data: PurchasingSettings;
  editable: boolean;
  onSaved: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [limit, setLimit] = useState(
    data.approval_limit_try ? editableQuantity(data.approval_limit_try) : "",
  );
  const [tolerance, setTolerance] = useState(editableQuantity(data.over_receipt_tolerance_pct));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    const limitValue = limit.trim() ? parseQuantity(limit) : null;
    const toleranceValue = parseQuantity(tolerance || "0");
    if ((limit.trim() && !limitValue) || toleranceValue === null) {
      return setError(t.common.invalidQuantity);
    }
    setBusy(true);
    setError("");
    try {
      await savePurchasingSettings({
        approval_limit_try: limitValue,
        over_receipt_tolerance_pct: toleranceValue,
      });
      onSaved();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Field
        label={p.approvalLimit}
        value={limit}
        onChangeText={setLimit}
        keyboardType="decimal-pad"
        editable={editable}
        testID="pset-limit"
      />
      <Text style={styles.muted}>{p.approvalLimitHint}</Text>
      <Field
        label={p.tolerance}
        value={tolerance}
        onChangeText={setTolerance}
        keyboardType="decimal-pad"
        editable={editable}
        testID="pset-tolerance"
      />
      <Text style={styles.muted}>{p.toleranceHint}</Text>
      {data.updated_by_name ? (
        <Text style={styles.muted}>
          {p.lastUpdated(data.updated_by_name, formatDateTime(data.updated_at))}
        </Text>
      ) : null}
      {editable ? (
        <Button
          title={t.common.save}
          loading={busy}
          onPress={() => void save()}
          testID="pset-save"
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  card: { gap: 4 },
  late: { borderColor: colors.danger },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  badges: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  number: { color: colors.accent, fontSize: 15, fontWeight: "700" },
  title: { color: colors.text, fontSize: 16, fontWeight: "600" },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  pressed: { opacity: 0.75 },
});
