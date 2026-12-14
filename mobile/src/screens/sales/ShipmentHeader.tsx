// Sevkiyat başlığı (web'deki "Araç ve şoför" penceresi) ve sevkiyat iptali. Şoför TC kimlik no
// yalnızca yazılır: boş bırakılırsa kayıtlı numara değişmez, ekranda maskeli görünür.
import { useState } from "react";
import { StyleSheet, Text } from "react-native";
import type { ShipmentDetail, ShipmentHeaderPayload } from "../../api/sales";
import { Sheet } from "../../components/forms";
import { Button, Field, Notice } from "../../components/ui";
import { formatDate, parseDate } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";

export function ShipmentHeaderSheet({
  shipment,
  busy,
  onSave,
  onClose,
}: {
  shipment: ShipmentDetail;
  busy: boolean;
  onSave: (body: ShipmentHeaderPayload) => void;
  onClose: () => void;
}) {
  const [date, setDate] = useState(formatDate(shipment.planned_date));
  const [plate, setPlate] = useState(shipment.vehicle_plate);
  const [driver, setDriver] = useState(shipment.driver_name);
  const [driverId, setDriverId] = useState("");
  const [carrier, setCarrier] = useState(shipment.carrier);
  const [notes, setNotes] = useState(shipment.notes);
  const [error, setError] = useState("");
  return (
    <Sheet visible title={t.sh.editHeader} onClose={onClose} testID="sh-header-sheet">
      <Field
        label={t.so.plannedDate}
        value={date}
        onChangeText={setDate}
        keyboardType="numbers-and-punctuation"
        testID="sh-date"
      />
      <Field
        label={t.so.plate}
        value={plate}
        onChangeText={setPlate}
        autoCapitalize="characters"
        testID="sh-plate"
      />
      <Field label={t.so.driver} value={driver} onChangeText={setDriver} testID="sh-driver" />
      <Field
        label={t.so.driverId}
        value={driverId}
        onChangeText={setDriverId}
        keyboardType="number-pad"
        maxLength={11}
        testID="sh-driver-id"
      />
      <Text style={styles.muted}>
        {shipment.driver_id_no_masked
          ? t.so.driverIdKeep(shipment.driver_id_no_masked)
          : t.so.driverIdHint}
      </Text>
      <Field label={t.so.carrier} value={carrier} onChangeText={setCarrier} testID="sh-carrier" />
      <Field label={t.so.notes} value={notes} onChangeText={setNotes} testID="sh-notes" />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={t.common.save}
        loading={busy}
        onPress={() => {
          const planned = parseDate(date);
          if (!planned) return setError(t.so.invalidDate(t.so.plannedDate));
          const id = driverId.replace(/\s/g, "");
          onSave({
            planned_date: planned,
            vehicle_plate: plate.trim(),
            driver_name: driver.trim(),
            ...(id ? { driver_id_no: id } : {}),
            carrier: carrier.trim(),
            notes: notes.trim(),
          });
        }}
        testID="sh-header-save"
      />
    </Sheet>
  );
}

export function ShipmentCancelSheet({
  busy,
  onConfirm,
  onClose,
}: {
  busy: boolean;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <Sheet visible title={t.sh.cancel} onClose={onClose} testID="sh-cancel-sheet">
      <Field
        label={t.sh.cancelReason}
        value={reason}
        onChangeText={setReason}
        multiline
        testID="sh-cancel-reason"
      />
      <Button
        title={t.sh.cancel}
        disabled={!reason.trim()}
        loading={busy}
        onPress={() => onConfirm(reason.trim())}
        testID="sh-cancel-confirm"
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
});
