// Satış siparişi işlemleri (web'deki sipariş sayfasının düğmeleri): onay (termin zorunlu), termin
// değişikliği, sevkiyat planı, eksikleri / lotu rezerve etme, rezervasyon bırakma, kapatma, iptal.
// Yetki: yazma Satış siparişleri: Değiştirir, onay ve onaylı siparişin iptali Onaylar; sevkiyat
// planı Sevkiyatlar: Değiştirir (web ile aynı; denetim sunucuda).
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  cancelSalesOrder,
  changePromisedDate,
  closeSalesOrder,
  confirmSalesOrder,
  listCandidates,
  planShipment,
  RESERVABLE_STATUSES,
  releaseReservation,
  reserveLot,
  reserveShortages,
  type Reservation,
  type ReservationCandidate,
  type SalesOrderDetail,
  type SalesOrderLine,
} from "../../api/salesOrders";
import type { CurrentUser } from "../../api/types";
import { Sheet } from "../../components/forms";
import { Button, Card, Field, Notice } from "../../components/ui";
import {
  editableQuantity,
  formatDate,
  formatQuantity,
  parseDate,
  parseQuantity,
  todayIso,
} from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { Badge } from "../quality/badges";
import { ConfirmSheet } from "../warehouse/DocActions";

const s = t.so;

type Open =
  | { kind: "confirm" }
  | { kind: "promise" }
  | { kind: "plan" }
  | { kind: "close" }
  | { kind: "cancel" }
  | { kind: "reserve"; line: SalesOrderLine }
  | { kind: "release"; reservation: Reservation };

