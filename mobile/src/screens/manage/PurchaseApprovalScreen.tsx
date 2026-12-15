// Yönetim onayındaki satın alma siparişi: satırlar ve tutar; Onayla ya da gerekçeyle taslağa
// geri gönder (web'deki sipariş sayfasının onay bölümü). Sipariş düzenleme web'dedir (A14).
import { useCallback, useState } from "react";
import { StyleSheet, Text } from "react-native";
import { can } from "../../access";
import { approvePurchaseOrder, getPurchaseOrder, returnPurchaseOrder } from "../../api/approvals";
import { errorMessage, isUnauthenticated } from "../../api/client";
import type { CurrentUser } from "../../api/types";
import { Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Field, Notice, Success } from "../../components/ui";
import { formatDate, formatFixed, formatQuantity } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { ConfirmSheet } from "../warehouse/DocActions";

const m = t.mg;

export function PurchaseApprovalScreen({
  id,
  user,
  onBack,
  onSessionLost,
}: {
  id: number;
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const load = useCallback(() => getPurchaseOrder(id), [id]);
  const order = useLoad(load, onSessionLost);
  const [confirm, setConfirm] = useState(false);
  const [returning, setReturning] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError("");
    try {
      await action();
      setDone(message);
      setConfirm(false);
      setReturning(false);
      setNote("");
      order.reload();
    } catch (err) {
      setConfirm(false);
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const doc = order.data;
  const pending = doc?.status === "PENDING_APPROVAL";
  const total = doc?.total_try ? `${formatFixed(doc.total_try, 2)} TL` : "";

  return (
    <Screen
      title={doc ? m.orderTitle(doc.number) : m.approvals}
      subtitle={doc?.status_display ?? m.title}
      onBack={onBack}
      refreshing={order.loading}
      onRefresh={order.reload}
    >
      {order.error ? <Notice tone="error">{order.error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {doc ? (
        <>
          <Card style={styles.card}>
            <Text style={styles.title}>{`${doc.supplier_code} - ${doc.supplier_name}`}</Text>
            <Text style={styles.muted}>
              {m.purchaseLine(doc.status_display, formatDate(doc.order_date))}
            </Text>
            {total ? (
              <Text style={styles.body}>{m.purchaseTotal(formatFixed(doc.total_try, 2))}</Text>
            ) : null}
            {doc.approval_total_try && doc.approval_limit_try ? (
              <Text style={styles.muted}>
                {m.purchaseLimit(
                  formatFixed(doc.approval_total_try, 2),
                  formatFixed(doc.approval_limit_try, 2),
                )}
              </Text>
            ) : null}
            {doc.created_by_name ? (
              <Text style={styles.muted}>{m.createdBy(doc.created_by_name)}</Text>
            ) : null}
            {doc.notes ? <Text style={styles.muted}>{m.notes(doc.notes)}</Text> : null}
          </Card>
          <Text style={styles.heading}>{m.linesTitle}</Text>
          {doc.lines.map((line) => (
            <Card key={line.id} style={styles.card} testID={`po-line-${line.id}`}>
              <Text style={styles.body}>{`${line.material_code} - ${line.material_name}`}</Text>
              <Text style={styles.muted}>
                {m.lineQty(formatQuantity(line.quantity), line.unit_code)}
              </Text>
              <Text style={styles.muted}>{m.expected(formatDate(line.expected_date))}</Text>
              {line.line_total ? (
                <Text
                  style={styles.muted}
                >{`${formatFixed(line.line_total, 2)} ${doc.currency}`}</Text>
              ) : null}
            </Card>
          ))}
          {pending && !doc.can_approve ? <Notice tone="warning">{m.cannotApprove}</Notice> : null}
          {pending && doc.can_approve ? (
            <Button
              title={m.approve}
              icon="checkmark"
              onPress={() => setConfirm(true)}
              testID="po-approve"
            />
          ) : null}
          {pending && can(user, "purchasing.over_limit", "approve") ? (
            <Button
              title={m.returnToDraft}
              variant="secondary"
              onPress={() => setReturning(true)}
              testID="po-return"
            />
          ) : null}
          <ConfirmSheet
            visible={confirm}
            title={m.approve}
            body={m.approveQuestion(total)}
            confirm={m.approve}
            busy={busy}
            onConfirm={() => void run(() => approvePurchaseOrder(doc.id), m.approved)}
            onClose={() => setConfirm(false)}
            testID="po-approve-confirm"
          />
          <Sheet visible={returning} title={m.returnTitle} onClose={() => setReturning(false)}>
            <Field
              label={m.returnNote}
              value={note}
              onChangeText={setNote}
              multiline
              testID="po-return-note"
            />
            <Button
              title={m.returnToDraft}
              onPress={() => void run(() => returnPurchaseOrder(doc.id, note.trim()), m.poReturned)}
              disabled={!note.trim()}
              loading={busy}
              testID="po-return-confirm"
            />
          </Sheet>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 4 },
  heading: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 4 },
  title: { color: colors.text, fontSize: 17, fontWeight: "700" },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
});
