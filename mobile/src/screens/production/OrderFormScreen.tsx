// Üretim emri formu (web'deki OrderForm): yeni emir, taslağı düzenleme ve bloke bulk lot için
// yeniden işleme emri (düzeltme listesiyle). Kurallar sunucuda (production.services).
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { errorMessage, isUnauthenticated } from "../../api/client";
import { fetchLot, type LotDetail } from "../../api/inventory";
import {
  getOrder,
  saveOrder,
  searchRecipes,
  searchTanks,
  type OrderDetail,
  type Priority,
  type RecipeOption,
  type TankOption,
} from "../../api/production";
import { searchMaterials, type MaterialPick } from "../../api/quality";
import {
  searchLocations,
  searchUnits,
  type LocationOption,
  type UnitOption,
} from "../../api/warehouse";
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

const s = t.po;
const PRIORITIES: Priority[] = [1, 2, 3, 4];

interface Ref {
  id: number;
  label: string;
}

interface AdditionDraft {
  key: number;
  material: Ref | null;
  quantity: string;
  unit: Ref | null;
  tolerance: string;
  water: boolean;
  instruction: string;
}

interface RecipeRef extends Ref {
  version: number;
}

type Picking =
  | { kind: "recipe" }
  | { kind: "unit" }
  | { kind: "tank" }
  | { kind: "location" }
  | { kind: "addMaterial"; key: number }
  | { kind: "addUnit"; key: number };

let nextKey = 1;
const emptyAddition = (): AdditionDraft => ({
  key: nextKey++,
  material: null,
  quantity: "",
  unit: null,
  tolerance: "2",
  water: false,
  instruction: "",
});

