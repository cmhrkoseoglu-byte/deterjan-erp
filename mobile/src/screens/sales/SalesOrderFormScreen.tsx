// Satış siparişi formu (web'deki sipariş sayfasının taslak hâli): yeni sipariş ya da taslağı
// düzenleme. Onay, rezervasyon ve sevkiyat sipariş ayrıntısındadır.
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  getSalesOrder,
  saveSalesOrder,
  searchCustomers,
  searchProducts,
  type Currency,
  type CustomerOption,
  type ProductOption,
  type SalesOrderDetail,
  type SalesOrderLinePayload,
} from "../../api/salesOrders";
import { searchUnits, type UnitOption } from "../../api/warehouse";
import { PickerField, SearchPicker } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Field, Notice } from "../../components/ui";
import { editableQuantity, formatDate, parseDate, parseQuantity, todayIso } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";

const s = t.so;
const CURRENCIES: Currency[] = ["TRY", "EUR", "USD"];

interface Ref {
  id: number;
  label: string;
}

interface LineDraft {
  key: number;
  id?: number;
  product: Ref | null;
  quantity: string;
  unit: Ref | null;
  price: string;
  currency: Currency;
  note: string;
}

type Picking = "customer" | { product: number } | { unit: number };

let nextKey = 1;
const emptyLine = (): LineDraft => ({
  key: nextKey++,
  product: null,
  quantity: "",
  unit: null,
  price: "",
  currency: "TRY",
  note: "",
});

/** Boş metin null; dolu ama geçersizse undefined. */
function optionalDate(text: string): string | null | undefined {
  if (!text.trim()) return null;
  return parseDate(text) ?? undefined;
}

