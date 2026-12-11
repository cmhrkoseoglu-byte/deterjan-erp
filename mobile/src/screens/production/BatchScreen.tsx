// Şarj: terazi seçimi (cihazda hatırlanır; süresi geçmiş ya da arızalı terazi seçilemez), satır
// satır tartım (lot okut ya da kullanılabilir lottan seç, gerçek miktar, tolerans aşılırsa not),
// şarjı bitirme ve tartımsız şarjı iptal. Tolerans, terazi ve lot kuralları sunucuda.
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, Vibration, View } from "react-native";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  cancelBatch,
  consume,
  finishBatch,
  getBatch,
  scaleBlocked,
  scaleStatuses,
  type BatchDetail,
  type BatchLine,
  type ScaleStatus,
} from "../../api/production";
import { PickerField, ScanBox, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Field, Notice, Success } from "../../components/ui";
import {
  editableQuantity,
  formatDate,
  formatDateTime,
  formatQuantity,
  parseQuantity,
} from "../../format";
import { t } from "../../strings";
import { colors, radius } from "../../theme";
import { VIBRATE_ERROR, VIBRATE_OK } from "../ScanScreen";
import { CancelSheet } from "../warehouse/DocActions";
import { Option } from "../warehouse/TransferScreen";
import { rememberedScale, rememberScale } from "./scale";

const STATE_TONE: Record<BatchLine["state"], { bg: string; fg: string }> = {
  pending: { bg: colors.glass, fg: colors.text },
  under: { bg: colors.warningBg, fg: colors.warning },
  ok: { bg: colors.accentSoft, fg: colors.accent },
  over: { bg: colors.dangerBg, fg: colors.danger },
};

/** Bu tartımla birikimli miktar planı tolerans üstünde aşıyor mu (sunucu notu zorunlu tutar)? */
export function exceedsTolerance(line: BatchLine, actual: string): boolean {
  const planned = Number(line.planned_quantity);
  const qty = Number(actual);
  if (!planned || !Number.isFinite(qty)) return false;
  const cumulative = Number(line.consumed_quantity) + qty;
  const pct = ((cumulative - planned) / planned) * 100;
  return Math.round(pct * 100) / 100 > Number(line.tolerance_pct);
}

