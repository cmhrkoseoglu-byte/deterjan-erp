// İSG: GBF arşivi ve eksik raporu, tehlike bilgileri, H/P ifadeleri, depolama limitleri ve
// doluluk, atık teslimleri ve lisanslı firmalar, özet, ayarlar (web'deki İSG sekmeleri).
import { useEffect, useMemo, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  cancelWasteRecord,
  createStatement,
  createWasteRecord,
  getHseSettings,
  getHseSummary,
  getMaterialHazard,
  getSdsGaps,
  getStorageUtilisation,
  HAZARD_CLASSES,
  listContractors,
  listMaterialHazards,
  listSds,
  listStatements,
  listStorageLimits,
  listWasteRecords,
  saveContractor,
  saveHseSettings,
  saveMaterialHazard,
  saveSds,
  saveStorageLimit,
  searchLocations,
  searchMaterials,
  searchSuppliers,
  setContractorActive,
  setStatementActive,
  setStorageLimitActive,
  STATEMENT_KINDS,
  updateStatement,
  type HazardClass,
  type HazardStatement,
  type HseSettings,
  type MaterialHazard,
  type Option,
  type SafetyDataSheet,
  type SignalWord,
  type StatementKind,
  type StorageLimit,
  type WasteContractor,
  type WasteRecord,
} from "../../api/hse";
import type { CurrentUser } from "../../api/types";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Empty, Field, Notice, Success } from "../../components/ui";
import {
  editableQuantity,
  formatDate,
  formatFixed,
  formatQuantity,
  parseDate,
  parseQuantity,
  todayIso,
} from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { listStyles } from "../filling/FillOrdersScreen";
import { styles, type Ref } from "../maintenance/shared";
import { Badge } from "../quality/badges";

const h = t.hs;
type Lost = (error: unknown) => void;
type Props = { user: CurrentUser; onBack: () => void; onSessionLost: Lost };

function useDebounced(text: string): string {
  const [value, setValue] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setValue(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  return value;
}

function SearchBox({
  value,
  onChange,
  placeholder,
  testID,
}: {
  value: string;
  onChange: (text: string) => void;
  placeholder: string;
  testID: string;
}) {
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={colors.muted}
      selectionColor={colors.accent}
      autoCorrect={false}
      style={listStyles.input}
      accessibilityLabel={placeholder}
      testID={testID}
    />
  );
}

