// Sayım: lokasyon ve lot okutulur, sistem miktarı görünür, sayılan miktar ve neden girilir.
// Taslak kaydedilir; Onaylar yetkisi olan "Sayımı kaydet" ile farkları stoka yazar (Karar D-3).
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, Vibration, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import { fetchLot, type ScanLot } from "../../api/inventory";
import type { CurrentUser } from "../../api/types";
import {
  cancelCount,
  getCount,
  postCount,
  saveCount,
  type CountLine,
  type StockCountDetail,
} from "../../api/warehouse";
import { ScanBox, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Field, Notice, Success } from "../../components/ui";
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
import { VIBRATE_ERROR, VIBRATE_OK } from "../ScanScreen";
import { CancelSheet, ConfirmSheet } from "./DocActions";
import { ScanMismatch, scanLocation, scanLots } from "./lookup";
import { Option } from "./TransferScreen";

interface LineDraft {
  key: number;
  id?: number;
  lot: number;
  lotNo: string;
  material: string;
  unit: string;
  location: number;
  locationCode: string;
  system: string | null;
  counted: string;
  reason: string;
}

let keySeq = 0;
const nextKey = () => ++keySeq;

function fromServer(line: CountLine): LineDraft {
  return {
    key: nextKey(),
    id: line.id,
    lot: line.lot,
    lotNo: line.lot_no ?? "",
    material: `${line.material_code ?? ""} · ${line.material_name ?? ""}`,
    unit: line.unit ?? "",
    location: line.location,
    locationCode: line.location_code ?? "",
    system: line.system_quantity ?? null,
    counted: editableQuantity(line.counted_quantity),
    reason: line.reason,
  };
}

/** Fark metni: sayılan − sistem, işaretli ("+2,5" / "-1"). Ondalık hesap kuruş düzeyinde değil,
 * yalnız gösterim içindir; kesin fark sunucuda hesaplanır. */
export function differenceText(system: string | null, counted: string): string {
  const c = parseQuantity(counted);
  if (system === null || c === null) return "";
  const scale = 10000;
  const diff = Math.round(Number(c) * scale) - Math.round(Number(system) * scale);
  const text = formatQuantity((Math.abs(diff) / scale).toFixed(4));
  return diff > 0 ? `+${text}` : diff < 0 ? `-${text}` : "0";
}

