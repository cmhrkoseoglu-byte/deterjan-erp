// Satın alma siparişleri (web'deki Satın alma > Siparişler ve sipariş sayfası): liste, ayrıntı,
// yönetim onayına gönderme, onay (D-13 limiti sunucuda, `can_approve`), taslağa geri gönderme,
// tedarikçiye gönderme, siparişten mal kabul, kalanı kapatma, iptal. Sipariş PDF'i A17'de.
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  approveOrder,
  cancelPurchaseOrder,
  closePurchaseOrder,
  getPurchaseOrderDetail,
  listPurchaseOrders,
  receivePurchaseOrder,
  returnOrderToDraft,
  sendPurchaseOrder,
  submitPurchaseOrder,
  type PurchaseOrderDetail,
  type PurchaseOrderStatus,
} from "../../api/purchasing";
import type { CurrentUser } from "../../api/types";
import { searchLocations, type LocationOption } from "../../api/warehouse";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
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
  todayIso,
} from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { listStyles } from "../filling/FillOrdersScreen";
import { Badge } from "../quality/badges";
import { ChipRow } from "../quality/ChipRow";
import { ConfirmSheet } from "../warehouse/DocActions";

const p = t.pur;
const STATUSES = Object.keys(p.orderStatus) as PurchaseOrderStatus[];
const RECEIVABLE: PurchaseOrderStatus[] = ["APPROVED", "SENT", "PARTIALLY_RECEIVED"];
const CANCELLABLE: PurchaseOrderStatus[] = ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SENT"];

export function PurchaseStatusBadge({
  status,
  label,
}: {
  status: PurchaseOrderStatus;
  label: string;
}) {
  const tone =
    status === "CANCELLED"
      ? "danger"
      : status === "PENDING_APPROVAL" || status === "DRAFT"
        ? "warning"
        : status === "RECEIVED"
          ? "neutral"
          : "accent";
  return <Badge text={label} tone={tone} />;
}

const money = (value: string | null | undefined) => formatFixed(value ?? "0", 2);

