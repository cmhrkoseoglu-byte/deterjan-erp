// Sevkiyat (depo tableti ve sevkiyat): satır satır lot okutma, okutmayı geri alma, "Yükleme tamam"
// ve sevk onayı. Rezervasyon, raf ömrü, lot ve durum kuralları sunucuda (sales.services).
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, Vibration, View } from "react-native";
import { can } from "../../access";
import { ApiError, errorMessage, isUnauthenticated } from "../../api/client";
import {
  cancelShipment,
  dispatchShipment,
  OPEN_SHIPMENT_STATUSES,
  updateShipment,
  getShipment,
  loadShipment,
  pickShipmentLot,
  shipmentSuggestions,
  undoShipmentPick,
  updateVehicle,
  type LineSuggestion,
  type ShipmentDetail,
  type ShipmentLine,
  type ShipmentPick,
} from "../../api/sales";
import type { CurrentUser } from "../../api/types";
import { ScanBox, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Empty, Field, Notice, Success } from "../../components/ui";
import { editableQuantity, formatDate, formatQuantity, parseQuantity } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { orderStyles } from "../production/OrderList";
import { VIBRATE_ERROR, VIBRATE_OK } from "../ScanScreen";
import { ConfirmSheet } from "../warehouse/DocActions";
import { Option } from "../warehouse/TransferScreen";
import { ShipmentCancelSheet, ShipmentHeaderSheet } from "./ShipmentHeader";
import { shipmentCard } from "./shipments";

const PICKABLE = ["PLANNED", "PICKING"];

/** Satırın kalan miktarı (sipariş − toplanan), sıfırın altına inmez. */
export function remainingOf(line: ShipmentLine): number {
  return Math.max(0, Number(line.quantity) - Number(line.picked_quantity ?? 0));
}

