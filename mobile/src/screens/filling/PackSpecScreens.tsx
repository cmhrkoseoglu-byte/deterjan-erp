// Ambalaj reçeteleri (web'deki Dolum > Ambalaj reçeteleri): liste, yeni reçete, taslağı düzenleme
// (ambalaj satırlarıyla), onay ve yeni sürüm açma. Onaylı sürüm değiştirilemez (CLAUDE.md §4.6).
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  addPackagingSpecLine,
  getPackagingSpec,
  listPackagingSpecs,
  packagingSpecAction,
  removePackagingSpecLine,
  savePackagingSpec,
  searchMaterialsOfType,
  updatePackagingSpecLine,
  type MaterialOption,
  type PackagingSpecDetail,
  type PackagingSpecLine,
  type SpecStatus,
} from "../../api/filling";
import type { CurrentUser } from "../../api/types";
import { searchUnits, type UnitOption } from "../../api/warehouse";
import { PickerField, SearchPicker } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Empty, Field, Notice, Success } from "../../components/ui";
import { editableQuantity, formatDateTime, formatQuantity, parseQuantity } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { Badge } from "../quality/badges";
import { ChipRow } from "../quality/ChipRow";
import { ConfirmSheet } from "../warehouse/DocActions";
import { listStyles } from "./FillOrdersScreen";
import { useLoad } from "../../useLoad";

const s = t.fo;
const STATUSES: SpecStatus[] = ["APPROVED", "DRAFT", "OBSOLETE"];

function SpecBadge({ status, label }: { status: SpecStatus; label?: string }) {
  const tone = status === "APPROVED" ? "accent" : status === "DRAFT" ? "warning" : "neutral";
  return <Badge text={label ?? s.specStatus[status] ?? status} tone={tone} />;
}

export function PackSpecsScreen({
  user,
  onOpen,
  onNew,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onOpen: (id: number) => void;
  onNew: () => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [status, setStatus] = useState<SpecStatus | null>(null);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const load = useMemo(() => () => listPackagingSpecs({ search, status }), [search, status]);
  const specs = useLoad(load, onSessionLost);
  const rows = specs.data?.results ?? [];

  return (
    <Screen
      title={s.specs}
      subtitle={t.fl.title}
      onBack={onBack}
      refreshing={specs.loading}
      onRefresh={specs.reload}
    >
      {can(user, "filling.specs", "change") ? (
        <Button title={s.newSpec} icon="add" onPress={onNew} testID="ps-new" />
      ) : null}
      <ChipRow
        all={s.allStatuses}
        values={STATUSES}
        labels={s.specStatus}
        value={status}
        onChange={setStatus}
        testID="ps-status"
      />
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={s.searchSpecs}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        autoCorrect={false}
        style={listStyles.input}
        accessibilityLabel={s.searchSpecs}
        testID="ps-search"
      />
      {specs.error ? <Notice tone="error">{specs.error}</Notice> : null}
      {specs.data && rows.length === 0 ? <Empty icon="cube-outline" text={t.st.noRows} /> : null}
      {rows.map((row) => (
        <Pressable
          key={row.id}
          accessibilityRole="button"
          onPress={() => onOpen(row.id)}
          testID={`ps-${row.id}`}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <Card style={styles.rowCard}>
            <View style={styles.flex}>
              <View style={styles.badges}>
                <Text style={styles.number}>
                  {s.specTitle(row.finished_product_code, row.version_no)}
                </Text>
                <SpecBadge status={row.status} label={row.status_display} />
              </View>
              <Text style={styles.body}>{row.finished_product_name}</Text>
              <Text style={styles.muted}>
                {s.specRow(
                  row.bulk_product_code,
                  `${formatQuantity(row.fill_quantity)} ${row.fill_unit_code}`,
                  row.units_per_case,
                )}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.muted} />
          </Card>
        </Pressable>
      ))}
      {specs.data && specs.data.count > rows.length ? (
        <Text style={styles.muted}>{t.st.more(specs.data.count - rows.length)}</Text>
      ) : null}
    </Screen>
  );
}

interface Ref {
  id: number;
  label: string;
}

interface LineDraft {
  key: number;
  id?: number;
  material: Ref | null;
  perUnit: string;
  allowance: string;
}

type Picking = "finished" | "bulk" | "unit" | { line: number };

let nextKey = 1;

