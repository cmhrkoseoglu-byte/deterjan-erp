// Lot hazırlama penceresi (üretim malzemesi ve dolum ambalajı): FEFO önerisinden seç ya da okut,
// miktar varsayılanı kalan. Lot kuralları sunucuda.
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, Vibration } from "react-native";
import { errorMessage, isUnauthenticated } from "../../api/client";
import type { PickSuggestion } from "../../api/production";
import { ScanBox, Sheet } from "../../components/forms";
import { Button, Field, Notice } from "../../components/ui";
import { editableQuantity, formatDate, formatQuantity, parseQuantity } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { VIBRATE_ERROR, VIBRATE_OK } from "../ScanScreen";
import { Option } from "../warehouse/TransferScreen";

/** Hazırlanacak satır (üretim ihtiyacı ya da dolum ambalaj satırı). */
export interface PickTarget {
  id: number;
  material_code: string;
  unit: string;
  to_pick: string;
}

export interface PickBody {
  requirement: number;
  lot?: number;
  lot_no?: string;
  quantity: string;
}

interface PickResult {
  lot_no: string;
  quantity: string;
  unit: string;
  from_location_code: string;
  to_location_code: string;
}

export function PickSheet({
  requirement,
  loadSuggestions,
  pick: submitPick,
  onClose,
  onPicked,
  onSessionLost,
}: {
  requirement: PickTarget | null;
  /** Kararlı başvuru: satır kimliğiyle FEFO önerisi. */
  loadSuggestions: (requirement: number) => Promise<PickSuggestion[]>;
  pick: (body: PickBody) => Promise<PickResult>;
  onClose: () => void;
  onPicked: (message: string) => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [suggestions, setSuggestions] = useState<PickSuggestion[] | null>(null);
  const [lot, setLot] = useState<{ id?: number; scanned?: string; label: string } | null>(null);
  const [quantity, setQuantity] = useState(editableQuantity(requirement?.to_pick));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const requirementId = requirement?.id;

  useEffect(() => {
    if (requirementId === undefined) return;
    loadSuggestions(requirementId)
      .then(setSuggestions)
      .catch((err: unknown) => {
        if (isUnauthenticated(err)) onSessionLost(err);
        else setError(errorMessage(err));
      });
  }, [loadSuggestions, requirementId, onSessionLost]);

  if (!requirement) return null;

  async function submit() {
    if (!requirement) return;
    if (!lot) return setError(t.pr.lotRequired);
    const qty = parseQuantity(quantity);
    if (!qty || Number(qty) <= 0) return setError(t.common.invalidQuantity);
    setBusy(true);
    setError("");
    try {
      const pick = await submitPick({
        requirement: requirement.id,
        ...(lot.id ? { lot: lot.id } : { lot_no: lot.scanned }),
        quantity: qty,
      });
      Vibration.vibrate(VIBRATE_OK);
      onPicked(
        t.pr.pickedMsg(
          pick.lot_no,
          formatQuantity(pick.quantity),
          pick.unit,
          pick.from_location_code,
          pick.to_location_code,
        ),
      );
    } catch (err) {
      if (isUnauthenticated(err)) return onSessionLost(err);
      setError(errorMessage(err));
      Vibration.vibrate(VIBRATE_ERROR);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      visible
      title={t.pr.pickTitle(requirement.material_code)}
      onClose={onClose}
      testID="pick-sheet"
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Text style={styles.muted}>
        {t.pr.toPick(formatQuantity(requirement.to_pick), requirement.unit)}
      </Text>
      <ScanBox
        label={t.pr.scanLot}
        onCode={(code) => setLot({ scanned: code, label: code })}
        busy={busy}
        autoFocus
        testID="pick-scan"
      />
      <Text style={styles.label}>{t.pr.suggestions}</Text>
      {suggestions === null ? <ActivityIndicator color={colors.accent} /> : null}
      {suggestions?.length === 0 ? <Text style={styles.muted}>{t.pr.noSuggestions}</Text> : null}
      {suggestions?.slice(0, 5).map((row) => (
        <Option
          key={row.id}
          title={`${row.lot_no} · ${row.location_code}`}
          subtitle={`${formatQuantity(row.available_quantity ?? row.quantity)} ${row.unit}${
            row.expiry_date ? ` · ${t.scan.expiry(formatDate(row.expiry_date))}` : ""
          }`}
          selected={lot?.id === row.lot}
          onPress={() => setLot({ id: row.lot, label: row.lot_no })}
          testID={`suggest-${row.lot}`}
        />
      ))}
      {lot ? <Text style={styles.lot}>{t.pr.selectedLot(lot.label)}</Text> : null}
      <Field
        label={t.pr.quantity(requirement.unit)}
        value={quantity}
        onChangeText={setQuantity}
        keyboardType="decimal-pad"
        testID="pick-quantity"
      />
      <Button
        title={t.pr.doPick}
        icon="arrow-forward"
        onPress={() => void submit()}
        loading={busy}
        testID="pick-submit"
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  label: { fontSize: 14, fontWeight: "500", color: colors.muted, marginLeft: 4 },
  lot: { color: colors.accent, fontSize: 15, fontWeight: "600" },
});
