// Dolum partisi (dolum hattı tableti): bulk tüketimi, ambalaj lotu okutma, fire, partiyi bitirme
// ve kayıtsız partiyi iptal. Lot, hat stoku, fire ve bitiş kuralları sunucuda.
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, Vibration, View } from "react-native";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  cancelRun,
  consumeBulk,
  finishRun,
  getRun,
  recordScrap,
  scanPackaging,
  SCRAP_REASONS,
  type FillingRunDetail,
  type LotRef,
  type ScrapKind,
  type ScrapReason,
} from "../../api/filling";
import { ScanBox, Sheet } from "../../components/forms";
import { PrintAction } from "../../components/PrintAction";
import { Screen } from "../../components/Screen";
import { Button, Card, Field, Notice, Success } from "../../components/ui";
import { formatDateTime, formatQuantity, parseQuantity } from "../../format";
import { t } from "../../strings";
import { colors, radius } from "../../theme";
import { VIBRATE_ERROR, VIBRATE_OK } from "../ScanScreen";
import { CancelSheet } from "../warehouse/DocActions";
import { Option } from "../warehouse/TransferScreen";

type Picked = { ref: LotRef; label: string } | null;

function lotRef(picked: Exclude<Picked, null>): LotRef {
  return picked.ref;
}

/** "12" → 12; adet tam sayı ve sıfırdan büyük olmalı. */
export function parseUnits(text: string): number | null {
  const value = parseQuantity(text);
  if (value === null) return null;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function FillRunScreen({
  id,
  onBack,
  onSessionLost,
}: {
  id: number;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [run, setRun] = useState<FillingRunDetail | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [sheet, setSheet] = useState<"bulk" | "scrap" | "finish" | "cancel" | null>(null);
  const [busy, setBusy] = useState(false);

  const fail = useCallback(
    (err: unknown) => {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    },
    [onSessionLost],
  );

  const reload = useCallback(() => {
    getRun(id)
      .then((data) => {
        setRun(data);
        setError("");
      })
      .catch(fail);
  }, [id, fail]);

  useEffect(() => {
    reload();
  }, [reload]);

  /** Sunucu işlemini çalıştırır; başarıda partiyi günceller, mesaj ve titreşim verir. */
  async function act(
    call: () => Promise<FillingRunDetail>,
    text: (data: FillingRunDetail) => string,
  ): Promise<boolean> {
    setBusy(true);
    setError("");
    try {
      const data = await call();
      setRun(data);
      setMessage(text(data));
      Vibration.vibrate(VIBRATE_OK);
      return true;
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else {
        setError(errorMessage(err));
        Vibration.vibrate(VIBRATE_ERROR);
      }
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!run) {
    return (
      <Screen title={t.fl.runs} onBack={onBack}>
        {error ? (
          <Notice tone="error">{error}</Notice>
        ) : (
          <ActivityIndicator color={colors.accent} />
        )}
      </Screen>
    );
  }

  const active = run.status === "IN_PROGRESS";
  const bulkRows = run.consumptions.filter((c) => c.kind === "BULK");
  const scanPack = (ref: LotRef, label: string) =>
    void act(
      () => scanPackaging(run.id, ref),
      () => t.fl.packagingScanned(label),
    );

  return (
    <Screen
      title={t.fl.runTitle(run.sequence)}
      subtitle={`${run.order_number} · ${run.status_display}`}
      onBack={onBack}
      refreshing={false}
      onRefresh={reload}
    >
      {message ? <Success>{message}</Success> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {!active ? <Notice tone="warning">{t.fl.readOnly(run.status_display)}</Notice> : null}

      <Card style={styles.head}>
        <Text style={styles.title}>
          {run.finished_product_code} · {run.finished_product_name}
        </Text>
        <Text style={styles.muted}>
          {t.fl.orderLine(String(run.planned_units), formatQuantity(run.fill_quantity))}{" "}
          {run.fill_unit_code}
        </Text>
        {run.output_lot_no ? (
          <Text style={styles.muted}>
            {t.fl.outputLot(run.output_lot_no, run.output_lot_status_display ?? "")}
          </Text>
        ) : null}
        {run.good_units !== null ? (
          <Text style={styles.muted}>{t.fl.goodUnits(run.good_units)}</Text>
        ) : null}
        {run.bulk_variance_pct !== null ? (
          <Text style={styles.muted}>{t.fl.variance(formatQuantity(run.bulk_variance_pct))}</Text>
        ) : null}
      </Card>

      {run.status === "COMPLETED" && run.output_lot ? (
        <PrintAction
          title={t.print.caseLabel}
          variant="primary"
          label={{ path: `/inventory/lots/${run.output_lot}/case-label/` }}
          onSessionLost={onSessionLost}
          testID="print-case"
        />
      ) : null}

      <Text style={styles.section}>{t.fl.bulk}</Text>
      {bulkRows.length === 0 ? <Text style={styles.muted}>{t.fl.noBulk}</Text> : null}
      {bulkRows.map((c) => (
        <Text key={c.id} style={styles.muted}>
          {c.lot_no} · {formatQuantity(c.quantity)} {c.unit} · {c.location_code} ·{" "}
          {formatDateTime(c.consumed_at)}
        </Text>
      ))}
      {active ? (
        <Button
          title={t.fl.consumeBulk}
          variant="secondary"
          icon="beaker-outline"
          onPress={() => setSheet("bulk")}
          testID="consume-bulk"
        />
      ) : null}

      <Text style={styles.section}>{t.fl.packagingLots}</Text>
      {run.packaging.map((line) => {
        const lots = run.scanned_lots.filter((l) => l.material === line.material);
        return (
          <Card key={line.id} style={styles.line} testID={`pack-${line.material}`}>
            <View style={styles.lineTop}>
              <Text style={styles.lineTitle}>
                {line.material_code} · {line.material_name}
              </Text>
              <View
                style={[
                  styles.chip,
                  { backgroundColor: lots.length ? colors.accentSoft : colors.warningBg },
                ]}
              >
                <Text
                  style={[styles.chipText, { color: lots.length ? colors.accent : colors.warning }]}
                >
                  {lots.length ? t.pr.ready : t.fl.notScanned}
                </Text>
              </View>
            </View>
            <Text style={styles.muted}>
              {t.fl.perUnit(formatQuantity(line.quantity_per_unit), line.unit)}
            </Text>
            {lots.map((l) => (
              <Text key={l.id} style={styles.body}>
                {t.fl.scanned(l.lot_no)}
              </Text>
            ))}
          </Card>
        );
      })}
      {active ? (
        <>
          <ScanBox
            label={t.fl.scanPackaging}
            onCode={(code) => scanPack({ lot_no: code }, code)}
            busy={busy}
            testID="pack-scan"
          />
          {run.line_stock.length ? <Text style={styles.label}>{t.fl.lineStock}</Text> : null}
          {run.line_stock.map((row) => (
            <Option
              key={`${row.lot}-${row.location}`}
              title={`${row.material_code} · ${row.lot_no}`}
              subtitle={`${formatQuantity(row.quantity)} ${row.unit}`}
              selected={run.scanned_lots.some((l) => l.lot === row.lot)}
              onPress={() => scanPack({ lot: row.lot }, row.lot_no)}
              testID={`stock-${row.lot}`}
            />
          ))}
        </>
      ) : null}

      <Text style={styles.section}>{t.fl.scraps}</Text>
      {run.scraps.length === 0 ? <Text style={styles.muted}>{t.fl.noScraps}</Text> : null}
      {run.scraps.map((s) => (
        <Text key={s.id} style={styles.muted}>
          {s.kind_display} · {s.reason_display} · {formatQuantity(s.quantity)} {s.unit}
          {s.lot_no ? ` · ${s.lot_no}` : ""}
          {s.note ? ` · ${s.note}` : ""}
        </Text>
      ))}

      {active ? (
        <View style={styles.actions}>
          <Button
            title={t.fl.addScrap}
            variant="secondary"
            icon="trash-bin-outline"
            onPress={() => setSheet("scrap")}
            testID="add-scrap"
          />
          <Button
            title={t.fl.finishRun}
            icon="flag"
            onPress={() => setSheet("finish")}
            testID="finish-run"
          />
          {run.consumptions.length === 0 && run.scraps.length === 0 ? (
            <Button
              title={t.fl.cancelRun}
              variant="secondary"
              icon="close-circle-outline"
              onPress={() => setSheet("cancel")}
              testID="cancel-run"
            />
          ) : null}
        </View>
      ) : null}

      {sheet === "bulk" ? (
        <BulkSheet
          run={run}
          busy={busy}
          onClose={() => setSheet(null)}
          onSubmit={async (picked, qty) => {
            const ok = await act(
              () => consumeBulk(run.id, { ...lotRef(picked), quantity: qty }),
              () => t.fl.bulkConsumed(picked.label, formatQuantity(qty), run.bulk_unit),
            );
            if (ok) setSheet(null);
          }}
        />
      ) : null}
      {sheet === "scrap" ? (
        <ScrapSheet
          run={run}
          busy={busy}
          onClose={() => setSheet(null)}
          onSubmit={async (body, unit) => {
            const ok = await act(
              () => recordScrap(run.id, body),
              () =>
                t.fl.scrapRecorded(t.fl.scrapKind[body.kind], formatQuantity(body.quantity), unit),
            );
            if (ok) setSheet(null);
          }}
        />
      ) : null}
      {sheet === "finish" ? (
        <FinishSheet
          run={run}
          busy={busy}
          onClose={() => setSheet(null)}
          onSubmit={async (units, note) => {
            const ok = await act(
              () => finishRun(run.id, { good_units: units, note }),
              (data) => t.fl.runFinished(data.sequence),
            );
            if (ok) setSheet(null);
          }}
        />
      ) : null}
      <CancelSheet
        visible={sheet === "cancel"}
        busy={busy}
        onCancel={(reason) =>
          void act(
            () => cancelRun(run.id, reason),
            (data) => t.fl.runCancelled(data.sequence),
          ).then((ok) => {
            if (ok) setSheet(null);
          })
        }
        onClose={() => setSheet(null)}
      />
    </Screen>
  );
}

function BulkSheet({
  run,
  busy,
  onClose,
  onSubmit,
}: {
  run: FillingRunDetail;
  busy: boolean;
  onClose: () => void;
  onSubmit: (picked: Exclude<Picked, null>, quantity: string) => Promise<void>;
}) {
  const [picked, setPicked] = useState<Picked>(null);
  const [quantity, setQuantity] = useState("");
  const [error, setError] = useState("");

  function submit() {
    if (!picked) return setError(t.pr.lotRequired);
    const qty = parseQuantity(quantity);
    if (!qty || Number(qty) <= 0) return setError(t.common.invalidQuantity);
    setError("");
    void onSubmit(picked, qty);
  }

  return (
    <Sheet visible title={t.fl.bulkTitle(run.bulk_product_code)} onClose={onClose}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <ScanBox
        label={t.fl.tankLot}
        onCode={(code) => setPicked({ ref: { lot_no: code }, label: code })}
        busy={busy}
        autoFocus
        testID="bulk-scan"
      />
      {run.bulk_lots.length ? <Text style={styles.label}>{t.fl.bulkLots}</Text> : null}
      {run.bulk_lots.slice(0, 5).map((row) => (
        <Option
          key={`${row.lot}-${row.location}`}
          title={`${row.lot_no} · ${row.location_code}`}
          subtitle={`${formatQuantity(row.quantity)} ${row.unit}`}
          selected={picked !== null && "lot" in picked.ref && picked.ref.lot === row.lot}
          onPress={() => setPicked({ ref: { lot: row.lot }, label: row.lot_no })}
          testID={`bulk-lot-${row.lot}`}
        />
      ))}
      {picked ? <Text style={styles.lot}>{t.pr.selectedLot(picked.label)}</Text> : null}
      <Field
        label={t.fl.bulkQty(run.bulk_unit)}
        value={quantity}
        onChangeText={setQuantity}
        keyboardType="decimal-pad"
        testID="bulk-quantity"
      />
      <Button
        title={t.fl.consumeBulk}
        icon="beaker-outline"
        onPress={submit}
        loading={busy}
        testID="bulk-submit"
      />
    </Sheet>
  );
}

function ScrapSheet({
  run,
  busy,
  onClose,
  onSubmit,
}: {
  run: FillingRunDetail;
  busy: boolean;
  onClose: () => void;
  onSubmit: (
    body: {
      kind: ScrapKind;
      reason_code: ScrapReason;
      quantity: string;
      lot?: number;
      lot_no?: string;
      note: string;
    },
    unit: string,
  ) => Promise<void>;
}) {
  const [kind, setKind] = useState<ScrapKind>("FINISHED");
  const [reason, setReason] = useState<ScrapReason | null>(null);
  const [picked, setPicked] = useState<(Exclude<Picked, null> & { unit?: string }) | null>(null);
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  // Fire lotu seçenekleri: bulkta tüketilen tank lotları, ambalajda okutulan lotlar.
  const lotOptions =
    kind === "BULK"
      ? Array.from(
          new Map(
            run.consumptions
              .filter((c) => c.kind === "BULK")
              .map((c) => [c.lot, { lot: c.lot, lot_no: c.lot_no, unit: c.unit }]),
          ).values(),
        )
      : kind === "PACKAGING"
        ? run.scanned_lots.map((l) => ({
            lot: l.lot,
            lot_no: l.lot_no,
            unit: run.packaging.find((p) => p.material === l.material)?.unit ?? "",
          }))
        : [];
  const unit =
    kind === "FINISHED" ? t.common.pieces : kind === "BULK" ? run.bulk_unit : (picked?.unit ?? "");

  function submit() {
    if (!reason) return setError(t.common.required(t.fl.reason));
    if (kind !== "FINISHED" && !picked) return setError(t.pr.lotRequired);
    const qty = parseQuantity(quantity);
    if (!qty || Number(qty) <= 0) return setError(t.common.invalidQuantity);
    if (kind === "FINISHED" && !Number.isInteger(Number(qty))) {
      return setError(t.common.invalidQuantity);
    }
    if (reason === "OTHER" && !note.trim()) return setError(t.fl.scrapNoteRequired);
    setError("");
    void onSubmit(
      {
        kind,
        reason_code: reason,
        quantity: qty,
        ...(kind !== "FINISHED" && picked ? picked.ref : {}),
        note: note.trim(),
      },
      unit,
    );
  }

  return (
    <Sheet visible title={t.fl.scrapTitle} onClose={onClose}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <View style={styles.chips}>
        {(["FINISHED", "PACKAGING", "BULK"] as const).map((k) => (
          <Option
            key={k}
            title={t.fl.scrapKind[k]}
            selected={kind === k}
            onPress={() => {
              setKind(k);
              setPicked(null);
            }}
            testID={`scrap-kind-${k}`}
          />
        ))}
      </View>
      <Text style={styles.label}>{t.fl.reason}</Text>
      <View style={styles.chips}>
        {SCRAP_REASONS.map((r) => (
          <Option
            key={r}
            title={t.fl.scrapReason[r]}
            selected={reason === r}
            onPress={() => setReason(r)}
            testID={`scrap-reason-${r}`}
          />
        ))}
      </View>
      {kind !== "FINISHED" ? (
        <>
          <ScanBox
            label={t.fl.scrapLot}
            onCode={(code) =>
              setPicked({
                ref: { lot_no: code },
                label: code,
                unit: kind === "BULK" ? run.bulk_unit : undefined,
              })
            }
            busy={busy}
            testID="scrap-scan"
          />
          {lotOptions.map((row) => (
            <Option
              key={row.lot}
              title={row.lot_no}
              selected={picked !== null && "lot" in picked.ref && picked.ref.lot === row.lot}
              onPress={() =>
                setPicked({ ref: { lot: row.lot }, label: row.lot_no, unit: row.unit })
              }
              testID={`scrap-lot-${row.lot}`}
            />
          ))}
          {picked ? <Text style={styles.lot}>{t.pr.selectedLot(picked.label)}</Text> : null}
        </>
      ) : null}
      <Field
        label={kind === "FINISHED" ? t.fl.scrapUnits : t.fl.scrapQty(unit)}
        value={quantity}
        onChangeText={setQuantity}
        keyboardType={kind === "FINISHED" ? "number-pad" : "decimal-pad"}
        testID="scrap-quantity"
      />
      <Field label={t.wh.note} value={note} onChangeText={setNote} testID="scrap-note" />
      <Button
        title={t.fl.addScrap}
        icon="trash-bin-outline"
        onPress={submit}
        loading={busy}
        testID="scrap-submit"
      />
    </Sheet>
  );
}

function FinishSheet({
  run,
  busy,
  onClose,
  onSubmit,
}: {
  run: FillingRunDetail;
  busy: boolean;
  onClose: () => void;
  onSubmit: (units: number, note: string) => Promise<void>;
}) {
  const [units, setUnits] = useState(String(run.planned_units));
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  function submit() {
    const n = parseUnits(units);
    if (n === null) return setError(t.fl.invalidUnits);
    setError("");
    void onSubmit(n, note.trim());
  }

  return (
    <Sheet visible title={t.fl.finishRunTitle} onClose={onClose}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Text style={styles.muted}>{t.fl.finishRunBody}</Text>
      <Field
        label={t.fl.goodUnitsField}
        value={units}
        onChangeText={setUnits}
        keyboardType="number-pad"
        testID="good-units"
      />
      <Field label={t.wh.note} value={note} onChangeText={setNote} testID="finish-run-note" />
      <Button
        title={t.fl.finishRun}
        icon="flag"
        onPress={submit}
        loading={busy}
        testID="finish-run-confirm"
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
  chips: { gap: 6 },
  lot: { color: colors.accent, fontSize: 15, fontWeight: "600" },
  actions: { gap: 10 },
});
