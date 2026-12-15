// Satın alma siparişi formu (web'deki sipariş sayfasının taslak hâli): tedarikçi, tarih, para
// birimi ve kur, satırlarda malzeme / miktar / birim / fiyat / teslim tarihi / not ve bağlı açık
// talepler. Onay ve gönderim sipariş ayrıntısındadır.
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  getPurchaseOrderDetail,
  listOpenRequests,
  savePurchaseOrder,
  searchPurchasableMaterials,
  searchSupplierOptions,
  type PurchasableMaterial,
  type PurchaseCurrency,
  type PurchaseOrderDetail,
  type PurchaseOrderLinePayload,
  type PurchaseRequest,
  type SupplierOption,
} from "../../api/purchasing";
import type { CurrentUser } from "../../api/types";
import { searchUnits, type UnitOption } from "../../api/warehouse";
import { PickerField, SearchPicker } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Field, Notice } from "../../components/ui";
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

const p = t.pur;
const CURRENCIES: PurchaseCurrency[] = ["TRY", "EUR", "USD"];

interface Ref {
  id: number;
  label: string;
}

interface LineDraft {
  key: number;
  id?: number;
  material: Ref | null;
  quantity: string;
  unit: Ref | null;
  price: string;
  expected: string;
  note: string;
  requests: Ref[];
}

let nextKey = 1;
const emptyLine = (): LineDraft => ({
  key: nextKey++,
  material: null,
  quantity: "",
  unit: null,
  price: "",
  expected: formatDate(todayIso()),
  note: "",
  requests: [],
});

type Picking = "supplier" | { material: number } | { unit: number };

function pickKey(picking: Picking | null, kind: "material" | "unit"): number | null {
  if (picking === null || typeof picking !== "object" || !(kind in picking)) return null;
  return (picking as Record<string, number>)[kind];
}

/** Satırın malzemesinin açık talepleri; seçilenler satıra bağlanır. */
function RequestLinks({
  material,
  selected,
  onChange,
}: {
  material: number;
  selected: Ref[];
  onChange: (next: Ref[]) => void;
}) {
  const [open, setOpen] = useState<PurchaseRequest[] | null>(null);
  useEffect(() => {
    let alive = true;
    listOpenRequests(material)
      .then((page) => alive && setOpen(page.results))
      .catch(() => alive && setOpen([]));
    return () => {
      alive = false;
    };
  }, [material]);
  const options = [
    ...selected,
    ...(open ?? [])
      .filter((row) => !selected.some((item) => item.id === row.id))
      .map((row) => ({
        id: row.id,
        label: `${row.number} · ${formatQuantity(row.quantity)} ${row.unit_code} · ${formatDate(row.need_date)}`,
      })),
  ];
  if (open !== null && options.length === 0)
    return <Text style={styles.muted}>{p.noOpenRequests}</Text>;
  return (
    <View style={styles.gap}>
      {options.length ? <Text style={styles.muted}>{p.linkRequests}</Text> : null}
      <View style={styles.chips}>
        {options.map((item) => {
          const on = selected.some((row) => row.id === item.id);
          return (
            <Chip
              key={item.id}
              label={item.label}
              selected={on}
              onPress={() =>
                onChange(on ? selected.filter((row) => row.id !== item.id) : [...selected, item])
              }
              testID={`pof-req-${item.id}`}
            />
          );
        })}
      </View>
    </View>
  );
}