export function BatchScreen({
  id,
  onBack,
  onSessionLost,
}: {
  id: number;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [batch, setBatch] = useState<BatchDetail | null>(null);
  const [scales, setScales] = useState<ScaleStatus[] | null>(null);
  const [scaleId, setScaleId] = useState<number | null>(null);
  const [pickingScale, setPickingScale] = useState(false);
  const [weighing, setWeighing] = useState<BatchLine | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [output, setOutput] = useState("");
  const [finishNote, setFinishNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const fail = useCallback(
    (err: unknown) => {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    },
    [onSessionLost],
  );

  const reload = useCallback(() => {
    getBatch(id)
      .then((data) => {
        setBatch(data);
        setError("");
      })
      .catch(fail);
  }, [id, fail]);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    // Terazi listesi ve bu cihazda hatırlanan seçim; kullanılamaz hâle gelen seçim bırakılır.
    Promise.all([scaleStatuses(), rememberedScale()])
      .then(([rows, remembered]) => {
        setScales(rows);
        const row = rows.find((r) => r.equipment === remembered);
        setScaleId(row && !scaleBlocked(row) ? row.equipment : null);
      })
      .catch((err: unknown) => {
        if (isUnauthenticated(err)) onSessionLost(err);
        else setScales([]);
      });
  }, [onSessionLost]);

  const scale = scales?.find((r) => r.equipment === scaleId) ?? null;

  async function finish() {
    const qty = parseQuantity(output);
    if (!qty || Number(qty) <= 0) return setError(t.common.invalidQuantity);
    setBusy(true);
    setError("");
    try {
      const data = await finishBatch(id, { output_quantity: qty, note: finishNote.trim() });
      setBatch(data);
      setMessage(t.pr.finished(data.batch_no));
      Vibration.vibrate(VIBRATE_OK);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
      setFinishing(false);
    }
  }

  async function cancel(reason: string) {
    setBusy(true);
    setError("");
    try {
      const data = await cancelBatch(id, reason);
      setBatch(data);
      setMessage(t.pr.batchCancelled(data.batch_no));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
      setCancelling(false);
    }
  }

  if (!batch) {
    return (
      <Screen title={t.pr.batches} onBack={onBack}>
        {error ? (
          <Notice tone="error">{error}</Notice>
        ) : (
          <ActivityIndicator color={colors.accent} />
        )}
      </Screen>
    );
  }

  const active = batch.status === "IN_PROGRESS";

  return (
    <Screen
      title={t.pr.batchTitle(batch.batch_no)}
      subtitle={`${batch.order_number} · ${batch.status_display}`}
      onBack={onBack}
      refreshing={false}
      onRefresh={reload}
    >
      {message ? <Success>{message}</Success> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {!active ? <Notice tone="warning">{t.pr.readOnly(batch.status_display)}</Notice> : null}

      <Card style={styles.head}>
        <Text style={styles.title}>
          {batch.product_code} · {batch.product_name}
        </Text>
        <Text style={styles.muted}>
          {formatQuantity(batch.planned_quantity)} {batch.unit}
          {batch.equipment_code ? ` · ${t.pr.tank(batch.equipment_code)}` : ""}
        </Text>
        {batch.output_lot_no ? (
          <Text style={styles.muted}>
            {t.pr.outputLot(batch.output_lot_no, batch.output_lot_status_display ?? "")}
          </Text>
        ) : null}
      </Card>

      {active ? (
        <PickerField
          label={t.pr.scale}
          value={scale ? `${scale.equipment_code} · ${scale.equipment_name}` : ""}
          placeholder={scales?.length === 0 ? t.pr.noScales : t.pr.pickScale}
          onPress={() => setPickingScale(true)}
          disabled={!scales?.length}
          testID="scale"
        />
      ) : null}

      {batch.lines.map((line) => {
        const tone = STATE_TONE[line.state];
        return (
          <Pressable
            key={line.requirement}
            disabled={!active}
            accessibilityRole="button"
            onPress={() => {
              setError("");
              if (!line.is_water && scales?.length && !scale) {
                setError(t.pr.scaleRequired);
                Vibration.vibrate(VIBRATE_ERROR);
                return;
              }
              setWeighing(line);
            }}
            testID={`line-${line.requirement}`}
          >
            <Card style={styles.line}>
              <View style={styles.lineTop}>
                <Text style={styles.lineTitle}>
                  {line.sequence}. {line.material_code} · {line.material_name}
                </Text>
                <View style={[styles.chip, { backgroundColor: tone.bg }]}>
                  <Text style={[styles.chipText, { color: tone.fg }]}>
                    {t.pr.state[line.state]}
                  </Text>
                </View>
              </View>
              <Text style={styles.body}>
                {t.pr.planned(formatQuantity(line.planned_quantity), line.unit)} ·{" "}
                {t.pr.consumed(formatQuantity(line.consumed_quantity), line.unit)}
              </Text>
              <Text style={styles.muted}>
                {t.pr.tolerance(formatQuantity(line.tolerance_pct))}
                {line.lot_no ? ` · ${line.lot_no}` : ""}
              </Text>
              {line.instruction ? <Text style={styles.muted}>{line.instruction}</Text> : null}
            </Card>
          </Pressable>
        );
      })}

      {batch.consumptions.length ? (
        <>
          <Text style={styles.section}>{t.pr.consumptions}</Text>
          {batch.consumptions.map((c) => (
            <Text key={c.id} style={styles.muted}>
              {c.material_code} · {c.lot_no} · {formatQuantity(c.actual_quantity)} {c.unit}
              {c.scale_code ? ` · ${c.scale_code}` : ""} · {formatDateTime(c.weighed_at)}
            </Text>
          ))}
        </>
      ) : null}

      {active ? (
        <View style={styles.actions}>
          <Button
            title={t.pr.finish}
            icon="flag"
            onPress={() => {
              setOutput(editableQuantity(batch.planned_quantity));
              setFinishing(true);
            }}
            testID="finish"
          />
          {batch.consumptions.length === 0 ? (
            <Button
              title={t.pr.cancelBatch}
              variant="secondary"
              icon="close-circle-outline"
              onPress={() => setCancelling(true)}
              testID="cancel-batch"
            />
          ) : null}
        </View>
      ) : null}

      <Sheet visible={pickingScale} title={t.pr.pickScale} onClose={() => setPickingScale(false)}>
        {(scales ?? []).map((row) => {
          const blocked = scaleBlocked(row);
          return (
            <Option
              key={row.equipment}
              title={`${row.equipment_code} · ${row.equipment_name}`}
              subtitle={
                blocked
                  ? t.pr.scaleBlocked(row.is_down ? t.pr.scaleDown : row.label)
                  : `${row.label}${row.next_due_date ? ` · ${formatDate(row.next_due_date)}` : ""}`
              }
              selected={row.equipment === scaleId}
              onPress={() => {
                if (blocked) return;
                setScaleId(row.equipment);
                void rememberScale(row.equipment);
                setPickingScale(false);
              }}
              testID={`scale-${row.equipment}`}
            />
          );
        })}
      </Sheet>

      <WeighSheet
        key={weighing?.requirement ?? "none"}
        batchId={batch.id}
        line={weighing}
        scaleId={weighing?.is_water ? null : scaleId}
        onClose={() => setWeighing(null)}
        onDone={(data, text) => {
          setBatch(data);
          setWeighing(null);
          setMessage(text);
        }}
        onSessionLost={onSessionLost}
      />

      <Sheet visible={finishing} title={t.pr.finishTitle} onClose={() => setFinishing(false)}>
        <Text style={styles.muted}>{t.pr.finishBody}</Text>
        <Field
          label={t.pr.outputQty(batch.unit)}
          value={output}
          onChangeText={setOutput}
          keyboardType="decimal-pad"
          testID="output-quantity"
        />
        <Field
          label={t.wh.note}
          value={finishNote}
          onChangeText={setFinishNote}
          testID="finish-note"
        />
        <Button
          title={t.pr.finish}
          icon="flag"
          onPress={() => void finish()}
          loading={busy}
          testID="finish-confirm"
        />
      </Sheet>
      <CancelSheet
        visible={cancelling}
        busy={busy}
        onCancel={(reason) => void cancel(reason)}
        onClose={() => setCancelling(false)}
      />
    </Screen>
  );
}

function WeighSheet({
  batchId,
  line,
  scaleId,
  onClose,
  onDone,
  onSessionLost,
}: {
  batchId: number;
  line: BatchLine | null;
  scaleId: number | null;
  onClose: () => void;
  onDone: (batch: BatchDetail, message: string) => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [lot, setLot] = useState<{ id?: number; scanned?: string; label: string } | null>(
    line?.lot && line.lot_no ? { id: line.lot, label: line.lot_no } : null,
  );
  const remaining = line
    ? Math.max(Number(line.planned_quantity) - Number(line.consumed_quantity), 0).toFixed(4)
    : "";
  const [quantity, setQuantity] = useState(editableQuantity(remaining));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!line) return null;
  const qty = parseQuantity(quantity);
  const over = qty !== null && exceedsTolerance(line, qty);

  async function submit() {
    if (!line) return;
    if (!lot) return setError(t.pr.lotRequired);
    if (!qty || Number(qty) <= 0) return setError(t.common.invalidQuantity);
    if (over && !note.trim()) return setError(t.pr.overTolerance);
    setBusy(true);
    setError("");
    try {
      const data = await consume(batchId, {
        requirement: line.requirement,
        ...(lot.id ? { lot: lot.id } : { lot_no: lot.scanned }),
        quantity: qty,
        note: note.trim(),
        scale: scaleId,
      });
      Vibration.vibrate(VIBRATE_OK);
      onDone(data, t.pr.weighed(line.material_code, formatQuantity(qty), line.unit));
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
      title={t.pr.weighTitle(line.material_code)}
      onClose={onClose}
      testID="weigh-sheet"
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Text style={styles.muted}>
        {t.pr.planned(formatQuantity(line.planned_quantity), line.unit)} ·{" "}
        {t.pr.consumed(formatQuantity(line.consumed_quantity), line.unit)}
      </Text>
      {line.lot === null ? (
        <>
          <ScanBox
            label={t.pr.scanLot}
            onCode={(code) => setLot({ scanned: code, label: code })}
            busy={busy}
            autoFocus
            testID="weigh-scan"
          />
          {line.available.length ? <Text style={styles.label}>{t.pr.availableLots}</Text> : null}
          {line.available.slice(0, 4).map((row) => (
            <Option
              key={`${row.lot}-${row.location}`}
              title={`${row.lot_no} · ${row.location_code}`}
              subtitle={`${formatQuantity(row.quantity)} ${line.unit}`}
              selected={lot?.id === row.lot}
              onPress={() => setLot({ id: row.lot, label: row.lot_no })}
              testID={`avail-${row.lot}`}
            />
          ))}
        </>
      ) : null}
      {lot ? <Text style={styles.lot}>{t.pr.selectedLot(lot.label)}</Text> : null}
      <Field
        label={t.pr.actualQty(line.unit)}
        value={quantity}
        onChangeText={setQuantity}
        keyboardType="decimal-pad"
        testID="weigh-quantity"
      />
      {over ? <Notice tone="warning">{t.pr.overTolerance}</Notice> : null}
      <Field
        label={over ? t.pr.deviationNote : t.wh.note}
        value={note}
        onChangeText={setNote}
        testID="weigh-note"
      />
      <Button
        title={t.pr.weigh}
        icon="scale-outline"
        onPress={() => void submit()}
        loading={busy}
        testID="weigh-submit"
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { gap: 4 },
  title: { color: colors.text, fontSize: 18, fontWeight: "600" },
  body: { color: colors.text, fontSize: 15 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  label: { fontSize: 14, fontWeight: "500", color: colors.muted, marginLeft: 4 },
  section: { color: colors.text, fontSize: 18, fontWeight: "600", marginTop: 4 },
  line: { gap: 4 },
  lineTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  lineTitle: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "600" },
  chip: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill },
  chipText: { fontSize: 12, fontWeight: "700" },
  lot: { color: colors.accent, fontSize: 15, fontWeight: "600" },
  actions: { gap: 10 },
});