export function OrderActions({
  doc,
  user,
  onEdit,
  onChanged,
  onPlanned,
  onSessionLost,
}: {
  doc: SalesOrderDetail;
  user: CurrentUser;
  onEdit: (id: number) => void;
  /** İşlem bitti: mesajı göster, siparişi yeniden yükle. */
  onChanged: (message: string) => void;
  onPlanned: (shipmentId: number) => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [open, setOpen] = useState<Open | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const writer = can(user, "sales.orders", "change");
  const approver = can(user, "sales.orders", "approve");
  const isDraft = doc.status === "DRAFT";
  const reservable = writer && RESERVABLE_STATUSES.includes(doc.status);
  const canCancel = (isDraft && writer) || (doc.status === "CONFIRMED" && approver);
  const hasShortage = doc.lines.some((line) => Number(line.shortage_quantity ?? 0) > 0);
  const canPlan =
    can(user, "sales.shipments", "change") &&
    RESERVABLE_STATUSES.includes(doc.status) &&
    doc.lines.some((line) => Number(line.plannable_quantity ?? 0) > 0);
  const reservations = [...(doc.reservations ?? [])].sort(
    (a, b) => Number(b.status === "ACTIVE") - Number(a.status === "ACTIVE"),
  );

  async function run(action: () => Promise<unknown>, message: string | ((r: unknown) => string)) {
    setBusy(true);
    setError("");
    try {
      const result = await action();
      setOpen(null);
      onChanged(typeof message === "string" ? message : message(result));
    } catch (err) {
      setOpen(null);
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {writer && isDraft ? (
        <Button
          title={s.editDraft}
          variant="secondary"
          icon="create-outline"
          onPress={() => onEdit(doc.id)}
          testID="so-edit"
        />
      ) : null}
      {approver && isDraft ? (
        <Button
          title={s.confirm}
          icon="checkmark"
          onPress={() => setOpen({ kind: "confirm" })}
          testID="so-confirm"
        />
      ) : null}
      {writer && RESERVABLE_STATUSES.includes(doc.status) ? (
        <Button
          title={s.changePromisedDate}
          variant="secondary"
          icon="calendar-outline"
          onPress={() => setOpen({ kind: "promise" })}
          testID="so-promise"
        />
      ) : null}
      {canPlan ? (
        <Button
          title={s.planShipment}
          icon="car-outline"
          onPress={() => setOpen({ kind: "plan" })}
          testID="so-plan"
        />
      ) : null}
      {reservable && hasShortage ? (
        <Button
          title={s.reserveShortages}
          variant="secondary"
          icon="refresh"
          loading={busy && open === null}
          onPress={() =>
            void run(
              () => reserveShortages(doc.id),
              (saved) =>
                (saved as SalesOrderDetail).lines.some(
                  (line) => Number(line.shortage_quantity ?? 0) > 0,
                )
                  ? s.stillShort
                  : s.reservedOk,
            )
          }
          testID="so-reserve-shortages"
        />
      ) : null}
      {writer && ["PARTIALLY_SHIPPED", "SHIPPED"].includes(doc.status) ? (
        <Button
          title={s.close}
          variant="secondary"
          icon="lock-closed-outline"
          onPress={() => setOpen({ kind: "close" })}
          testID="so-close"
        />
      ) : null}
      {canCancel ? (
        <Button
          title={s.cancelOrder}
          variant="secondary"
          icon="close"
          onPress={() => setOpen({ kind: "cancel" })}
          testID="so-cancel"
        />
      ) : null}

      {reservable && hasShortage
        ? doc.lines
            .filter((line) => Number(line.shortage_quantity ?? 0) > 0)
            .map((line) => (
              <Button
                key={line.id}
                title={`${s.reserveLot}: ${line.line_no}. ${line.product_code}`}
                variant="secondary"
                icon="pricetag-outline"
                onPress={() => setOpen({ kind: "reserve", line })}
                testID={`so-reserve-${line.id}`}
              />
            ))
        : null}

      {!isDraft ? (
        <>
          <Text style={styles.heading}>{s.reservations}</Text>
          <Text style={styles.muted}>{s.reservationsIntro}</Text>
          {reservations.length === 0 ? <Text style={styles.muted}>{s.noReservations}</Text> : null}
          {reservations.map((row) => (
            <Card key={row.id} style={styles.card} testID={`so-res-${row.id}`}>
              <View style={styles.badges}>
                <Text style={styles.body}>{row.lot_no}</Text>
                <Badge
                  text={row.status_display}
                  tone={row.status === "ACTIVE" ? "accent" : "neutral"}
                />
              </View>
              <Text style={styles.muted}>
                {s.reservationLine(
                  row.line_no,
                  row.location_code,
                  `${formatQuantity(row.quantity)} ${row.unit}`,
                )}
                {row.expiry_date ? ` · SKT ${formatDate(row.expiry_date)}` : ""}
              </Text>
              {reservable && row.status === "ACTIVE" && row.location_type !== "SHIPPING" ? (
                <Button
                  title={s.release}
                  variant="secondary"
                  onPress={() => setOpen({ kind: "release", reservation: row })}
                  testID={`so-release-${row.id}`}
                />
              ) : null}
            </Card>
          ))}
        </>
      ) : null}

      {open?.kind === "confirm" ? (
        <DateSheet
          title={s.confirm}
          body={s.confirmQuestion}
          initial={doc.promised_date ? formatDate(doc.promised_date) : ""}
          withReason={false}
          busy={busy}
          onConfirm={(date) => void run(() => confirmSalesOrder(doc.id, date), s.confirmed)}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open?.kind === "promise" ? (
        <DateSheet
          title={s.changePromisedDate}
          body={s.promisedDateReasonHint}
          initial={doc.promised_date ? formatDate(doc.promised_date) : ""}
          withReason
          busy={busy}
          onConfirm={(date, reason) =>
            void run(() => changePromisedDate(doc.id, date, reason), s.promisedDateChanged)
          }
          onClose={() => setOpen(null)}
        />
      ) : null}
      <ConfirmSheet
        visible={open?.kind === "close"}
        title={s.close}
        body={s.closeQuestion}
        confirm={s.close}
        busy={busy}
        onConfirm={() => void run(() => closeSalesOrder(doc.id), s.closed)}
        onClose={() => setOpen(null)}
        testID="so-close-confirm"
      />
      <ConfirmSheet
        visible={open?.kind === "release"}
        title={s.release}
        body={open?.kind === "release" ? s.releaseQuestion(open.reservation.lot_no) : ""}
        confirm={s.release}
        busy={busy}
        onConfirm={() =>
          open?.kind === "release" &&
          void run(() => releaseReservation(doc.id, open.reservation.id), s.reservedOk)
        }
        onClose={() => setOpen(null)}
        testID="so-release-confirm"
      />
      {open?.kind === "cancel" ? (
        <ReasonSheet
          title={s.cancelOrder}
          label={s.cancelReason}
          busy={busy}
          onConfirm={(reason) => void run(() => cancelSalesOrder(doc.id, reason), s.cancelled)}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open?.kind === "reserve" ? (
        <ReserveSheet
          doc={doc}
          line={open.line}
          busy={busy}
          onReserve={(body) => void run(() => reserveLot(doc.id, body), s.reservedOk)}
          onClose={() => setOpen(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {open?.kind === "plan" ? (
        <PlanSheet
          doc={doc}
          onClose={() => setOpen(null)}
          onPlanned={(id) => {
            setOpen(null);
            onPlanned(id);
          }}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </>
  );
}

function ReasonSheet({
  title,
  label,
  busy,
  onConfirm,
  onClose,
}: {
  title: string;
  label: string;
  busy: boolean;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <Sheet visible title={title} onClose={onClose} testID="so-reason-sheet">
      <Field label={label} value={reason} onChangeText={setReason} multiline testID="so-reason" />
      <Button
        title={title}
        onPress={() => onConfirm(reason.trim())}
        disabled={!reason.trim()}
        loading={busy}
        testID="so-reason-confirm"
      />
    </Sheet>
  );
}

/** Onayda termin (zorunlu) ya da gerekçeli termin değişikliği. */
function DateSheet({
  title,
  body,
  initial,
  withReason,
  busy,
  onConfirm,
  onClose,
}: {
  title: string;
  body: string;
  initial: string;
  withReason: boolean;
  busy: boolean;
  onConfirm: (date: string, reason: string) => void;
  onClose: () => void;
}) {
  const [date, setDate] = useState(initial);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  return (
    <Sheet visible title={title} onClose={onClose} testID="so-date-sheet">
      <Text style={styles.body}>{body}</Text>
      <Field
        label={s.promisedDate}
        value={date}
        onChangeText={setDate}
        keyboardType="numbers-and-punctuation"
        testID="so-date"
      />
      {withReason ? (
        <Field
          label={s.reason}
          value={reason}
          onChangeText={setReason}
          multiline
          testID="so-date-reason"
        />
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={title}
        onPress={() => {
          const iso = parseDate(date);
          if (!iso) return setError(s.invalidDate(s.promisedDate));
          onConfirm(iso, reason.trim());
        }}
        disabled={!date.trim() || (withReason && !reason.trim())}
        loading={busy}
        testID="so-date-confirm"
      />
    </Sheet>
  );
}

function ReserveSheet({
  doc,
  line,
  busy,
  onReserve,
  onClose,
  onSessionLost,
}: {
  doc: SalesOrderDetail;
  line: SalesOrderLine;
  busy: boolean;
  onReserve: (body: { line: number; lot: number; location: number; quantity: string }) => void;
  onClose: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const load = useCallback(() => listCandidates(doc.id, line.id), [doc.id, line.id]);
  const candidates = useLoad(load, onSessionLost);
  const [picked, setPicked] = useState<ReservationCandidate | null>(null);
  const [quantity, setQuantity] = useState("");
  const [error, setError] = useState("");
  const rows = candidates.data ?? [];

  return (
    <Sheet visible title={s.reserveTitle(line.line_no)} onClose={onClose} testID="so-reserve-sheet">
      <Text style={styles.body}>{`${line.product_code} - ${line.product_name}`}</Text>
      {candidates.error ? <Notice tone="error">{candidates.error}</Notice> : null}
      {candidates.data && rows.length === 0 ? (
        <Text style={styles.muted}>{s.noCandidates}</Text>
      ) : null}
      {rows.map((row) => {
        const selected = picked?.lot === row.lot && picked.location === row.location;
        return (
          <Pressable
            key={`${row.lot}-${row.location}`}
            accessibilityRole="button"
            onPress={() => {
              setPicked(row);
              // Web gibi: eksik kadar, kullanılabilirden fazla değil.
              const shortage = Number(line.shortage_quantity ?? 0);
              const available = Number(row.available_quantity);
              setQuantity(editableQuantity(String(Math.min(shortage, available))));
            }}
            testID={`so-cand-${row.lot}-${row.location}`}
            style={[styles.candidate, selected && styles.selected]}
          >
            <View style={styles.badges}>
              <Text style={styles.body}>{row.lot_no}</Text>
              {!row.meets_shelf_life ? <Badge text={s.shelfLifeShort} tone="warning" /> : null}
            </View>
            <Text style={styles.muted}>
              {s.candidateLine(
                row.location_code,
                `${formatQuantity(row.available_quantity)} ${row.unit}`,
                row.expiry_date ? formatDate(row.expiry_date) : "",
              )}
            </Text>
          </Pressable>
        );
      })}
      {picked ? (
        <Field
          label={s.reserveQuantity}
          value={quantity}
          onChangeText={setQuantity}
          keyboardType="decimal-pad"
          testID="so-reserve-quantity"
        />
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={s.reserve}
        disabled={!picked}
        loading={busy}
        onPress={() => {
          const qty = parseQuantity(quantity);
          if (!picked || !qty || Number(qty) <= 0) return setError(t.common.invalidQuantity);
          onReserve({ line: line.id, lot: picked.lot, location: picked.location, quantity: qty });
        }}
        testID="so-reserve-confirm"
      />
    </Sheet>
  );
}

function PlanSheet({
  doc,
  onClose,
  onPlanned,
  onSessionLost,
}: {
  doc: SalesOrderDetail;
  onClose: () => void;
  onPlanned: (shipmentId: number) => void;
  onSessionLost: (error: unknown) => void;
}) {
  const lines = doc.lines.filter((line) => Number(line.plannable_quantity ?? 0) > 0);
  const [date, setDate] = useState(formatDate(doc.requested_delivery_date ?? todayIso()));
  const [plate, setPlate] = useState("");
  const [driver, setDriver] = useState("");
  const [driverId, setDriverId] = useState("");
  const [carrier, setCarrier] = useState("");
  const [notes, setNotes] = useState("");
  const [quantities, setQuantities] = useState<Record<number, string>>(() =>
    Object.fromEntries(lines.map((line) => [line.id, editableQuantity(line.plannable_quantity)])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    const planned = parseDate(date);
    if (!planned) return setError(s.invalidDate(s.plannedDate));
    const payloadLines: { order_line: number; quantity: string }[] = [];
    for (const line of lines) {
      const text = (quantities[line.id] ?? "").trim();
      if (!text) continue;
      const qty = parseQuantity(text);
      if (qty === null) return setError(t.common.invalidQuantity);
      if (Number(qty) > 0) payloadLines.push({ order_line: line.id, quantity: qty });
    }
    const id = driverId.replace(/\s/g, "");
    setBusy(true);
    setError("");
    try {
      const shipment = await planShipment({
        sales_order: doc.id,
        planned_date: planned,
        vehicle_plate: plate.trim(),
        driver_name: driver.trim(),
        ...(id ? { driver_id_no: id } : {}),
        carrier: carrier.trim(),
        notes: notes.trim(),
        lines: payloadLines,
      });
      onPlanned(shipment.id);
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible title={s.planTitle(doc.number)} onClose={onClose} testID="so-plan-sheet">
      <Field
        label={s.plannedDate}
        value={date}
        onChangeText={setDate}
        keyboardType="numbers-and-punctuation"
        testID="plan-date"
      />
      <Field label={s.plate} value={plate} onChangeText={setPlate} testID="plan-plate" />
      <Field label={s.driver} value={driver} onChangeText={setDriver} testID="plan-driver" />
      <Field
        label={s.driverId}
        value={driverId}
        onChangeText={setDriverId}
        keyboardType="number-pad"
        maxLength={11}
        testID="plan-driver-id"
      />
      <Text style={styles.muted}>{s.driverIdHint}</Text>
      <Field label={s.carrier} value={carrier} onChangeText={setCarrier} testID="plan-carrier" />
      <Field label={s.notes} value={notes} onChangeText={setNotes} testID="plan-notes" />
      <Text style={styles.muted}>{s.planIntro}</Text>
      {lines.length === 0 ? <Text style={styles.muted}>{s.nothingToPlan}</Text> : null}
      {lines.map((line) => (
        <View key={line.id} style={styles.planLine}>
          <Text style={styles.body}>{`${line.line_no}. ${line.product_code}`}</Text>
          <Text style={styles.muted}>
            {s.plannable(`${formatQuantity(line.plannable_quantity)} ${line.base_unit_code ?? ""}`)}
          </Text>
          <Field
            label={s.shipQuantity}
            value={quantities[line.id] ?? ""}
            onChangeText={(text) => setQuantities((current) => ({ ...current, [line.id]: text }))}
            keyboardType="decimal-pad"
            testID={`plan-qty-${line.id}`}
          />
        </View>
      ))}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={s.plan}
        disabled={lines.length === 0 || !date.trim()}
        loading={busy}
        onPress={() => void submit()}
        testID="plan-confirm"
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  card: { gap: 4 },
  badges: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  heading: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 4 },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  candidate: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4,
  },
  selected: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  planLine: { gap: 4 },
});
