// Müşteri iadeleri (web'deki İadeler sayfası): liste, taslak girişi, teslim alma (karantina +
// iade numunesi), iptal, imha. Yetki: giriş ve iptal İadeler: Değiştirir; teslim alma ve imha
// İade kabul: Değiştirir (web ile aynı; denetim sunucuda).
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import type { LotRow } from "../../api/inventory";
import {
  cancelReturn,
  getReturn,
  listDispatchedShipments,
  listReturns,
  receiveReturn,
  saveReturn,
  scrapReturnLine,
  searchProductLots,
  type CustomerReturnDetail,
  type DispatchedShipment,
  type ReturnDisposition,
  type ReturnLine,
  type ReturnLinePayload,
  type ReturnStatus,
} from "../../api/returns";
import {
  searchCustomers,
  searchProducts,
  type CustomerOption,
  type ProductOption,
} from "../../api/salesOrders";
import type { CurrentUser } from "../../api/types";
import {
  searchLocations,
  searchUnits,
  type LocationOption,
  type UnitOption,
} from "../../api/warehouse";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Empty, Field, Notice, Success } from "../../components/ui";
import {
  editableQuantity,
  formatDate,
  formatDateTime,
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

const r = t.rt;
const STATUSES = Object.keys(r.status) as ReturnStatus[];

function statusTone(status: ReturnStatus) {
  if (status === "CANCELLED") return "danger" as const;
  if (status === "RECEIVED") return "warning" as const;
  if (status === "CLOSED") return "neutral" as const;
  return "accent" as const;
}

function dispositionTone(value: ReturnDisposition) {
  if (value === "SCRAP") return "danger" as const;
  if (value === "PENDING" || value === "REWORK") return "warning" as const;
  return "accent" as const;
}

export function ReturnsScreen({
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
  const [status, setStatus] = useState<ReturnStatus | null>(null);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const load = useMemo(() => () => listReturns({ status, search }), [status, search]);
  const returns = useLoad(load, onSessionLost);
  const rows = returns.data?.results ?? [];

  return (
    <Screen
      title={r.title}
      subtitle={t.sh.title}
      onBack={onBack}
      refreshing={returns.loading}
      onRefresh={returns.reload}
    >
      {can(user, "returns.returns", "change") ? (
        <Button title={r.newReturn} icon="add" onPress={onNew} testID="rt-new" />
      ) : null}
      <ChipRow
        all={r.allStatuses}
        values={STATUSES}
        labels={r.status}
        value={status}
        onChange={setStatus}
        testID="rt-status"
      />
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={r.search}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        autoCorrect={false}
        style={listStyles.input}
        accessibilityLabel={r.search}
        testID="rt-search"
      />
      {returns.error ? <Notice tone="error">{returns.error}</Notice> : null}
      {returns.data && rows.length === 0 ? (
        <Empty icon="return-down-back-outline" text={r.noRows} />
      ) : null}
      {rows.map((row) => (
        <Pressable
          key={row.id}
          accessibilityRole="button"
          onPress={() => onOpen(row.id)}
          testID={`rt-${row.id}`}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <Card style={styles.card}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <View style={styles.badges}>
                  <Text style={styles.number}>{row.number}</Text>
                  <Badge text={row.status_display} tone={statusTone(row.status)} />
                </View>
                <Text style={styles.title}>{`${row.customer_code} - ${row.customer_name}`}</Text>
                <Text style={styles.muted}>
                  {formatDate(row.return_date)}
                  {row.shipment_number ? ` · ${row.shipment_number}` : ""}
                  {row.reason ? ` · ${row.reason}` : ""}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </View>
          </Card>
        </Pressable>
      ))}
      {returns.data && returns.data.count > rows.length ? (
        <Text style={styles.muted}>{t.st.more(returns.data.count - rows.length)}</Text>
      ) : null}
    </Screen>
  );
}

type Busy = "receive" | "cancel" | "scrap" | null;

export function ReturnScreen({
  id,
  user,
  onEdit,
  onOpenLot,
  onOpenSample,
  onBack,
  onSessionLost,
}: {
  id: number;
  user: CurrentUser;
  onEdit: (id: number) => void;
  onOpenLot?: (lotId: number) => void;
  onOpenSample?: (sampleId: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const load = useCallback(() => getReturn(id), [id]);
  const doc = useLoad(load, onSessionLost);
  const [open, setOpen] = useState<"receive" | "cancel" | { scrap: ReturnLine } | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [done, setDone] = useState("");
  const [error, setError] = useState("");
  const data = doc.data;

  const canChange = can(user, "returns.returns", "change");
  const canHandle = can(user, "returns.receiving", "change");

  async function run(kind: Busy, call: () => Promise<unknown>, message: string) {
    setBusy(kind);
    setError("");
    try {
      await call();
      setOpen(null);
      setDone(message);
      doc.reload();
    } catch (err) {
      setOpen(null);
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen
      title={data?.number ?? r.title}
      subtitle={data ? data.status_display : r.title}
      onBack={onBack}
      refreshing={doc.loading}
      onRefresh={() => {
        setDone("");
        doc.reload();
      }}
    >
      {doc.error ? <Notice tone="error">{doc.error}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {data ? (
        <>
          <Card style={styles.card} testID="rt-header">
            <View style={styles.badges}>
              <Text style={styles.title}>{`${data.customer_code} - ${data.customer_name}`}</Text>
              <Badge text={data.status_display} tone={statusTone(data.status)} />
            </View>
            <Text style={styles.muted}>
              {formatDate(data.return_date)} · {data.quarantine_location_code}
              {data.shipment_number ? ` · ${data.shipment_number}` : ""}
            </Text>
            {data.reason ? <Text style={styles.body}>{data.reason}</Text> : null}
            {data.note ? <Text style={styles.muted}>{data.note}</Text> : null}
            {data.received_at ? (
              <Text style={styles.muted}>
                {r.receivedBy(data.received_by_name ?? "", formatDateTime(data.received_at))}
              </Text>
            ) : null}
            {data.closed_at ? (
              <Text style={styles.muted}>{r.closedAt(formatDateTime(data.closed_at))}</Text>
            ) : null}
            {data.cancel_reason ? (
              <Text style={[styles.muted, styles.danger]}>{r.cancelInfo(data.cancel_reason)}</Text>
            ) : null}
          </Card>
          {data.status === "DRAFT" ? <Notice tone="warning">{r.holdInfo}</Notice> : null}
          {canChange && data.status === "DRAFT" ? (
            <Button
              title={r.edit}
              variant="secondary"
              icon="create-outline"
              onPress={() => onEdit(data.id)}
              testID="rt-edit"
            />
          ) : null}
          {canHandle && data.status === "DRAFT" ? (
            <Button
              title={r.receive}
              icon="checkmark"
              onPress={() => setOpen("receive")}
              testID="rt-receive"
            />
          ) : null}
          {canChange && data.status === "DRAFT" ? (
            <Button
              title={r.cancel}
              variant="secondary"
              icon="close"
              onPress={() => setOpen("cancel")}
              testID="rt-cancel"
            />
          ) : null}

          <Text style={styles.heading}>{r.lines}</Text>
          {data.lines.map((line) => (
            <Card key={line.id} style={styles.card} testID={`rt-line-${line.id}`}>
              <Text
                style={styles.body}
              >{`${line.line_no}. ${line.product_code} - ${line.product_name}`}</Text>
              <Pressable
                accessibilityRole={onOpenLot ? "button" : undefined}
                disabled={!onOpenLot}
                onPress={() => onOpenLot?.(line.lot)}
              >
                <Text style={[styles.muted, onOpenLot && styles.link]}>
                  {r.lineInfo(line.lot_no, `${formatQuantity(line.quantity)} ${line.unit_code}`)}
                  {line.lot_status_display ? ` · ${line.lot_status_display}` : ""}
                </Text>
              </Pressable>
              {line.sample && line.sample_number ? (
                <Pressable
                  accessibilityRole={onOpenSample ? "button" : undefined}
                  disabled={!onOpenSample}
                  onPress={() => onOpenSample?.(line.sample!)}
                >
                  <Text style={[styles.muted, onOpenSample && styles.link]}>
                    {r.sample(line.sample_number)}
                  </Text>
                </Pressable>
              ) : null}
              {data.status !== "DRAFT" && data.status !== "CANCELLED" && line.disposition ? (
                <View style={styles.badges}>
                  <Badge
                    text={line.disposition_display ?? r.disposition[line.disposition]}
                    tone={dispositionTone(line.disposition)}
                  />
                  {line.disposition === "SCRAP" && line.is_scrapped ? (
                    <Text style={styles.muted}>{r.scrapDone}</Text>
                  ) : null}
                </View>
              ) : null}
              {line.disposition === "SCRAP" &&
              !line.is_scrapped &&
              canHandle &&
              data.status === "RECEIVED" ? (
                <Button
                  title={r.scrap}
                  variant="secondary"
                  icon="flame-outline"
                  onPress={() => setOpen({ scrap: line })}
                  testID={`rt-scrap-${line.id}`}
                />
              ) : null}
            </Card>
          ))}

          <ConfirmSheet
            visible={open === "receive"}
            title={r.receive}
            body={r.receiveConfirm}
            confirm={r.receive}
            busy={busy === "receive"}
            onConfirm={() => void run("receive", () => receiveReturn(data.id), r.received)}
            onClose={() => setOpen(null)}
            testID="rt-receive-confirm"
          />
          {open === "cancel" ? (
            <NoteSheet
              title={r.cancel}
              label={r.cancelReason}
              required
              busy={busy === "cancel"}
              onConfirm={(reason) =>
                void run("cancel", () => cancelReturn(data.id, reason), r.cancelled)
              }
              onClose={() => setOpen(null)}
            />
          ) : null}
          {open !== null && typeof open === "object" ? (
            <NoteSheet
              title={r.scrap}
              body={r.scrapHint}
              label={r.note}
              required={false}
              busy={busy === "scrap"}
              onConfirm={(note) =>
                void run("scrap", () => scrapReturnLine(data.id, open.scrap.id, note), r.scrapped)
              }
              onClose={() => setOpen(null)}
            />
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

function NoteSheet({
  title,
  body,
  label,
  required,
  busy,
  onConfirm,
  onClose,
}: {
  title: string;
  body?: string;
  label: string;
  required: boolean;
  busy: boolean;
  onConfirm: (text: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  return (
    <Sheet visible title={title} onClose={onClose} testID="rt-note-sheet">
      {body ? <Text style={styles.body}>{body}</Text> : null}
      <Field label={label} value={text} onChangeText={setText} multiline testID="rt-note" />
      <Button
        title={title}
        disabled={required && !text.trim()}
        loading={busy}
        onPress={() => onConfirm(text.trim())}
        testID="rt-note-confirm"
      />
    </Sheet>
  );
}

interface Ref {
  id: number;
  label: string;
}

interface LineDraft {
  key: number;
  id?: number;
  product: Ref | null;
  lot: Ref | null;
  quantity: string;
  unit: Ref | null;
}

let nextKey = 1;
const emptyLine = (): LineDraft => ({
  key: nextKey++,
  product: null,
  lot: null,
  quantity: "",
  unit: null,
});

type Picking =
  "customer" | "shipment" | "location" | { product: number } | { lot: number } | { unit: number };

function pickKey(picking: Picking | null, kind: "product" | "lot" | "unit"): number | null {
  if (picking === null || typeof picking !== "object" || !(kind in picking)) return null;
  return (picking as Record<string, number>)[kind];
}

export function ReturnFormScreen({
  id,
  onSaved,
  onBack,
  onSessionLost,
}: {
  id?: number;
  onSaved: (id: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [doc, setDoc] = useState<CustomerReturnDetail | null>(null);
  const [customer, setCustomer] = useState<Ref | null>(null);
  const [shipment, setShipment] = useState<Ref | null>(null);
  const [date, setDate] = useState(formatDate(todayIso()));
  const [reason, setReason] = useState("");
  const [location, setLocation] = useState<Ref | null>(null);
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<LineDraft[]>(() => [emptyLine()]);
  const [picking, setPicking] = useState<Picking | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const fail = useCallback(
    (err: unknown) => {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    },
    [onSessionLost],
  );

  useEffect(() => {
    if (!id) return;
    getReturn(id)
      .then((data) => {
        setDoc(data);
        setCustomer({ id: data.customer, label: `${data.customer_code} - ${data.customer_name}` });
        setShipment(
          data.shipment ? { id: data.shipment, label: data.shipment_number ?? "" } : null,
        );
        setDate(formatDate(data.return_date));
        setReason(data.reason);
        setLocation({ id: data.quarantine_location, label: data.quarantine_location_code });
        setNote(data.note);
        setLines(
          data.lines.map((line) => ({
            key: nextKey++,
            id: line.id,
            product: { id: line.product, label: `${line.product_code} - ${line.product_name}` },
            lot: { id: line.lot, label: line.lot_no },
            quantity: editableQuantity(line.quantity),
            unit: { id: line.unit, label: line.unit_code },
          })),
        );
      })
      .catch(fail);
  }, [id, fail]);

  const updateLine = (key: number, patch: Partial<LineDraft>) =>
    setLines((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  async function save() {
    const iso = parseDate(date);
    if (!iso) return setError(t.so.invalidDate(r.returnDate));
    const filled = lines.filter((line) => line.product || line.lot || line.quantity.trim());
    const payload: ReturnLinePayload[] = [];
    for (const line of filled) {
      const quantity = parseQuantity(line.quantity);
      if (!line.product || !line.lot || !line.unit || !quantity) return setError(r.lineIncomplete);
      payload.push({
        ...(line.id ? { id: line.id } : {}),
        product: line.product.id,
        lot: line.lot.id,
        quantity,
        unit: line.unit.id,
      });
    }
    setBusy(true);
    setError("");
    try {
      const saved = await saveReturn(doc?.id ?? null, {
        customer: customer?.id ?? null,
        shipment: shipment?.id ?? null,
        return_date: iso,
        reason: reason.trim(),
        quarantine_location: location?.id ?? null,
        note: note.trim(),
        lines: payload,
      });
      onSaved(saved.id);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  const productKey = pickKey(picking, "product");
  const lotKey = pickKey(picking, "lot");
  const unitKey = pickKey(picking, "unit");
  const lotProduct = lines.find((line) => line.key === lotKey)?.product?.id ?? null;
  const loading = Boolean(id) && !doc && !error;

  return (
    <Screen title={doc ? doc.number : r.newReturn} subtitle={r.title} onBack={onBack}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {loading ? null : (
        <>
          <Notice tone="warning">{r.holdInfo}</Notice>
          <PickerField
            label={r.customer}
            value={customer?.label ?? ""}
            onPress={() => setPicking("customer")}
            testID="rtf-customer"
          />
          <PickerField
            label={r.shipment}
            value={shipment?.label ?? ""}
            onPress={() => (customer ? setPicking("shipment") : setError(r.customerFirst))}
            testID="rtf-shipment"
          />
          <Text style={styles.muted}>{r.shipmentHint}</Text>
          {shipment ? (
            <Button
              title={r.clearShipment}
              variant="secondary"
              onPress={() => setShipment(null)}
              testID="rtf-shipment-clear"
            />
          ) : null}
          <Field
            label={r.returnDate}
            value={date}
            onChangeText={setDate}
            keyboardType="numbers-and-punctuation"
            testID="rtf-date"
          />
          <PickerField
            label={r.quarantineLocation}
            value={location?.label ?? ""}
            onPress={() => setPicking("location")}
            testID="rtf-location"
          />
          <Text style={styles.muted}>{r.quarantineHint}</Text>
          <Field
            label={r.reason}
            value={reason}
            onChangeText={setReason}
            multiline
            testID="rtf-reason"
          />
          <Field label={r.note} value={note} onChangeText={setNote} multiline testID="rtf-note" />

          <Text style={styles.heading}>{r.lines}</Text>
          {lines.map((line, index) => (
            <Card key={line.key} style={styles.card}>
              <PickerField
                label={`${index + 1}. ${r.product}`}
                value={line.product?.label ?? ""}
                onPress={() => setPicking({ product: line.key })}
                testID={`rtf-product-${index}`}
              />
              <PickerField
                label={r.lot}
                value={line.lot?.label ?? ""}
                placeholder={line.product ? undefined : r.lotFirst}
                disabled={!line.product}
                onPress={() => setPicking({ lot: line.key })}
                testID={`rtf-lot-${index}`}
              />
              <View style={styles.rowFields}>
                <View style={styles.flex}>
                  <Field
                    label={r.quantity}
                    value={line.quantity}
                    onChangeText={(text) => updateLine(line.key, { quantity: text })}
                    keyboardType="decimal-pad"
                    testID={`rtf-quantity-${index}`}
                  />
                </View>
                <View style={styles.unit}>
                  <PickerField
                    label={r.unit}
                    value={line.unit?.label ?? ""}
                    onPress={() => setPicking({ unit: line.key })}
                    testID={`rtf-unit-${index}`}
                  />
                </View>
              </View>
              <Button
                title={r.removeLine}
                variant="secondary"
                icon="trash-outline"
                onPress={() => setLines((rows) => rows.filter((row) => row.key !== line.key))}
                testID={`rtf-remove-${index}`}
              />
            </Card>
          ))}
          <Button
            title={r.addLine}
            variant="secondary"
            icon="add"
            onPress={() => setLines((rows) => [...rows, emptyLine()])}
            testID="rtf-add-line"
          />
          <Button
            title={r.saveDraft}
            onPress={() => void save()}
            loading={busy}
            testID="rtf-save"
          />
        </>
      )}

      <SearchPicker<CustomerOption>
        visible={picking === "customer"}
        title={r.customer}
        search={searchCustomers}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          if (customer?.id !== row.id) setShipment(null);
          setCustomer({ id: row.id, label: `${row.code} - ${row.name}` });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="rtf-customer-picker"
      />
      <SearchPicker<DispatchedShipment>
        visible={picking === "shipment" && customer !== null}
        title={r.shipment}
        search={() => listDispatchedShipments(customer!.id)}
        toItem={(row) => ({
          id: row.id,
          title: row.number,
          subtitle: r.shipmentLine(row.order_number, formatDate(row.planned_date)),
        })}
        onPick={(row) => {
          setShipment({ id: row.id, label: row.number });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="rtf-shipment-picker"
      />
      <SearchPicker<LocationOption>
        visible={picking === "location"}
        title={r.quarantineLocation}
        search={(text) => searchLocations(text, ["QUARANTINE"])}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setLocation({ id: row.id, label: row.code });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="rtf-location-picker"
      />
      <SearchPicker<ProductOption>
        visible={productKey !== null}
        title={r.product}
        search={searchProducts}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          if (productKey !== null) {
            setLines((rows) =>
              rows.map((line) =>
                line.key === productKey
                  ? {
                      ...line,
                      product: { id: row.id, label: `${row.code} - ${row.name}` },
                      // Ürün değişince lot boşalır; birim boşsa temel birim gelir (web gibi).
                      lot: line.product?.id === row.id ? line.lot : null,
                      unit: line.unit ?? { id: row.base_unit, label: row.base_unit_code ?? "" },
                    }
                  : line,
              ),
            );
          }
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="rtf-product-picker"
      />
      <SearchPicker<LotRow>
        visible={lotKey !== null && lotProduct !== null}
        title={r.lot}
        search={(text) => searchProductLots(lotProduct!, text)}
        toItem={(row) => ({
          id: row.id,
          title: row.lot_no,
          subtitle: row.expiry_date ? `SKT ${formatDate(row.expiry_date)}` : row.status_display,
        })}
        onPick={(row) => {
          if (lotKey !== null) updateLine(lotKey, { lot: { id: row.id, label: row.lot_no } });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="rtf-lot-picker"
      />
      <SearchPicker<UnitOption>
        visible={unitKey !== null}
        title={r.unit}
        search={searchUnits}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          if (unitKey !== null) updateLine(unitKey, { unit: { id: row.id, label: row.code } });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="rtf-unit-picker"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  card: { gap: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowFields: { flexDirection: "row", gap: 10, alignItems: "flex-end" },
  unit: { width: 130 },
  badges: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  number: { color: colors.accent, fontSize: 15, fontWeight: "700" },
  title: { color: colors.text, fontSize: 16, fontWeight: "600" },
  heading: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 4 },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  link: { color: colors.accent },
  danger: { color: colors.danger },
  pressed: { opacity: 0.75 },
});
