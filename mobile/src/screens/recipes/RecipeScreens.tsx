// Reçeteler (web'deki Reçeteler, reçete ve sürüm sayfaları): liste, reçete kartı (düzenleme,
// pasife alma, sürümler, yeni sürüm), sürüm ayrıntısı (şarj bilgisi, satırlar, proses adımları,
// onay, kopya, karşılaştırma, ölçekleme). Yazma "Reçeteler: Değiştirir"; onay sunucunun
// `can_approve` bilgisine göre.
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, Switch, Text, TextInput, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import { searchRecords, suggestCode, type MasterRecord } from "../../api/masterdata";
import {
  approveVersion,
  compareLines,
  copyVersion,
  createVersion,
  getRecipe,
  getVersion,
  listRecipes,
  listVersions,
  removeLine,
  removeStep,
  saveLine,
  saveRecipe,
  saveStep,
  scaleVersion,
  setRecipeActive,
  updateVersion,
  type Recipe,
  type RecipeLine,
  type RecipeStep,
  type RecipeVersion,
  type RecipeVersionDetail,
  type ScaledRequirement,
} from "../../api/recipes";
import type { CurrentUser } from "../../api/types";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Empty, Field, Notice, Success } from "../../components/ui";
import { formatDate, formatQuantity } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { listStyles } from "../filling/FillOrdersScreen";
import { styles, type Ref } from "../maintenance/shared";
import { decimalKey, normalizeDecimal, trimDecimal } from "../masterdata/entities";
import { Badge } from "../quality/badges";
import { ConfirmSheet } from "../warehouse/DocActions";

const r = t.rcp;
type Lost = (error: unknown) => void;
const WRITE = "recipes.recipes";

const searchUnits = (query: string) => searchRecords("units", query);
const searchBulk = (query: string) => searchRecords("materials", query, { material_type: "BULK" });
const searchInputs = (query: string) =>
  searchRecords("materials", query, { material_type__in: "RAW,BULK" });
const pickItem = (row: MasterRecord) => ({
  id: row.id,
  title: String(row.code ?? ""),
  subtitle: String(row.name ?? ""),
});