/** Kayıt işlemleri için ortak çalıştırıcı. */
function useRunner(onSessionLost: Lost) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(call: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError("");
    try {
      await call();
      return true;
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}

/** Tarih alanı: boşsa null, biçim bozuksa undefined. */
function optionalDate(text: string): string | null | undefined {
  if (!text.trim()) return null;
  return parseDate(text) ?? undefined;
}

// --- GBF ---

export function SdsScreen({ user, onBack, onSessionLost }: Props) {
  const [text, setText] = useState("");
  const search = useDebounced(text);
  const [onlyCurrent, setOnlyCurrent] = useState(true);
  const [editing, setEditing] = useState<SafetyDataSheet | "new" | null>(null);
  const [done, setDone] = useState("");
  const load = useMemo(() => () => listSds({ search, onlyCurrent }), [search, onlyCurrent]);
  const sheets = useLoad(load, onSessionLost);
  const gaps = useLoad(getSdsGaps, onSessionLost);
  const writer = can(user, "hse.sds", "change");
  const rows = sheets.data?.results ?? [];
  return (
    <Screen
      title={h.sds}
      subtitle={h.title}
      onBack={onBack}
      refreshing={sheets.loading}
      onRefresh={() => {
        sheets.reload();
        gaps.reload();
      }}
    >
      {done ? <Success>{done}</Success> : null}
      {writer ? (
        <Button title={h.newSds} icon="add" onPress={() => setEditing("new")} testID="sds-new" />
      ) : null}
      <Text style={styles.heading}>{h.gapReport}</Text>
      <Text style={styles.muted}>{h.gapIntro}</Text>
      {gaps.data && gaps.data.length === 0 ? <Text style={styles.muted}>{h.noGaps}</Text> : null}
      {(gaps.data ?? []).map((gap) => (
        <Card key={gap.material_id} style={styles.card} testID={`sds-gap-${gap.material_id}`}>
          <View style={styles.badges}>
            <Text style={styles.title}>{`${gap.material_code} - ${gap.material_name}`}</Text>
            <Badge
              text={gap.status_display}
              tone={gap.status === "MISSING" || gap.status === "EXPIRED" ? "danger" : "warning"}
            />
          </View>
          <Text style={styles.muted}>
            {gap.material_type_display}
            {gap.revision_no
              ? ` · ${h.sdsLine(gap.revision_no, formatDate(gap.revision_date))}`
              : ""}
          </Text>
        </Card>
      ))}
      <Text style={styles.heading}>{h.archive}</Text>
      <View style={styles.chips}>
        <Chip
          label={h.onlyCurrent}
          selected={onlyCurrent}
          onPress={() => setOnlyCurrent((value) => !value)}
          testID="sds-current"
        />
      </View>
      <SearchBox value={text} onChange={setText} placeholder={h.searchSds} testID="sds-search" />
      {sheets.error ? <Notice tone="error">{sheets.error}</Notice> : null}
      {sheets.data && rows.length === 0 ? <Empty icon="document-outline" text={h.noRows} /> : null}
      {rows.map((sheet) => (
        <Card key={sheet.id} style={styles.card} testID={`sds-${sheet.id}`}>
          <View style={styles.badges}>
            <Text style={styles.title}>{`${sheet.material_code} - ${sheet.material_name}`}</Text>
            {sheet.is_current ? (
              <Badge text={h.current} tone="accent" />
            ) : (
              <Badge text={h.archive} tone="neutral" />
            )}
          </View>
          <Text style={styles.muted}>
            {h.sdsLine(sheet.revision_no, formatDate(sheet.revision_date))}
            {sheet.language ? ` · ${sheet.language}` : ""}
            {` · ${h.files(sheet.file_count)}`}
          </Text>
          {sheet.supplier_name ? <Text style={styles.muted}>{sheet.supplier_name}</Text> : null}
          {sheet.valid_until ? (
            <Text style={styles.muted}>{h.validLine(formatDate(sheet.valid_until))}</Text>
          ) : null}
          {writer ? (
            <Button
              title={h.edit}
              variant="secondary"
              onPress={() => setEditing(sheet)}
              testID={`sds-edit-${sheet.id}`}
            />
          ) : null}
        </Card>
      ))}
      {editing ? (
        <SdsSheet
          sheet={editing === "new" ? null : editing}
          onDone={() => {
            setEditing(null);
            setDone(h.sdsSaved);
            sheets.reload();
            gaps.reload();
          }}
          onClose={() => setEditing(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

function SdsSheet({
  sheet,
  onDone,
  onClose,
  onSessionLost,
}: {
  sheet: SafetyDataSheet | null;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [material, setMaterial] = useState<Ref | null>(
    sheet ? { id: sheet.material, label: `${sheet.material_code} - ${sheet.material_name}` } : null,
  );
  const [supplier, setSupplier] = useState<Ref | null>(
    sheet?.supplier ? { id: sheet.supplier, label: sheet.supplier_name ?? "" } : null,
  );
  const [revision, setRevision] = useState(sheet?.revision_no ?? "");
  const [revisionDate, setRevisionDate] = useState(formatDate(sheet?.revision_date ?? todayIso()));
  const [validUntil, setValidUntil] = useState(
    sheet?.valid_until ? formatDate(sheet.valid_until) : "",
  );
  const [language, setLanguage] = useState(sheet?.language ?? "tr");
  const [note, setNote] = useState(sheet?.note ?? "");
  const [picking, setPicking] = useState<"material" | "supplier" | null>(null);
  const { busy, error, setError, run } = useRunner(onSessionLost);

  async function save() {
    const revDate = parseDate(revisionDate);
    if (!material || !revision.trim() || !revDate) return setError(h.sdsIncomplete);
    const valid = optionalDate(validUntil);
    if (valid === undefined) return setError(t.so.invalidDate(h.validUntil));
    const ok = await run(() =>
      saveSds(sheet?.id ?? null, {
        material: material.id,
        supplier: supplier?.id ?? null,
        revision_no: revision.trim(),
        revision_date: revDate,
        valid_until: valid,
        language: language.trim(),
        note: note.trim(),
      }),
    );
    if (ok) onDone();
  }

  return (
    <>
      <Sheet
        visible={picking === null}
        title={sheet ? h.editSds : h.newSds}
        onClose={onClose}
        testID="sds-sheet"
      >
        {!sheet ? <Text style={styles.muted}>{h.newRevisionHint}</Text> : null}
        <PickerField
          label={h.material}
          value={material?.label ?? ""}
          disabled={Boolean(sheet)}
          onPress={() => setPicking("material")}
          testID="sds-material"
        />
        <PickerField
          label={h.supplier}
          value={supplier?.label ?? ""}
          onPress={() => setPicking("supplier")}
          testID="sds-supplier"
        />
        <Field
          label={h.revisionNo}
          value={revision}
          onChangeText={setRevision}
          testID="sds-revision"
        />
        <Field
          label={h.revisionDate}
          value={revisionDate}
          onChangeText={setRevisionDate}
          keyboardType="numbers-and-punctuation"
          testID="sds-revision-date"
        />
        <Field
          label={h.validUntil}
          value={validUntil}
          onChangeText={setValidUntil}
          keyboardType="numbers-and-punctuation"
          testID="sds-valid"
        />
        <Field
          label={h.language}
          value={language}
          onChangeText={setLanguage}
          autoCapitalize="none"
          testID="sds-language"
        />
        <Field label={h.note} value={note} onChangeText={setNote} testID="sds-note" />
        <Text style={styles.muted}>{h.fileHint}</Text>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button
          title={t.common.save}
          loading={busy}
          onPress={() => void save()}
          testID="sds-save"
        />
      </Sheet>
      <SearchPicker<Option>
        visible={picking !== null}
        title={picking === "material" ? h.material : h.supplier}
        search={picking === "material" ? searchMaterials : searchSuppliers}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          const value = { id: row.id, label: `${row.code} - ${row.name}` };
          if (picking === "material") setMaterial(value);
          else setSupplier(value);
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="sds-picker"
      />
    </>
  );
}

// --- tehlike bilgileri ---

export function HazardsScreen({ user, onBack, onSessionLost }: Props) {
  const [text, setText] = useState("");
  const search = useDebounced(text);
  const [pictogram, setPictogram] = useState<HazardClass | null>(null);
  const [open, setOpen] = useState<Ref | null>(null);
  const [picking, setPicking] = useState(false);
  const [done, setDone] = useState("");
  const load = useMemo(() => () => listMaterialHazards({ search, pictogram }), [search, pictogram]);
  const hazards = useLoad(load, onSessionLost);
  const writer = can(user, "hse.hazards", "change");
  const rows = hazards.data?.results ?? [];
  return (
    <Screen
      title={h.hazards}
      subtitle={h.title}
      onBack={onBack}
      refreshing={hazards.loading}
      onRefresh={hazards.reload}
    >
      <Text style={styles.muted}>{h.hazardIntro}</Text>
      {done ? <Success>{done}</Success> : null}
      {writer ? (
        <Button
          title={h.hazardForMaterial}
          icon="add"
          onPress={() => setPicking(true)}
          testID="hz-new"
        />
      ) : null}
      <View style={styles.chips}>
        <Chip
          label={h.allPictograms}
          selected={pictogram === null}
          onPress={() => setPictogram(null)}
          testID="hz-pic-all"
        />
        {HAZARD_CLASSES.map((value) => (
          <Chip
            key={value}
            label={`${value} ${h.hazardClass[value]}`}
            selected={pictogram === value}
            onPress={() => setPictogram(value)}
            testID={`hz-pic-${value}`}
          />
        ))}
      </View>
      <SearchBox value={text} onChange={setText} placeholder={h.searchHazards} testID="hz-search" />
      {hazards.error ? <Notice tone="error">{hazards.error}</Notice> : null}
      {hazards.data && rows.length === 0 ? <Empty icon="flame-outline" text={h.noRows} /> : null}
      {rows.map((row) => (
        <Card key={row.material} style={styles.card} testID={`hz-${row.material}`}>
          <View style={styles.badges}>
            <Text style={styles.title}>{`${row.material_code} - ${row.material_name}`}</Text>
            {row.signal_word_display ? (
              <Badge
                text={row.signal_word_display}
                tone={row.signal_word === "DANGER" ? "danger" : "warning"}
              />
            ) : null}
          </View>
          {row.pictogram_labels.length ? (
            <Text style={styles.muted}>{row.pictogram_labels.join(", ")}</Text>
          ) : null}
          {row.statement_rows.length ? (
            <Text style={styles.muted}>
              {row.statement_rows.map((item) => item.code).join(", ")}
            </Text>
          ) : null}
          <Button
            title={writer ? h.edit : h.hazards}
            variant="secondary"
            onPress={() => setOpen({ id: row.material, label: row.material_code })}
            testID={`hz-open-${row.material}`}
          />
        </Card>
      ))}
      <SearchPicker<Option>
        visible={picking}
        title={h.material}
        search={searchMaterials}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setPicking(false);
          setOpen({ id: row.id, label: row.code });
        }}
        onClose={() => setPicking(false)}
        testID="hz-material-picker"
      />
      {open ? (
        <HazardSheet
          material={open}
          editable={writer}
          onDone={() => {
            setOpen(null);
            setDone(h.hazardSaved);
            hazards.reload();
          }}
          onClose={() => setOpen(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

export function HazardSheet({
  material,
  editable,
  onDone,
  onClose,
  onSessionLost,
}: {
  material: Ref;
  editable: boolean;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const loadHazard = useMemo(() => () => getMaterialHazard(material.id), [material.id]);
  const hazard = useLoad(loadHazard, onSessionLost);
  const loadStatements = useMemo(
    () => () => listStatements({ search: "", kind: null, showInactive: false, pageSize: 500 }),
    [],
  );
  const statements = useLoad(loadStatements, onSessionLost);
  return (
    <Sheet visible title={h.hazardTitle(material.label)} onClose={onClose} testID="hz-sheet">
      {hazard.error ? <Notice tone="error">{hazard.error}</Notice> : null}
      {hazard.data && statements.data ? (
        <HazardForm
          data={hazard.data}
          statements={statements.data.results}
          editable={editable}
          onDone={onDone}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Sheet>
  );
}

function HazardForm({
  data,
  statements,
  editable,
  onDone,
  onSessionLost,
}: {
  data: MaterialHazard;
  statements: HazardStatement[];
  editable: boolean;
  onDone: () => void;
  onSessionLost: Lost;
}) {
  const [pictograms, setPictograms] = useState<HazardClass[]>(data.pictograms);
  const [signal, setSignal] = useState<SignalWord | "">(data.signal_word);
  const [selected, setSelected] = useState<number[]>(data.statements);
  const [query, setQuery] = useState("");
  const [note, setNote] = useState(data.note);
  const { busy, error, run } = useRunner(onSessionLost);
  const term = query.trim().toLocaleLowerCase("tr");
  const visible = statements.filter(
    (row) =>
      selected.includes(row.id) ||
      (term !== "" &&
        (row.code.toLocaleLowerCase("tr").includes(term) ||
          row.text.toLocaleLowerCase("tr").includes(term))),
  );
  const toggle = <T,>(list: T[], value: T) =>
    list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

  if (!editable) {
    return (
      <>
        <Text style={styles.muted}>{h.readOnly}</Text>
        {data.pictogram_labels.length === 0 && !data.signal_word ? (
          <Text style={styles.muted}>{h.noHazard}</Text>
        ) : null}
        {data.pictogram_labels.length ? (
          <Text style={styles.body}>{data.pictogram_labels.join(", ")}</Text>
        ) : null}
        {data.signal_word_display ? (
          <Text style={styles.body}>{data.signal_word_display}</Text>
        ) : null}
        {data.statement_rows.map((row) => (
          <Text key={row.id} style={styles.muted}>{`${row.code} ${row.text}`}</Text>
        ))}
        {data.note ? <Text style={styles.muted}>{data.note}</Text> : null}
      </>
    );
  }

  return (
    <>
      <Text style={styles.label}>{h.pictograms}</Text>
      <View style={styles.chips}>
        {HAZARD_CLASSES.map((value) => (
          <Chip
            key={value}
            label={`${value} ${h.hazardClass[value]}`}
            selected={pictograms.includes(value)}
            onPress={() => setPictograms((list) => toggle(list, value))}
            testID={`hzf-pic-${value}`}
          />
        ))}
      </View>
      <Text style={styles.label}>{h.signalWordLabel}</Text>
      <View style={styles.chips}>
        <Chip
          label={h.noSignalWord}
          selected={signal === ""}
          onPress={() => setSignal("")}
          testID="hzf-signal-none"
        />
        {(["DANGER", "WARNING"] as SignalWord[]).map((value) => (
          <Chip
            key={value}
            label={h.signalWord[value]}
            selected={signal === value}
            onPress={() => setSignal(value)}
            testID={`hzf-signal-${value}`}
          />
        ))}
      </View>
      <Text style={styles.label}>{h.statementsLabel}</Text>
      <Field
        label={h.statementSearch}
        value={query}
        onChangeText={setQuery}
        testID="hzf-statement-search"
      />
      <View style={styles.chips}>
        {visible.map((row) => (
          <Chip
            key={row.id}
            label={`${row.code} ${row.text}`}
            selected={selected.includes(row.id)}
            onPress={() => setSelected((list) => toggle(list, row.id))}
            testID={`hzf-st-${row.id}`}
          />
        ))}
      </View>
      <Field label={h.note} value={note} onChangeText={setNote} testID="hzf-note" />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={t.common.save}
        loading={busy}
        onPress={() =>
          void run(() =>
            saveMaterialHazard(data.material, {
              pictograms,
              signal_word: signal,
              statements: selected,
              note: note.trim(),
            }),
          ).then((ok) => ok && onDone())
        }
        testID="hzf-save"
      />
    </>
  );
}

// --- H/P ifadeleri ---

export function StatementsScreen({ user, onBack, onSessionLost }: Props) {
  const [text, setText] = useState("");
  const search = useDebounced(text);
  const [kind, setKind] = useState<StatementKind | null>(null);
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<HazardStatement | "new" | null>(null);
  const [done, setDone] = useState("");
  const load = useMemo(
    () => () => listStatements({ search, kind, showInactive }),
    [search, kind, showInactive],
  );
  const statements = useLoad(load, onSessionLost);
  const { error, run } = useRunner(onSessionLost);
  const writer = can(user, "hse.hazards", "change");
  const rows = statements.data?.results ?? [];
  return (
    <Screen
      title={h.statements}
      subtitle={h.title}
      onBack={onBack}
      refreshing={statements.loading}
      onRefresh={statements.reload}
    >
      {done ? <Success>{done}</Success> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {writer ? (
        <Button
          title={h.newStatement}
          icon="add"
          onPress={() => setEditing("new")}
          testID="hst-new"
        />
      ) : null}
      <View style={styles.chips}>
        <Chip
          label={h.allKinds}
          selected={kind === null}
          onPress={() => setKind(null)}
          testID="hst-kind-all"
        />
        {STATEMENT_KINDS.map((value) => (
          <Chip
            key={value}
            label={value}
            selected={kind === value}
            onPress={() => setKind(value)}
            testID={`hst-kind-${value}`}
          />
        ))}
        <Chip
          label={h.showInactive}
          selected={showInactive}
          onPress={() => setShowInactive((value) => !value)}
          testID="hst-inactive"
        />
      </View>
      <SearchBox
        value={text}
        onChange={setText}
        placeholder={h.searchStatements}
        testID="hst-search"
      />
      {statements.error ? <Notice tone="error">{statements.error}</Notice> : null}
      {statements.data && rows.length === 0 ? <Empty icon="list-outline" text={h.noRows} /> : null}
      {rows.map((row) => (
        <Card key={row.id} style={styles.card} testID={`hst-${row.id}`}>
          <View style={styles.badges}>
            <Text style={styles.number}>{row.code}</Text>
            <Badge text={row.kind_display} tone="neutral" />
            {!row.is_active ? <Badge text={h.inactive} tone="neutral" /> : null}
          </View>
          <Text style={styles.body}>{row.text}</Text>
          {writer ? (
            <View style={styles.actions}>
              <Button
                title={h.edit}
                variant="secondary"
                onPress={() => setEditing(row)}
                testID={`hst-edit-${row.id}`}
              />
              <Button
                title={row.is_active ? h.deactivate : h.activate}
                variant="secondary"
                onPress={() =>
                  void run(() => setStatementActive(row.id, !row.is_active)).then((ok) => {
                    if (ok) {
                      setDone(h.changed);
                      statements.reload();
                    }
                  })
                }
                testID={`hst-toggle-${row.id}`}
              />
            </View>
          ) : null}
        </Card>
      ))}
      {editing ? (
        <StatementSheet
          statement={editing === "new" ? null : editing}
          onDone={() => {
            setEditing(null);
            setDone(h.statementSaved);
            statements.reload();
          }}
          onClose={() => setEditing(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

function StatementSheet({
  statement,
  onDone,
  onClose,
  onSessionLost,
}: {
  statement: HazardStatement | null;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [code, setCode] = useState(statement?.code ?? "");
  const [kind, setKind] = useState<StatementKind>(statement?.kind ?? "H");
  const [text, setText] = useState(statement?.text ?? "");
  const { busy, error, setError, run } = useRunner(onSessionLost);
  async function save() {
    if (!code.trim() || !text.trim()) return setError(h.statementIncomplete);
    const ok = await run(() =>
      statement
        ? updateStatement(statement.id, text.trim())
        : createStatement({ code: code.trim(), kind, text: text.trim() }),
    );
    if (ok) onDone();
  }
  return (
    <Sheet
      visible
      title={statement ? h.editStatement : h.newStatement}
      onClose={onClose}
      testID="hst-sheet"
    >
      {statement ? (
        <Text style={styles.title}>{`${statement.code} · ${statement.kind_display}`}</Text>
      ) : (
        <>
          <View style={styles.chips}>
            {STATEMENT_KINDS.map((value) => (
              <Chip
                key={value}
                label={h.statementKind[value]}
                selected={kind === value}
                onPress={() => setKind(value)}
                testID={`hsts-kind-${value}`}
              />
            ))}
          </View>
          <Field
            label={h.code}
            value={code}
            onChangeText={setCode}
            autoCapitalize="none"
            testID="hsts-code"
          />
          <Text style={styles.muted}>{h.statementCodeHint}</Text>
        </>
      )}
      <Field label={h.text} value={text} onChangeText={setText} multiline testID="hsts-text" />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button title={t.common.save} loading={busy} onPress={() => void save()} testID="hsts-save" />
    </Sheet>
  );
}

// --- depolama ---

export function StorageScreen({ user, onBack, onSessionLost }: Props) {
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<StorageLimit | "new" | null>(null);
  const [done, setDone] = useState("");
  const util = useLoad(getStorageUtilisation, onSessionLost);
  const loadLimits = useMemo(() => () => listStorageLimits(showInactive), [showInactive]);
  const limits = useLoad(loadLimits, onSessionLost);
  const { error, run } = useRunner(onSessionLost);
  const writer = can(user, "hse.storage", "change");
  const reload = () => {
    util.reload();
    limits.reload();
  };
  return (
    <Screen
      title={h.storage}
      subtitle={h.title}
      onBack={onBack}
      refreshing={util.loading}
      onRefresh={reload}
    >
      {done ? <Success>{done}</Success> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Text style={styles.heading}>{h.utilisation}</Text>
      <Text style={styles.muted}>{h.utilisationIntro}</Text>
      {util.error ? <Notice tone="error">{util.error}</Notice> : null}
      {util.data && util.data.length === 0 ? <Text style={styles.muted}>{h.noLimits}</Text> : null}
      {(util.data ?? []).map((row) => (
        <Card key={row.limit_id} style={styles.card} testID={`stu-${row.limit_id}`}>
          <View style={styles.badges}>
            <Text style={styles.title}>{`${row.location_code} · ${row.hazard_class_display}`}</Text>
            {row.exceeded ? <Badge text={h.exceeded} tone="danger" /> : null}
          </View>
          <Text style={[styles.muted, row.exceeded && styles.danger]}>
            {h.utilLine(
              formatQuantity(row.quantity_kg) || "0",
              formatQuantity(row.limit_kg),
              formatFixed(row.pct, 0),
            )}
          </Text>
        </Card>
      ))}
      <Text style={styles.heading}>{h.limits}</Text>
      {writer ? (
        <Button title={h.newLimit} icon="add" onPress={() => setEditing("new")} testID="stl-new" />
      ) : null}
      <View style={styles.chips}>
        <Chip
          label={h.showInactive}
          selected={showInactive}
          onPress={() => setShowInactive((value) => !value)}
          testID="stl-inactive"
        />
      </View>
      {(limits.data?.results ?? []).map((row) => (
        <Card key={row.id} style={styles.card} testID={`stl-${row.id}`}>
          <View style={styles.badges}>
            <Text style={styles.title}>{`${row.location_code} · ${row.hazard_class_display}`}</Text>
            {!row.is_active ? <Badge text={h.inactive} tone="neutral" /> : null}
          </View>
          <Text style={styles.muted}>{h.limitLine(formatQuantity(row.max_kg))}</Text>
          {row.note ? <Text style={styles.muted}>{row.note}</Text> : null}
          {writer ? (
            <View style={styles.actions}>
              <Button
                title={h.edit}
                variant="secondary"
                onPress={() => setEditing(row)}
                testID={`stl-edit-${row.id}`}
              />
              <Button
                title={row.is_active ? h.deactivate : h.activate}
                variant="secondary"
                onPress={() =>
                  void run(() => setStorageLimitActive(row.id, !row.is_active)).then((ok) => {
                    if (ok) {
                      setDone(h.changed);
                      reload();
                    }
                  })
                }
                testID={`stl-toggle-${row.id}`}
              />
            </View>
          ) : null}
        </Card>
      ))}
      {editing ? (
        <LimitSheet
          limit={editing === "new" ? null : editing}
          onDone={() => {
            setEditing(null);
            setDone(h.limitSaved);
            reload();
          }}
          onClose={() => setEditing(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

function LimitSheet({
  limit,
  onDone,
  onClose,
  onSessionLost,
}: {
  limit: StorageLimit | null;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [location, setLocation] = useState<Ref | null>(
    limit ? { id: limit.location, label: limit.location_code } : null,
  );
  const [hazardClass, setHazardClass] = useState<HazardClass | null>(limit?.hazard_class ?? null);
  const [maxKg, setMaxKg] = useState(limit ? editableQuantity(limit.max_kg) : "");
  const [note, setNote] = useState(limit?.note ?? "");
  const [picking, setPicking] = useState(false);
  const { busy, error, setError, run } = useRunner(onSessionLost);
  async function save() {
    const kg = parseQuantity(maxKg);
    if (!location || !hazardClass || !kg) return setError(h.limitIncomplete);
    const ok = await run(() =>
      saveStorageLimit(limit?.id ?? null, {
        location: location.id,
        hazard_class: hazardClass,
        max_kg: kg,
        note: note.trim(),
      }),
    );
    if (ok) onDone();
  }
  return (
    <>
      <Sheet
        visible={!picking}
        title={limit ? h.editLimit : h.newLimit}
        onClose={onClose}
        testID="stl-sheet"
      >
        <PickerField
          label={h.locationLabel}
          value={location?.label ?? ""}
          onPress={() => setPicking(true)}
          testID="stl-location"
        />
        <Text style={styles.label}>{h.hazardClassLabel}</Text>
        <View style={styles.chips}>
          {HAZARD_CLASSES.map((value) => (
            <Chip
              key={value}
              label={`${value} ${h.hazardClass[value]}`}
              selected={hazardClass === value}
              onPress={() => setHazardClass(value)}
              testID={`stl-class-${value}`}
            />
          ))}
        </View>
        <Field
          label={h.maxKg}
          value={maxKg}
          onChangeText={setMaxKg}
          keyboardType="decimal-pad"
          testID="stl-max"
        />
        <Field label={h.note} value={note} onChangeText={setNote} testID="stl-note" />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button
          title={t.common.save}
          loading={busy}
          onPress={() => void save()}
          testID="stl-save"
        />
      </Sheet>
      <SearchPicker<Option>
        visible={picking}
        title={h.locationLabel}
        search={searchLocations}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setLocation({ id: row.id, label: row.code });
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
        testID="stl-location-picker"
      />
    </>
  );
}

// --- atık ---

export function WasteScreen({ user, onBack, onSessionLost }: Props) {
  const [onlyHazardous, setOnlyHazardous] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [creating, setCreating] = useState(false);
  const [cancelling, setCancelling] = useState<WasteRecord | null>(null);
  const [editing, setEditing] = useState<WasteContractor | "new" | null>(null);
  const [reason, setReason] = useState("");
  const [done, setDone] = useState("");
  const loadRecords = useMemo(() => () => listWasteRecords({ onlyHazardous }), [onlyHazardous]);
  const records = useLoad(loadRecords, onSessionLost);
  const loadContractors = useMemo(() => () => listContractors(showInactive), [showInactive]);
  const contractors = useLoad(loadContractors, onSessionLost);
  const { busy, error, run } = useRunner(onSessionLost);
  const writer = can(user, "hse.waste", "change");
  const reload = () => {
    records.reload();
    contractors.reload();
  };
  const rows = records.data?.results ?? [];
  return (
    <Screen
      title={h.waste}
      subtitle={h.title}
      onBack={onBack}
      refreshing={records.loading}
      onRefresh={reload}
    >
      {done ? <Success>{done}</Success> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Text style={styles.heading}>{h.wasteRecords}</Text>
      {writer ? (
        <Button title={h.newWaste} icon="add" onPress={() => setCreating(true)} testID="wst-new" />
      ) : null}
      <View style={styles.chips}>
        <Chip
          label={h.onlyHazardous}
          selected={onlyHazardous}
          onPress={() => setOnlyHazardous((value) => !value)}
          testID="wst-hazardous"
        />
      </View>
      {records.error ? <Notice tone="error">{records.error}</Notice> : null}
      {records.data && rows.length === 0 ? <Empty icon="trash-outline" text={h.noRows} /> : null}
      {rows.map((row) => (
        <Card key={row.id} style={styles.card} testID={`wst-${row.id}`}>
          <View style={styles.badges}>
            <Text style={styles.number}>{row.number}</Text>
            {row.is_hazardous ? <Badge text={h.hazardousWaste} tone="danger" /> : null}
            {row.status === "CANCELLED" ? <Badge text={row.status_display} tone="neutral" /> : null}
          </View>
          <Text style={styles.title}>{`${row.waste_code} · ${row.description}`}</Text>
          <Text style={styles.muted}>
            {h.wasteLine(
              formatQuantity(row.quantity_kg),
              formatDate(row.delivered_on),
              row.contractor_name,
            )}
          </Text>
          {row.document_no ? <Text style={styles.muted}>{row.document_no}</Text> : null}
          {row.cancel_reason ? (
            <Text style={[styles.muted, styles.danger]}>{h.cancelInfo(row.cancel_reason)}</Text>
          ) : null}
          {writer && row.status === "RECORDED" ? (
            <Button
              title={h.cancelWaste}
              variant="secondary"
              onPress={() => {
                setReason("");
                setCancelling(row);
              }}
              testID={`wst-cancel-${row.id}`}
            />
          ) : null}
        </Card>
      ))}

      <Text style={styles.heading}>{h.contractors}</Text>
      {writer ? (
        <Button
          title={h.newContractor}
          variant="secondary"
          icon="add"
          onPress={() => setEditing("new")}
          testID="wct-new"
        />
      ) : null}
      <View style={styles.chips}>
        <Chip
          label={h.showInactive}
          selected={showInactive}
          onPress={() => setShowInactive((value) => !value)}
          testID="wct-inactive"
        />
      </View>
      {contractors.data && contractors.data.results.length === 0 ? (
        <Text style={styles.muted}>{h.noContractors}</Text>
      ) : null}
      {(contractors.data?.results ?? []).map((row) => (
        <Card key={row.id} style={styles.card} testID={`wct-${row.id}`}>
          <View style={styles.badges}>
            <Text style={styles.title}>{row.name}</Text>
            {row.license_expired ? <Badge text={h.licenseExpired} tone="danger" /> : null}
            {!row.is_active ? <Badge text={h.inactive} tone="neutral" /> : null}
          </View>
          <Text style={styles.muted}>
            {h.licenseLine(row.license_no, formatDate(row.license_valid_until))}
          </Text>
          {row.phone ? <Text style={styles.muted}>{row.phone}</Text> : null}
          {writer ? (
            <View style={styles.actions}>
              <Button
                title={h.edit}
                variant="secondary"
                onPress={() => setEditing(row)}
                testID={`wct-edit-${row.id}`}
              />
              <Button
                title={row.is_active ? h.deactivate : h.activate}
                variant="secondary"
                onPress={() =>
                  void run(() => setContractorActive(row.id, !row.is_active)).then((ok) => {
                    if (ok) {
                      setDone(h.changed);
                      contractors.reload();
                    }
                  })
                }
                testID={`wct-toggle-${row.id}`}
              />
            </View>
          ) : null}
        </Card>
      ))}

      {creating ? (
        <WasteSheet
          onDone={(record) => {
            setCreating(false);
            setDone(h.wasteSaved(record.number));
            records.reload();
          }}
          onClose={() => setCreating(false)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {editing ? (
        <ContractorSheet
          contractor={editing === "new" ? null : editing}
          onDone={() => {
            setEditing(null);
            setDone(h.contractorSaved);
            contractors.reload();
          }}
          onClose={() => setEditing(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      <Sheet
        visible={cancelling !== null}
        title={h.cancelWaste}
        onClose={() => setCancelling(null)}
        testID="wst-cancel-sheet"
      >
        <Field
          label={h.reasonRequired}
          value={reason}
          onChangeText={setReason}
          multiline
          testID="wst-reason"
        />
        <Button
          title={h.cancelWaste}
          disabled={!reason.trim()}
          loading={busy}
          onPress={() =>
            void run(() => cancelWasteRecord(cancelling!.id, reason.trim())).then((ok) => {
              setCancelling(null);
              if (ok) {
                setDone(h.wasteCancelled);
                records.reload();
              }
            })
          }
          testID="wst-cancel-confirm"
        />
      </Sheet>
    </Screen>
  );
}

function WasteSheet({
  onDone,
  onClose,
  onSessionLost,
}: {
  onDone: (record: WasteRecord) => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const contractors = useLoad(
    useMemo(() => () => listContractors(false), []),
    onSessionLost,
  );
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [hazardous, setHazardous] = useState(false);
  const [kg, setKg] = useState("");
  const [contractor, setContractor] = useState<number | null>(null);
  const [date, setDate] = useState(formatDate(todayIso()));
  const [documentNo, setDocumentNo] = useState("");
  const [note, setNote] = useState("");
  const { busy, error, setError, run } = useRunner(onSessionLost);
  async function save() {
    const quantity = parseQuantity(kg);
    const delivered = parseDate(date);
    if (!code.trim() || !description.trim() || !quantity || !contractor || !delivered) {
      return setError(h.wasteIncomplete);
    }
    let saved: WasteRecord | null = null;
    const ok = await run(async () => {
      saved = await createWasteRecord({
        waste_code: code.trim(),
        description: description.trim(),
        is_hazardous: hazardous,
        quantity_kg: quantity,
        contractor,
        delivered_on: delivered,
        document_no: documentNo.trim(),
        note: note.trim(),
      });
    });
    if (ok && saved) onDone(saved);
  }
  return (
    <Sheet visible title={h.newWaste} onClose={onClose} testID="wst-sheet">
      <Field label={h.wasteCode} value={code} onChangeText={setCode} testID="wst-code" />
      <Field
        label={h.wasteDescription}
        value={description}
        onChangeText={setDescription}
        testID="wst-description"
      />
      <View style={styles.chips}>
        <Chip
          label={h.hazardousWaste}
          selected={hazardous}
          onPress={() => setHazardous((v) => !v)}
          testID="wst-is-hazardous"
        />
      </View>
      <Field
        label={h.quantityKg}
        value={kg}
        onChangeText={setKg}
        keyboardType="decimal-pad"
        testID="wst-kg"
      />
      <Text style={styles.label}>{h.contractor}</Text>
      <View style={styles.chips}>
        {(contractors.data?.results ?? []).map((row) => (
          <Chip
            key={row.id}
            label={row.name}
            selected={contractor === row.id}
            onPress={() => setContractor(row.id)}
            testID={`wst-contractor-${row.id}`}
          />
        ))}
      </View>
      <Field
        label={h.deliveredOn}
        value={date}
        onChangeText={setDate}
        keyboardType="numbers-and-punctuation"
        testID="wst-date"
      />
      <Field
        label={h.documentNo}
        value={documentNo}
        onChangeText={setDocumentNo}
        testID="wst-document"
      />
      <Field label={h.note} value={note} onChangeText={setNote} testID="wst-note" />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button title={t.common.save} loading={busy} onPress={() => void save()} testID="wst-save" />
    </Sheet>
  );
}

function ContractorSheet({
  contractor,
  onDone,
  onClose,
  onSessionLost,
}: {
  contractor: WasteContractor | null;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [name, setName] = useState(contractor?.name ?? "");
  const [license, setLicense] = useState(contractor?.license_no ?? "");
  const [validUntil, setValidUntil] = useState(
    contractor ? formatDate(contractor.license_valid_until) : "",
  );
  const [phone, setPhone] = useState(contractor?.phone ?? "");
  const [note, setNote] = useState(contractor?.note ?? "");
  const { busy, error, setError, run } = useRunner(onSessionLost);
  async function save() {
    const valid = parseDate(validUntil);
    if (!name.trim() || !license.trim() || !valid) return setError(h.contractorIncomplete);
    const ok = await run(() =>
      saveContractor(contractor?.id ?? null, {
        name: name.trim(),
        license_no: license.trim(),
        license_valid_until: valid,
        phone: phone.trim(),
        note: note.trim(),
      }),
    );
    if (ok) onDone();
  }
  return (
    <Sheet
      visible
      title={contractor ? h.editContractor : h.newContractor}
      onClose={onClose}
      testID="wct-sheet"
    >
      <Field label={h.name} value={name} onChangeText={setName} testID="wct-name" />
      <Field label={h.licenseNo} value={license} onChangeText={setLicense} testID="wct-license" />
      <Field
        label={h.licenseValidUntil}
        value={validUntil}
        onChangeText={setValidUntil}
        keyboardType="numbers-and-punctuation"
        testID="wct-valid"
      />
      <Field
        label={h.phone}
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        testID="wct-phone"
      />
      <Field label={h.note} value={note} onChangeText={setNote} testID="wct-note" />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button title={t.common.save} loading={busy} onPress={() => void save()} testID="wct-save" />
    </Sheet>
  );
}

// --- özet ve ayarlar ---

export function HseSummaryScreen({ onBack, onSessionLost }: Omit<Props, "user">) {
  const [initial] = useState(() => {
    const now = new Date();
    const from = new Date(now.getFullYear(), now.getMonth(), 1);
    const iso = (date: Date) =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return { from: iso(from), to: iso(now) };
  });
  const [from, setFrom] = useState(formatDate(initial.from));
  const [to, setTo] = useState(formatDate(initial.to));
  const [range, setRange] = useState({ dateFrom: initial.from, dateTo: initial.to });
  const [error, setError] = useState("");
  const load = useMemo(() => () => getHseSummary(range), [range]);
  const summary = useLoad(load, onSessionLost);
  const data = summary.data;
  return (
    <Screen
      title={h.summary}
      subtitle={h.title}
      onBack={onBack}
      refreshing={summary.loading}
      onRefresh={summary.reload}
    >
      <Text style={styles.muted}>{h.summaryIntro}</Text>
      <Field
        label={h.dateFrom}
        value={from}
        onChangeText={setFrom}
        keyboardType="numbers-and-punctuation"
        testID="hsum-from"
      />
      <Field
        label={h.dateTo}
        value={to}
        onChangeText={setTo}
        keyboardType="numbers-and-punctuation"
        testID="hsum-to"
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={h.apply}
        variant="secondary"
        onPress={() => {
          const dateFrom = parseDate(from);
          const dateTo = parseDate(to);
          if (!dateFrom) return setError(t.so.invalidDate(h.dateFrom));
          if (!dateTo) return setError(t.so.invalidDate(h.dateTo));
          setError("");
          setRange({ dateFrom, dateTo });
        }}
        testID="hsum-apply"
      />
      {summary.error ? <Notice tone="error">{summary.error}</Notice> : null}
      {data ? (
        <>
          <Card style={styles.card} testID="hsum-totals">
            <Text style={styles.title}>
              {h.totals(
                data.incidents.total,
                data.incidents.injury_count,
                data.incidents.open_count,
              )}
            </Text>
          </Card>
          <Text style={styles.heading}>{h.byType}</Text>
          {data.incidents.by_type.map((row) => (
            <Text key={row.code} style={styles.body}>{`${row.label}: ${row.count}`}</Text>
          ))}
          <Text style={styles.heading}>{h.bySeverity}</Text>
          {data.incidents.by_severity.map((row) => (
            <Text key={row.code} style={styles.body}>{`${row.label}: ${row.count}`}</Text>
          ))}
          <Text style={styles.heading}>{h.wasteSummary}</Text>
          {data.waste.length === 0 ? <Text style={styles.muted}>{h.noWaste}</Text> : null}
          {data.waste.map((row) => (
            <Card key={`${row.waste_code}-${row.description}`} style={styles.card}>
              <View style={styles.badges}>
                <Text style={styles.body}>{`${row.waste_code} · ${row.description}`}</Text>
                {row.is_hazardous ? <Badge text={h.hazardousWaste} tone="danger" /> : null}
              </View>
              <Text style={styles.muted}>
                {h.wasteSummaryLine(row.count, formatQuantity(row.quantity_kg))}
              </Text>
            </Card>
          ))}
        </>
      ) : null}
    </Screen>
  );
}

export function HseSettingsScreen({ user, onBack, onSessionLost }: Props) {
  const settings = useLoad(getHseSettings, onSessionLost);
  const [done, setDone] = useState("");
  return (
    <Screen
      title={h.settings}
      subtitle={h.title}
      onBack={onBack}
      refreshing={settings.loading}
      onRefresh={settings.reload}
    >
      {settings.error ? <Notice tone="error">{settings.error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {settings.data ? (
        <HseSettingsForm
          key={settings.data.sds_max_age_months}
          data={settings.data}
          editable={can(user, "hse.settings", "change")}
          onSaved={() => {
            setDone(h.settingsSaved);
            settings.reload();
          }}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

function HseSettingsForm({
  data,
  editable,
  onSaved,
  onSessionLost,
}: {
  data: HseSettings;
  editable: boolean;
  onSaved: () => void;
  onSessionLost: Lost;
}) {
  const [months, setMonths] = useState(String(data.sds_max_age_months));
  const { busy, error, setError, run } = useRunner(onSessionLost);
  async function save() {
    if (!/^\d+$/.test(months.trim()) || Number(months) <= 0) return setError(h.settingsInvalid);
    const ok = await run(() => saveHseSettings({ sds_max_age_months: Number(months) }));
    if (ok) onSaved();
  }
  return (
    <>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Field
        label={h.sdsMaxAge}
        value={months}
        onChangeText={setMonths}
        keyboardType="number-pad"
        editable={editable}
        testID="hset-months"
      />
      <Text style={styles.muted}>{h.sdsMaxAgeHint}</Text>
      {editable ? (
        <Button
          title={t.common.save}
          loading={busy}
          onPress={() => void save()}
          testID="hset-save"
        />
      ) : null}
    </>
  );
}
