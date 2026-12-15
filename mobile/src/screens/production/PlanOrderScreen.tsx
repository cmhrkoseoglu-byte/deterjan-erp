// Üretim emri ayrıntısı (web'deki emir sayfası): bilgiler, onay, iptal, taslağı düzenleme,
// ihtiyaç listesi, hazırlanan lotlar ve şarjlar. Hazırlama ve şarj ekranları mevcut sayfalardır.
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  approveOrder,
  BATCH_STATUSES,
  cancelOrder,
  getOrder,
  type OrderStatus,
} from "../../api/production";
import type { CurrentUser } from "../../api/types";
import { Screen } from "../../components/Screen";
import { Button, Card, Field, Notice, Success } from "../../components/ui";
import { Sheet } from "../../components/forms";
import { formatDate, formatDateTime, formatQuantity } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { ConfirmSheet } from "../warehouse/DocActions";
import { Badge } from "../quality/badges";
import { OrderStatusBadge } from "./OrdersScreen";

const s = t.po;
const PICKABLE: OrderStatus[] = ["APPROVED", "MATERIAL_PREP", "MATERIAL_READY", "IN_PRODUCTION"];

export function PlanOrderScreen({
  id,
  user,
  onEdit,
  onPrep,
  onBatches,
  onOpenBatch,
  onOpenLot,
  onBack,
  onSessionLost,
}: {
  id: number;
  user: CurrentUser;
  onEdit: (id: number) => void;
  onPrep: (id: number) => void;
  onBatches: (id: number) => void;
  onOpenBatch: (batchId: number, orderId: number) => void;
  onOpenLot: (lotId: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const load = useCallback(() => getOrder(id), [id]);
  const order = useLoad(load, onSessionLost);
  const [approving, setApproving] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const doc = order.data;
  const isDraft = doc?.status === "DRAFT";
  const canEdit = can(user, "production.orders", "change");
  const canApprove = can(user, "production.orders", "approve");
  // Taslak emri iptal etmek Değiştirir, onaylı emri iptal etmek Onaylar'dır (web ile aynı).
  const canCancel = isDraft ? canEdit : canApprove;
  const canLots = can(user, "inventory.lots");

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError("");
    try {
      await action();
      setDone(message);
      order.reload();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
      setApproving(false);
      setCancelling(false);
    }
  }

  return (
    <Screen
      title={doc ? doc.number : s.orders}
      subtitle={t.pr.title}
      onBack={onBack}
      refreshing={order.loading}
      onRefresh={() => {
        setDone("");
        order.reload();
      }}
    >
      {order.error ? <Notice tone="error">{order.error}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {doc ? (
        <>
          <Card style={styles.card} testID="po-header">
            <View style={styles.badges}>
              <OrderStatusBadge status={doc.status} label={doc.status_display} />
              {doc.rework_lot ? <Badge text={s.rework} tone="warning" /> : null}
            </View>
            <Text style={styles.title}>{`${doc.product_code} - ${doc.product_name}`}</Text>
            <Text style={styles.muted}>
              {doc.recipe_code ? s.recipeVersion(doc.recipe_code, doc.version_no ?? 0) : s.noRecipe}
            </Text>
            {doc.rework_lot && doc.rework_lot_no ? (
              <Pressable
                accessibilityRole={canLots ? "button" : undefined}
                disabled={!canLots}
                onPress={() => doc.rework_lot && onOpenLot(doc.rework_lot)}
                testID="po-rework-lot"
              >
                <Text style={[styles.muted, canLots && styles.link]}>
                  {s.reworkLot(doc.rework_lot_no)}
                </Text>
              </Pressable>
            ) : null}
            <Text style={styles.body}>
              {t.pr.orderLine(
                formatQuantity(doc.planned_quantity),
                doc.unit_code,
                formatDate(doc.planned_date),
              )}
            </Text>
            {doc.equipment_code ? (
              <Text style={styles.muted}>
                {`${t.pr.tank(doc.equipment_code)}${doc.equipment_name ? ` - ${doc.equipment_name}` : ""}`}
              </Text>
            ) : null}
            {doc.production_location_code ? (
              <Text style={styles.muted}>
                {t.pr.productionLocation(doc.production_location_code)}
              </Text>
            ) : null}
            <Text style={styles.muted}>
              {`${s.priorityLabel}: ${s.priority[doc.priority] ?? doc.priority_display}`}
            </Text>
            {doc.approved_at ? (
              <Text style={styles.muted}>
                {s.approvedBy(doc.approved_by_name ?? "", formatDateTime(doc.approved_at))}
              </Text>
            ) : null}
            {BATCH_STATUSES.includes(doc.status) ? (
              <Text style={styles.body}>
                {t.pr.remaining(formatQuantity(doc.remaining_quantity), doc.base_unit)}
              </Text>
            ) : null}
            {doc.completed_at ? (
              <Text style={styles.muted}>{s.completedAt(formatDateTime(doc.completed_at))}</Text>
            ) : null}
            {doc.status === "CANCELLED" && doc.cancel_reason ? (
              <Text style={styles.muted}>{s.cancelReasonLine(doc.cancel_reason)}</Text>
            ) : null}
            {doc.notes ? <Text style={styles.muted}>{doc.notes}</Text> : null}
          </Card>

          {canApprove && isDraft ? (
            <Button
              title={s.approve}
              icon="checkmark"
              onPress={() => setApproving(true)}
              testID="po-approve"
            />
          ) : null}
          {canEdit && isDraft ? (
            <Button
              title={s.editDraft}
              variant="secondary"
              icon="create-outline"
              onPress={() => onEdit(doc.id)}
              testID="po-edit"
            />
          ) : null}
          {can(user, "production.prep") && PICKABLE.includes(doc.status) ? (
            <Button
              title={s.openPrep}
              variant="secondary"
              icon="cube-outline"
              onPress={() => onPrep(doc.id)}
              testID="po-prep"
            />
          ) : null}
          {can(user, "production.batches", "change") && BATCH_STATUSES.includes(doc.status) ? (
            <Button
              title={s.openBatches}
              variant="secondary"
              icon="play"
              onPress={() => onBatches(doc.id)}
              testID="po-batches"
            />
          ) : null}
          {canCancel && doc.allowed_transitions.includes("CANCELLED") ? (
            <Button
              title={s.cancelOrder}
              variant="secondary"
              icon="close"
              onPress={() => setCancelling(true)}
              testID="po-cancel"
            />
          ) : null}

          {doc.requirements.length > 0 ? (
            <Text style={styles.heading}>{s.requirements}</Text>
          ) : null}
          {doc.requirements.map((row) => (
            <Card key={row.id} style={styles.card} testID={`po-req-${row.id}`}>
              <Text style={styles.body}>
                {`${row.sequence}. ${row.material_code} - ${row.material_name}`}
              </Text>
              <View style={styles.badges}>
                {row.is_water ? <Badge text={s.water} /> : null}
                {row.lot_no ? <Badge text={s.reworkLot(row.lot_no)} tone="warning" /> : null}
              </View>
              <Text style={styles.muted}>
                {s.requirementLine(
                  `${formatQuantity(row.required_quantity)} ${row.unit}`,
                  formatQuantity(row.tolerance_pct),
                )}
              </Text>
              <Text style={[styles.muted, row.is_ready && { color: colors.accent }]}>
                {s.pickedConsumed(
                  row.is_picked ? `${formatQuantity(row.picked_quantity)} ${row.unit}` : "—",
                  `${formatQuantity(row.consumed_quantity)} ${row.unit}`,
                )}
              </Text>
            </Card>
          ))}

          {doc.picks.length > 0 ? <Text style={styles.heading}>{s.picks}</Text> : null}
          {doc.picks.map((row) => (
            <Card key={row.id} style={styles.card}>
              <View style={styles.badges}>
                <Text style={styles.body}>{`${row.material_code} · ${row.lot_no}`}</Text>
                {row.returned_at ? <Badge text={s.returned} /> : null}
              </View>
              <Text style={styles.muted}>
                {`${formatQuantity(row.quantity)} ${row.unit} · ${row.from_location_code} → ${row.to_location_code}`}
              </Text>
              <Text style={styles.muted}>
                {`${row.picked_by_name ?? ""} · ${formatDateTime(row.picked_at)}`}
              </Text>
            </Card>
          ))}

          {doc.status !== "DRAFT" && doc.status !== "CANCELLED" ? (
            <>
              <Text style={styles.heading}>{s.batches}</Text>
              {doc.batches.length === 0 ? <Text style={styles.muted}>{s.noBatches}</Text> : null}
              {doc.batches.map((row) => (
                <Pressable
                  key={row.id}
                  accessibilityRole="button"
                  onPress={() => onOpenBatch(row.id, doc.id)}
                  testID={`po-batch-${row.id}`}
                >
                  <Card style={styles.rowCard}>
                    <View style={styles.flex}>
                      <View style={styles.badges}>
                        <Text style={styles.number}>{row.batch_no}</Text>
                        <Badge text={row.status_display} />
                      </View>
                      <Text style={styles.muted}>
                        {`${formatQuantity(row.planned_quantity)} ${row.unit}${row.equipment_code ? ` · ${row.equipment_code}` : ""}`}
                      </Text>
                      {row.actual_output_quantity ? (
                        <Text style={styles.muted}>
                          {s.yieldLine(
                            `${formatQuantity(row.actual_output_quantity)} ${row.unit}`,
                            row.yield_pct ? formatQuantity(row.yield_pct) : "",
                          )}
                        </Text>
                      ) : null}
                      {row.output_lot_no ? (
                        <Text style={styles.muted}>
                          {t.pr.outputLot(row.output_lot_no, row.output_lot_status_display ?? "")}
                        </Text>
                      ) : null}
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={colors.muted} />
                  </Card>
                </Pressable>
              ))}
            </>
          ) : null}

          <ConfirmSheet
            visible={approving}
            title={s.approve}
            body={s.approveConfirm}
            confirm={s.approve}
            busy={busy}
            onConfirm={() => void run(() => approveOrder(doc.id), s.approved)}
            onClose={() => setApproving(false)}
            testID="po-approve-confirm"
          />
          {cancelling ? (
            <CancelOrderSheet
              hint={doc.picks.length ? s.cancelHint : ""}
              busy={busy}
              onConfirm={(reason) => void run(() => cancelOrder(doc.id, reason), s.cancelled)}
              onClose={() => setCancelling(false)}
            />
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

function CancelOrderSheet({
  hint,
  busy,
  onConfirm,
  onClose,
}: {
  hint: string;
  busy: boolean;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <Sheet visible title={s.cancelOrder} onClose={onClose} testID="po-cancel-sheet">
      {hint ? <Notice tone="warning">{hint}</Notice> : null}
      <Field
        label={s.cancelReason}
        value={reason}
        onChangeText={setReason}
        multiline
        testID="po-cancel-reason"
      />
      <Button
        title={s.cancelOrder}
        onPress={() => onConfirm(reason.trim())}
        disabled={!reason.trim()}
        loading={busy}
        testID="po-cancel-confirm"
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  card: { gap: 4 },
  rowCard: { flexDirection: "row", alignItems: "center", gap: 8 },
  badges: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  heading: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 4 },
  number: { color: colors.accent, fontSize: 15, fontWeight: "700" },
  title: { color: colors.text, fontSize: 17, fontWeight: "700" },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  link: { color: colors.accent, textDecorationLine: "underline" },
});
