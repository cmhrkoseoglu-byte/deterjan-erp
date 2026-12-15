// Ana veriler (web'deki Ana veriler sekmeleri): her kayıt türü için liste (arama, aktif / pasif /
// tümü, tür süzgeci), kayıt formu (kod önerisi, GTIN önerisi ve kilidi), pasife alma; lokasyon
// etiketi, yazıcı deneme etiketi ve malzeme tehlike bilgisi. Firma bilgileri ve etiket ayarları.
import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Switch, Text, TextInput, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  fieldErrors,
  getCompanyProfile,
  getLabelSettings,
  listRecords,
  saveCompanyProfile,
  saveLabelSettings,
  saveRecord,
  searchRecords,
  setRecordActive,
  suggestCaseGtin,
  suggestCode,
  suggestGtin,
  type CodeSuggestion,
  type CompanyProfile,
  type LabelSettings,
  type MasterEndpoint,
  type MasterRecord,
} from "../../api/masterdata";
import type { CurrentUser } from "../../api/types";
import { PrintAction } from "../../components/PrintAction";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Empty, Field, Notice, Success } from "../../components/ui";
import { formatDate, formatQuantity } from "../../format";
import { listPrinters, printTest, type Printer } from "../../printing/printers";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { listStyles } from "../filling/FillOrdersScreen";
import { HazardSheet } from "../hse/HseScreens";
import { styles } from "../maintenance/shared";
import { Badge } from "../quality/badges";
import { ConfirmSheet } from "../warehouse/DocActions";
import {
  CASE_UNIT,
  decimalKey,
  ENTITIES,
  toFormValues,
  toPayload,
  validate,
  type EntityConfig,
  type FieldDef,
  type FormValues,
} from "./entities";

const d = t.md;
type Lost = (error: unknown) => void;
type Active = "true" | "false" | "";

const recordName = (row: MasterRecord) =>
  row.code ? `${String(row.code)}${row.name ? ` - ${String(row.name)}` : ""}` : String(row.id);

