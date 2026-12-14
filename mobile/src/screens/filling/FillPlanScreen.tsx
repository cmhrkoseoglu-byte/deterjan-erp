// Dolum emri ayrıntısı (web'deki dolum emri sayfası): bilgiler, onay, taslağı düzenleme, gerekçeli
// iptal ve dolumu geri alma, ambalaj ihtiyacı, hat başına taşınan lotlar ve partiler. Hazırlama ve
// hat (parti başlatma, dolumu bitirme) mevcut sayfalardır.
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  approveFillingOrder,
  cancelFillingOrder,
  FILL_RUN_STATUSES,
  getFillingOrder,
  revertFillingOrder,
  type FillingStatus,
} from "../../api/filling";
import type { CurrentUser } from "../../api/types";
import { Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Field, Notice, Success } from "../../components/ui";
import { formatDate, formatDateTime, formatQuantity } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { Badge } from "../quality/badges";
import { ConfirmSheet } from "../warehouse/DocActions";
import { FillStatusBadge } from "./FillOrdersScreen";

const s = t.fo;
// Ambalaj hazır olduktan sonra da ek hazırlama yapılabilir (web ile aynı).
const PICKABLE: FillingStatus[] = ["APPROVED", "MATERIAL_PREP", "MATERIAL_READY", "IN_PROGRESS"];

type Reasoned = "cancel" | "revert";

