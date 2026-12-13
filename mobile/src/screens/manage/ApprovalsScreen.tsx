// Onaylar: şartlı kabul kararları (Kalite > Onay) ve yönetim onayındaki satın alma siparişleri.
// Kurallar web'deki gibidir; asıl yetki denetimi sunucudadır.
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { can } from "../../access";
import {
  listPendingDecisions,
  listPendingPurchaseOrders,
  reviewDecision,
  type PurchaseOrder,
  type QualityDecision,
} from "../../api/approvals";
import { errorMessage, isUnauthenticated } from "../../api/client";
import type { CurrentUser } from "../../api/types";
import { Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Empty, Field, Notice, Success } from "../../components/ui";
import { formatDate, formatDateTime, formatFixed } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";

const m = t.mg;

/** Onaylar kutucuğu: şartlı kabulü ya da limit üstü siparişi onaylayabilene. */
export function canSeeApprovals(user: CurrentUser): boolean {
  return (
    can(user, "quality.conditional", "approve") || can(user, "purchasing.over_limit", "approve")
  );
}

export function ApprovalsScreen({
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
  const showDecisions = can(user, "quality.conditional");
  const showOrders = can(user, "purchasing.over_limit", "approve");
  const decisions = useLoad(showDecisions ? listPendingDecisions : null, onSessionLost);
  const orders = useLoad(showOrders ? listPendingPurchaseOrders : null, onSessionLost);
  const [target, setTarget] = useState<{ row: QualityDecision; approve: boolean } | null>(null);
  const [done, setDone] = useState("");

  return (
    <Screen
      title={m.approvals}
      subtitle={m.title}
      onBack={onBack}
      refreshing={decisions.loading || orders.loading}
      onRefresh={() => {
        setDone("");
        decisions.reload();
        orders.reload();
      }}
    >
      {done ? <Success>{done}</Success> : null}
      {showDecisions ? (
        <View style={styles.section}>
          <Text style={styles.heading}>{m.conditionalTitle}</Text>
          <Text style={styles.muted}>{m.conditionalIntro}</Text>
          {decisions.error ? <Notice tone="error">{decisions.error}</Notice> : null}
          {decisions.data && decisions.data.results.length === 0 ? (
            <Empty icon="checkmark-done-outline" text={m.conditionalEmpty} />
          ) : null}
          {decisions.data?.results.map((row) => (
            <Card key={row.id} style={styles.card} testID={`decision-${row.id}`}>
              <Text style={styles.title}>{row.lot_no}</Text>
              <Text style={styles.body}>{`${row.material_code} - ${row.material_name}`}</Text>
              <Text style={styles.muted}>
                {m.sampleLine(row.sample_number, row.decision_display)}
              </Text>
              <Text style={styles.muted}>{m.reason(row.reason)}</Text>
              <Text style={styles.muted}>
                {m.decidedBy(row.decided_by_name ?? "", formatDateTime(row.decided_at))}
              </Text>
              {can(user, "quality.conditional", "approve") ? (
                <View style={styles.row}>
                  <View style={styles.flex}>
                    <Button
                      title={m.refuse}
                      variant="secondary"
                      onPress={() => setTarget({ row, approve: false })}
                      testID={`refuse-${row.id}`}
                    />
                  </View>
                  <View style={styles.flex}>
                    <Button
                      title={m.approve}
                      onPress={() => setTarget({ row, approve: true })}
                      testID={`approve-${row.id}`}
                    />
                  </View>
                </View>
              ) : null}
            </Card>
          ))}
        </View>
      ) : null}

      {showOrders ? (
        <View style={styles.section}>
          <Text style={styles.heading}>{m.purchaseTitle}</Text>
          {orders.error ? <Notice tone="error">{orders.error}</Notice> : null}
          {orders.data && orders.data.results.length === 0 ? (
            <Empty icon="checkmark-done-outline" text={m.purchaseEmpty} />
          ) : null}
          {orders.data?.results.map((order) => (
            <OrderRow key={order.id} order={order} onOpen={() => onOpenOrder(order.id)} />
          ))}
        </View>
      ) : null}

      <ReviewSheet
        target={target}
        onClose={() => setTarget(null)}
        onSessionLost={onSessionLost}
        onDone={() => {
          setTarget(null);
          setDone(m.reviewed);
          decisions.reload();
        }}
      />
    </Screen>
  );
}

function OrderRow({ order, onOpen }: { order: PurchaseOrder; onOpen: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onOpen}
      testID={`purchase-${order.id}`}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      <Card style={styles.card}>
        <View style={styles.rowTop}>
          <Text style={styles.title}>{order.number}</Text>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </View>
        <Text style={styles.body}>
          {m.purchaseLine(order.supplier_name, formatDate(order.order_date))}
        </Text>
        {order.total_try ? (
          <Text style={styles.muted}>{m.purchaseTotal(formatFixed(order.total_try, 2))}</Text>
        ) : null}
      </Card>
    </Pressable>
  );
}

/** Şartlı kabul kararını onaylama / reddetme; ret notu zorunlu (web'deki ReviewModal). */
export function ReviewSheet({
  target,
  onClose,
  onDone,
  onSessionLost,
}: {
  target: { row: QualityDecision; approve: boolean } | null;
  onClose: () => void;
  onDone: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const close = useCallback(() => {
    setNote("");
    setError("");
    onClose();
  }, [onClose]);
  const noteRequired = Boolean(target && !target.approve);

  async function submit() {
    if (!target) return;
    setBusy(true);
    try {
      await reviewDecision(target.row.id, target.approve, note.trim());
      setNote("");
      setError("");
      onDone();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      visible={Boolean(target)}
      title={target ? `${target.approve ? m.approve : m.refuse}: ${target.row.lot_no}` : ""}
      onClose={close}
      testID="review-sheet"
    >
      {target ? <Text style={styles.body}>{m.reason(target.row.reason)}</Text> : null}
      <Field
        label={noteRequired ? m.reviewNoteRequired : m.reviewNote}
        value={note}
        onChangeText={setNote}
        multiline
        testID="review-note"
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={target?.approve ? m.approve : m.refuse}
        onPress={() => void submit()}
        disabled={noteRequired && !note.trim()}
        loading={busy}
        testID="review-confirm"
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: 10 },
  heading: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 4 },
  card: { gap: 4 },
  row: { flexDirection: "row", gap: 10, marginTop: 8 },
  rowTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { color: colors.text, fontSize: 17, fontWeight: "700" },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  pressed: { opacity: 0.75 },
});