export function MasterListScreen({
  endpoint,
  user,
  onBack,
  onSessionLost,
}: {
  endpoint: MasterEndpoint;
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const config = ENTITIES[endpoint];
  const writer = can(user, config.section, "change");
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [active, setActive] = useState<Active>("true");
  const [filter, setFilter] = useState("");
  const [open, setOpen] = useState<MasterRecord | "new" | null>(null);
  const [confirming, setConfirming] = useState<MasterRecord | null>(null);
  const [hazard, setHazard] = useState<MasterRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const load = useMemo(
    () => () =>
      listRecords(endpoint, {
        search: search || undefined,
        is_active: active || undefined,
        ...(config.filter && filter ? { [config.filter.field]: filter } : {}),
      }),
    [endpoint, search, active, filter, config.filter],
  );
  const list = useLoad(load, onSessionLost);
  const rows = list.data?.results ?? [];

  async function toggle(row: MasterRecord) {
    setBusy(true);
    setError("");
    try {
      await setRecordActive(endpoint, row.id, !row.is_active);
      setDone(d.changed);
      list.reload();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
      setConfirming(null);
    }
  }

  return (
    <Screen
      title={config.title}
      subtitle={d.title}
      onBack={onBack}
      refreshing={list.loading}
      onRefresh={() => {
        setDone("");
        list.reload();
      }}
    >
      {done ? <Success>{done}</Success> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {writer ? (
        <Button
          title={d.newRecord(config.singular)}
          icon="add"
          onPress={() => setOpen("new")}
          testID="md-new"
        />
      ) : null}
      <View style={styles.chips}>
        {(
          [
            ["true", d.active],
            ["false", d.passive],
            ["", d.all],
          ] as const
        ).map(([value, label]) => (
          <Chip
            key={value || "all"}
            label={label}
            selected={active === value}
            onPress={() => setActive(value)}
            testID={`md-active-${value || "all"}`}
          />
        ))}
      </View>
      {config.filter ? (
        <View style={styles.chips}>
          <Chip
            label={config.filter.label}
            selected={filter === ""}
            onPress={() => setFilter("")}
            testID="md-type-all"
          />
          {config.filter.options.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={filter === option.value}
              onPress={() => setFilter(option.value)}
              testID={`md-type-${option.value}`}
            />
          ))}
        </View>
      ) : null}
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={d.search}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        autoCorrect={false}
        style={listStyles.input}
        accessibilityLabel={d.search}
        testID="md-search"
      />
      {list.error ? <Notice tone="error">{list.error}</Notice> : null}
      {list.data && rows.length === 0 ? <Empty icon="file-tray-outline" text={d.noRows} /> : null}
      {rows.map((row) => (
        <Card key={row.id} style={styles.card} testID={`md-row-${row.id}`}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setOpen(row)}
            testID={`md-${row.id}`}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <View style={styles.flex}>
              <View style={styles.badges}>
                <Text style={styles.title}>{config.title_of(row)}</Text>
                {!row.is_active ? <Badge text={d.inactive} tone="neutral" /> : null}
              </View>
              {config.subtitle_of ? (
                <Text style={styles.muted}>{config.subtitle_of(row)}</Text>
              ) : null}
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.muted} />
          </Pressable>
          <View style={styles.actions}>
            {writer ? (
              <Button
                title={row.is_active ? d.deactivate : d.activate}
                variant="secondary"
                disabled={busy}
                onPress={() => (row.is_active ? setConfirming(row) : void toggle(row))}
                testID={`md-toggle-${row.id}`}
              />
            ) : null}
            {endpoint === "materials" ? (
              <Button
                title={d.hazard}
                variant="secondary"
                onPress={() => setHazard(row)}
                testID={`md-hazard-${row.id}`}
              />
            ) : null}
            {endpoint === "printers" && row.is_active ? (
              <PrinterTestButton printer={row as unknown as Printer} />
            ) : null}
          </View>
          {endpoint === "locations" && row.is_active ? (
            <PrintAction
              title={d.locationLabel}
              label={{ path: `/masterdata/locations/${row.id}/label/` }}
              onSessionLost={onSessionLost}
              testID={`md-label-${row.id}`}
            />
          ) : null}
        </Card>
      ))}
      {open ? (
        <RecordSheet
          config={config}
          record={open === "new" ? null : open}
          user={user}
          readOnly={!writer}
          onSaved={(message) => {
            setOpen(null);
            setDone(message);
            list.reload();
          }}
          onClose={() => setOpen(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {hazard ? (
        <HazardSheet
          material={{ id: hazard.id, label: String(hazard.code ?? "") }}
          editable={can(user, "hse.hazards", "change")}
          onDone={() => {
            setHazard(null);
            setDone(t.hs.hazardSaved);
          }}
          onClose={() => setHazard(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      <ConfirmSheet
        visible={confirming !== null}
        title={d.deactivate}
        body={confirming ? d.confirmDeactivate(recordName(confirming)) : ""}
        confirm={d.deactivate}
        busy={busy}
        onConfirm={() => confirming && void toggle(confirming)}
        onClose={() => setConfirming(null)}
        testID="md-deactivate-confirm"
      />
    </Screen>
  );
}

function PrinterTestButton({ printer }: { printer: Printer }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  return (
    <View style={styles.gap}>
      <Button
        title={d.printerTest}
        variant="secondary"
        loading={busy}
        onPress={() => {
          setBusy(true);
          setError("");
          setMessage("");
          printTest(printer)
            .then(() => setMessage(t.print.testSent(printer.code)))
            .catch((err: unknown) => setError(errorMessage(err)))
            .finally(() => setBusy(false));
        }}
        testID={`md-test-${printer.id}`}
      />
      {message ? <Success>{message}</Success> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </View>
  );
}

/** Seçim alanının görünen metni: kayıtta seçilenin kodu, seçimde kod ve ad. */
function initialLabels(fields: FieldDef[], record: MasterRecord | null) {
  const labels: Record<string, string> = {};
  for (const field of fields) {
    if (field.relation && record) {
      const shown = record[field.relation.display];
      labels[field.name] = shown === null || shown === undefined ? "" : String(shown);
    }
  }
  return labels;
}

function RecordSheet({
  config,
  record,
  user,
  readOnly,
  onSaved,
  onClose,
  onSessionLost,
}: {
  config: EntityConfig;
  record: MasterRecord | null;
  user: CurrentUser;
  readOnly: boolean;
  onSaved: (message: string) => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const fields = config.fields;
  const [values, setValues] = useState<FormValues>(() =>
    toFormValues(fields, record, config.defaults),
  );
  const [labels, setLabels] = useState(() => initialLabels(fields, record));
  // Seçilen birimin kodu: koli GTIN'i yalnız KOLI dönüşümünde.
  const [unitCode, setUnitCode] = useState(String(record?.unit_code ?? ""));
  const [picking, setPicking] = useState<FieldDef | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [suggestion, setSuggestion] = useState<CodeSuggestion | null>(null);
  const hasCode = Boolean(config.codeType) && fields.some((field) => field.name === "code");
  const codeLocked = hasCode && Boolean(record) && !user.is_admin;
  const typeValue = config.codeTypeField ? String(values[config.codeTypeField] ?? "") : "";
  const autoCode = hasCode && !record && !readOnly && Boolean(suggestion?.active);

  useEffect(() => {
    if (!hasCode || record || readOnly) return;
    let live = true;
    suggestCode(config.codeType!, typeValue || undefined)
      .then((result) => {
        if (!live) return;
        setSuggestion(result);
        if (result.active) setValues((current) => ({ ...current, code: result.code ?? "" }));
      })
      .catch((err: unknown) => {
        if (live && isUnauthenticated(err)) onSessionLost(err);
      });
    return () => {
      live = false;
    };
  }, [hasCode, record, readOnly, config.codeType, typeValue, onSessionLost]);

  const set = (name: string, value: string | boolean) =>
    setValues((current) => ({ ...current, [name]: value }));
  // Seçim penceresinin araması kararlı olmalı (her çizimde yeniden aranmasın).
  const pickerSearch = useMemo(() => {
    const relation = picking?.relation;
    return (query: string) =>
      relation
        ? searchRecords(relation.endpoint, query, relation.params)
        : Promise.resolve({ count: 0, next: null, previous: null, results: [] as MasterRecord[] });
  }, [picking]);

  /** Kayıt kilitliyor mu (lotu olan mamulün GTIN'i); koli içi miktar değişince koli GTIN'i açılır. */
  function locked(field: FieldDef): boolean {
    if (!record || !field.lockedBy || !record[field.lockedBy]) return false;
    if (field.gtin === "case" && record.unit_code === CASE_UNIT) {
      const entered = decimalKey(String(values.factor_to_base ?? ""));
      return entered === decimalKey(String(record.factor_to_base ?? ""));
    }
    return true;
  }

  function disabled(field: FieldDef): boolean {
    return Boolean(
      readOnly ||
      (record && field.lockedOnEdit) ||
      (field.name === "code" && (codeLocked || autoCode)) ||
      locked(field),
    );
  }

  /** Görünmeyen alan: koli GTIN'i yalnız KOLI biriminde. */
  const hidden = (field: FieldDef) => field.gtin === "case" && unitCode !== CASE_UNIT;

  async function save() {
    const skip = new Set(
      fields.filter((field) => disabled(field) || hidden(field)).map((f) => f.name),
    );
    const found = validate(fields, values, skip);
    setErrors(found);
    if (Object.keys(found).length) return setError(d.checkFields);
    const payload = toPayload(fields, values);
    for (const field of fields) {
      if (record && (field.lockedOnEdit || locked(field))) delete payload[field.name];
    }
    if (codeLocked || autoCode) delete payload.code;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const saved = await saveRecord(config.endpoint, record?.id ?? null, payload);
      onSaved(autoCode && saved.code ? d.savedWithCode(String(saved.code)) : d.saved);
    } catch (err) {
      if (isUnauthenticated(err)) return onSessionLost(err);
      const byField = fieldErrors(err);
      const known: Record<string, string> = {};
      const other: string[] = [];
      for (const [name, message] of Object.entries(byField)) {
        const field = fields.find((item) => item.name === name);
        if (field) known[name] = message;
        else other.push(message);
      }
      setErrors(known);
      setError(other.join(" ") || (Object.keys(known).length ? d.checkFields : errorMessage(err)));
    } finally {
      setBusy(false);
    }
  }

  async function suggest(field: FieldDef) {
    setNotice("");
    try {
      const result =
        field.gtin === "material"
          ? await suggestGtin()
          : await suggestCaseGtin(Number(values.material));
      if (result.gtin && result.active !== false) set(field.name, result.gtin);
      else setNotice(result.reason);
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setNotice(errorMessage(err));
    }
  }

  function describe(field: FieldDef): string {
    if (locked(field) && field.lockedHelp && !readOnly) return field.lockedHelp;
    const notes: string[] = field.description ? [field.description] : [];
    if (field.name === "code" && hasCode) {
      if (autoCode) notes.push(d.codeAutomatic(suggestion?.format ?? ""));
      if (codeLocked && !readOnly) notes.push(d.codeLocked);
      const former = record?.former_codes ?? [];
      if (former.length) notes.push(d.formerCodes(former.join(", ")));
    }
    return notes.join(" ");
  }

  const title = record
    ? readOnly
      ? d.viewRecord(config.singular)
      : d.editRecord(config.singular)
    : d.newRecord(config.singular);
  const retired =
    (record?.retired_gtins as
      { gtin: string; factor_to_base: string; retired_at: string }[] | undefined) ?? [];

  return (
    <>
      <Sheet visible={picking === null} title={title} onClose={onClose} testID="md-sheet">
        {readOnly ? <Text style={styles.muted}>{d.readOnly}</Text> : null}
        {fields.map((field) => {
          if (hidden(field)) return null;
          const off = disabled(field);
          const note = describe(field);
          const fieldError = errors[field.name];
          const id = `mdf-${field.name}`;
          const label = `${field.label}${field.required ? " *" : ""}`;
          let input;
          if (field.type === "checkbox") {
            input = (
              <View style={styles.switchRow}>
                <Text style={[styles.body, styles.flex]}>{field.label}</Text>
                <Switch
                  value={Boolean(values[field.name])}
                  onValueChange={(value) => set(field.name, value)}
                  disabled={off}
                  trackColor={{ true: colors.accent }}
                  accessibilityLabel={field.label}
                  testID={id}
                />
              </View>
            );
          } else if (field.type === "select") {
            input = (
              <>
                <Text style={styles.label}>{label}</Text>
                <View style={styles.chips}>
                  {(field.options ?? []).map((option) => (
                    <Chip
                      key={option.value}
                      label={option.label}
                      selected={values[field.name] === option.value}
                      onPress={() => !off && set(field.name, option.value)}
                      testID={`${id}-${option.value}`}
                    />
                  ))}
                </View>
              </>
            );
          } else if (field.type === "relation") {
            input = (
              <PickerField
                label={label}
                value={labels[field.name] ?? ""}
                disabled={off}
                onPress={() => setPicking(field)}
                testID={id}
              />
            );
          } else {
            input = (
              <Field
                label={label}
                value={String(values[field.name] ?? "")}
                onChangeText={(value) => set(field.name, value)}
                editable={!off}
                multiline={field.type === "textarea"}
                autoCapitalize={field.type === "email" ? "none" : undefined}
                keyboardType={
                  field.type === "integer"
                    ? "number-pad"
                    : field.type === "decimal"
                      ? "decimal-pad"
                      : field.type === "email"
                        ? "email-address"
                        : undefined
                }
                testID={id}
              />
            );
          }
          const canSuggest =
            field.gtin &&
            !off &&
            !String(values[field.name] ?? "").trim() &&
            (field.gtin === "material"
              ? values.material_type === "FINISHED"
              : Boolean(values.material));
          return (
            <View key={field.name} style={styles.gap}>
              {input}
              {note ? <Text style={styles.muted}>{note}</Text> : null}
              {fieldError ? <Text style={[styles.muted, styles.danger]}>{fieldError}</Text> : null}
              {canSuggest ? (
                <Button
                  title={field.gtin === "material" ? d.suggestGtin : d.suggestCaseGtin}
                  variant="secondary"
                  onPress={() => void suggest(field)}
                  testID={`${id}-suggest`}
                />
              ) : null}
            </View>
          );
        })}
        {retired.length && unitCode === CASE_UNIT ? (
          <>
            <Text style={styles.label}>{d.retired}</Text>
            {retired.map((row) => (
              <Text key={row.gtin} style={styles.muted}>
                {d.retiredRow(
                  row.gtin,
                  formatQuantity(row.factor_to_base),
                  formatDate(row.retired_at.slice(0, 10)),
                )}
              </Text>
            ))}
          </>
        ) : null}
        {notice ? <Notice tone="warning">{notice}</Notice> : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        {!readOnly ? (
          <Button
            title={t.common.save}
            loading={busy}
            onPress={() => void save()}
            testID="md-save"
          />
        ) : null}
      </Sheet>
      <SearchPicker<MasterRecord>
        visible={picking !== null}
        title={picking?.label ?? ""}
        search={pickerSearch}
        toItem={(row) => ({
          id: row.id,
          title: String(row.code ?? ""),
          subtitle: String(row.name ?? ""),
        })}
        onPick={(row) => {
          const field = picking!;
          set(field.name, String(row.id));
          setLabels((current) => ({ ...current, [field.name]: String(row.code ?? "") }));
          if (field.name === "unit") setUnitCode(String(row.code ?? ""));
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="mdf-picker"
      />
    </>
  );
}

// --- firma bilgileri ve etiket ayarları ---

const digits = (value: string) => value.replace(/\s+/g, "");

export function CompanyScreen({
  user,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const profile = useLoad(getCompanyProfile, onSessionLost);
  const [done, setDone] = useState("");
  return (
    <Screen
      title={d.company}
      subtitle={d.title}
      onBack={onBack}
      refreshing={profile.loading}
      onRefresh={profile.reload}
    >
      <Text style={styles.muted}>{d.companyIntro}</Text>
      {profile.error ? <Notice tone="error">{profile.error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {profile.data ? (
        <CompanyForm
          key={JSON.stringify(profile.data)}
          data={profile.data}
          editable={can(user, "masterdata.company", "change")}
          onSaved={() => {
            setDone(d.companySaved);
            profile.reload();
          }}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

function CompanyForm({
  data,
  editable,
  onSaved,
  onSessionLost,
}: {
  data: CompanyProfile;
  editable: boolean;
  onSaved: () => void;
  onSessionLost: Lost;
}) {
  const [form, setForm] = useState<CompanyProfile>(() => ({
    legal_name: data.legal_name,
    address: data.address,
    tax_office: data.tax_office,
    tax_number: data.tax_number,
    trade_registry_no: data.trade_registry_no,
    mersis_no: data.mersis_no,
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (name: keyof CompanyProfile) => (value: string) =>
    setForm((current) => ({ ...current, [name]: value }));

  async function save() {
    const tax = digits(form.tax_number);
    const mersis = digits(form.mersis_no);
    if (!form.legal_name.trim()) return setError(d.required);
    if (tax && !/^\d{10,11}$/.test(tax)) return setError(d.taxNumberInvalid);
    if (mersis && !/^\d{16}$/.test(mersis)) return setError(d.mersisInvalid);
    setBusy(true);
    setError("");
    try {
      await saveCompanyProfile(form);
      onSaved();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {!editable ? <Text style={styles.muted}>{d.companyReadOnly}</Text> : null}
      <Field
        label={d.legalName}
        value={form.legal_name}
        onChangeText={set("legal_name")}
        editable={editable}
        testID="co-legal"
      />
      <Field
        label={d.address}
        value={form.address}
        onChangeText={set("address")}
        editable={editable}
        multiline
        testID="co-address"
      />
      <Field
        label={d.taxOffice}
        value={form.tax_office}
        onChangeText={set("tax_office")}
        editable={editable}
        testID="co-office"
      />
      <Field
        label={d.taxNumber}
        value={form.tax_number}
        onChangeText={set("tax_number")}
        editable={editable}
        keyboardType="number-pad"
        testID="co-tax"
      />
      <Field
        label={d.tradeRegistryNo}
        value={form.trade_registry_no}
        onChangeText={set("trade_registry_no")}
        editable={editable}
        testID="co-registry"
      />
      <Field
        label={d.mersisNo}
        value={form.mersis_no}
        onChangeText={set("mersis_no")}
        editable={editable}
        keyboardType="number-pad"
        testID="co-mersis"
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      {editable ? (
        <Button title={t.common.save} loading={busy} onPress={() => void save()} testID="co-save" />
      ) : null}
    </>
  );
}

export function LabelSettingsScreen({
  user,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const settings = useLoad(getLabelSettings, onSessionLost);
  const [done, setDone] = useState("");
  return (
    <Screen
      title={d.labels}
      subtitle={d.title}
      onBack={onBack}
      refreshing={settings.loading}
      onRefresh={settings.reload}
    >
      {settings.error ? <Notice tone="error">{settings.error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {settings.data ? (
        <LabelForm
          key={`${settings.data.company_name}-${settings.data.default_printer}`}
          data={settings.data}
          editable={can(user, "masterdata.reference", "change")}
          onSaved={() => {
            setDone(d.labelsSaved);
            settings.reload();
          }}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

function LabelForm({
  data,
  editable,
  onSaved,
  onSessionLost,
}: {
  data: LabelSettings;
  editable: boolean;
  onSaved: () => void;
  onSessionLost: Lost;
}) {
  const [company, setCompany] = useState(data.company_name);
  const [printer, setPrinter] = useState<{ id: number; code: string } | null>(
    data.default_printer
      ? { id: data.default_printer, code: data.default_printer_code ?? "" }
      : null,
  );
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    setBusy(true);
    setError("");
    try {
      await saveLabelSettings({
        company_name: company.trim(),
        default_printer: printer?.id ?? null,
      });
      onSaved();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {!editable ? <Text style={styles.muted}>{d.labelsReadOnly}</Text> : null}
      <Field
        label={d.labelCompany}
        value={company}
        onChangeText={setCompany}
        editable={editable}
        testID="lbl-company"
      />
      <Card style={styles.card}>
        <Text style={styles.body}>{d.gs1Prefix(data.gs1_company_prefix)}</Text>
        <Text style={styles.muted}>
          {d.ssccLine(data.sscc_extension_digit, data.next_sscc_serial)}
        </Text>
        <Text style={styles.muted}>{data.sscc_enabled ? d.ssccOn : d.ssccOff}</Text>
        <Text style={styles.muted}>{d.gs1Managed}</Text>
      </Card>
      <PickerField
        label={d.defaultPrinter}
        value={printer ? printer.code : d.noPrinter}
        disabled={!editable}
        onPress={() => setPicking(true)}
        testID="lbl-printer"
      />
      {editable && printer ? (
        <Button
          title={`${d.defaultPrinter}: ${d.noPrinter}`}
          variant="secondary"
          onPress={() => setPrinter(null)}
          testID="lbl-printer-clear"
        />
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {editable ? (
        <Button
          title={t.common.save}
          loading={busy}
          onPress={() => void save()}
          testID="lbl-save"
        />
      ) : null}
      <SearchPicker<Printer>
        visible={picking}
        title={d.defaultPrinter}
        search={listPrinters}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setPrinter({ id: row.id, code: row.code });
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
        testID="lbl-printer-picker"
      />
    </>
  );
}