export function PurchaseOrdersScreen({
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
  const [status, setStatus] = useState<PurchaseOrderStatus | null>(null);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const load = useMemo(() => () => listPurchaseOrders({ status, search }), [status, search]);
  const orders = useLoad(load, onSessionLost);
  const rows = orders.data?.results ?? [];
  const prices = can(user, "sensitive.prices");
  return (
    <Screen
      title={p.orders}
      subtitle={p.title}
      onBack={onBack}
      refreshing={orders.loading}
      onRefresh={orders.reload}
    >
      {can(user, "purchasing.orders", "change") ? (
        <Button title={p.newOrder} icon="add" onPress={onNew} testID="pch-new" />
      ) : null}
      <ChipRow
        all={p.allStatuses}
        values={STATUSES}
        labels={p.orderStatus}
        value={status}
        onChange={setStatus}
        testID="pch-status"
      />
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={p.searchOrders}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        autoCorrect={false}
        style={listStyles.input}
        accessibilityLabel={p.searchOrders}
        testID="pch-search"
      />
      {orders.error ? <Notice tone="error">{orders.error}</Notice> : null}
      {orders.data && rows.length === 0 ? <Empty icon="cart-outline" text={p.noRows} /> : null}
      {rows.map((row) => (
        <Pressable
          key={row.id}
          accessibilityRole="button"
          onPress={() => onOpen(row.id)}
          testID={`pch-${row.id}`}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <Card style={styles.card}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <View style={styles.badges}>
                  <Text style={styles.number}>{row.number}</Text>
                  <PurchaseStatusBadge status={row.status} label={row.status_display} />
                </View>
                <Text style={styles.title}>{`${row.supplier_code} - ${row.supplier_name}`}</Text>
                <Text style={styles.muted}>
                  {formatDate(row.order_date)}
                  {row.expected_date ? ` → ${formatDate(row.expected_date)}` : ""}
                  {prices && row.total !== undefined
                    ? ` · ${money(row.total)} ${row.currency}`
                    : ""}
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

type Open = "submit" | "approve" | "return" | "send" | "receive" | "close" | "cancel";

export function PurchaseOrderScreen({
  id,
  user,
  onEdit,
  onReceipt,
  onBack,
  onSessionLost,
}: {
  id: number;
  user: CurrentUser;
  onEdit: (id: number) => void;
  /** Siparişten açılan taslak mal kabul. */
  onReceipt?: (receiptId: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const load = useCallback(() => getPurchaseOrderDetail(id), [id]);
  const order = useLoad(load, onSessionLost);
  const [open, setOpen] = useState<Open | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const doc = order.data;

  const writer = can(user, "purchasing.orders", "change");
  const prices = can(user, "sensitive.prices");

  async function run(call: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError("");
    try {
      await call();
      setOpen(null);
      setDone(message);
      order.reload();
    } catch (err) {
      setOpen(null);
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!doc) {
    return (
      <Screen title={p.orders} subtitle={p.title} onBack={onBack} refreshing={order.loading}>
        {order.error ? <Notice tone="error">{order.error}</Notice> : null}
      </Screen>
    );
  }

  const draft = doc.status === "DRAFT";
  const pending = doc.status === "PENDING_APPROVAL";
  const canApprove = doc.can_approve && (draft || pending);
  const needsManagement = writer && draft && !doc.can_approve;
  const receivable =
    can(user, "purchasing.deliveries", "change") && RECEIVABLE.includes(doc.status);
  const canCancel =
    CANCELLABLE.includes(doc.status) &&
    (draft || pending ? writer : can(user, "purchasing.orders", "approve"));
  const totalText = doc.total !== undefined ? `${money(doc.total)} ${doc.currency}` : "";

  return (
    <Screen
      title={doc.number}
      subtitle={doc.status_display}
      onBack={onBack}
      refreshing={order.loading}
      onRefresh={() => {
        setDone("");
        order.reload();
      }}
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      <Card style={styles.card} testID="pch-header">
        <View style={styles.badges}>
          <Text style={styles.title}>{`${doc.supplier_code} - ${doc.supplier_name}`}</Text>
          <PurchaseStatusBadge status={doc.status} label={doc.status_display} />
        </View>
        <Text style={styles.muted}>
          {formatDate(doc.order_date)}
          {doc.expected_date ? ` → ${formatDate(doc.expected_date)}` : ""}
        </Text>
        {prices && doc.total !== undefined ? (
          <Text style={styles.body}>
            {p.total(
              money(doc.total),
              doc.currency,
              doc.currency !== "TRY" && doc.total_try ? money(doc.total_try) : "",
            )}
          </Text>
        ) : null}
        {!prices ? <Text style={styles.muted}>{p.pricesHidden}</Text> : null}
        {doc.notes ? <Text style={styles.muted}>{doc.notes}</Text> : null}
        {doc.approved_at ? (
          <Text style={styles.muted}>
            {p.approvedBy(doc.approved_by_name ?? "", formatDateTime(doc.approved_at))}
          </Text>
        ) : null}
        {doc.sent_at ? (
          <Text style={styles.muted}>
            {p.sentInfo(doc.sent_by_name ?? "", formatDateTime(doc.sent_at), doc.sent_to)}
          </Text>
        ) : null}
        {doc.closed_note ? <Text style={styles.muted}>{p.closedInfo(doc.closed_note)}</Text> : null}
        {doc.cancel_reason ? (
          <Text style={[styles.muted, styles.danger]}>{p.cancelInfo(doc.cancel_reason)}</Text>
        ) : null}
      </Card>
      {needsManagement ? <Notice tone="warning">{p.needsManagement}</Notice> : null}

      {writer && draft ? (
        <Button
          title={p.editDraft}
          variant="secondary"
          icon="create-outline"
          onPress={() => onEdit(doc.id)}
          testID="pch-edit"
        />
      ) : null}
      {needsManagement ? (
        <Button
          title={p.submit}
          icon="send"
          onPress={() => setOpen("submit")}
          testID="pch-submit"
        />
      ) : null}
      {canApprove ? (
        <Button
          title={p.approve}
          icon="checkmark"
          onPress={() => setOpen("approve")}
          testID="pch-approve"
        />
      ) : null}
      {pending && can(user, "purchasing.over_limit", "approve") ? (
        <Button
          title={p.returnToDraft}
          variant="secondary"
          onPress={() => setOpen("return")}
          testID="pch-return"
        />
      ) : null}
      {writer && doc.status === "APPROVED" ? (
        <Button title={p.send} icon="send" onPress={() => setOpen("send")} testID="pch-send" />
      ) : null}
      {receivable ? (
        <Button
          title={p.receive}
          icon="download-outline"
          onPress={() => setOpen("receive")}
          testID="pch-receive"
        />
      ) : null}
      {writer && doc.status === "PARTIALLY_RECEIVED" ? (
        <Button
          title={p.close}
          variant="secondary"
          icon="lock-closed-outline"
          onPress={() => setOpen("close")}
          testID="pch-close"
        />
      ) : null}
      {canCancel ? (
        <Button
          title={p.cancelOrder}
          variant="secondary"
          icon="close"
          onPress={() => setOpen("cancel")}
          testID="pch-cancel"
        />
      ) : null}

      <Text style={styles.heading}>{p.lines}</Text>
      {doc.lines.map((line) => {
        const base = line.base_unit_code ?? line.unit_code;
        return (
          <Card key={line.id} style={styles.card} testID={`pch-line-${line.id}`}>
            <Text
              style={styles.body}
            >{`${line.line_no}. ${line.material_code} - ${line.material_name}`}</Text>
            <Text style={styles.muted}>
              {p.lineQty(
                formatQuantity(line.quantity),
                line.unit_code,
                formatDate(line.expected_date),
              )}
            </Text>
            {prices && line.unit_price !== undefined ? (
              <Text style={styles.muted}>
                {p.linePrice(formatQuantity(line.unit_price), money(line.line_total))}
              </Text>
            ) : null}
            {!draft && doc.status !== "CANCELLED" ? (
              <Text style={styles.muted}>
                {p.lineReceived(
                  formatQuantity(line.received_quantity ?? "0") || "0",
                  formatQuantity(line.pending_quantity ?? "0") || "0",
                  base,
                )}
              </Text>
            ) : null}
            {line.request_numbers?.length ? (
              <Text
                style={styles.muted}
              >{`${p.linkRequests}: ${line.request_numbers.join(", ")}`}</Text>
            ) : null}
            {line.note ? <Text style={styles.muted}>{line.note}</Text> : null}
          </Card>
        );
      })}

      {!draft ? (
        <>
          <Text style={styles.heading}>{p.receipts}</Text>
          {doc.receipts.length === 0 ? <Text style={styles.muted}>{p.noReceipts}</Text> : null}
          {doc.receipts.map((receipt) => (
            <Pressable
              key={receipt.id}
              accessibilityRole={onReceipt ? "button" : undefined}
              disabled={!onReceipt}
              onPress={() => onReceipt?.(receipt.id)}
            >
              <Card style={styles.card} testID={`pch-receipt-${receipt.id}`}>
                <Text style={styles.body}>{receipt.number}</Text>
                <Text style={styles.muted}>{formatDate(receipt.receipt_date)}</Text>
              </Card>
            </Pressable>
          ))}
        </>
      ) : null}

      <ConfirmSheet
        visible={open === "submit"}
        title={p.submit}
        body={p.needsManagement}
        confirm={p.submit}
        busy={busy}
        onConfirm={() => void run(() => submitPurchaseOrder(doc.id), p.submitted)}
        onClose={() => setOpen(null)}
        testID="pch-submit-confirm"
      />
      <ConfirmSheet
        visible={open === "approve"}
        title={p.approve}
        body={p.approveQuestion(totalText)}
        confirm={p.approve}
        busy={busy}
        onConfirm={() => void run(() => approveOrder(doc.id), p.approved)}
        onClose={() => setOpen(null)}
        testID="pch-approve-confirm"
      />
      {open === "return" || open === "close" || open === "cancel" ? (
        <NoteSheet
          title={open === "return" ? p.returnToDraft : open === "close" ? p.close : p.cancelOrder}
          busy={busy}
          onConfirm={(note) =>
            void run(
              () =>
                open === "return"
                  ? returnOrderToDraft(doc.id, note)
                  : open === "close"
                    ? closePurchaseOrder(doc.id, note)
                    : cancelPurchaseOrder(doc.id, note),
              open === "return" ? p.returned : open === "close" ? p.closed : p.cancelled,
            )
          }
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open === "send" ? (
        <SendSheet
          doc={doc}
          busy={busy}
          onSend={(email) => void run(() => sendPurchaseOrder(doc.id, email), p.sent)}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open === "receive" ? (
        <ReceiveSheet
          doc={doc}
          onClose={() => setOpen(null)}
          onDone={(receipt) => {
            setOpen(null);
            setDone(p.receiptCreated(receipt.number));
            order.reload();
            onReceipt?.(receipt.id);
          }}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

function NoteSheet({
  title,
  busy,
  onConfirm,
  onClose,
}: {
  title: string;
  busy: boolean;
  onConfirm: (note: string) => void;
  onClose: () => void;
}) {
  const [note, setNote] = useState("");
  return (
    <Sheet visible title={title} onClose={onClose} testID="pch-note-sheet">
      <Field label={p.noteLabel} value={note} onChangeText={setNote} multiline testID="pch-note" />
      <Button
        title={title}
        disabled={!note.trim()}
        loading={busy}
        onPress={() => onConfirm(note.trim())}
        testID="pch-note-confirm"
      />
    </Sheet>
  );
}

function SendSheet({
  doc,
  busy,
  onSend,
  onClose,
}: {
  doc: PurchaseOrderDetail;
  busy: boolean;
  onSend: (email: string) => void;
  onClose: () => void;
}) {
  const [byEmail, setByEmail] = useState(Boolean(doc.supplier_email));
  const [email, setEmail] = useState(doc.supplier_email);
  return (
    <Sheet visible title={p.send} onClose={onClose} testID="pch-send-sheet">
      <View style={styles.switchRow}>
        <Text style={styles.body}>{p.sendByEmail}</Text>
        <Switch
          value={byEmail}
          onValueChange={setByEmail}
          trackColor={{ true: colors.accent }}
          testID="pch-send-email-switch"
        />
      </View>
      {byEmail ? (
        <>
          <Field
            label={p.sendEmail}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            testID="pch-send-email"
          />
          <Text style={styles.muted}>{p.sendHint}</Text>
        </>
      ) : (
        <Text style={styles.muted}>{p.sendWithoutEmail}</Text>
      )}
      <Button
        title={p.send}
        icon="send"
        disabled={byEmail && !email.trim()}
        loading={busy}
        onPress={() => onSend(byEmail ? email.trim() : "")}
        testID="pch-send-confirm"
      />
    </Sheet>
  );
}

interface ReceiveRow {
  orderLine: number;
  label: string;
  unit: string;
  baseUnit: string;
  pending: string;
  selected: boolean;
  quantity: string;
  lotNo: string;
  manufactured: string;
  expiry: string;
}

/** Siparişten taslak mal kabul: satırlar bekleyen miktarla dolar; birim ve fiyat siparişten. */
function ReceiveSheet({
  doc,
  onClose,
  onDone,
  onSessionLost,
}: {
  doc: PurchaseOrderDetail;
  onClose: () => void;
  onDone: (receipt: { id: number; number: string }) => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [date, setDate] = useState(formatDate(todayIso()));
  const [deliveryNote, setDeliveryNote] = useState("");
  const [quarantine, setQuarantine] = useState<{ id: number; label: string } | null>(null);
  const [storage, setStorage] = useState<{ id: number; label: string } | null>(null);
  const [note, setNote] = useState("");
  const [picking, setPicking] = useState<"quarantine" | "storage" | null>(null);
  const [rows, setRows] = useState<ReceiveRow[]>(() =>
    doc.lines
      .filter((line) => Number(line.pending_quantity) > 0)
      .map((line) => ({
        orderLine: line.id,
        label: `${line.material_code} - ${line.material_name}`,
        unit: line.unit_code,
        baseUnit: line.base_unit_code ?? line.unit_code,
        pending: line.pending_quantity ?? "0",
        selected: true,
        // Bekleyen miktar temel birimde; satır birimi temel birimse aynen önerilir (web gibi).
        quantity:
          line.unit_code === line.base_unit_code
            ? editableQuantity(line.pending_quantity ?? "")
            : "",
        lotNo: "",
        manufactured: "",
        expiry: "",
      })),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const setRow = (orderLine: number, patch: Partial<ReceiveRow>) =>
    setRows((current) =>
      current.map((row) => (row.orderLine === orderLine ? { ...row, ...patch } : row)),
    );

  async function submit() {
    const iso = parseDate(date);
    if (!iso) return setError(t.so.invalidDate(p.receiptDate));
    const chosen = rows.filter((row) => row.selected);
    if (chosen.length === 0) return setError(p.receiveNothing);
    const lines = [];
    for (const row of chosen) {
      const quantity = parseQuantity(row.quantity);
      if (!quantity) return setError(t.common.invalidQuantity);
      const optional = (text: string, label: string) => {
        if (!text.trim()) return null;
        const value = parseDate(text);
        if (!value) throw new Error(t.so.invalidDate(label));
        return value;
      };
      try {
        lines.push({
          order_line: row.orderLine,
          quantity,
          supplier_lot_no: row.lotNo.trim(),
          manufactured_at: optional(row.manufactured, p.manufacturedAt),
          expiry_date: optional(row.expiry, p.expiryDate),
        });
      } catch (err) {
        return setError((err as Error).message);
      }
    }
    setBusy(true);
    setError("");
    try {
      const receipt = await receivePurchaseOrder(doc.id, {
        receipt_date: iso,
        delivery_note_no: deliveryNote.trim(),
        quarantine_location: quarantine?.id ?? null,
        storage_location: storage?.id ?? null,
        note: note.trim(),
        lines,
      });
      onDone(receipt);
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Sheet
        visible={picking === null}
        title={p.receive}
        onClose={onClose}
        testID="pch-receive-sheet"
      >
        <Text style={styles.muted}>{p.receiveHint}</Text>
        <Field
          label={p.receiptDate}
          value={date}
          onChangeText={setDate}
          keyboardType="numbers-and-punctuation"
          testID="rcv-date"
        />
        <Field
          label={p.deliveryNote}
          value={deliveryNote}
          onChangeText={setDeliveryNote}
          testID="rcv-note-no"
        />
        <PickerField
          label={p.quarantineLocation}
          value={quarantine?.label ?? ""}
          onPress={() => setPicking("quarantine")}
          testID="rcv-quarantine"
        />
        <PickerField
          label={p.storageLocation}
          value={storage?.label ?? ""}
          onPress={() => setPicking("storage")}
          testID="rcv-storage"
        />
        <Field label={p.notes} value={note} onChangeText={setNote} testID="rcv-note" />
        {rows.map((row) => (
          <Card key={row.orderLine} style={styles.card}>
            <View style={styles.switchRow}>
              <View style={styles.flex}>
                <Text style={styles.body}>{row.label}</Text>
                <Text style={styles.muted}>
                  {p.pendingLine(formatQuantity(row.pending), row.baseUnit)}
                </Text>
              </View>
              <Switch
                value={row.selected}
                onValueChange={(selected) => setRow(row.orderLine, { selected })}
                trackColor={{ true: colors.accent }}
                accessibilityLabel={p.include}
                testID={`rcv-include-${row.orderLine}`}
              />
            </View>
            {row.selected ? (
              <>
                <Field
                  label={p.receiveQuantity(row.unit)}
                  value={row.quantity}
                  onChangeText={(text) => setRow(row.orderLine, { quantity: text })}
                  keyboardType="decimal-pad"
                  testID={`rcv-qty-${row.orderLine}`}
                />
                <Field
                  label={p.supplierLot}
                  value={row.lotNo}
                  onChangeText={(text) => setRow(row.orderLine, { lotNo: text })}
                  testID={`rcv-lot-${row.orderLine}`}
                />
                <Field
                  label={p.manufacturedAt}
                  value={row.manufactured}
                  onChangeText={(text) => setRow(row.orderLine, { manufactured: text })}
                  keyboardType="numbers-and-punctuation"
                  testID={`rcv-mfg-${row.orderLine}`}
                />
                <Field
                  label={p.expiryDate}
                  value={row.expiry}
                  onChangeText={(text) => setRow(row.orderLine, { expiry: text })}
                  keyboardType="numbers-and-punctuation"
                  testID={`rcv-exp-${row.orderLine}`}
                />
              </>
            ) : null}
          </Card>
        ))}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button
          title={p.receive}
          loading={busy}
          onPress={() => void submit()}
          testID="rcv-confirm"
        />
      </Sheet>
      <SearchPicker<LocationOption>
        visible={picking !== null}
        title={picking === "quarantine" ? p.quarantineLocation : p.storageLocation}
        search={(text) =>
          searchLocations(text, picking === "quarantine" ? ["QUARANTINE"] : ["STORAGE"])
        }
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          const value = { id: row.id, label: row.code };
          if (picking === "quarantine") setQuarantine(value);
          else setStorage(value);
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="rcv-location-picker"
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  card: { gap: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    justifyContent: "space-between",
  },
  badges: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  number: { color: colors.accent, fontSize: 15, fontWeight: "700" },
  title: { color: colors.text, fontSize: 16, fontWeight: "600" },
  heading: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 4 },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  danger: { color: colors.danger },
  pressed: { opacity: 0.75 },
});