export function FillPlanScreen({
  id,
  user,
  onEdit,
  onPrep,
  onLine,
  onOpenRun,
  onBack,
  onSessionLost,
}: {
  id: number;
  user: CurrentUser;
  onEdit: (id: number) => void;
  onPrep: (id: number) => void;
  onLine: (id: number) => void;
  onOpenRun: (runId: number, orderId: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const load = useCallback(() => getFillingOrder(id), [id]);
  const order = useLoad(load, onSessionLost);
  const [approving, setApproving] = useState(false);
  const [reasoned, setReasoned] = useState<Reasoned | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const doc = order.data;
  const isDraft = doc?.status === "DRAFT";
  const canEdit = can(user, "filling.orders", "change");
  const canApprove = can(user, "filling.orders", "approve");
  // Taslak emri iptal etmek Değiştirir, onaylı emri iptal etmek Onaylar'dır (web ile aynı).
  const canCancel = isDraft ? canEdit : canApprove;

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
      setReasoned(null);
    }
  }

  return (
    <Screen
      title={doc ? doc.number : s.orders}
      subtitle={t.fl.title}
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
          <Card style={styles.card} testID="fo-header">
            <FillStatusBadge status={doc.status} label={doc.status_display} />
            <Text style={styles.title}>
              {`${doc.finished_product_code} - ${doc.finished_product_name}`}
            </Text>
            <Text style={styles.muted}>
              {s.specLine(
                doc.packaging_spec_version ?? 0,
                `${formatQuantity(doc.fill_quantity)} ${doc.fill_unit_code}`,
                doc.units_per_case,
              )}
            </Text>
            <Text style={styles.muted}>{s.bulkLine(doc.bulk_product_code)}</Text>
            <Text style={styles.body}>
              {t.fl.orderLine(
                formatQuantity(String(doc.planned_units)),
                formatDate(doc.planned_date),
              )}
            </Text>
            {doc.filling_line_code ? (
              <Text style={styles.muted}>
                {s.lineLine(
                  doc.filling_line_code,
                  doc.filling_line_name ?? "",
                  doc.line_location_code ?? "",
                )}
              </Text>
            ) : null}
            <Text style={styles.muted}>{s.outputLine(doc.output_location_code)}</Text>
            {doc.approved_at ? (
              <Text style={styles.muted}>
                {t.po.approvedBy(doc.approved_by_name ?? "", formatDateTime(doc.approved_at))}
              </Text>
            ) : null}
            {doc.completed_at ? (
              <Text style={styles.muted}>{t.po.completedAt(formatDateTime(doc.completed_at))}</Text>
            ) : null}
            {doc.status === "CANCELLED" && doc.cancel_reason ? (
              <Text style={styles.muted}>{t.po.cancelReasonLine(doc.cancel_reason)}</Text>
            ) : null}
            {doc.notes ? <Text style={styles.muted}>{doc.notes}</Text> : null}
          </Card>

          {canApprove && isDraft ? (
            <Button
              title={s.approve}
              icon="checkmark"
              onPress={() => setApproving(true)}
              testID="fo-approve"
            />
          ) : null}
          {canEdit && isDraft ? (
            <Button
              title={s.editDraft}
              variant="secondary"
              icon="create-outline"
              onPress={() => onEdit(doc.id)}
              testID="fo-edit"
            />
          ) : null}
          {can(user, "filling.prep") && PICKABLE.includes(doc.status) ? (
            <Button
              title={s.openPrep}
              variant="secondary"
              icon="cube-outline"
              onPress={() => onPrep(doc.id)}
              testID="fo-prep"
            />
          ) : null}
          {can(user, "filling.runs", "change") && FILL_RUN_STATUSES.includes(doc.status) ? (
            <Button
              title={s.openLine}
              variant="secondary"
              icon="play"
              onPress={() => onLine(doc.id)}
              testID="fo-line"
            />
          ) : null}
          {canCancel && doc.allowed_transitions.includes("CANCELLED") ? (
            <Button
              title={s.cancelOrder}
              variant="secondary"
              icon="close"
              onPress={() => setReasoned("cancel")}
              testID="fo-cancel"
            />
          ) : null}
          {doc.can_revert ? (
            <Button
              title={s.revertOrder}
              variant="secondary"
              icon="arrow-undo-outline"
              onPress={() => setReasoned("revert")}
              testID="fo-revert"
            />
          ) : null}

          {doc.requirements.length > 0 ? (
            <Text style={styles.heading}>{s.requirements}</Text>
          ) : null}
          {doc.requirements.map((row) => (
            <Card key={row.id} style={styles.card} testID={`fo-req-${row.id}`}>
              <Text style={styles.body}>
                {`${row.sequence}. ${row.material_code} - ${row.material_name}`}
              </Text>
              <Text style={styles.muted}>
                {s.requirementLine(
                  formatQuantity(row.quantity_per_unit),
                  formatQuantity(row.scrap_allowance_pct),
                )}
              </Text>
              <Text style={[styles.muted, row.is_ready && { color: colors.accent }]}>
                {s.requiredLine(
                  `${formatQuantity(row.required_quantity)} ${row.unit}`,
                  formatQuantity(row.net_quantity),
                  formatQuantity(row.picked_quantity),
                )}
              </Text>
            </Card>
          ))}

          {doc.picks.length > 0 ? <Text style={styles.heading}>{s.picks}</Text> : null}
          {doc.picks.map((row) => (
            <Card key={row.id} style={styles.card}>
              <View style={styles.badges}>
                <Text style={styles.body}>{`${row.material_code} · ${row.lot_no}`}</Text>
                {row.returned_at ? <Badge text={t.po.returned} /> : null}
              </View>
              <Text style={styles.muted}>
                {`${formatQuantity(row.quantity)} ${row.unit} · ${row.from_location_code} → ${row.to_location_code}`}
              </Text>
              <Text style={styles.muted}>
                {`${row.picked_by_name ?? ""} · ${formatDateTime(row.picked_at)}`}
              </Text>
            </Card>
          ))}

          <Text style={styles.heading}>{s.runs}</Text>
          {doc.runs.length === 0 ? <Text style={styles.muted}>{s.noRuns}</Text> : null}
          {doc.runs.map((row) => (
            <Pressable
              key={row.id}
              accessibilityRole="button"
              onPress={() => onOpenRun(row.id, doc.id)}
              testID={`fo-run-${row.id}`}
            >
              <Card style={styles.rowCard}>
                <View style={styles.flex}>
                  <View style={styles.badges}>
                    <Text style={styles.number}>{row.output_lot_no ?? `#${row.sequence}`}</Text>
                    <Badge text={row.status_display} />
                  </View>
                  {row.output_lot_status_display ? (
                    <Text style={styles.muted}>{row.output_lot_status_display}</Text>
                  ) : null}
                  <Text style={styles.muted}>
                    {s.runLine(
                      row.good_units === null ? "—" : formatQuantity(String(row.good_units)),
                      row.bulk_variance_pct === null ? "" : formatQuantity(row.bulk_variance_pct),
                    )}
                  </Text>
                  <Text style={styles.muted}>{formatDateTime(row.started_at)}</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.muted} />
              </Card>
            </Pressable>
          ))}
          {doc.runs.some((row) => row.status === "COMPLETED") ? (
            <Text style={styles.muted}>{s.reportOnWeb}</Text>
          ) : null}

          <ConfirmSheet
            visible={approving}
            title={s.approve}
            body={s.approveConfirm}
            confirm={s.approve}
            busy={busy}
            onConfirm={() => void run(() => approveFillingOrder(doc.id), s.approved)}
            onClose={() => setApproving(false)}
            testID="fo-approve-confirm"
          />
          {reasoned ? (
            <ReasonSheet
              title={reasoned === "cancel" ? s.cancelOrder : s.revertOrder}
              hint={reasoned === "cancel" ? (doc.picks.length ? s.cancelHint : "") : s.revertHint}
              label={reasoned === "cancel" ? s.cancelReason : s.revertReason}
              busy={busy}
              onConfirm={(reason) =>
                void run(
                  () =>
                    reasoned === "cancel"
                      ? cancelFillingOrder(doc.id, reason)
                      : revertFillingOrder(doc.id, reason),
                  reasoned === "cancel" ? s.cancelled : s.reverted,
                )
              }
              onClose={() => setReasoned(null)}
            />
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

function ReasonSheet({
  title,
  hint,
  label,
  busy,
  onConfirm,
  onClose,
}: {
  title: string;
  hint: string;
  label: string;
  busy: boolean;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <Sheet visible title={title} onClose={onClose} testID="fo-reason-sheet">
      {hint ? <Notice tone="warning">{hint}</Notice> : null}
      <Field label={label} value={reason} onChangeText={setReason} multiline testID="fo-reason" />
      <Button
        title={title}
        onPress={() => onConfirm(reason.trim())}
        disabled={!reason.trim()}
        loading={busy}
        testID="fo-reason-confirm"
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
});