/** Çalıştırıcı: meşgul, hata, oturum. */
function useRunner(onSessionLost: Lost) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run<T>(call: () => Promise<T>): Promise<T | undefined> {
    setBusy(true);
    setError("");
    try {
      return await call();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
      return undefined;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}

function StatusBadge({ version }: { version: Pick<RecipeVersion, "status"> }) {
  const tone =
    version.status === "APPROVED" ? "accent" : version.status === "DRAFT" ? "warning" : "neutral";
  return <Badge text={r.status[version.status]} tone={tone} />;
}

/** Sayı alanı: boşsa null, sayı değilse undefined, değilse API biçimi. */
function optionalDecimal(text: string): string | null | undefined {
  if (!text.trim()) return null;
  return decimalKey(text) === null ? undefined : normalizeDecimal(text);
}

function optionalInt(text: string): number | null | undefined {
  if (!text.trim()) return null;
  return /^\d+$/.test(text.trim()) ? Number(text.trim()) : undefined;
}

// --- liste ---

export function RecipesScreen({
  user,
  onOpen,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onOpen: (id: number) => void;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const load = useMemo(() => () => listRecipes(search), [search]);
  const recipes = useLoad(load, onSessionLost);
  const rows = recipes.data?.results ?? [];
  return (
    <Screen
      title={r.title}
      subtitle={t.md.title}
      onBack={onBack}
      refreshing={recipes.loading}
      onRefresh={recipes.reload}
    >
      {can(user, WRITE, "change") ? (
        <Button title={r.newRecipe} icon="add" onPress={() => setCreating(true)} testID="rcp-new" />
      ) : null}
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={r.search}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        autoCorrect={false}
        style={listStyles.input}
        accessibilityLabel={r.search}
        testID="rcp-search"
      />
      {recipes.error ? <Notice tone="error">{recipes.error}</Notice> : null}
      {recipes.data && rows.length === 0 ? <Empty icon="flask-outline" text={r.noRows} /> : null}
      {rows.map((row) => (
        <Pressable
          key={row.id}
          accessibilityRole="button"
          onPress={() => onOpen(row.id)}
          testID={`rcp-${row.id}`}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <Card style={styles.card}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <View style={styles.badges}>
                  <Text style={styles.title}>{`${row.code} - ${row.name}`}</Text>
                  {!row.is_active ? <Badge text={r.inactive} tone="neutral" /> : null}
                </View>
                <Text style={styles.muted}>
                  {r.productLine(row.product_code, row.product_name)}
                </Text>
                <Text style={styles.muted}>
                  {row.approved_version
                    ? r.approvedVersion(row.approved_version.version_no)
                    : r.noApproved}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </View>
          </Card>
        </Pressable>
      ))}
      {creating ? (
        <RecipeSheet
          recipe={null}
          onSaved={(saved) => {
            setCreating(false);
            onOpen(saved.id);
          }}
          onClose={() => setCreating(false)}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

function RecipeSheet({
  recipe,
  hasVersions = false,
  onSaved,
  onClose,
  onSessionLost,
}: {
  recipe: Recipe | null;
  hasVersions?: boolean;
  onSaved: (recipe: Recipe) => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [code, setCode] = useState(recipe?.code ?? "");
  const [name, setName] = useState(recipe?.name ?? "");
  const [product, setProduct] = useState<Ref | null>(
    recipe ? { id: recipe.product, label: recipe.product_code } : null,
  );
  const [notes, setNotes] = useState(recipe?.notes ?? "");
  const [auto, setAuto] = useState<{ format: string } | null>(null);
  const [picking, setPicking] = useState(false);
  const { busy, error, setError, run } = useRunner(onSessionLost);

  useEffect(() => {
    if (recipe) return;
    let live = true;
    suggestCode("recipes.recipe")
      .then((result) => {
        if (!live || !result.active) return;
        setAuto({ format: result.format });
        setCode(result.code ?? "");
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [recipe]);

  async function save() {
    if ((!auto && !code.trim()) || !name.trim() || !product) return setError(r.recipeIncomplete);
    const payload: Record<string, unknown> = { name: name.trim(), notes: notes.trim() };
    if (!auto) payload.code = code.trim();
    if (!recipe || !hasVersions) payload.product = product.id;
    const saved = await run(() => saveRecipe(recipe?.id ?? null, payload));
    if (saved) onSaved(saved);
  }

  return (
    <>
      <Sheet
        visible={!picking}
        title={recipe ? r.editRecipe : r.newRecipe}
        onClose={onClose}
        testID="rcp-sheet"
      >
        <Field
          label={r.code}
          value={code}
          onChangeText={setCode}
          editable={!auto}
          testID="rcp-code"
        />
        {auto ? <Text style={styles.muted}>{t.md.codeAutomatic(auto.format)}</Text> : null}
        {recipe?.former_codes?.length ? (
          <Text style={styles.muted}>{t.md.formerCodes(recipe.former_codes.join(", "))}</Text>
        ) : null}
        <Field label={r.name} value={name} onChangeText={setName} testID="rcp-name" />
        <PickerField
          label={r.product}
          value={product?.label ?? ""}
          disabled={Boolean(recipe && hasVersions)}
          onPress={() => setPicking(true)}
          testID="rcp-product"
        />
        <Text style={styles.muted}>{r.productHint}</Text>
        <Field label={r.notes} value={notes} onChangeText={setNotes} multiline testID="rcp-notes" />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button
          title={t.common.save}
          loading={busy}
          onPress={() => void save()}
          testID="rcp-save"
        />
      </Sheet>
      <SearchPicker<MasterRecord>
        visible={picking}
        title={r.product}
        search={searchBulk}
        toItem={pickItem}
        onPick={(row) => {
          setProduct({ id: row.id, label: String(row.code ?? "") });
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
        testID="rcp-product-picker"
      />
    </>
  );
}

// --- reçete kartı ---

export function RecipeScreen({
  id,
  user,
  onOpenVersion,
  onBack,
  onSessionLost,
}: {
  id: number;
  user: CurrentUser;
  onOpenVersion: (versionId: number) => void;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const loadRecipe = useCallback(() => getRecipe(id), [id]);
  const recipe = useLoad(loadRecipe, onSessionLost);
  const loadVersions = useCallback(() => listVersions(id), [id]);
  const versions = useLoad(loadVersions, onSessionLost);
  const [open, setOpen] = useState<"edit" | "version" | "deactivate" | null>(null);
  const [done, setDone] = useState("");
  const { busy, error, run } = useRunner(onSessionLost);
  const writer = can(user, WRITE, "change");
  const doc = recipe.data;
  const reload = () => {
    recipe.reload();
    versions.reload();
  };

  async function toggle(active: boolean) {
    const saved = await run(() => setRecipeActive(id, active));
    setOpen(null);
    if (saved) {
      setDone(t.md.changed);
      reload();
    }
  }

  return (
    <Screen
      title={doc ? doc.code : r.title}
      subtitle={doc?.name ?? r.title}
      onBack={onBack}
      refreshing={recipe.loading}
      onRefresh={() => {
        setDone("");
        reload();
      }}
    >
      {recipe.error ? <Notice tone="error">{recipe.error}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {doc ? (
        <>
          <Card style={styles.card} testID="rcp-header">
            <View style={styles.badges}>
              <Text style={styles.title}>{`${doc.code} - ${doc.name}`}</Text>
              {!doc.is_active ? <Badge text={r.inactive} tone="neutral" /> : null}
            </View>
            <Text style={styles.muted}>{r.productLine(doc.product_code, doc.product_name)}</Text>
            {doc.notes ? <Text style={styles.body}>{doc.notes}</Text> : null}
          </Card>
          {writer ? (
            <View style={styles.actions}>
              <Button
                title={t.md.edit}
                variant="secondary"
                onPress={() => setOpen("edit")}
                testID="rcp-edit"
              />
              <Button
                title={doc.is_active ? r.deactivate : r.activate}
                variant="secondary"
                loading={busy && open === null}
                onPress={() => (doc.is_active ? setOpen("deactivate") : void toggle(true))}
                testID="rcp-toggle"
              />
              {doc.is_active ? (
                <Button
                  title={r.newVersion}
                  icon="add"
                  onPress={() => setOpen("version")}
                  testID="rcp-new-version"
                />
              ) : null}
            </View>
          ) : null}
          <Text style={styles.heading}>{r.versions}</Text>
          {versions.data && versions.data.length === 0 ? (
            <Text style={styles.muted}>{r.noVersions}</Text>
          ) : null}
          {(versions.data ?? []).map((version) => (
            <Pressable
              key={version.id}
              accessibilityRole="button"
              onPress={() => onOpenVersion(version.id)}
              testID={`rcv-${version.id}`}
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <Card style={styles.card}>
                <View style={styles.row}>
                  <View style={styles.flex}>
                    <View style={styles.badges}>
                      <Text style={styles.number}>{r.version(version.version_no)}</Text>
                      <StatusBadge version={version} />
                      {version.copied_from_no ? (
                        <Text style={styles.muted}>{r.copiedFrom(version.copied_from_no)}</Text>
                      ) : null}
                    </View>
                    <Text style={styles.muted}>
                      {r.batchLine(formatQuantity(version.batch_size), version.batch_unit_code)}
                    </Text>
                    {version.change_note ? (
                      <Text style={styles.body}>{version.change_note}</Text>
                    ) : null}
                    {version.approved_by_name && version.approved_at ? (
                      <Text style={styles.muted}>
                        {r.approvedBy(
                          version.approved_by_name,
                          formatDate(version.approved_at.slice(0, 10)),
                        )}
                      </Text>
                    ) : null}
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={colors.muted} />
                </View>
              </Card>
            </Pressable>
          ))}
          {open === "edit" ? (
            <RecipeSheet
              recipe={doc}
              hasVersions={Boolean(versions.data?.length)}
              onSaved={() => {
                setOpen(null);
                setDone(r.saved);
                reload();
              }}
              onClose={() => setOpen(null)}
              onSessionLost={onSessionLost}
            />
          ) : null}
          {open === "version" ? (
            <VersionHeaderSheet
              title={r.newVersion}
              version={null}
              onSubmit={(payload) => createVersion(id, payload)}
              onSaved={(created) => {
                setOpen(null);
                reload();
                onOpenVersion(created.id);
              }}
              onClose={() => setOpen(null)}
              onSessionLost={onSessionLost}
            />
          ) : null}
          <ConfirmSheet
            visible={open === "deactivate"}
            title={r.deactivate}
            body={r.confirmDeactivate(doc.code)}
            confirm={r.deactivate}
            busy={busy}
            onConfirm={() => void toggle(false)}
            onClose={() => setOpen(null)}
            testID="rcp-deactivate-confirm"
          />
        </>
      ) : null}
    </Screen>
  );
}

function VersionHeaderSheet({
  title,
  version,
  onSubmit,
  onSaved,
  onClose,
  onSessionLost,
}: {
  title: string;
  version: RecipeVersion | null;
  onSubmit: (payload: {
    batch_size: string;
    batch_unit: number;
    change_note: string;
  }) => Promise<RecipeVersionDetail>;
  onSaved: (version: RecipeVersionDetail) => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [batch, setBatch] = useState(
    version ? trimDecimal(version.batch_size).replace(".", ",") : "",
  );
  const [unit, setUnit] = useState<Ref | null>(
    version ? { id: version.batch_unit, label: version.batch_unit_code } : null,
  );
  const [note, setNote] = useState(version?.change_note ?? "");
  const [picking, setPicking] = useState(false);
  const { busy, error, setError, run } = useRunner(onSessionLost);
  async function save() {
    if (!batch.trim() || !unit) return setError(r.versionIncomplete);
    if (decimalKey(batch) === null) return setError(r.invalidNumber(r.batch));
    const saved = await run(() =>
      onSubmit({
        batch_size: normalizeDecimal(batch),
        batch_unit: unit.id,
        change_note: note.trim(),
      }),
    );
    if (saved) onSaved(saved);
  }
  return (
    <>
      <Sheet visible={!picking} title={title} onClose={onClose} testID="rcv-sheet">
        <Field
          label={r.batch}
          value={batch}
          onChangeText={setBatch}
          keyboardType="decimal-pad"
          testID="rcv-batch"
        />
        <PickerField
          label={r.batchUnit}
          value={unit?.label ?? ""}
          onPress={() => setPicking(true)}
          testID="rcv-unit"
        />
        <Field
          label={r.changeNote}
          value={note}
          onChangeText={setNote}
          multiline
          testID="rcv-note"
        />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button
          title={t.common.save}
          loading={busy}
          onPress={() => void save()}
          testID="rcv-save"
        />
      </Sheet>
      <SearchPicker<MasterRecord>
        visible={picking}
        title={r.batchUnit}
        search={searchUnits}
        toItem={pickItem}
        onPick={(row) => {
          setUnit({ id: row.id, label: String(row.code ?? "") });
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
        testID="rcv-unit-picker"
      />
    </>
  );
}

// --- sürüm ---

type Open =
  | { kind: "header" }
  | { kind: "approve" }
  | { kind: "copy" }
  | { kind: "line"; line: RecipeLine | null }
  | { kind: "step"; step: RecipeStep | null }
  | { kind: "removeLine"; line: RecipeLine }
  | { kind: "removeStep"; step: RecipeStep };

export function VersionScreen({
  id,
  recipeId,
  user,
  onOpenVersion,
  onBack,
  onSessionLost,
}: {
  id: number;
  recipeId: number;
  user: CurrentUser;
  onOpenVersion: (versionId: number) => void;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const load = useCallback(() => getVersion(id), [id]);
  const version = useLoad(load, onSessionLost);
  const loadVersions = useCallback(() => listVersions(recipeId), [recipeId]);
  const versions = useLoad(loadVersions, onSessionLost);
  const [open, setOpen] = useState<Open | null>(null);
  const [note, setNote] = useState("");
  const [done, setDone] = useState("");
  const [compareId, setCompareId] = useState<number | null>(null);
  const { busy, error, run } = useRunner(onSessionLost);
  const doc = version.data;
  const editable = Boolean(doc && can(user, WRITE, "change") && doc.can_edit);

  const finish = (message: string) => {
    setOpen(null);
    setDone(message);
    version.reload();
    versions.reload();
  };

  async function approve() {
    const saved = await run(() => approveVersion(id, note.trim()));
    if (saved) finish(r.approved);
    else setOpen(null);
  }

  async function copy() {
    const created = await run(() => copyVersion(id, note.trim()));
    setOpen(null);
    if (created) onOpenVersion(created.id);
  }

  async function remove(target: Open) {
    const ok = await run(async () => {
      if (target.kind === "removeLine") await removeLine(target.line.id);
      if (target.kind === "removeStep") await removeStep(target.step.id);
      return true;
    });
    if (ok) finish(r.removed);
    else setOpen(null);
  }

  return (
    <Screen
      title={doc ? `${doc.recipe_code} · ${r.version(doc.version_no)}` : r.title}
      subtitle={doc?.recipe_name ?? r.title}
      onBack={onBack}
      refreshing={version.loading}
      onRefresh={() => {
        setDone("");
        version.reload();
        versions.reload();
      }}
    >
      {version.error ? <Notice tone="error">{version.error}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {doc ? (
        <>
          <Card style={styles.card} testID="rcv-header">
            <View style={styles.badges}>
              <Text style={styles.number}>{r.version(doc.version_no)}</Text>
              <StatusBadge version={doc} />
            </View>
            <Text style={styles.body}>
              {r.batchLine(formatQuantity(doc.batch_size), doc.batch_unit_code)}
            </Text>
            {doc.change_note ? <Text style={styles.body}>{doc.change_note}</Text> : null}
            {doc.created_by_name ? (
              <Text style={styles.muted}>
                {r.createdBy(doc.created_by_name, formatDate(doc.created_at.slice(0, 10)))}
              </Text>
            ) : null}
            {doc.approved_by_name && doc.approved_at ? (
              <Text style={styles.muted}>
                {r.approvedBy(doc.approved_by_name, formatDate(doc.approved_at.slice(0, 10)))}
              </Text>
            ) : null}
          </Card>
          <View style={styles.actions}>
            {doc.can_approve ? (
              <Button
                title={r.approve}
                icon="checkmark"
                onPress={() => {
                  setNote("");
                  setOpen({ kind: "approve" });
                }}
                testID="rcv-approve"
              />
            ) : null}
            {can(user, WRITE, "change") ? (
              <Button
                title={r.copy}
                variant="secondary"
                onPress={() => {
                  setNote("");
                  setOpen({ kind: "copy" });
                }}
                testID="rcv-copy"
              />
            ) : null}
            {editable ? (
              <Button
                title={r.editHeader}
                variant="secondary"
                onPress={() => setOpen({ kind: "header" })}
                testID="rcv-edit"
              />
            ) : null}
          </View>
          {!doc.can_edit ? <Text style={styles.muted}>{r.locked}</Text> : null}

          <Text style={styles.heading}>{r.lines}</Text>
          {editable ? (
            <Button
              title={r.addLine}
              icon="add"
              variant="secondary"
              onPress={() => setOpen({ kind: "line", line: null })}
              testID="rcl-add"
            />
          ) : null}
          {doc.lines.length === 0 ? <Text style={styles.muted}>{r.noLines}</Text> : null}
          {doc.lines.map((line) => (
            <Card key={line.id} style={styles.card} testID={`rcl-${line.id}`}>
              <View style={styles.badges}>
                <Text style={styles.number}>{line.sequence}</Text>
                <Text style={styles.title}>{`${line.material_code} - ${line.material_name}`}</Text>
                {line.is_water ? <Badge text={r.water} tone="neutral" /> : null}
              </View>
              <Text style={styles.muted}>
                {r.lineLine(
                  formatQuantity(line.quantity),
                  line.unit_code,
                  (decimalKey(line.tolerance_pct ?? "") ?? "0") !== "0"
                    ? formatQuantity(line.tolerance_pct)
                    : "",
                )}
              </Text>
              {line.instruction ? <Text style={styles.body}>{line.instruction}</Text> : null}
              {editable ? (
                <View style={styles.actions}>
                  <Button
                    title={t.md.edit}
                    variant="secondary"
                    onPress={() => setOpen({ kind: "line", line })}
                    testID={`rcl-edit-${line.id}`}
                  />
                  <Button
                    title={r.remove}
                    variant="secondary"
                    onPress={() => setOpen({ kind: "removeLine", line })}
                    testID={`rcl-remove-${line.id}`}
                  />
                </View>
              ) : null}
            </Card>
          ))}

          <Text style={styles.heading}>{r.steps}</Text>
          {editable ? (
            <Button
              title={r.addStep}
              icon="add"
              variant="secondary"
              onPress={() => setOpen({ kind: "step", step: null })}
              testID="rcs-add"
            />
          ) : null}
          {doc.steps.length === 0 ? <Text style={styles.muted}>{r.noSteps}</Text> : null}
          {doc.steps.map((step) => {
            const parts = [
              step.duration_min !== null ? `${step.duration_min} dk` : "",
              step.temperature_c !== null ? `${formatQuantity(step.temperature_c)} °C` : "",
              step.mixer_rpm !== null ? `${step.mixer_rpm} rpm` : "",
            ].filter(Boolean);
            return (
              <Card key={step.id} style={styles.card} testID={`rcs-${step.id}`}>
                <View style={styles.badges}>
                  <Text style={styles.number}>{step.sequence}</Text>
                  <Text style={[styles.body, styles.flex]}>{step.description}</Text>
                </View>
                {parts.length ? <Text style={styles.muted}>{r.stepLine(parts)}</Text> : null}
                {editable ? (
                  <View style={styles.actions}>
                    <Button
                      title={t.md.edit}
                      variant="secondary"
                      onPress={() => setOpen({ kind: "step", step })}
                      testID={`rcs-edit-${step.id}`}
                    />
                    <Button
                      title={r.remove}
                      variant="secondary"
                      onPress={() => setOpen({ kind: "removeStep", step })}
                      testID={`rcs-remove-${step.id}`}
                    />
                  </View>
                ) : null}
              </Card>
            );
          })}

          <Text style={styles.heading}>{r.compare}</Text>
          <View style={styles.chips}>
            <Chip
              label={r.compareNone}
              selected={compareId === null}
              onPress={() => setCompareId(null)}
              testID="rcv-compare-none"
            />
            {(versions.data ?? [])
              .filter((other) => other.id !== doc.id)
              .map((other) => (
                <Chip
                  key={other.id}
                  label={r.version(other.version_no)}
                  selected={compareId === other.id}
                  onPress={() => setCompareId(other.id)}
                  testID={`rcv-compare-${other.id}`}
                />
              ))}
          </View>
          {compareId !== null ? (
            <CompareList
              key={compareId}
              base={doc}
              otherId={compareId}
              onSessionLost={onSessionLost}
            />
          ) : null}

          <ScalePanel key={doc.id} version={doc} onSessionLost={onSessionLost} />

          {open?.kind === "header" ? (
            <VersionHeaderSheet
              title={r.editHeader}
              version={doc}
              onSubmit={(payload) => updateVersion(doc.id, payload)}
              onSaved={() => finish(r.headerSaved)}
              onClose={() => setOpen(null)}
              onSessionLost={onSessionLost}
            />
          ) : null}
          {open?.kind === "line" ? (
            <LineSheet
              versionId={doc.id}
              line={open.line}
              onSaved={() => finish(r.lineSaved)}
              onClose={() => setOpen(null)}
              onSessionLost={onSessionLost}
            />
          ) : null}
          {open?.kind === "step" ? (
            <StepSheet
              versionId={doc.id}
              step={open.step}
              onSaved={() => finish(r.stepSaved)}
              onClose={() => setOpen(null)}
              onSessionLost={onSessionLost}
            />
          ) : null}
          <Sheet
            visible={open?.kind === "approve" || open?.kind === "copy"}
            title={open?.kind === "approve" ? r.approve : r.copy}
            onClose={() => setOpen(null)}
            testID="rcv-note-sheet"
          >
            {open?.kind === "approve" ? (
              <Text style={styles.body}>{r.approveConfirm(doc.version_no)}</Text>
            ) : null}
            <Field
              label={open?.kind === "approve" ? r.approveNote : r.copyNote}
              value={note}
              onChangeText={setNote}
              multiline
              testID="rcv-note"
            />
            <Button
              title={open?.kind === "approve" ? r.approve : r.copy}
              loading={busy}
              onPress={() => void (open?.kind === "approve" ? approve() : copy())}
              testID="rcv-note-confirm"
            />
          </Sheet>
          <ConfirmSheet
            visible={open?.kind === "removeLine" || open?.kind === "removeStep"}
            title={r.remove}
            body={
              open?.kind === "removeLine"
                ? r.removeLineConfirm(open.line.material_code)
                : open?.kind === "removeStep"
                  ? r.removeStepConfirm(open.step.sequence)
                  : ""
            }
            confirm={r.remove}
            busy={busy}
            onConfirm={() => open && void remove(open)}
            onClose={() => setOpen(null)}
            testID="rcv-remove-confirm"
          />
        </>
      ) : null}
    </Screen>
  );
}

function LineSheet({
  versionId,
  line,
  onSaved,
  onClose,
  onSessionLost,
}: {
  versionId: number;
  line: RecipeLine | null;
  onSaved: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [material, setMaterial] = useState<Ref | null>(
    line ? { id: line.material, label: line.material_code } : null,
  );
  const [unit, setUnit] = useState<Ref | null>(
    line ? { id: line.unit, label: line.unit_code } : null,
  );
  const [quantity, setQuantity] = useState(
    line ? trimDecimal(line.quantity).replace(".", ",") : "",
  );
  const [tolerance, setTolerance] = useState(
    line ? trimDecimal(line.tolerance_pct ?? "").replace(".", ",") : "",
  );
  const [sequence, setSequence] = useState(line ? String(line.sequence) : "");
  const [water, setWater] = useState(line?.is_water ?? false);
  const [instruction, setInstruction] = useState(line?.instruction ?? "");
  const [picking, setPicking] = useState<"material" | "unit" | null>(null);
  const { busy, error, setError, run } = useRunner(onSessionLost);
  async function save() {
    if (!material || !unit || !quantity.trim()) return setError(r.lineIncomplete);
    if (decimalKey(quantity) === null) return setError(r.invalidNumber(r.quantity));
    const tol = optionalDecimal(tolerance);
    if (tol === undefined) return setError(r.invalidNumber(r.tolerance));
    const seq = optionalInt(sequence);
    if (seq === undefined) return setError(r.invalidNumber(r.sequence));
    const saved = await run(() =>
      saveLine(versionId, line?.id ?? null, {
        material: material.id,
        unit: unit.id,
        quantity: normalizeDecimal(quantity),
        tolerance_pct: tol,
        sequence: seq,
        is_water: water,
        instruction: instruction.trim(),
      }),
    );
    if (saved) onSaved();
  }
  return (
    <>
      <Sheet visible={picking === null} title={r.line} onClose={onClose} testID="rcl-sheet">
        <PickerField
          label={r.material}
          value={material?.label ?? ""}
          onPress={() => setPicking("material")}
          testID="rcl-material"
        />
        <Field
          label={r.quantity}
          value={quantity}
          onChangeText={setQuantity}
          keyboardType="decimal-pad"
          testID="rcl-quantity"
        />
        <PickerField
          label={r.unit}
          value={unit?.label ?? ""}
          onPress={() => setPicking("unit")}
          testID="rcl-unit"
        />
        <Field
          label={r.tolerance}
          value={tolerance}
          onChangeText={setTolerance}
          keyboardType="decimal-pad"
          testID="rcl-tolerance"
        />
        <Field
          label={r.sequence}
          value={sequence}
          onChangeText={setSequence}
          keyboardType="number-pad"
          testID="rcl-sequence"
        />
        <View style={styles.switchRow}>
          <Text style={[styles.body, styles.flex]}>{r.water}</Text>
          <Switch
            value={water}
            onValueChange={setWater}
            trackColor={{ true: colors.accent }}
            testID="rcl-water"
          />
        </View>
        <Text style={styles.muted}>{r.waterHint}</Text>
        <Field
          label={r.instruction}
          value={instruction}
          onChangeText={setInstruction}
          multiline
          testID="rcl-instruction"
        />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button
          title={t.common.save}
          loading={busy}
          onPress={() => void save()}
          testID="rcl-save"
        />
      </Sheet>
      <SearchPicker<MasterRecord>
        visible={picking !== null}
        title={picking === "material" ? r.material : r.unit}
        search={picking === "material" ? searchInputs : searchUnits}
        toItem={pickItem}
        onPick={(row) => {
          const value = { id: row.id, label: String(row.code ?? "") };
          if (picking === "material") setMaterial(value);
          else setUnit(value);
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="rcl-picker"
      />
    </>
  );
}

function StepSheet({
  versionId,
  step,
  onSaved,
  onClose,
  onSessionLost,
}: {
  versionId: number;
  step: RecipeStep | null;
  onSaved: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [description, setDescription] = useState(step?.description ?? "");
  const [duration, setDuration] = useState(
    step?.duration_min != null ? String(step.duration_min) : "",
  );
  const [temperature, setTemperature] = useState(
    step?.temperature_c != null ? trimDecimal(step.temperature_c).replace(".", ",") : "",
  );
  const [rpm, setRpm] = useState(step?.mixer_rpm != null ? String(step.mixer_rpm) : "");
  const [sequence, setSequence] = useState(step ? String(step.sequence) : "");
  const { busy, error, setError, run } = useRunner(onSessionLost);
  async function save() {
    if (!description.trim()) return setError(r.stepIncomplete);
    const minutes = optionalInt(duration);
    if (minutes === undefined) return setError(r.invalidNumber(r.duration));
    const temp = optionalDecimal(temperature);
    if (temp === undefined) return setError(r.invalidNumber(r.temperature));
    const mixer = optionalInt(rpm);
    if (mixer === undefined) return setError(r.invalidNumber(r.rpm));
    const seq = optionalInt(sequence);
    if (seq === undefined) return setError(r.invalidNumber(r.sequence));
    const saved = await run(() =>
      saveStep(versionId, step?.id ?? null, {
        description: description.trim(),
        duration_min: minutes,
        temperature_c: temp,
        mixer_rpm: mixer,
        sequence: seq,
      }),
    );
    if (saved) onSaved();
  }
  return (
    <Sheet visible title={r.step} onClose={onClose} testID="rcs-sheet">
      <Field
        label={r.description}
        value={description}
        onChangeText={setDescription}
        multiline
        testID="rcs-description"
      />
      <Field
        label={r.duration}
        value={duration}
        onChangeText={setDuration}
        keyboardType="number-pad"
        testID="rcs-duration"
      />
      <Field
        label={r.temperature}
        value={temperature}
        onChangeText={setTemperature}
        keyboardType="numbers-and-punctuation"
        testID="rcs-temperature"
      />
      <Field
        label={r.rpm}
        value={rpm}
        onChangeText={setRpm}
        keyboardType="number-pad"
        testID="rcs-rpm"
      />
      <Field
        label={r.sequence}
        value={sequence}
        onChangeText={setSequence}
        keyboardType="number-pad"
        testID="rcs-sequence"
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button title={t.common.save} loading={busy} onPress={() => void save()} testID="rcs-save" />
    </Sheet>
  );
}

function CompareList({
  base,
  otherId,
  onSessionLost,
}: {
  base: RecipeVersionDetail;
  otherId: number;
  onSessionLost: Lost;
}) {
  const load = useCallback(() => getVersion(otherId), [otherId]);
  const other = useLoad(load, onSessionLost);
  if (other.error) return <Notice tone="error">{other.error}</Notice>;
  if (!other.data) return null;
  // Eski sürüm solda, yeni sürüm sağda.
  const [left, right] =
    other.data.version_no < base.version_no ? [other.data, base] : [base, other.data];
  const qty = (line: RecipeLine | null) =>
    line ? `${formatQuantity(line.quantity)} ${line.unit_code}` : "";
  return (
    <>
      <Text
        style={styles.muted}
      >{`${r.version(left.version_no)} → ${r.version(right.version_no)}`}</Text>
      {compareLines(left.lines, right.lines).map((row) => (
        <Card key={row.key} style={styles.card} testID={`rcc-${row.key}`}>
          <View style={styles.badges}>
            <Text style={styles.title}>{row.material_code}</Text>
            <Badge
              text={r.change[row.change]}
              tone={
                row.change === "removed" ? "danger" : row.change === "same" ? "neutral" : "warning"
              }
            />
          </View>
          <Text style={styles.muted}>{r.compareLine(qty(row.left), qty(row.right))}</Text>
        </Card>
      ))}
    </>
  );
}

function ScalePanel({
  version,
  onSessionLost,
}: {
  version: RecipeVersionDetail;
  onSessionLost: Lost;
}) {
  const [qty, setQty] = useState(trimDecimal(version.batch_size).replace(".", ","));
  const [unit, setUnit] = useState<Ref>({ id: version.batch_unit, label: version.batch_unit_code });
  const [picking, setPicking] = useState(false);
  const [rows, setRows] = useState<ScaledRequirement[] | null>(null);
  const { busy, error, setError, run } = useRunner(onSessionLost);
  async function scale() {
    if (decimalKey(qty) === null) return setError(r.scaleInvalid);
    const result = await run(() => scaleVersion(version.id, normalizeDecimal(qty), unit.id));
    if (result) setRows(result);
  }
  return (
    <>
      <Text style={styles.heading}>{r.scaleTitle}</Text>
      <Field
        label={r.scaleQty}
        value={qty}
        onChangeText={setQty}
        keyboardType="decimal-pad"
        testID="rcx-qty"
      />
      <PickerField
        label={r.unit}
        value={unit.label}
        onPress={() => setPicking(true)}
        testID="rcx-unit"
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={r.scale}
        variant="secondary"
        loading={busy}
        onPress={() => void scale()}
        testID="rcx-scale"
      />
      {rows ? (
        <>
          <Text style={styles.muted}>{r.scaleHint}</Text>
          {rows.map((row) => (
            <Card key={row.line} style={styles.card} testID={`rcx-${row.line}`}>
              <Text style={styles.title}>{`${row.material_code} - ${row.material_name}`}</Text>
              <Text style={styles.muted}>
                {`${formatQuantity(row.quantity)} ${row.unit_code} · ±%${formatQuantity(row.tolerance_pct)}`}
              </Text>
            </Card>
          ))}
        </>
      ) : null}
      <SearchPicker<MasterRecord>
        visible={picking}
        title={r.unit}
        search={searchUnits}
        toItem={pickItem}
        onPick={(row) => {
          setUnit({ id: row.id, label: String(row.code ?? "") });
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
        testID="rcx-unit-picker"
      />
    </>
  );
}