export function SalesOrderFormScreen({
  id,
  onSaved,
  onBack,
  onSessionLost,
}: {
  id?: number;
  onSaved: (id: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [doc, setDoc] = useState<SalesOrderDetail | null>(null);
  const [customer, setCustomer] = useState<Ref | null>(null);
  const [orderDate, setOrderDate] = useState(formatDate(todayIso()));
  const [requested, setRequested] = useState("");
  const [promised, setPromised] = useState("");
  const [po, setPo] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<LineDraft[]>(() => [emptyLine()]);
  const [picking, setPicking] = useState<Picking | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const fail = useCallback(
    (err: unknown) => {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    },
    [onSessionLost],
  );

  useEffect(() => {
    if (!id) return;
    getSalesOrder(id)
      .then((data) => {
        setDoc(data);
        setCustomer({ id: data.customer, label: `${data.customer_code} - ${data.customer_name}` });
        setOrderDate(formatDate(data.order_date));
        setRequested(data.requested_delivery_date ? formatDate(data.requested_delivery_date) : "");
        setPromised(data.promised_date ? formatDate(data.promised_date) : "");
        setPo(data.customer_po_no);
        setAddress(data.delivery_address);
        setNotes(data.notes);
        setLines(
          data.lines.map((line) => ({
            key: nextKey++,
            id: line.id,
            product: line.product
              ? { id: line.product, label: `${line.product_code} - ${line.product_name}` }
              : null,
            quantity: editableQuantity(line.quantity),
            unit: line.unit ? { id: line.unit, label: line.unit_code } : null,
            price: line.unit_price ? editableQuantity(line.unit_price) : "",
            currency: (line.currency as Currency) || "TRY",
            note: line.note ?? "",
          })),
        );
      })
      .catch(fail);
  }, [id, fail]);

  const updateLine = (key: number, patch: Partial<LineDraft>) =>
    setLines((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  async function save() {
    const order = parseDate(orderDate);
    if (!order) return setError(s.invalidDate(t.so.orderDate));
    const requestedIso = optionalDate(requested);
    if (requestedIso === undefined) return setError(s.invalidDate(s.requestedDelivery));
    const promisedIso = optionalDate(promised);
    if (promisedIso === undefined) return setError(s.invalidDate(s.promisedDate));
    // Web gibi: mamulü ve miktarı boş satır yok sayılır.
    const filled = lines.filter((line) => line.product || line.quantity.trim());
    if (filled.length === 0) return setError(s.noLines);
    const payload: SalesOrderLinePayload[] = [];
    for (const line of filled) {
      const quantity = parseQuantity(line.quantity);
      const price = line.price.trim() ? parseQuantity(line.price) : null;
      if (!line.product || !line.unit || !quantity || price === undefined) {
        return setError(s.lineIncomplete);
      }
      if (line.price.trim() && price === null) return setError(s.lineIncomplete);
      payload.push({
        ...(line.id ? { id: line.id } : {}),
        product: line.product.id,
        quantity,
        unit: line.unit.id,
        unit_price: price,
        currency: price ? line.currency : "",
        note: line.note.trim(),
      });
    }
    setBusy(true);
    setError("");
    try {
      const saved = await saveSalesOrder(doc?.id ?? null, {
        customer: customer?.id ?? null,
        order_date: order,
        requested_delivery_date: requestedIso,
        promised_date: promisedIso,
        delivery_address: address.trim(),
        customer_po_no: po.trim(),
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

  const loading = Boolean(id) && !doc && !error;
  const productKey =
    picking !== null && typeof picking === "object" && "product" in picking
      ? picking.product
      : null;
  const unitKey =
    picking !== null && typeof picking === "object" && "unit" in picking ? picking.unit : null;

  return (
    <Screen title={doc ? doc.number : s.orderNew} subtitle={t.mg.salesOrders} onBack={onBack}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {loading ? null : (
        <>
          <PickerField
            label={s.customer}
            value={customer?.label ?? ""}
            onPress={() => setPicking("customer")}
            testID="sof-customer"
          />
          <Field
            label={s.orderDate}
            value={orderDate}
            onChangeText={setOrderDate}
            keyboardType="numbers-and-punctuation"
            testID="sof-order-date"
          />
          <Field
            label={s.requestedDelivery}
            value={requested}
            onChangeText={setRequested}
            keyboardType="numbers-and-punctuation"
            testID="sof-requested"
          />
          <Field
            label={s.promisedDate}
            value={promised}
            onChangeText={setPromised}
            keyboardType="numbers-and-punctuation"
            testID="sof-promised"
          />
          <Text style={styles.muted}>{s.promisedDateHint}</Text>
          <Field label={s.customerPo} value={po} onChangeText={setPo} testID="sof-po" />
          <Field
            label={s.deliveryAddress}
            value={address}
            onChangeText={setAddress}
            multiline
            testID="sof-address"
          />
          <Text style={styles.muted}>{s.deliveryAddressHint}</Text>
          <Field
            label={s.notes}
            value={notes}
            onChangeText={setNotes}
            multiline
            testID="sof-notes"
          />

          <Text style={styles.heading}>{s.lines}</Text>
          <Text style={styles.muted}>{s.priceHint}</Text>
          {lines.map((line, index) => (
            <Card key={line.key} style={styles.card} testID={`sof-line-${index}`}>
              <PickerField
                label={`${index + 1}. ${s.product}`}
                value={line.product?.label ?? ""}
                onPress={() => setPicking({ product: line.key })}
                testID={`sof-product-${index}`}
              />
              <View style={styles.row}>
                <View style={styles.grow}>
                  <Field
                    label={s.quantity}
                    value={line.quantity}
                    onChangeText={(text) => updateLine(line.key, { quantity: text })}
                    keyboardType="decimal-pad"
                    testID={`sof-quantity-${index}`}
                  />
                </View>
                <View style={styles.unit}>
                  <PickerField
                    label={s.unit}
                    value={line.unit?.label ?? ""}
                    onPress={() => setPicking({ unit: line.key })}
                    testID={`sof-unit-${index}`}
                  />
                </View>
              </View>
              <Field
                label={s.unitPrice}
                value={line.price}
                onChangeText={(text) => updateLine(line.key, { price: text })}
                keyboardType="decimal-pad"
                testID={`sof-price-${index}`}
              />
              <View style={styles.chips}>
                {CURRENCIES.map((currency) => (
                  <Chip
                    key={currency}
                    label={s.currency[currency]}
                    selected={line.currency === currency}
                    onPress={() => updateLine(line.key, { currency })}
                    testID={`sof-currency-${index}-${currency}`}
                  />
                ))}
              </View>
              <Field
                label={s.lineNote}
                value={line.note}
                onChangeText={(text) => updateLine(line.key, { note: text })}
                testID={`sof-note-${index}`}
              />
              <Button
                title={s.removeLine}
                variant="secondary"
                icon="trash-outline"
                onPress={() => setLines((rows) => rows.filter((row) => row.key !== line.key))}
                testID={`sof-remove-${index}`}
              />
            </Card>
          ))}
          <Button
            title={s.addLine}
            variant="secondary"
            icon="add"
            onPress={() => setLines((rows) => [...rows, emptyLine()])}
            testID="sof-add-line"
          />
          <Button
            title={s.saveDraft}
            onPress={() => void save()}
            loading={busy}
            testID="sof-save"
          />
        </>
      )}

      <SearchPicker<CustomerOption>
        visible={picking === "customer"}
        title={s.customer}
        search={searchCustomers}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setCustomer({ id: row.id, label: `${row.code} - ${row.name}` });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="sof-customer-picker"
      />
      <SearchPicker<ProductOption>
        visible={productKey !== null}
        title={s.product}
        search={searchProducts}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          if (productKey !== null) {
            setLines((rows) =>
              rows.map((line) =>
                line.key === productKey
                  ? {
                      ...line,
                      product: { id: row.id, label: `${row.code} - ${row.name}` },
                      // Web gibi: birim boşsa mamulün temel birimi gelir.
                      unit: line.unit ?? { id: row.base_unit, label: row.base_unit_code ?? "" },
                    }
                  : line,
              ),
            );
          }
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="sof-product-picker"
      />
      <SearchPicker<UnitOption>
        visible={unitKey !== null}
        title={s.unit}
        search={searchUnits}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          if (unitKey !== null) updateLine(unitKey, { unit: { id: row.id, label: row.code } });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="sof-unit-picker"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 10, alignItems: "flex-end" },
  grow: { flex: 1 },
  unit: { width: 130 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  card: { gap: 8 },
  heading: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 4 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
});
