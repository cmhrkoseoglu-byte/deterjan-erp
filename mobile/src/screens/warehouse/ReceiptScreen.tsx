// Mal kabul: başlık (tedarikçi, tarih, irsaliye, lokasyonlar) ve satırlar; taslak kaydı, kabulü
// kaydetme (lotlar açılır) ve iptal. Fiyat ve ek masraf web'de girilir.
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { errorMessage, isUnauthenticated } from "../../api/client";
import { scanCode } from "../../api/inventory";
import {
  cancelReceipt,
  getReceipt,
  postReceipt,
  saveReceipt,
  searchLocations,
  searchReceivableMaterials,
  searchSuppliers,
  searchUnits,
  type GoodsReceiptDetail,
  type LocationOption,
  type MaterialOption,
  type ReceiptLine,
  type SupplierOption,
  type UnitOption,
} from "../../api/warehouse";
import { PickerField, ScanBox, SearchPicker, Sheet } from "../../components/forms";
import { PrintAction } from "../../components/PrintAction";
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
import { CancelSheet, ConfirmSheet } from "./DocActions";

interface Ref {
  id: number;
  label: string;
}

/** Düzenlenen satır (formdaki metinler). */
interface LineDraft {
  key: number;
  id?: number;
  material: Ref | null;
  requiresQc: boolean;
  unit: Ref | null;
  quantity: string;
  supplierLot: string;
  manufactured: string;
  expiry: string;
  createdLot?: string | null;
  createdLotStatus?: string | null;
}

let keySeq = 0;
const nextKey = () => ++keySeq;

const isoToText = (iso: string | null | undefined) => formatDate(iso);

function fromServer(line: ReceiptLine): LineDraft {
  return {
    key: nextKey(),
    id: line.id,
    material: { id: line.material, label: `${line.material_code} · ${line.material_name}` },
    requiresQc: Boolean(line.requires_incoming_qc),
    unit: { id: line.unit, label: line.unit_code ?? "" },
    quantity: editableQuantity(line.quantity),
    supplierLot: line.supplier_lot_no ?? "",
    manufactured: isoToText(line.manufactured_at),
    expiry: isoToText(line.expiry_date),
    createdLot: line.created_lot_no,
    createdLotStatus: line.created_lot_status,
  };
}

const LOT_STATUS: Record<string, string> = {
  QUARANTINE: "Karantina",
  RELEASED: "Serbest",
  REJECTED: "Reddedildi",
  BLOCKED: "Bloke",
};

type Picker = "supplier" | "quarantine" | "storage" | null;

