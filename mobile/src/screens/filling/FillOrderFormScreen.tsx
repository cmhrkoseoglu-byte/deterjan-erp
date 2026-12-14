// Dolum emri formu (web'deki OrderForm): yeni emir ya da taslağı düzenleme. Ambalaj reçetesi ve
// bulk, mamulün onaylı ambalaj reçetesinden sunucuda bulunur.
import { useCallback, useEffect, useState } from "react";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  getFillingOrder,
  saveFillingOrder,
  searchFillingLines,
  searchMaterialsOfType,
  type EquipmentOption,
  type FillingOrderDetail,
  type MaterialOption,
} from "../../api/filling";
import { searchLocations, type LocationOption } from "../../api/warehouse";
import { PickerField, SearchPicker } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Field, Notice } from "../../components/ui";
import { formatDate, parseDate, todayIso } from "../../format";
import { t } from "../../strings";

const s = t.fo;

interface Ref {
  id: number;
  label: string;
}

type Picking = "product" | "line" | "location";

export function FillOrderFormScreen({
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
  const [order, setOrder] = useState<FillingOrderDetail | null>(null);
  const [product, setProduct] = useState<Ref | null>(null);
  const [units, setUnits] = useState("");
  const [date, setDate] = useState(formatDate(todayIso()));
  const [line, setLine] = useState<Ref | null>(null);
  const [location, setLocation] = useState<Ref | null>(null);
  const [notes, setNotes] = useState("");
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
    getFillingOrder(id)
      .then((data) => {
        setOrder(data);
        if (data.finished_product) {
          setProduct({
            id: data.finished_product,
            label: `${data.finished_product_code} - ${data.finished_product_name}`,
          });
        }
        setUnits(String(data.planned_units));
        setDate(formatDate(data.planned_date));
        if (data.filling_line) {
          setLine({ id: data.filling_line, label: data.filling_line_code ?? "" });
        }
        if (data.output_location) {
          setLocation({ id: data.output_location, label: data.output_location_code });
        }
        setNotes(data.notes ?? "");
      })
      .catch(fail);
  }, [id, fail]);

  const productSearch = useCallback((text: string) => searchMaterialsOfType("FINISHED", text), []);
  const locationSearch = useCallback((text: string) => searchLocations(text, ["STORAGE"]), []);

  async function save() {
    const planned = Number(units);
    if (!/^\d+$/.test(units) || planned <= 0) return setError(s.invalidUnits);
    const plannedDate = parseDate(date);
    if (!plannedDate) return setError(t.po.invalidDate);
    setBusy(true);
    setError("");
    try {
      const saved = await saveFillingOrder(order?.id ?? null, {
        finished_product: product?.id ?? null,
        planned_units: planned,
        filling_line: line?.id ?? null,
        output_location: location?.id ?? null,
        planned_date: plannedDate,
        notes: notes.trim(),
      });
      onSaved(saved.id);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  const loading = Boolean(id) && !order && !error;

  return (
    <Screen title={order ? order.number : s.newOrder} subtitle={t.fl.title} onBack={onBack}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {loading ? null : (
        <>
          <PickerField
            label={s.product}
            value={product?.label ?? ""}
            onPress={() => setPicking("product")}
            testID="fo-product"
          />
          <Field
            label={s.plannedUnits}
            value={units}
            onChangeText={(text) => setUnits(text.replace(/\D/g, ""))}
            keyboardType="number-pad"
            testID="fo-units"
          />
          <Field
            label={s.plannedDate}
            value={date}
            onChangeText={setDate}
            keyboardType="numbers-and-punctuation"
            testID="fo-date"
          />
          <PickerField
            label={s.line}
            value={line?.label ?? ""}
            onPress={() => setPicking("line")}
            testID="fo-line-field"
          />
          <PickerField
            label={s.outputLocation}
            value={location?.label ?? ""}
            onPress={() => setPicking("location")}
            testID="fo-location"
          />
          <Field
            label={s.notes}
            value={notes}
            onChangeText={setNotes}
            multiline
            testID="fo-notes"
          />
          <Button title={s.saveDraft} onPress={() => void save()} loading={busy} testID="fo-save" />
        </>
      )}

      <SearchPicker<MaterialOption>
        visible={picking === "product"}
        title={s.product}
        search={productSearch}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setProduct({ id: row.id, label: `${row.code} - ${row.name}` });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="fo-product-picker"
      />
      <SearchPicker<EquipmentOption>
        visible={picking === "line"}
        title={s.line}
        search={searchFillingLines}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setLine({ id: row.id, label: row.code });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="fo-line-picker"
      />
      <SearchPicker<LocationOption>
        visible={picking === "location"}
        title={s.outputLocation}
        search={locationSearch}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setLocation({ id: row.id, label: row.code });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="fo-location-picker"
      />
    </Screen>
  );
}
