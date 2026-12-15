// Transfer: lot okut → kaynak lokasyon (lotun bakiyelerinden) → hedef lokasyon okut ya da seç →
// miktar (varsayılan tüm bakiye) → transfer. Kurallar (negatif stok, aynı lokasyon) sunucuda.
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, Vibration, View } from "react-native";
import { errorMessage, isUnauthenticated } from "../../api/client";
import { fetchLot, type LotBalance, type LotDetail, type ScanLot } from "../../api/inventory";
import { searchLocations, transferLot, type LocationOption } from "../../api/warehouse";
import { PickerField, ScanBox, SearchPicker } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Field, Notice, Success } from "../../components/ui";
import { editableQuantity, formatQuantity, parseQuantity } from "../../format";
import { VIBRATE_ERROR, VIBRATE_OK } from "../ScanScreen";
import { t } from "../../strings";
import { colors, radius } from "../../theme";
import { ScanMismatch, scanLocation, scanLots } from "./lookup";

interface Target {
  id: number;
  code: string;
}

export function TransferScreen({
  initialLotId,
  onBack,
  onSessionLost,
}: {
  /** Lot ayrıntısından gelindi: lot okutulmadan açılır. */
  initialLotId?: number;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [choices, setChoices] = useState<ScanLot[]>([]);
  const [lot, setLot] = useState<LotDetail | null>(null);
  const [source, setSource] = useState<LotBalance | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [picking, setPicking] = useState(false);

  const fail = useCallback(
    (err: unknown) => {
      if (isUnauthenticated(err)) return onSessionLost(err);
      setError(err instanceof ScanMismatch ? err.message : errorMessage(err));
      Vibration.vibrate(VIBRATE_ERROR);
    },
    [onSessionLost],
  );

  function reset() {
    setChoices([]);
    setLot(null);
    setSource(null);
    setTarget(null);
    setQuantity("");
    setNote("");
    setError("");
  }

  function chooseSource(balance: LotBalance) {
    setSource(balance);
    setQuantity(editableQuantity(balance.quantity));
  }

  async function openLot(id: number) {
    setBusy(true);
    try {
      const detail = await fetchLot(id);
      setChoices([]);
      setLot(detail);
      if (detail.balances.length === 0) {
        setError(t.wh.noBalance);
        Vibration.vibrate(VIBRATE_ERROR);
      } else {
        Vibration.vibrate(VIBRATE_OK);
        if (detail.balances.length === 1) chooseSource(detail.balances[0]);
      }
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!initialLotId) return;
    const timer = setTimeout(() => void openLot(initialLotId), 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- yalnız açılışta
  }, [initialLotId]);

  async function onLotCode(code: string) {
    reset();
    setMessage("");
    setBusy(true);
    try {
      const lots = await scanLots(code);
      if (lots.length === 1) await openLot(lots[0].id);
      else setChoices(lots);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function onTargetCode(code: string) {
    setError("");
    setBusy(true);
    try {
      const location = await scanLocation(code);
      setTarget({ id: location.id, code: location.code });
      Vibration.vibrate(VIBRATE_OK);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!lot || !source || !target) return;
    const qty = parseQuantity(quantity);
    if (!qty || Number(qty) <= 0) return setError(t.common.invalidQuantity);
    setBusy(true);
    setError("");
    try {
      await transferLot({
        lot: lot.id,
        from_location: source.location,
        to_location: target.id,
        quantity: qty,
        note: note.trim(),
      });
      Vibration.vibrate(VIBRATE_OK);
      setMessage(
        t.wh.transferred(
          lot.lot_no,
          formatQuantity(qty),
          lot.unit,
          source.location_code,
          target.code,
        ),
      );
      reset();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title={t.wh.transferTitle} subtitle={t.wh.transferHint} onBack={onBack}>
      {message ? <Success>{message}</Success> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      <Card>
        <ScanBox
          label={t.wh.scanLot}
          onCode={(c) => void onLotCode(c)}
          busy={busy}
          autoFocus
          testID="transfer-lot"
        />
        {choices.length > 0 ? (
          <>
            <Text style={styles.muted}>{t.scan.manyLots(choices.length)}</Text>
            {choices.map((item) => (
              <Option
                key={item.id}
                title={`${item.lot_no} · ${item.material_code}`}
                subtitle={`${item.material_name} · ${item.status_display}`}
                onPress={() => void openLot(item.id)}
                testID={`transfer-choose-${item.id}`}
              />
            ))}
          </>
        ) : null}
        {lot ? (
          <View style={styles.lot} testID="transfer-lot-card">
            <Text style={styles.title}>{lot.lot_no}</Text>
            <Text style={styles.body}>
              {lot.material_code} · {lot.material_name}
            </Text>
            <Text style={styles.muted}>{lot.status_display}</Text>
          </View>
        ) : null}
      </Card>

      {lot && lot.balances.length > 0 ? (
        <Card>
          <Text style={styles.label}>{t.wh.fromLocation}</Text>
          {lot.balances.map((balance) => (
            <Option
              key={balance.location}
              title={balance.location_code}
              subtitle={t.wh.available(formatQuantity(balance.quantity), lot.unit)}
              selected={source?.location === balance.location}
              onPress={() => chooseSource(balance)}
              testID={`transfer-from-${balance.location}`}
            />
          ))}
        </Card>
      ) : null}

      {source ? (
        <Card>
          <ScanBox
            label={t.wh.scanLocation}
            onCode={(c) => void onTargetCode(c)}
            busy={busy}
            testID="transfer-target"
          />
          <PickerField
            label={t.wh.toLocation}
            value={target?.code ?? ""}
            placeholder={t.wh.pickLocation}
            onPress={() => setPicking(true)}
            testID="transfer-to"
          />
          <Field
            label={`${t.wh.quantity} (${lot?.unit ?? ""})`}
            value={quantity}
            onChangeText={setQuantity}
            keyboardType="decimal-pad"
            testID="transfer-quantity"
          />
          <Field label={t.wh.note} value={note} onChangeText={setNote} testID="transfer-note" />
          <Button
            title={t.wh.doTransfer}
            icon="swap-horizontal"
            onPress={() => void submit()}
            disabled={!target}
            loading={busy}
            testID="transfer-submit"
          />
        </Card>
      ) : null}

      <SearchPicker<LocationOption>
        visible={picking}
        title={t.wh.toLocation}
        search={searchLocations}
        toItem={(l) => ({ id: l.id, title: l.code, subtitle: `${l.name} · ${l.warehouse_code}` })}
        onPick={(l) => {
          setTarget({ id: l.id, code: l.code });
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
        testID="pick-target"
      />
    </Screen>
  );
}

export function Option({
  title,
  subtitle,
  selected,
  onPress,
  testID,
}: {
  title: string;
  subtitle?: string;
  selected?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(selected) }}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.option,
        selected && styles.optionSelected,
        pressed && { opacity: 0.75 },
      ]}
    >
      <Text style={[styles.optionTitle, selected && { color: colors.onLight }]}>{title}</Text>
      {subtitle ? (
        <Text style={[styles.muted, selected && { color: colors.onLight }]}>{subtitle}</Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  lot: { gap: 4 },
  title: { color: colors.text, fontSize: 22, fontWeight: "700" },
  body: { color: colors.text, fontSize: 15 },
  muted: { color: colors.muted, fontSize: 14 },
  label: { fontSize: 14, fontWeight: "500", color: colors.muted, marginLeft: 4 },
  option: {
    padding: 14,
    borderRadius: 20,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 2,
  },
  optionSelected: { backgroundColor: "#ffffff", borderColor: "#ffffff", borderRadius: radius.card },
  optionTitle: { color: colors.text, fontSize: 16, fontWeight: "600" },
});