export function PurchaseOrderFormScreen({
  id,
  user,
  onSaved,
  onBack,
  onSessionLost,
}: {
  id?: number;
  user: CurrentUser;
  onSaved: (id: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [doc, setDoc] = useState<PurchaseOrderDetail | null>(null);
  const [supplier, setSupplier] = useState<Ref | null>(null);
  const [orderDate, setOrderDate] = useState(formatDate(todayIso()));
  const [currency, setCurrency] = useState<PurchaseCurrency>("TRY");
  const [rate, setRate] = useState("1");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<LineDraft[]>(() => [emptyLine()]);
  const [picking, setPicking] = useState<Picking | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const linkable = can(user, "purchasing.requests");

  const fail = useCallback(
    (err: unknown) => {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    },
    [onSessionLost],
  );

  useEffect(() => {
    if (!id) return;
    getPurchaseOrderDetail(id)
      .then((data) => {
        setDoc(data);
        setSupplier({ id: data.supplier, label: `${data.supplier_code} - ${data.supplier_name}` });
        setOrderDate(formatDate(data.order_date));
        setCurrency(data.currency);
        setRate(data.exchange_rate ? editableQuantity(data.exchange_rate) : "1");
        setNotes(data.notes);
        setLines(
          data.lines.map((line) => ({
            key: nextKey++,
            id: line.id,
            material: { id: line.material, label: `${line.material_code} - ${line.material_name}` },
            quantity: editableQuantity(line.quantity),
            unit: { id: line.unit, label: line.unit_code },
            price: line.unit_price ? editableQuantity(line.unit_price) : "",
            expected: formatDate(line.expected_date),
            note: line.note ?? "",
            requests: (line.requests ?? []).map((requestId, index) => ({
              id: requestId,
              label: line.request_numbers?.[index] ?? String(requestId),
            })),
          })),
        );
      })
      .catch(fail);
  }, [id, fail]);

  const updateLine = (key: number, patch: Partial<LineDraft>) =>
    setLines((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  async function save() {
    const date = parseDate(orderDate);
    if (!date) return setError(t.so.invalidDate(p.orderDate));
    const exchange = currency === "TRY" ? "1" : parseQuantity(rate);
    if (!exchange) return setError(p.exchangeRate);
    const filled = lines.filter((line) => line.material || line.quantity.trim());
    if (filled.length === 0) return setError(p.noLines);
    const payload: PurchaseOrderLinePayload[] = [];
    for (const line of filled) {
      const quantity = parseQuantity(line.quantity);
      const price = parseQuantity(line.price);
      const expected = parseDate(line.expected);
      if (!line.material || !line.unit || !quantity || price === null || !expected) {
        return setError(p.lineIncomplete);
      }
      payload.push({
        ...(line.id ? { id: line.id } : {}),
        material: line.material.id,
        quantity,
        unit: line.unit.id,
        unit_price: price,
        expected_date: expected,
        note: line.note.trim(),
        requests: line.requests.map((item) => item.id),
      });
    }
    setBusy(true);
    setError("");
    try {
      const saved = await savePurchaseOrder(doc?.id ?? null, {
        supplier: supplier?.id ?? null,
        order_date: date,
        currency,
        exchange_rate: exchange,
        notes: notes.trim(),
        lines: payload,
      });
      onSaved(saved.id);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  const materialKey = pickKey(picking, "material");
  const unitKey = pickKey(picking, "unit");
  const loading = Boolean(id) && !doc && !error;

  return (
    <Screen title={doc ? doc.number : p.orderNew} subtitle={p.orders} onBack={onBack}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {loading ? null : (
        <>
          <PickerField
            label={p.supplier}
            value={supplier?.label ?? ""}
            onPress={() => setPicking("supplier")}
            testID="pof-supplier"
          />
          <Field
            label={p.orderDate}
            value={orderDate}
            onChangeText={setOrderDate}
            keyboardType="numbers-and-punctuation"
            testID="pof-date"
          />
          <Text style={styles.label}>{p.currency}</Text>
          <View style={styles.chips}>
            {CURRENCIES.map((value) => (
              <Chip
                key={value}
                label={t.so.currency[value]}
                selected={currency === value}
                onPress={() => setCurrency(value)}
                testID={`pof-currency-${value}`}
              />
            ))}
          </View>
          {currency !== "TRY" ? (
            <>
              <Field
                label={p.exchangeRate}
                value={rate}
                onChangeText={setRate}
                keyboardType="decimal-pad"
                testID="pof-rate"
              />
              <Text style={styles.muted}>{p.exchangeRateHint}</Text>
            </>
          ) : null}
          <Field
            label={p.notes}
            value={notes}
            onChangeText={setNotes}
            multiline
            testID="pof-notes"
          />

          <Text style={styles.heading}>{p.lines}</Text>
          {lines.map((line, index) => (
            <Card key={line.key} style={styles.card}>
              <PickerField
                label={`${index + 1}. ${p.material}`}
                value={line.material?.label ?? ""}
                onPress={() => setPicking({ material: line.key })}
                testID={`pof-material-${index}`}
              />
              <View style={styles.row}>
                <View style={styles.grow}>
                  <Field
                    label={p.quantityIn("")}
                    value={line.quantity}
                    onChangeText={(text) => updateLine(line.key, { quantity: text })}
                    keyboardType="decimal-pad"
                    testID={`pof-quantity-${index}`}
                  />
                </View>
                <View style={styles.unit}>
                  <PickerField
                    label={p.unit}
                    value={line.unit?.label ?? ""}
                    onPress={() => setPicking({ unit: line.key })}
                    testID={`pof-unit-${index}`}
                  />
                </View>
              </View>
              <Field
                label={`${p.unitPrice} (${currency})`}
                value={line.price}
                onChangeText={(text) => updateLine(line.key, { price: text })}
                keyboardType="decimal-pad"
                testID={`pof-price-${index}`}
              />
              <Field
                label={p.expectedDate}
                value={line.expected}
                onChangeText={(text) => updateLine(line.key, { expected: text })}
                keyboardType="numbers-and-punctuation"
                testID={`pof-expected-${index}`}
              />
              <Field
                label={p.lineNote}
                value={line.note}
                onChangeText={(text) => updateLine(line.key, { note: text })}
                testID={`pof-note-${index}`}
              />
              {linkable && line.material ? (
                <RequestLinks
                  material={line.material.id}
                  selected={line.requests}
                  onChange={(requests) => updateLine(line.key, { requests })}
                />
              ) : null}
              <Pressable
                accessibilityRole="button"
                onPress={() => setLines((rows) => rows.filter((row) => row.key !== line.key))}
                testID={`pof-remove-${index}`}
              >
                <Text style={styles.remove}>{p.removeLine}</Text>
              </Pressable>
            </Card>
          ))}
          <Button
            title={p.addLine}
            variant="secondary"
            icon="add"
            onPress={() => setLines((rows) => [...rows, emptyLine()])}
            testID="pof-add-line"
          />
          <Button
            title={p.saveDraft}
            loading={busy}
            onPress={() => void save()}
            testID="pof-save"
          />
        </>
      )}

      <SearchPicker<SupplierOption>
        visible={picking === "supplier"}
        title={p.supplier}
        search={searchSupplierOptions}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setSupplier({ id: row.id, label: `${row.code} - ${row.name}` });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="pof-supplier-picker"
      />
      <SearchPicker<PurchasableMaterial>
        visible={materialKey !== null}
        title={p.material}
        search={searchPurchasableMaterials}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          if (materialKey !== null) {
            setLines((rows) =>
              rows.map((line) =>
                line.key === materialKey
                  ? {
                      ...line,
                      material: { id: row.id, label: `${row.code} - ${row.name}` },
                      unit: line.unit ?? { id: row.base_unit, label: row.base_unit_code ?? "" },
                      // Malzeme değişince bağlı talepler boşalır.
                      requests: line.material?.id === row.id ? line.requests : [],
                    }
                  : line,
              ),
            );
          }
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="pof-material-picker"
      />
      <SearchPicker<UnitOption>
        visible={unitKey !== null}
        title={p.unit}
        search={searchUnits}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          if (unitKey !== null) updateLine(unitKey, { unit: { id: row.id, label: row.code } });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="pof-unit-picker"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 10, alignItems: "flex-end" },
  grow: { flex: 1 },
  unit: { width: 130 },
  gap: { gap: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  card: { gap: 8 },
  label: { color: colors.muted, fontSize: 13 },
  heading: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 4 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  remove: { color: colors.danger, fontSize: 14, fontWeight: "600" },
});