export function CountScreen({
  id: initialId,
  user,
  onBack,
  onSessionLost,
}: {
  id: number | null;
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [id, setId] = useState<number | null>(initialId);
  const [doc, setDoc] = useState<StockCountDetail | null>(null);
  const [loading, setLoading] = useState(initialId !== null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [date, setDate] = useState(formatDate(todayIso()));
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([]);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<LineDraft | null>(null);
  const [confirmPost, setConfirmPost] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const canApprove = can(user, "inventory.adjustments", "approve");

  const fail = useCallback(
    (err: unknown) => {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    },
    [onSessionLost],
  );

  const apply = useCallback((data: StockCountDetail) => {
    setDoc(data);
    setId(data.id);
    setDate(formatDate(data.adjustment_date));
    setNote(data.note ?? "");
    setLines(data.lines.map(fromServer));
  }, []);

  useEffect(() => {
    if (initialId === null) return;
    getCount(initialId)
      .then(apply)
      .catch(fail)
      .finally(() => setLoading(false));
  }, [initialId, apply, fail]);

  const editable = !doc || doc.status === "DRAFT";

  async function save(): Promise<StockCountDetail | null> {
    setError("");
    setMessage("");
    const adjustmentDate = parseDate(date);
    if (!adjustmentDate) {
      setError(t.common.invalidDate(t.wh.countDate));
      return null;
    }
    const body = {
      adjustment_date: adjustmentDate,
      note: note.trim(),
      lines: lines.map((line) => ({
        id: line.id,
        lot: line.lot,
        location: line.location,
        counted_quantity: parseQuantity(line.counted) ?? "",
        reason: line.reason.trim(),
      })),
    };
    setBusy(true);
    try {
      const data = await saveCount(id, body);
      apply(data);
      return data;
    } catch (err) {
      fail(err);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function saveDraft() {
    const data = await save();
    if (data) setMessage(t.wh.saved(data.number));
  }

  async function post() {
    const saved = await save();
    if (!saved) return setConfirmPost(false);
    setBusy(true);
    try {
      const data = await postCount(saved.id);
      apply(data);
      setMessage(t.wh.countPosted(data.number));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
      setConfirmPost(false);
    }
  }

  async function cancel(reason: string) {
    if (!id) return;
    setBusy(true);
    setError("");
    try {
      const data = await cancelCount(id, reason);
      apply(data);
      setMessage(t.wh.cancelled(data.number));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
      setCancelling(false);
    }
  }

  function addLine(line: LineDraft) {
    if (lines.some((l) => l.lot === line.lot && l.location === line.location)) {
      setError(t.wh.duplicateLine);
      Vibration.vibrate(VIBRATE_ERROR);
      return false;
    }
    setLines((prev) => [...prev, line]);
    setError("");
    return true;
  }

  if (loading) {
    return (
      <Screen title={t.wh.counts} onBack={onBack}>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  return (
    <Screen
      title={t.wh.countTitle(doc?.number ?? "")}
      subtitle={doc ? doc.status_display : t.wh.draft}
      onBack={onBack}
    >
      {message ? <Success>{message}</Success> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {!editable && doc ? (
        <Notice tone="warning">{t.wh.readOnly(doc.status_display)}</Notice>
      ) : null}

      <Card>
        <Field
          label={t.wh.countDate}
          value={date}
          onChangeText={setDate}
          editable={editable}
          keyboardType="numbers-and-punctuation"
          testID="count-date"
        />
        <Field
          label={t.wh.note}
          value={note}
          onChangeText={setNote}
          editable={editable}
          testID="count-note"
        />
      </Card>

      <Text style={styles.section}>{t.wh.lines(lines.length)}</Text>
      {lines.length === 0 ? <Text style={styles.hint}>{t.wh.noLines}</Text> : null}
      {lines.map((line) => {
        const diff = differenceText(line.system, line.counted);
        return (
          <Pressable
            key={line.key}
            disabled={!editable}
            onPress={() => setEditing(line)}
            accessibilityRole="button"
            testID={`count-line-${line.lot}-${line.location}`}
          >
            <Card style={styles.line}>
              <Text style={styles.lineTitle}>
                {line.lotNo} · {line.locationCode}
              </Text>
              <Text style={styles.hint}>{line.material}</Text>
              <Text style={styles.body}>
                {t.wh.countLine(
                  line.system === null ? "?" : formatQuantity(line.system),
                  formatQuantity(parseQuantity(line.counted)),
                  line.unit,
                )}
              </Text>
              {diff ? (
                <Text style={[styles.diff, diff !== "0" && { color: colors.warning }]}>
                  {t.wh.difference(diff)}
                </Text>
              ) : null}
              <Text style={styles.hint}>{line.reason}</Text>
            </Card>
          </Pressable>
        );
      })}

      {editable ? (
        <View style={styles.actions}>
          <Button
            title={t.wh.addLine}
            icon="add"
            variant="secondary"
            onPress={() => setAdding(true)}
            testID="count-add-line"
          />
          <Button
            title={t.wh.saveDraft}
            variant="secondary"
            icon="save-outline"
            onPress={() => void saveDraft()}
            loading={busy}
            testID="count-save"
          />
          {canApprove ? (
            <Button
              title={t.wh.postCount}
              icon="checkmark-done"
              onPress={() => setConfirmPost(true)}
              disabled={busy || lines.length === 0}
              testID="count-post"
            />
          ) : (
            <Text style={styles.hint}>{t.wh.noApprove}</Text>
          )}
          {id ? (
            <Button
              title={t.wh.cancelDraft}
              variant="secondary"
              icon="close-circle-outline"
              onPress={() => setCancelling(true)}
              testID="count-cancel"
            />
          ) : null}
        </View>
      ) : null}

      <AddLineSheet
        visible={adding}
        onClose={() => setAdding(false)}
        onAdd={addLine}
        onSessionLost={onSessionLost}
      />
      <EditLineSheet
        key={editing?.key ?? "none"}
        line={editing}
        onClose={() => setEditing(null)}
        onApply={(line) => {
          setLines((prev) => prev.map((l) => (l.key === line.key ? line : l)));
          setEditing(null);
        }}
        onRemove={(line) => {
          setLines((prev) => prev.filter((l) => l.key !== line.key));
          setEditing(null);
        }}
      />
      <ConfirmSheet
        visible={confirmPost}
        title={t.wh.postCountTitle}
        body={t.wh.postCountBody}
        confirm={t.wh.postCount}
        busy={busy}
        onConfirm={() => void post()}
        onClose={() => setConfirmPost(false)}
        testID="count-post-confirm"
      />
      <CancelSheet
        visible={cancelling}
        busy={busy}
        onCancel={(reason) => void cancel(reason)}
        onClose={() => setCancelling(false)}
      />
    </Screen>
  );
}

/** Satır ekleme: lokasyon okut → lot okut (birden çoksa seç) → sayılan miktar ve neden. Lokasyon
 * art arda sayım için açık kalır. */
function AddLineSheet({
  visible,
  onClose,
  onAdd,
  onSessionLost,
}: {
  visible: boolean;
  onClose: () => void;
  onAdd: (line: LineDraft) => boolean;
  onSessionLost: (error: unknown) => void;
}) {
  const [location, setLocation] = useState<{ id: number; code: string } | null>(null);
  const [choices, setChoices] = useState<ScanLot[]>([]);
  const [line, setLine] = useState<LineDraft | null>(null);
  const [counted, setCounted] = useState("");
  const [reason, setReason] = useState<string>(t.wh.defaultReason);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function fail(err: unknown) {
    if (isUnauthenticated(err)) return onSessionLost(err);
    setError(err instanceof ScanMismatch ? err.message : errorMessage(err));
    Vibration.vibrate(VIBRATE_ERROR);
  }

  async function onLocation(code: string) {
    setError("");
    setBusy(true);
    try {
      const found = await scanLocation(code);
      setLocation({ id: found.id, code: found.code });
      setLine(null);
      setChoices([]);
      Vibration.vibrate(VIBRATE_OK);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function openLot(lotId: number) {
    if (!location) return;
    const detail = await fetchLot(lotId);
    const balance = detail.balances.find((b) => b.location === location.id);
    setChoices([]);
    setCounted("");
    setLine({
      key: nextKey(),
      lot: detail.id,
      lotNo: detail.lot_no,
      material: `${detail.material_code} · ${detail.material_name}`,
      unit: detail.unit,
      location: location.id,
      locationCode: location.code,
      system: balance ? balance.quantity : "0",
      counted: "",
      reason: "",
    });
    Vibration.vibrate(VIBRATE_OK);
  }

  async function onLot(code: string) {
    setError("");
    if (!location) {
      setError(t.wh.scanLocationFirst);
      Vibration.vibrate(VIBRATE_ERROR);
      return;
    }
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

  function add() {
    if (!line) return;
    if (!parseQuantity(counted)) return setError(t.common.invalidQuantity);
    if (!reason.trim()) return setError(t.common.required(t.wh.reason));
    if (onAdd({ ...line, counted, reason: reason.trim() })) {
      setLine(null);
      setCounted("");
      setError("");
    }
  }

  return (
    <Sheet visible={visible} title={t.wh.addLine} onClose={onClose} testID="count-sheet">
      {error ? <Notice tone="error">{error}</Notice> : null}
      <ScanBox
        label={location ? `${t.wh.location}: ${location.code}` : t.wh.scanLocation}
        onCode={(c) => void onLocation(c)}
        busy={busy}
        testID="count-location"
      />
      <ScanBox label={t.wh.scanLot} onCode={(c) => void onLot(c)} busy={busy} testID="count-lot" />
      {choices.map((item) => (
        <Option
          key={item.id}
          title={`${item.lot_no} · ${item.material_code}`}
          subtitle={item.material_name}
          onPress={() => void openLot(item.id).catch(fail)}
          testID={`count-choose-${item.id}`}
        />
      ))}
      {line ? (
        <>
          <Text style={styles.lineTitle}>
            {line.lotNo} · {line.locationCode}
          </Text>
          <Text style={styles.hint}>{line.material}</Text>
          <Text style={styles.body} testID="count-system">
            {t.wh.systemQty(formatQuantity(line.system), line.unit)}
          </Text>
          <Field
            label={`${t.wh.countedQty} (${line.unit})`}
            value={counted}
            onChangeText={setCounted}
            keyboardType="decimal-pad"
            testID="count-counted"
          />
          <Field
            label={t.wh.reason}
            value={reason}
            onChangeText={setReason}
            testID="count-reason"
          />
          <Button title={t.wh.applyLine} icon="checkmark" onPress={add} testID="count-apply" />
        </>
      ) : null}
    </Sheet>
  );
}

function EditLineSheet({
  line,
  onClose,
  onApply,
  onRemove,
}: {
  line: LineDraft | null;
  onClose: () => void;
  onApply: (line: LineDraft) => void;
  onRemove: (line: LineDraft) => void;
}) {
  const [counted, setCounted] = useState(line?.counted ?? "");
  const [reason, setReason] = useState(line?.reason ?? "");
  const [error, setError] = useState("");

  return (
    <Sheet visible={line !== null} title={t.wh.editLine} onClose={onClose}>
      {line ? (
        <>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Text style={styles.lineTitle}>
            {line.lotNo} · {line.locationCode}
          </Text>
          <Field
            label={`${t.wh.countedQty} (${line.unit})`}
            value={counted}
            onChangeText={setCounted}
            keyboardType="decimal-pad"
            testID="edit-counted"
          />
          <Field label={t.wh.reason} value={reason} onChangeText={setReason} testID="edit-reason" />
          <Button
            title={t.wh.updateLine}
            icon="checkmark"
            onPress={() => {
              if (!parseQuantity(counted)) return setError(t.common.invalidQuantity);
              if (!reason.trim()) return setError(t.common.required(t.wh.reason));
              onApply({ ...line, counted, reason: reason.trim() });
            }}
            testID="edit-apply"
          />
          <Button
            title={t.wh.removeLine}
            variant="secondary"
            icon="trash-outline"
            onPress={() => onRemove(line)}
            testID="edit-remove"
          />
        </>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  hint: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  section: { color: colors.text, fontSize: 18, fontWeight: "600", marginTop: 4 },
  line: { gap: 4 },
  lineTitle: { color: colors.text, fontSize: 16, fontWeight: "600" },
  body: { color: colors.text, fontSize: 15 },
  diff: { color: colors.accent, fontSize: 14, fontWeight: "700" },
  actions: { gap: 10 },
});