export function ShipmentScreen({
  id,
  user,
  onOpenOrder,
  onBack,
  onSessionLost,
}: {
  id: number;
  user: CurrentUser;
  /** Verilirse siparişe geçiş düğmesi görünür (Satış siparişleri: Görür). */
  onOpenOrder?: (orderId: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [shipment, setShipment] = useState<ShipmentDetail | null>(null);
  const [suggestions, setSuggestions] = useState<LineSuggestion[] | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [line, setLine] = useState<ShipmentLine | null>(null);
  const [undoing, setUndoing] = useState<ShipmentPick | null>(null);
  const [loading, setLoading] = useState(false);
  const [dispatching, setDispatching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [vehicle, setVehicle] = useState({ vehicle_plate: "", driver_name: "", carrier: "" });

  const canPick = can(user, "sales.picking", "change");
  const canDispatch = can(user, "sales.shipments", "approve");
  const canWrite = can(user, "sales.shipments", "change");

  const fail = useCallback(
    (err: unknown) => {
      if (isUnauthenticated(err)) onSessionLost(err);
      else {
        setError(errorMessage(err));
        Vibration.vibrate(VIBRATE_ERROR);
      }
    },
    [onSessionLost],
  );

  const show = useCallback((data: ShipmentDetail) => {
    setShipment(data);
    setVehicle({
      vehicle_plate: data.vehicle_plate,
      driver_name: data.driver_name,
      carrier: data.carrier,
    });
  }, []);

  const reloadSuggestions = useCallback(() => {
    if (!canPick) return;
    shipmentSuggestions(id)
      .then(setSuggestions)
      .catch(() => setSuggestions([]));
  }, [id, canPick]);

  const reload = useCallback(() => {
    getShipment(id)
      .then((data) => {
        show(data);
        setError("");
        if (PICKABLE.includes(data.status)) reloadSuggestions();
      })
      .catch(fail);
  }, [id, show, fail, reloadSuggestions]);

  useEffect(() => {
    reload();
  }, [reload]);

  async function run(call: () => Promise<ShipmentDetail>, text: (d: ShipmentDetail) => string) {
    setBusy(true);
    setError("");
    try {
      const data = await call();
      show(data);
      setMessage(text(data));
      Vibration.vibrate(VIBRATE_OK);
      if (PICKABLE.includes(data.status)) reloadSuggestions();
      return true;
    } catch (err) {
      fail(err);
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!shipment) {
    return (
      <Screen title={t.sh.picking} onBack={onBack}>
        {error ? (
          <Notice tone="error">{error}</Notice>
        ) : (
          <ActivityIndicator color={colors.accent} />
        )}
      </Screen>
    );
  }

  const card = shipmentCard(shipment);
  const pickable = canPick && PICKABLE.includes(shipment.status);
  const active = shipment.picks.filter((pick) => !pick.returned_at);
  const finished = shipment.status === "DISPATCHED" || shipment.status === "CANCELLED";
  const openStatus = OPEN_SHIPMENT_STATUSES.includes(shipment.status);

  async function dispatch() {
    if (!shipment) return;
    const body = {
      vehicle_plate: vehicle.vehicle_plate.trim(),
      driver_name: vehicle.driver_name.trim(),
      carrier: vehicle.carrier.trim(),
    };
    if (!body.vehicle_plate || !body.driver_name) {
      setDispatching(false);
      return setError(t.sh.vehicleRequired);
    }
    const changed =
      body.vehicle_plate !== shipment.vehicle_plate ||
      body.driver_name !== shipment.driver_name ||
      body.carrier !== shipment.carrier;
    await run(
      async () => {
        if (changed) await updateVehicle(shipment.id, body);
        return dispatchShipment(shipment.id, "");
      },
      (data) => t.sh.dispatched(data.number),
    );
    setDispatching(false);
  }

  return (
    <Screen
      title={shipment.number}
      subtitle={shipment.status_display}
      onBack={onBack}
      refreshing={false}
      onRefresh={reload}
    >
      {message ? <Success>{message}</Success> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Card style={styles.head}>
        <Text style={styles.title}>{card.title}</Text>
        {card.lines.map((text) => (
          <Text key={text} style={styles.muted}>
            {text}
          </Text>
        ))}
        {shipment.delivery_address ? (
          <Text style={styles.muted}>{t.sh.address(shipment.delivery_address)}</Text>
        ) : null}
        {shipment.min_remaining_shelf_life_days ? (
          <Text style={styles.warn}>{t.sh.shelfLife(shipment.min_remaining_shelf_life_days)}</Text>
        ) : null}
        {shipment.driver_id_no_masked ? (
          <Text style={styles.muted}>{t.sh.driverIdMasked(shipment.driver_id_no_masked)}</Text>
        ) : null}
        {shipment.notes ? <Text style={styles.muted}>{shipment.notes}</Text> : null}
        {shipment.cancel_reason ? (
          <Text style={styles.warn}>{t.sh.cancelInfo(shipment.cancel_reason)}</Text>
        ) : null}
      </Card>
      {onOpenOrder && can(user, "sales.orders") ? (
        <Button
          title={t.sh.openOrder(shipment.order_number)}
          variant="secondary"
          icon="document-text-outline"
          onPress={() => onOpenOrder(shipment.sales_order)}
          testID="sh-order"
        />
      ) : null}
      {canWrite && openStatus ? (
        <Button
          title={t.sh.editHeader}
          variant="secondary"
          icon="create-outline"
          onPress={() => setEditing(true)}
          testID="sh-edit"
        />
      ) : null}
      {finished ? <Notice tone="warning">{t.sh.readOnly(shipment.status_display)}</Notice> : null}

      <Text style={styles.section}>{t.sh.lines}</Text>
      {shipment.lines.map((row) => {
        const remaining = remainingOf(row);
        const open = pickable && remaining > 0;
        return (
          <Pressable
            key={row.id}
            accessibilityRole="button"
            disabled={!open}
            onPress={() => setLine(row)}
            testID={`line-${row.id}`}
          >
            <Card style={styles.row}>
              <View style={styles.flex}>
                <View style={styles.top}>
                  <Text style={styles.number}>{t.sh.lineTitle(row.line_no, row.product_code)}</Text>
                  {remaining === 0 ? (
                    <View style={orderStyles.chip}>
                      <Text style={orderStyles.chipText}>{t.sh.done}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.body}>{row.product_name}</Text>
                <Text style={styles.muted}>
                  {t.sh.lineProgress(
                    formatQuantity(row.picked_quantity ?? "0"),
                    formatQuantity(row.quantity),
                    row.unit,
                  )}
                </Text>
                {remaining > 0 ? (
                  <Text style={styles.warn}>
                    {t.sh.remaining(formatQuantity(String(remaining)), row.unit)}
                  </Text>
                ) : null}
              </View>
              {open ? <Ionicons name="barcode-outline" size={22} color={colors.accent} /> : null}
            </Card>
          </Pressable>
        );
      })}

      <Text style={styles.section}>{t.sh.picks}</Text>
      {active.length === 0 ? <Empty icon="cube-outline" text={t.sh.noPicks} /> : null}
      {active.map((pick) => {
        const unit = shipment.lines.find((row) => row.id === pick.line)?.unit ?? "";
        return (
          <Card key={pick.id} style={styles.row}>
            <View style={styles.flex}>
              <Text style={styles.number}>{t.sh.lineTitle(pick.line_no, pick.product_code)}</Text>
              <Text style={styles.body}>
                {t.sh.pickRow(
                  pick.lot_no,
                  formatQuantity(pick.quantity),
                  unit,
                  pick.from_location_code,
                )}
              </Text>
              {pick.expiry_date ? (
                <Text style={styles.muted}>{t.scan.expiry(formatDate(pick.expiry_date))}</Text>
              ) : null}
              {pick.deviation_reason ? (
                <Text style={styles.muted}>{t.sh.deviation(pick.deviation_reason)}</Text>
              ) : null}
            </View>
            {pickable && !pick.is_shipped ? (
              <Button
                title={t.sh.undo}
                variant="secondary"
                onPress={() => setUndoing(pick)}
                testID={`undo-${pick.id}`}
              />
            ) : null}
          </Card>
        );
      })}

      {canPick && shipment.status === "PICKING" ? (
        <Button
          title={t.sh.load}
          icon="checkmark-done"
          onPress={() => setLoading(true)}
          testID="load"
        />
      ) : null}

      {shipment.status === "LOADED" && canDispatch ? (
        <Card style={styles.head}>
          <Text style={styles.section}>{t.sh.dispatchTitle}</Text>
          <Field
            label={t.sh.plate}
            value={vehicle.vehicle_plate}
            onChangeText={(text) => setVehicle({ ...vehicle, vehicle_plate: text })}
            autoCapitalize="characters"
            testID="plate"
          />
          <Field
            label={t.sh.driver}
            value={vehicle.driver_name}
            onChangeText={(text) => setVehicle({ ...vehicle, driver_name: text })}
            testID="driver"
          />
          <Field
            label={t.sh.carrier}
            value={vehicle.carrier}
            onChangeText={(text) => setVehicle({ ...vehicle, carrier: text })}
            testID="carrier"
          />
          <Text style={styles.muted}>{t.sh.dispatchHint}</Text>
          <Button
            title={t.sh.dispatch}
            icon="car-outline"
            onPress={() => setDispatching(true)}
            testID="dispatch"
          />
        </Card>
      ) : null}
      {shipment.status === "LOADED" && !canDispatch ? (
        <Notice tone="warning">{t.sh.awaitingDispatch}</Notice>
      ) : null}
      {canWrite && openStatus ? (
        <Button
          title={t.sh.cancel}
          variant="secondary"
          icon="close"
          onPress={() => setCancelling(true)}
          testID="sh-cancel"
        />
      ) : null}
      {editing ? (
        <ShipmentHeaderSheet
          shipment={shipment}
          busy={busy}
          onClose={() => setEditing(false)}
          onSave={(body) =>
            void run(
              () => updateShipment(shipment.id, body),
              () => t.sh.headerSaved,
            ).then((ok) => ok && setEditing(false))
          }
        />
      ) : null}
      {cancelling ? (
        <ShipmentCancelSheet
          busy={busy}
          onClose={() => setCancelling(false)}
          onConfirm={(reason) =>
            void run(
              () => cancelShipment(shipment.id, reason),
              () => t.sh.cancelled,
            ).then(() => setCancelling(false))
          }
        />
      ) : null}

      {line ? (
        <ShipPickSheet
          key={line.id}
          line={line}
          suggestion={suggestions?.find((row) => row.line === line.id) ?? null}
          loadingSuggestions={suggestions === null}
          onClose={() => setLine(null)}
          onPick={async (body) => {
            // Hata pencerede gösterilir (rezerve olmayan lotta gerekçe alanı açılır).
            const data = await pickShipmentLot(shipment.id, body.payload);
            show(data);
            setError("");
            setMessage(t.sh.picked(body.label, formatQuantity(body.payload.quantity), line.unit));
            Vibration.vibrate(VIBRATE_OK);
            reloadSuggestions();
            setLine(null);
          }}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {undoing ? (
        <UndoSheet
          key={undoing.id}
          pick={undoing}
          busy={busy}
          onClose={() => setUndoing(null)}
          onConfirm={async (note) => {
            const ok = await run(
              () => undoShipmentPick(shipment.id, undoing.id, note),
              () => t.sh.undone(undoing.lot_no),
            );
            if (ok) setUndoing(null);
          }}
        />
      ) : null}
      <ConfirmSheet
        visible={loading}
        title={t.sh.loadTitle}
        body={t.sh.loadBody}
        confirm={t.sh.load}
        busy={busy}
        onConfirm={() =>
          void run(
            () => loadShipment(shipment.id, ""),
            (data) => t.sh.loaded(data.number),
          ).then(() => setLoading(false))
        }
        onClose={() => setLoading(false)}
        testID="load-confirm"
      />
      <ConfirmSheet
        visible={dispatching}
        title={t.sh.dispatchTitle}
        body={t.sh.dispatchBody}
        confirm={t.sh.dispatch}
        busy={busy}
        onConfirm={() => void dispatch()}
        onClose={() => setDispatching(false)}
        testID="dispatch-confirm"
      />
    </Screen>
  );
}

interface PickRequest {
  payload: { lot?: number; lot_no?: string; quantity: string; reason?: string };
  label: string;
}

function ShipPickSheet({
  line,
  suggestion,
  loadingSuggestions,
  onClose,
  onPick,
  onSessionLost,
}: {
  line: ShipmentLine;
  suggestion: LineSuggestion | null;
  loadingSuggestions: boolean;
  onClose: () => void;
  /** Başarıda pencereyi kapatır; hata fırlatır. */
  onPick: (body: PickRequest) => Promise<void>;
  onSessionLost: (error: unknown) => void;
}) {
  const [lot, setLot] = useState<{ id?: number; scanned?: string; label: string } | null>(null);
  const [quantity, setQuantity] = useState(editableQuantity(String(remainingOf(line))));
  const [reason, setReason] = useState("");
  const [needReason, setNeedReason] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!lot) return setError(t.sh.lotRequired);
    const qty = parseQuantity(quantity);
    if (!qty || Number(qty) <= 0) return setError(t.common.invalidQuantity);
    if (needReason && !reason.trim()) return setError(t.sh.reasonRequired);
    setBusy(true);
    setError("");
    try {
      const payload = {
        ...(lot.id ? { lot: lot.id } : { lot_no: lot.scanned }),
        quantity: qty,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      };
      await onPick({ payload, label: lot.label });
    } catch (err) {
      if (isUnauthenticated(err)) return onSessionLost(err);
      if (err instanceof ApiError && err.code === "lot_not_reserved") setNeedReason(true);
      setError(errorMessage(err));
      Vibration.vibrate(VIBRATE_ERROR);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible title={t.sh.pickTitle(line.product_code)} onClose={onClose} testID="ship-pick">
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Text style={styles.muted}>
        {t.sh.remaining(formatQuantity(String(remainingOf(line))), line.unit)}
      </Text>
      <ScanBox
        label={t.sh.scanLot}
        onCode={(code) => setLot({ scanned: code, label: code })}
        busy={busy}
        autoFocus
        testID="ship-scan"
      />
      <Text style={styles.label}>{t.sh.suggestions}</Text>
      {loadingSuggestions ? <ActivityIndicator color={colors.accent} /> : null}
      {!loadingSuggestions && !suggestion?.suggestions.length ? (
        <Text style={styles.muted}>{t.sh.noSuggestions}</Text>
      ) : null}
      {suggestion?.suggestions.slice(0, 6).map((row) => (
        <Option
          key={`${row.lot}-${row.location}`}
          title={`${row.lot_no} · ${row.location_code}`}
          subtitle={[
            `${formatQuantity(row.quantity)} ${line.unit}`,
            row.expiry_date ? t.scan.expiry(formatDate(row.expiry_date)) : "",
            row.reserved ? t.sh.reserved : "",
            row.meets_shelf_life ? "" : t.sh.shortShelfLife,
          ]
            .filter(Boolean)
            .join(" · ")}
          selected={lot?.id === row.lot}
          onPress={() => setLot({ id: row.lot, label: row.lot_no })}
          testID={`ship-lot-${row.lot}`}
        />
      ))}
      {lot ? <Text style={styles.lot}>{t.sh.selectedLot(lot.label)}</Text> : null}
      <Field
        label={t.sh.quantity(line.unit)}
        value={quantity}
        onChangeText={setQuantity}
        keyboardType="decimal-pad"
        testID="ship-quantity"
      />
      {needReason ? (
        <>
          <Text style={styles.warn}>{t.sh.reasonHelp}</Text>
          <Field label={t.sh.reason} value={reason} onChangeText={setReason} testID="ship-reason" />
        </>
      ) : null}
      <Button
        title={t.sh.doPick}
        icon="arrow-forward"
        onPress={() => void submit()}
        loading={busy}
        testID="ship-submit"
      />
    </Sheet>
  );
}

function UndoSheet({
  pick,
  busy,
  onClose,
  onConfirm,
}: {
  pick: ShipmentPick;
  busy: boolean;
  onClose: () => void;
  onConfirm: (note: string) => void;
}) {
  const [note, setNote] = useState("");
  return (
    <Sheet visible title={t.sh.undoTitle(pick.lot_no)} onClose={onClose}>
      <Text style={styles.muted}>{t.sh.undoBody}</Text>
      <Field label={t.wh.note} value={note} onChangeText={setNote} testID="undo-note" />
      <Button
        title={t.sh.undo}
        icon="arrow-undo"
        onPress={() => onConfirm(note.trim())}
        loading={busy}
        testID="undo-confirm"
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  flex: { flex: 1, gap: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  top: { flexDirection: "row", alignItems: "center", gap: 8 },
  number: { color: colors.accent, fontSize: 15, fontWeight: "700" },
  title: { color: colors.text, fontSize: 18, fontWeight: "600" },
  body: { color: colors.text, fontSize: 15 },
  muted: { color: colors.muted, fontSize: 14 },
  warn: { color: colors.warning, fontSize: 14 },
  label: { fontSize: 14, fontWeight: "500", color: colors.muted, marginLeft: 4 },
  lot: { color: colors.accent, fontSize: 15, fontWeight: "600" },
  section: { color: colors.text, fontSize: 18, fontWeight: "600", marginTop: 4 },
});