/** Taslağın satırlarını kaydeder: kaldırılan silinir, yeni eklenir, değişen güncellenir (web). */
async function syncLines(spec: PackagingSpecDetail, lines: PackagingSpecLine[]) {
  const kept = new Set(lines.map((line) => line.id).filter(Boolean));
  for (const old of spec.lines) {
    if (old.id && !kept.has(old.id)) await removePackagingSpecLine(old.id);
  }
  for (const line of lines) {
    if (!line.id) {
      await addPackagingSpecLine(spec.id, line);
      continue;
    }
    const old = spec.lines.find((row) => row.id === line.id);
    if (
      old &&
      (old.material !== line.material ||
        Number(old.quantity_per_unit) !== Number(line.quantity_per_unit) ||
        Number(old.scrap_allowance_pct ?? 0) !== Number(line.scrap_allowance_pct))
    ) {
      await updatePackagingSpecLine(line.id, {
        material: line.material,
        quantity_per_unit: line.quantity_per_unit,
        scrap_allowance_pct: line.scrap_allowance_pct,
      });
    }
  }
}

export function PackSpecScreen({
  id,
  user,
  onOpen,
  onBack,
  onSessionLost,
}: {
  /** Yoksa yeni reçete. */
  id?: number;
  user: CurrentUser;
  /** Kaydedilen yeni reçete ya da açılan yeni sürüm. */
  onOpen: (id: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [spec, setSpec] = useState<PackagingSpecDetail | null>(null);
  const [finished, setFinished] = useState<Ref | null>(null);
  const [bulk, setBulk] = useState<Ref | null>(null);
  const [fill, setFill] = useState("");
  const [unit, setUnit] = useState<Ref | null>(null);
  const [tolerance, setTolerance] = useState("1");
  const [perCase, setPerCase] = useState("12");
  const [perPallet, setPerPallet] = useState("");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([]);
  const [picking, setPicking] = useState<Picking | null>(null);
  const [approving, setApproving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const fail = useCallback(
    (err: unknown) => {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    },
    [onSessionLost],
  );

  const fillForm = useCallback((data: PackagingSpecDetail) => {
    setSpec(data);
    setFinished({
      id: data.finished_product,
      label: `${data.finished_product_code} - ${data.finished_product_name}`,
    });
    setBulk({
      id: data.bulk_product,
      label: `${data.bulk_product_code} - ${data.bulk_product_name}`,
    });
    setFill(editableQuantity(data.fill_quantity));
    setUnit({ id: data.fill_unit, label: data.fill_unit_code });
    setTolerance(editableQuantity(data.fill_tolerance_pct));
    setPerCase(String(data.units_per_case));
    setPerPallet(data.cases_per_pallet ? String(data.cases_per_pallet) : "");
    setNote(data.change_note ?? "");
    setLines(
      data.lines.map((line) => ({
        key: nextKey++,
        id: line.id,
        material: {
          id: line.material,
          label: `${line.material_code ?? ""} - ${line.material_name ?? ""}`,
        },
        perUnit: editableQuantity(line.quantity_per_unit),
        allowance: editableQuantity(line.scrap_allowance_pct ?? "0"),
      })),
    );
  }, []);

  const reload = useCallback(() => {
    if (!id) return;
    getPackagingSpec(id).then(fillForm).catch(fail);
  }, [id, fillForm, fail]);
  useEffect(() => {
    reload();
  }, [reload]);

  const canEdit = can(user, "filling.specs", "change");
  const canApprove = can(user, "filling.specs", "approve");
  const editable = canEdit && (spec === null || spec.is_editable);

  const finishedSearch = useCallback((text: string) => searchMaterialsOfType("FINISHED", text), []);
  const bulkSearch = useCallback((text: string) => searchMaterialsOfType("BULK", text), []);
  const packagingSearch = useCallback(
    (text: string) => searchMaterialsOfType("PACKAGING", text),
    [],
  );
  const updateLine = (key: number, patch: Partial<LineDraft>) =>
    setLines((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  async function save() {
    const fillQuantity = parseQuantity(fill);
    if (!fillQuantity) return setError(s.invalidNumber(s.fillQuantity));
    const tolerancePct = parseQuantity(tolerance || "0");
    if (tolerancePct === null) return setError(s.invalidNumber(s.fillTolerance));
    if (!/^\d+$/.test(perCase)) return setError(s.invalidNumber(s.unitsPerCase));
    if (perPallet && !/^\d+$/.test(perPallet)) return setError(s.invalidNumber(s.casesPerPallet));
    const payloadLines: PackagingSpecLine[] = [];
    for (const line of lines) {
      const perUnit = parseQuantity(line.perUnit);
      const allowance = parseQuantity(line.allowance || "0");
      if (!line.material || !perUnit || allowance === null) return setError(s.lineIncomplete);
      payloadLines.push({
        id: line.id,
        material: line.material.id,
        quantity_per_unit: perUnit,
        scrap_allowance_pct: allowance,
      });
    }
    const header = {
      bulk_product: bulk?.id ?? null,
      fill_quantity: fillQuantity,
      fill_unit: unit?.id ?? null,
      fill_tolerance_pct: tolerancePct,
      units_per_case: Number(perCase),
      cases_per_pallet: perPallet ? Number(perPallet) : null,
      change_note: note.trim(),
    };
    setBusy(true);
    setError("");
    try {
      if (!spec) {
        const saved = await savePackagingSpec(null, {
          ...header,
          finished_product: finished?.id ?? null,
          lines: payloadLines.map(({ id: _id, ...line }) => line),
        });
        onOpen(saved.id);
        return;
      }
      await savePackagingSpec(spec.id, header);
      await syncLines(spec, payloadLines);
      fillForm(await getPackagingSpec(spec.id));
      setDone(s.saved);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function action(name: "copy" | "approve") {
    if (!spec) return;
    setBusy(true);
    setError("");
    try {
      const saved = await packagingSpecAction(spec.id, name);
      if (name === "copy") {
        onOpen(saved.id);
      } else {
        fillForm(saved);
        setDone(s.specApproved);
      }
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
      setApproving(false);
    }
  }

  const loading = Boolean(id) && !spec && !error;

  return (
    <Screen
      title={spec ? s.specTitle(spec.finished_product_code, spec.version_no) : s.newSpec}
      subtitle={s.specs}
      onBack={onBack}
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {loading ? null : (
        <>
          {spec ? (
            <View style={styles.badges}>
              <SpecBadge status={spec.status} label={spec.status_display} />
              {spec.approved_at ? (
                <Text style={styles.muted}>
                  {s.approvedAt(spec.approved_by_name ?? "", formatDateTime(spec.approved_at))}
                </Text>
              ) : null}
            </View>
          ) : null}
          {spec && !spec.is_editable ? <Notice tone="warning">{s.readOnlySpec}</Notice> : null}
          {spec && canApprove && spec.is_editable ? (
            <Button
              title={s.approveSpec}
              icon="checkmark"
              onPress={() => setApproving(true)}
              testID="ps-approve"
            />
          ) : null}
          {spec && canEdit && spec.status !== "DRAFT" ? (
            <Button
              title={s.copySpec}
              variant="secondary"
              icon="copy-outline"
              onPress={() => void action("copy")}
              loading={busy}
              testID="ps-copy"
            />
          ) : null}

          <PickerField
            label={s.product}
            value={finished?.label ?? ""}
            onPress={() => setPicking("finished")}
            disabled={!editable || spec !== null}
            testID="ps-finished"
          />
          <PickerField
            label={s.bulk}
            value={bulk?.label ?? ""}
            onPress={() => setPicking("bulk")}
            disabled={!editable}
            testID="ps-bulk"
          />
          <View style={styles.row}>
            <View style={styles.grow}>
              <Field
                label={s.fillQuantity}
                value={fill}
                onChangeText={setFill}
                keyboardType="decimal-pad"
                editable={editable}
                testID="ps-fill"
              />
            </View>
            <View style={styles.unit}>
              <PickerField
                label={s.fillUnit}
                value={unit?.label ?? ""}
                onPress={() => setPicking("unit")}
                disabled={!editable}
                testID="ps-unit"
              />
            </View>
          </View>
          <Field
            label={s.fillTolerance}
            value={tolerance}
            onChangeText={setTolerance}
            keyboardType="decimal-pad"
            editable={editable}
            testID="ps-tolerance"
          />
          <View style={styles.row}>
            <View style={styles.grow}>
              <Field
                label={s.unitsPerCase}
                value={perCase}
                onChangeText={(text) => setPerCase(text.replace(/\D/g, ""))}
                keyboardType="number-pad"
                editable={editable}
                testID="ps-per-case"
              />
            </View>
            <View style={styles.grow}>
              <Field
                label={s.casesPerPallet}
                value={perPallet}
                onChangeText={(text) => setPerPallet(text.replace(/\D/g, ""))}
                keyboardType="number-pad"
                editable={editable}
                testID="ps-per-pallet"
              />
            </View>
          </View>
          <Field
            label={s.changeNote}
            value={note}
            onChangeText={setNote}
            editable={editable}
            testID="ps-note"
          />

          <Text style={styles.heading}>{s.lines}</Text>
          {lines.length === 0 ? <Text style={styles.muted}>{s.noLines}</Text> : null}
          {lines.map((line, index) =>
            editable ? (
              <Card key={line.key} style={styles.card} testID={`ps-line-${index}`}>
                <PickerField
                  label={s.material}
                  value={line.material?.label ?? ""}
                  onPress={() => setPicking({ line: line.key })}
                  testID={`ps-line-material-${index}`}
                />
                <View style={styles.row}>
                  <View style={styles.grow}>
                    <Field
                      label={s.perUnit}
                      value={line.perUnit}
                      onChangeText={(text) => updateLine(line.key, { perUnit: text })}
                      keyboardType="decimal-pad"
                      testID={`ps-line-per-unit-${index}`}
                    />
                  </View>
                  <View style={styles.grow}>
                    <Field
                      label={s.allowance}
                      value={line.allowance}
                      onChangeText={(text) => updateLine(line.key, { allowance: text })}
                      keyboardType="decimal-pad"
                      testID={`ps-line-allowance-${index}`}
                    />
                  </View>
                </View>
                <Button
                  title={s.removeLine}
                  variant="secondary"
                  icon="trash-outline"
                  onPress={() => setLines((rows) => rows.filter((row) => row.key !== line.key))}
                  testID={`ps-line-remove-${index}`}
                />
              </Card>
            ) : (
              <Card key={line.key} style={styles.card}>
                <Text style={styles.body}>{line.material?.label}</Text>
                <Text style={styles.muted}>
                  {s.requirementLine(formatQuantity(line.perUnit), formatQuantity(line.allowance))}
                </Text>
              </Card>
            ),
          )}
          {editable ? (
            <>
              <Button
                title={s.addLine}
                variant="secondary"
                icon="add"
                onPress={() =>
                  setLines((rows) => [
                    ...rows,
                    { key: nextKey++, material: null, perUnit: "1", allowance: "0" },
                  ])
                }
                testID="ps-add-line"
              />
              <Button title={s.save} onPress={() => void save()} loading={busy} testID="ps-save" />
            </>
          ) : null}
        </>
      )}

      <SearchPicker<MaterialOption>
        visible={picking === "finished"}
        title={s.product}
        search={finishedSearch}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setFinished({ id: row.id, label: `${row.code} - ${row.name}` });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="ps-finished-picker"
      />
      <SearchPicker<MaterialOption>
        visible={picking === "bulk"}
        title={s.bulk}
        search={bulkSearch}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setBulk({ id: row.id, label: `${row.code} - ${row.name}` });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="ps-bulk-picker"
      />
      <SearchPicker<UnitOption>
        visible={picking === "unit"}
        title={s.fillUnit}
        search={searchUnits}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setUnit({ id: row.id, label: row.code });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="ps-unit-picker"
      />
      <SearchPicker<MaterialOption>
        visible={typeof picking === "object" && picking !== null}
        title={s.material}
        search={packagingSearch}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          if (typeof picking === "object" && picking !== null) {
            updateLine(picking.line, {
              material: { id: row.id, label: `${row.code} - ${row.name}` },
            });
          }
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="ps-material-picker"
      />
      <ConfirmSheet
        visible={approving}
        title={s.approveSpec}
        body={s.approveSpecConfirm}
        confirm={s.approveSpec}
        busy={busy}
        onConfirm={() => void action("approve")}
        onClose={() => setApproving(false)}
        testID="ps-approve-confirm"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  card: { gap: 8 },
  rowCard: { flexDirection: "row", alignItems: "center", gap: 8 },
  row: { flexDirection: "row", gap: 10, alignItems: "flex-end" },
  grow: { flex: 1 },
  unit: { width: 130 },
  badges: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  heading: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 4 },
  number: { color: colors.accent, fontSize: 15, fontWeight: "700" },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  pressed: { opacity: 0.75 },
});