export function OrderFormScreen({
  id,
  reworkLot,
  onSaved,
  onBack,
  onSessionLost,
}: {
  /** Düzenlenen taslak; yoksa yeni emir. */
  id?: number;
  /** Yeniden işlenecek bloke bulk lot (yeni emirde). */
  reworkLot?: number;
  onSaved: (id: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [lot, setLot] = useState<LotDetail | null>(null);
  const [recipe, setRecipe] = useState<RecipeRef | null>(null);
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState<Ref | null>(null);
  const [date, setDate] = useState(formatDate(todayIso()));
  const [tank, setTank] = useState<Ref | null>(null);
  const [location, setLocation] = useState<Ref | null>(null);
  const [priority, setPriority] = useState<Priority>(2);
  const [notes, setNotes] = useState("");
  const [additions, setAdditions] = useState<AdditionDraft[]>([]);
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

  // Taslak düzenleniyorsa formu emirden doldur.
  useEffect(() => {
    if (!id) return;
    getOrder(id)
      .then((data) => {
        setOrder(data);
        if (data.recipe_version && data.recipe_id) {
          setRecipe({
            id: data.recipe_id,
            version: data.recipe_version,
            label: s.recipeVersion(data.recipe_code ?? "", data.version_no ?? 0),
          });
        }
        setQuantity(editableQuantity(data.planned_quantity));
        if (data.unit) setUnit({ id: data.unit, label: data.unit_code });
        setDate(formatDate(data.planned_date));
        if (data.equipment) setTank({ id: data.equipment, label: data.equipment_code ?? "" });
        if (data.production_location) {
          setLocation({
            id: data.production_location,
            label: data.production_location_code ?? "",
          });
        }
        setPriority((data.priority as Priority) || 2);
        setNotes(data.notes ?? "");
        setAdditions(
          (data.additions ?? []).map((row) => ({
            key: nextKey++,
            material: {
              id: row.material,
              label: `${row.material_code ?? ""} - ${row.material_name ?? ""}`,
            },
            quantity: editableQuantity(row.quantity),
            unit: { id: row.unit, label: row.unit_code ?? "" },
            tolerance: editableQuantity(row.tolerance_pct),
            water: row.is_water,
            instruction: row.instruction,
          })),
        );
      })
      .catch(fail);
  }, [id, fail]);

  const lotId = order?.rework_lot ?? reworkLot ?? null;
  useEffect(() => {
    if (!lotId) return;
    fetchLot(lotId).then(setLot).catch(fail);
  }, [lotId, fail]);
  const isRework = lotId !== null;

  const recipeSearch = useCallback(
    async (text: string) => {
      const page = await searchRecipes(text, lot?.material);
      return { ...page, results: page.results.filter((row) => row.approved_version) };
    },
    [lot?.material],
  );
  const locationSearch = useCallback((text: string) => searchLocations(text, ["PRODUCTION"]), []);

  const updateAddition = (key: number, patch: Partial<AdditionDraft>) =>
    setAdditions((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  async function save() {
    const plannedQuantity = parseQuantity(quantity);
    if (!plannedQuantity || Number(plannedQuantity) <= 0) {
      return setError(t.common.invalidQuantity);
    }
    const plannedDate = parseDate(date);
    if (!plannedDate) return setError(s.invalidDate);
    const lines = additions.map((row) => ({
      row,
      quantity: parseQuantity(row.quantity),
      tolerance: parseQuantity(row.tolerance || "0"),
    }));
    if (lines.some((line) => !line.row.material || !line.row.unit || !line.quantity)) {
      return setError(s.additionIncomplete);
    }
    setBusy(true);
    setError("");
    try {
      const saved = await saveOrder(order?.id ?? null, {
        recipe_version: recipe?.version ?? null,
        ...(isRework
          ? {
              rework_lot: lotId,
              additions: lines.map(({ row, quantity: qty, tolerance }) => ({
                material: row.material!.id,
                quantity: qty!,
                unit: row.unit!.id,
                tolerance_pct: tolerance ?? "0",
                is_water: row.water,
                instruction: row.instruction.trim(),
              })),
            }
          : {}),
        planned_quantity: plannedQuantity,
        unit: unit?.id ?? null,
        planned_date: plannedDate,
        equipment: tank?.id ?? null,
        production_location: location?.id ?? null,
        priority,
        notes: notes.trim(),
      });
      onSaved(saved.id);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  const title = order ? order.number : isRework ? s.newReworkOrder : s.newOrder;
  const loading = Boolean(id) && !order && !error;

  return (
    <Screen title={title} subtitle={t.pr.title} onBack={onBack}>
      {isRework && lot ? (
        <Notice tone="warning">
          {s.reworkIntro(
            lot.lot_no,
            `${lot.material_code} - ${lot.material_name}`,
            `${formatQuantity(lot.total_quantity)} ${lot.unit}`,
          )}
        </Notice>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {loading ? null : (
        <>
          <PickerField
            label={isRework ? s.recipe : s.recipeRequired}
            value={recipe?.label ?? ""}
            placeholder={isRework ? s.noRecipe : undefined}
            onPress={() => setPicking({ kind: "recipe" })}
            testID="po-recipe"
          />
          {isRework ? (
            <>
              <Text style={styles.muted}>{s.reworkRecipeHint}</Text>
              {recipe ? (
                <Button
                  title={s.clear}
                  variant="secondary"
                  onPress={() => setRecipe(null)}
                  testID="po-recipe-clear"
                />
              ) : null}
            </>
          ) : null}
          <View style={styles.row}>
            <View style={styles.grow}>
              <Field
                label={s.plannedQuantity}
                value={quantity}
                onChangeText={setQuantity}
                keyboardType="decimal-pad"
                testID="po-quantity"
              />
            </View>
            <View style={styles.unit}>
              <PickerField
                label={s.unit}
                value={unit?.label ?? ""}
                onPress={() => setPicking({ kind: "unit" })}
                testID="po-unit"
              />
            </View>
          </View>
          {isRework ? <Text style={styles.muted}>{s.reworkQuantityHint}</Text> : null}
          <Field
            label={s.plannedDate}
            value={date}
            onChangeText={setDate}
            keyboardType="numbers-and-punctuation"
            testID="po-date"
          />
          <PickerField
            label={s.tank}
            value={tank?.label ?? ""}
            onPress={() => setPicking({ kind: "tank" })}
            testID="po-tank"
          />
          <PickerField
            label={s.productionLocation}
            value={location?.label ?? ""}
            onPress={() => setPicking({ kind: "location" })}
            testID="po-location"
          />
          <Text style={styles.muted}>{s.productionLocationHint}</Text>
          {location ? (
            <Button
              title={s.clear}
              variant="secondary"
              onPress={() => setLocation(null)}
              testID="po-location-clear"
            />
          ) : null}
          <Text style={styles.label}>{s.priorityLabel}</Text>
          <View style={styles.chips}>
            {PRIORITIES.map((value) => (
              <Chip
                key={value}
                label={s.priority[value]}
                selected={priority === value}
                onPress={() => setPriority(value)}
                testID={`po-priority-${value}`}
              />
            ))}
          </View>
          <Field
            label={s.notes}
            value={notes}
            onChangeText={setNotes}
            multiline
            testID="po-notes"
          />

          {isRework ? (
            <>
              <Text style={styles.heading}>{s.additions}</Text>
              <Text style={styles.muted}>{s.additionsHint}</Text>
              {additions.map((row, index) => (
                <Card key={row.key} style={styles.card} testID={`po-add-${index}`}>
                  <PickerField
                    label={s.material}
                    value={row.material?.label ?? ""}
                    onPress={() => setPicking({ kind: "addMaterial", key: row.key })}
                    testID={`po-add-material-${index}`}
                  />
                  <View style={styles.row}>
                    <View style={styles.grow}>
                      <Field
                        label={s.quantity}
                        value={row.quantity}
                        onChangeText={(text) => updateAddition(row.key, { quantity: text })}
                        keyboardType="decimal-pad"
                        testID={`po-add-quantity-${index}`}
                      />
                    </View>
                    <View style={styles.unit}>
                      <PickerField
                        label={s.unit}
                        value={row.unit?.label ?? ""}
                        onPress={() => setPicking({ kind: "addUnit", key: row.key })}
                        testID={`po-add-unit-${index}`}
                      />
                    </View>
                  </View>
                  <Field
                    label={s.tolerance}
                    value={row.tolerance}
                    onChangeText={(text) => updateAddition(row.key, { tolerance: text })}
                    keyboardType="decimal-pad"
                    testID={`po-add-tolerance-${index}`}
                  />
                  <Field
                    label={s.instruction}
                    value={row.instruction}
                    onChangeText={(text) => updateAddition(row.key, { instruction: text })}
                    testID={`po-add-instruction-${index}`}
                  />
                  <View style={styles.chips}>
                    <Chip
                      label={s.waterShort}
                      selected={row.water}
                      onPress={() => updateAddition(row.key, { water: !row.water })}
                      testID={`po-add-water-${index}`}
                    />
                  </View>
                  <Button
                    title={s.removeAddition}
                    variant="secondary"
                    icon="trash-outline"
                    onPress={() => setAdditions((rows) => rows.filter((r) => r.key !== row.key))}
                    testID={`po-add-remove-${index}`}
                  />
                </Card>
              ))}
              <Button
                title={s.addAddition}
                variant="secondary"
                icon="add"
                onPress={() => setAdditions((rows) => [...rows, emptyAddition()])}
                testID="po-add-line"
              />
            </>
          ) : null}

          <Button title={s.saveDraft} onPress={() => void save()} loading={busy} testID="po-save" />
        </>
      )}

      <SearchPicker<RecipeOption>
        visible={picking?.kind === "recipe"}
        title={s.recipe}
        search={recipeSearch}
        toItem={(row) => ({
          id: row.id,
          title: s.recipeVersion(row.code, row.approved_version?.version_no ?? 0),
          subtitle: `${row.name} · ${row.product_code}`,
        })}
        onPick={(row) => {
          if (row.approved_version) {
            setRecipe({
              id: row.id,
              version: row.approved_version.id,
              label: s.recipeVersion(row.code, row.approved_version.version_no),
            });
          }
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="po-recipe-picker"
      />
      <SearchPicker<UnitOption>
        visible={picking?.kind === "unit" || picking?.kind === "addUnit"}
        title={s.unit}
        search={searchUnits}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          const ref = { id: row.id, label: row.code };
          if (picking?.kind === "addUnit") updateAddition(picking.key, { unit: ref });
          else setUnit(ref);
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="po-unit-picker"
      />
      <SearchPicker<TankOption>
        visible={picking?.kind === "tank"}
        title={s.tank}
        search={searchTanks}
        toItem={(row) => ({
          id: row.id,
          title: row.code,
          subtitle: `${row.name}${row.capacity ? ` · ${formatQuantity(row.capacity)} ${row.capacity_unit_code ?? ""}` : ""}`,
        })}
        onPick={(row) => {
          setTank({ id: row.id, label: row.code });
          // Web'deki gibi: tank değişince üretim lokasyonu yeniden seçilir.
          setLocation(null);
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="po-tank-picker"
      />
      <SearchPicker<LocationOption>
        visible={picking?.kind === "location"}
        title={s.productionLocation}
        search={locationSearch}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setLocation({ id: row.id, label: row.code });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="po-location-picker"
      />
      <SearchPicker<MaterialPick>
        visible={picking?.kind === "addMaterial"}
        title={s.material}
        search={searchMaterials}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          if (picking?.kind === "addMaterial") {
            updateAddition(picking.key, {
              material: { id: row.id, label: `${row.code} - ${row.name}` },
            });
          }
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="po-material-picker"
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
  label: { color: colors.muted, fontSize: 14, fontWeight: "600" },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
});