export function ReceiptScreen({
  id: initialId,
  onBack,
  onSessionLost,
}: {
  id: number | null;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [id, setId] = useState<number | null>(initialId);
  const [doc, setDoc] = useState<GoodsReceiptDetail | null>(null);
  const [loading, setLoading] = useState(initialId !== null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [supplier, setSupplier] = useState<Ref | null>(null);
  const [date, setDate] = useState(formatDate(todayIso()));
  const [deliveryNote, setDeliveryNote] = useState("");
  const [quarantine, setQuarantine] = useState<Ref | null>(null);
  const [storage, setStorage] = useState<Ref | null>(null);
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([]);

  const [picker, setPicker] = useState<Picker>(null);
  const [editing, setEditing] = useState<LineDraft | null>(null);
  const [confirmPost, setConfirmPost] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const fail = useCallback(
    (err: unknown) => {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    },
    [onSessionLost],
  );

  const apply = useCallback((data: GoodsReceiptDetail) => {
    setDoc(data);
    setId(data.id);
    setSupplier({ id: data.supplier, label: `${data.supplier_code} · ${data.supplier_name}` });
    setDate(formatDate(data.receipt_date));
    setDeliveryNote(data.delivery_note_no ?? "");
    setQuarantine(
      data.quarantine_location
        ? { id: data.quarantine_location, label: data.quarantine_location_code ?? "" }
        : null,
    );
    setStorage(
      data.storage_location
        ? { id: data.storage_location, label: data.storage_location_code ?? "" }
        : null,
    );
    setNote(data.note ?? "");
    setLines(data.lines.map(fromServer));
  }, []);

  useEffect(() => {
    if (initialId === null) return;
    getReceipt(initialId)
      .then(apply)
      .catch(fail)
      .finally(() => setLoading(false));
  }, [initialId, apply, fail]);

  const editable = !doc || doc.status === "DRAFT";

  /** Formu doğrular ve sunucuya gönderilecek taslağı döner; hata varsa mesajı yazar. */
  function payload() {
    if (!supplier) return (setError(t.common.required(t.wh.supplier)), null);
    const receiptDate = parseDate(date);
    if (!receiptDate) return (setError(t.common.invalidDate(t.wh.receiptDate)), null);
    const out = [];
    for (const line of lines) {
      const quantity = parseQuantity(line.quantity);
      if (!line.material || !line.unit || !quantity) {
        return (setError(t.common.invalidQuantity), null);
      }
      out.push({
        id: line.id,
        material: line.material.id,
        unit: line.unit.id,
        quantity,
        supplier_lot_no: line.supplierLot.trim(),
        manufactured_at: line.manufactured ? parseDate(line.manufactured) : null,
        expiry_date: line.expiry ? parseDate(line.expiry) : null,
      });
    }
    return {
      supplier: supplier.id,
      receipt_date: receiptDate,
      delivery_note_no: deliveryNote.trim(),
      quarantine_location: quarantine?.id ?? null,
      storage_location: storage?.id ?? null,
      note: note.trim(),
      lines: out,
    };
  }

  async function save(): Promise<GoodsReceiptDetail | null> {
    setError("");
    setMessage("");
    const body = payload();
    if (!body) return null;
    setBusy(true);
    try {
      const data = await saveReceipt(id, body);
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
    if (!saved) {
      setConfirmPost(false);
      return;
    }
    setBusy(true);
    try {
      const data = await postReceipt(saved.id);
      apply(data);
      setMessage(t.wh.posted(data.number, data.lines.filter((l) => l.created_lot_no).length));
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
      const data = await cancelReceipt(id, reason);
      apply(data);
      setMessage(t.wh.cancelled(data.number));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
      setCancelling(false);
    }
  }

  function upsertLine(line: LineDraft) {
    setLines((prev) =>
      prev.some((l) => l.key === line.key)
        ? prev.map((l) => (l.key === line.key ? line : l))
        : [...prev, line],
    );
    setEditing(null);
  }

  if (loading) {
    return (
      <Screen title={t.wh.receipts} onBack={onBack}>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  return (
    <Screen
      title={t.wh.receiptTitle(doc?.number ?? "")}
      subtitle={doc ? doc.status_display : t.wh.draft}
      onBack={onBack}
    >
      {message ? <Success>{message}</Success> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {!editable && doc ? (
        <Notice tone="warning">{t.wh.readOnly(doc.status_display)}</Notice>
      ) : null}

      <Card>
        <PickerField
          label={t.wh.supplier}
          value={supplier?.label ?? ""}
          onPress={() => setPicker("supplier")}
          disabled={!editable}
          testID="receipt-supplier"
        />
        <Field
          label={t.wh.receiptDate}
          value={date}
          onChangeText={setDate}
          editable={editable}
          keyboardType="numbers-and-punctuation"
          testID="receipt-date"
        />
        <Field
          label={t.wh.deliveryNote}
          value={deliveryNote}
          onChangeText={setDeliveryNote}
          editable={editable}
          testID="receipt-delivery-note"
        />
        <PickerField
          label={t.wh.quarantineLocation}
          value={quarantine?.label ?? ""}
          onPress={() => setPicker("quarantine")}
          disabled={!editable}
          testID="receipt-quarantine"
        />
        <PickerField
          label={t.wh.storageLocation}
          value={storage?.label ?? ""}
          onPress={() => setPicker("storage")}
          disabled={!editable}
          testID="receipt-storage"
        />
        <Text style={styles.hint}>{t.wh.locationHint}</Text>
        <Field
          label={t.wh.note}
          value={note}
          onChangeText={setNote}
          editable={editable}
          testID="receipt-note"
        />
      </Card>

      <Text style={styles.section}>{t.wh.lines(lines.length)}</Text>
      {lines.length === 0 ? <Text style={styles.hint}>{t.wh.noLines}</Text> : null}
      {lines.map((line) => (
        <Pressable
          key={line.key}
          disabled={!editable}
          onPress={() => setEditing(line)}
          accessibilityRole="button"
          testID={`receipt-line-${line.material?.id ?? line.key}`}
        >
          <Card style={styles.line}>
            <Text style={styles.lineTitle}>{line.material?.label}</Text>
            <Text style={styles.body}>
              {formatQuantity(parseQuantity(line.quantity))} {line.unit?.label}
              {line.supplierLot ? ` · ${line.supplierLot}` : ""}
            </Text>
            {line.expiry ? <Text style={styles.hint}>{t.scan.expiry(line.expiry)}</Text> : null}
            {line.requiresQc ? <Text style={styles.hint}>{t.wh.incomingQc}</Text> : null}
            {line.createdLot ? (
              <Text style={styles.lot}>
                {t.wh.createdLot(
                  line.createdLot,
                  LOT_STATUS[line.createdLotStatus ?? ""] ?? line.createdLotStatus ?? "",
                )}
              </Text>
            ) : null}
          </Card>
        </Pressable>
      ))}

      {doc?.status === "POSTED" ? (
        <PrintAction
          title={t.print.receiptLabels}
          sheetTitle={t.print.receiptLabelsTitle}
          copiesLabel={t.print.perLot}
          variant="primary"
          label={{ path: `/inventory/goods-receipts/${doc.id}/labels/` }}
          onSessionLost={onSessionLost}
          testID="print-receipt"
        />
      ) : null}
      {editable ? (
        <View style={styles.actions}>
          <Button
            title={t.wh.addLine}
            icon="add"
            variant="secondary"
            onPress={() => setEditing(emptyLine())}
            testID="receipt-add-line"
          />
          <Text style={styles.hint}>{t.wh.pricesOnWeb}</Text>
          <Button
            title={t.wh.saveDraft}
            variant="secondary"
            icon="save-outline"
            onPress={() => void saveDraft()}
            loading={busy}
            testID="receipt-save"
          />
          <Button
            title={t.wh.post}
            icon="checkmark-done"
            onPress={() => setConfirmPost(true)}
            disabled={busy || lines.length === 0}
            testID="receipt-post"
          />
          {id ? (
            <Button
              title={t.wh.cancelDraft}
              variant="secondary"
              icon="close-circle-outline"
              onPress={() => setCancelling(true)}
              testID="receipt-cancel"
            />
          ) : null}
        </View>
      ) : null}

      <SearchPicker<SupplierOption>
        visible={picker === "supplier"}
        title={t.wh.supplier}
        search={searchSuppliers}
        toItem={(s) => ({ id: s.id, title: s.name, subtitle: s.code })}
        onPick={(s) => {
          setSupplier({ id: s.id, label: `${s.code} · ${s.name}` });
          setPicker(null);
        }}
        onClose={() => setPicker(null)}
        testID="pick-supplier"
      />
      <SearchPicker<LocationOption>
        visible={picker === "quarantine" || picker === "storage"}
        title={picker === "quarantine" ? t.wh.quarantineLocation : t.wh.storageLocation}
        search={picker === "quarantine" ? searchQuarantine : searchStorage}
        toItem={(l) => ({ id: l.id, title: l.code, subtitle: `${l.name} · ${l.warehouse_code}` })}
        onPick={(l) => {
          const ref = { id: l.id, label: l.code };
          if (picker === "quarantine") setQuarantine(ref);
          else setStorage(ref);
          setPicker(null);
        }}
        onClose={() => setPicker(null)}
        testID="pick-location"
      />
      <LineSheet
        key={editing?.key ?? "none"}
        line={editing}
        onClose={() => setEditing(null)}
        onApply={upsertLine}
        onRemove={(line) => {
          setLines((prev) => prev.filter((l) => l.key !== line.key));
          setEditing(null);
        }}
        onSessionLost={onSessionLost}
      />
      <ConfirmSheet
        visible={confirmPost}
        title={t.wh.postTitle}
        body={t.wh.postBody}
        confirm={t.wh.post}
        busy={busy}
        onConfirm={() => void post()}
        onClose={() => setConfirmPost(false)}
        testID="receipt-post-confirm"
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

const searchQuarantine = (q: string) => searchLocations(q, ["QUARANTINE"]);
const searchStorage = (q: string) =>
  searchLocations(q, ["STORAGE", "PRODUCTION", "SHIPPING", "TANK"]);

function emptyLine(): LineDraft {
  return {
    key: nextKey(),
    material: null,
    requiresQc: false,
    unit: null,
    quantity: "",
    supplierLot: "",
    manufactured: "",
    expiry: "",
  };
}

function LineSheet({
  line,
  onClose,
  onApply,
  onRemove,
  onSessionLost,
}: {
  line: LineDraft | null;
  onClose: () => void;
  onApply: (line: LineDraft) => void;
  onRemove: (line: LineDraft) => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [draft, setDraft] = useState<LineDraft | null>(line);
  const [picker, setPicker] = useState<"material" | "unit" | null>(null);
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState(false);

  if (!draft) return null;
  const isNew = !line?.material;
  const set = (patch: Partial<LineDraft>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  function pickMaterial(m: MaterialOption) {
    set({
      material: { id: m.id, label: `${m.code} · ${m.name}` },
      requiresQc: Boolean(m.requires_incoming_qc),
      unit: { id: m.base_unit, label: m.base_unit_code },
    });
  }

  async function onScan(code: string) {
    setScanning(true);
    setError("");
    try {
      const found = await scanCode(code);
      const m = found.material;
      if (found.kind !== "material" || !m || !["RAW", "PACKAGING"].includes(m.material_type)) {
        setError(t.wh.notReceivable);
        return;
      }
      set({
        material: { id: m.id, label: `${m.code} · ${m.name}` },
        // Okutmada giriş kontrolü bilgisi gelmez; kaydedilince sunucudan gelir.
        unit: draft?.unit?.id && draft.material?.id === m.id ? draft.unit : null,
      });
      if (!(draft?.material?.id === m.id)) {
        // Temel birim kodu okutma sonucundan gelir; kimliği için birim listesinden aranır.
        const units = await searchUnits(m.base_unit_code ?? "");
        const base = units.results.find((u) => u.code === m.base_unit_code);
        if (base) set({ unit: { id: base.id, label: base.code } });
      }
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setScanning(false);
    }
  }

  function applyLine() {
    if (!draft) return;
    if (!draft.material) return setError(t.common.required(t.wh.material));
    if (!draft.unit) return setError(t.common.required(t.wh.unit));
    if (!parseQuantity(draft.quantity)) return setError(t.common.invalidQuantity);
    if (draft.manufactured && !parseDate(draft.manufactured)) {
      return setError(t.common.invalidDate(t.wh.manufacturedAt));
    }
    if (draft.expiry && !parseDate(draft.expiry)) {
      return setError(t.common.invalidDate(t.wh.expiryDate));
    }
    onApply(draft);
  }

  return (
    <Sheet
      visible={line !== null}
      title={isNew ? t.wh.addLine : t.wh.editLine}
      onClose={onClose}
      testID="line-sheet"
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      <ScanBox
        label={t.wh.scanMaterial}
        onCode={(c) => void onScan(c)}
        busy={scanning}
        testID="line-scan"
      />
      <PickerField
        label={t.wh.material}
        value={draft.material?.label ?? ""}
        onPress={() => setPicker("material")}
        testID="line-material"
      />
      <View style={styles.pair}>
        <View style={styles.flex}>
          <Field
            label={t.wh.quantity}
            value={draft.quantity}
            onChangeText={(quantity) => set({ quantity })}
            keyboardType="decimal-pad"
            testID="line-quantity"
          />
        </View>
        <View style={styles.flex}>
          <PickerField
            label={t.wh.unit}
            value={draft.unit?.label ?? ""}
            onPress={() => setPicker("unit")}
            testID="line-unit"
          />
        </View>
      </View>
      <Field
        label={t.wh.supplierLot}
        value={draft.supplierLot}
        onChangeText={(supplierLot) => set({ supplierLot })}
        autoCapitalize="characters"
        testID="line-supplier-lot"
      />
      <Field
        label={t.wh.manufacturedAt}
        value={draft.manufactured}
        onChangeText={(manufactured) => set({ manufactured })}
        keyboardType="numbers-and-punctuation"
        testID="line-manufactured"
      />
      <Field
        label={t.wh.expiryDate}
        value={draft.expiry}
        onChangeText={(expiry) => set({ expiry })}
        keyboardType="numbers-and-punctuation"
        testID="line-expiry"
      />
      <Button
        title={isNew ? t.wh.applyLine : t.wh.updateLine}
        icon="checkmark"
        onPress={applyLine}
        testID="line-apply"
      />
      {!isNew ? (
        <Button
          title={t.wh.removeLine}
          variant="secondary"
          icon="trash-outline"
          onPress={() => onRemove(draft)}
          testID="line-remove"
        />
      ) : null}
      <SearchPicker<MaterialOption>
        visible={picker === "material"}
        title={t.wh.material}
        search={searchReceivableMaterials}
        toItem={(m) => ({ id: m.id, title: m.name, subtitle: `${m.code} · ${m.base_unit_code}` })}
        onPick={(m) => {
          pickMaterial(m);
          setPicker(null);
        }}
        onClose={() => setPicker(null)}
        testID="pick-material"
      />
      <SearchPicker<UnitOption>
        visible={picker === "unit"}
        title={t.wh.unit}
        search={searchUnits}
        toItem={(u) => ({ id: u.id, title: u.code, subtitle: u.name })}
        onPick={(u) => {
          set({ unit: { id: u.id, label: u.code } });
          setPicker(null);
        }}
        onClose={() => setPicker(null)}
        testID="pick-unit"
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pair: { flexDirection: "row", gap: 10 },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 18, marginLeft: 4 },
  section: { color: colors.text, fontSize: 18, fontWeight: "600", marginTop: 4 },
  line: { gap: 4 },
  lineTitle: { color: colors.text, fontSize: 16, fontWeight: "600" },
  body: { color: colors.text, fontSize: 15 },
  lot: { color: colors.accent, fontSize: 14, fontWeight: "600" },
  actions: { gap: 10 },
});
