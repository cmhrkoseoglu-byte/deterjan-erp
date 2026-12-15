// Bordro parametreleri (web'deki Personel > Bordro > Parametreler): yıl bazında asgari ücret, SGK
// oranları, teşvik, vergi dilimleri; set seçimi, yasal değerlerle doldurma, kaydetme ve gerekçeyle
// kaldırma. Görme "Personel ayarları", kaydetme "Personel ayarları: Değiştirir".
import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { can } from "../../access";
import { ApiError } from "../../api/client";
import {
  getParameterDefaults,
  listParameterSets,
  removeParameterSet,
  saveParameterSet,
  type ParameterDefaults,
  type ParameterSet,
  type ParameterSetValues,
  type PayrollValues,
} from "../../api/payroll";
import type { CurrentUser } from "../../api/types";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Field, Notice, Success } from "../../components/ui";
import { formatDateTime } from "../../format";
import { useLoad } from "../../useLoad";
import { styles } from "../maintenance/shared";
import { ReasonSheet, useRun } from "./AttendanceScreens";
import { formatMoney, parseMoney, parseMonth, previousMonth } from "./format";
import { pa, py } from "./strings";

type Lost = (error: unknown) => void;
type Draft = Record<keyof ParameterSetValues, string> & {
  valid_from: string;
  source: string;
  note: string;
};

const BRACKETS = [1, 2, 3, 4] as const;
const RATES = [1, 2, 3, 4, 5] as const;
const VALUE_FIELDS: (keyof ParameterSetValues)[] = [
  "minimum_wage",
  "ceiling_multiplier",
  "employee_sgk_rate",
  "employee_unemployment_rate",
  "employer_sgk_rate",
  "employer_unemployment_rate",
  "incentive_points",
  "stamp_tax_per_mille",
  "tax_bracket_1",
  "tax_bracket_2",
  "tax_bracket_3",
  "tax_bracket_4",
  "tax_rate_1",
  "tax_rate_2",
  "tax_rate_3",
  "tax_rate_4",
  "tax_rate_5",
  "bes_rate",
  "meal_exemption_daily",
];
const AMOUNT_FIELDS = new Set<keyof ParameterSetValues>([
  "minimum_wage",
  "tax_bracket_1",
  "tax_bracket_2",
  "tax_bracket_3",
  "tax_bracket_4",
]);

function trimDecimal(value: string): string {
  if (!value.includes(".")) return value;
  return value.replace(/0+$/, "").replace(/\.$/, "");
}

/** "33030.00" → "33030", "21.75" → "21,75". */
const show = (value: string | undefined) => trimDecimal(value ?? "").replace(".", ",");

function normalizeDecimal(value: string): string {
  const text = value.trim().replace(/\s/g, "");
  if (text.includes(",") && text.includes(".")) return text.replace(/\./g, "").replace(",", ".");
  return text.replace(",", ".");
}

function fromSet(set: ParameterSet): Draft {
  const draft: Record<string, string> = {
    valid_from: set.valid_from.slice(0, 7),
    source: set.source,
    note: set.note,
  };
  for (const name of VALUE_FIELDS) draft[name] = show(set[name]);
  return draft as Draft;
}

function fromValues(values: PayrollValues, year: number, source: string): Draft {
  const draft: Record<string, string> = {
    valid_from: `${year}-01`,
    source,
    note: "",
    minimum_wage: show(values.minimum_wage),
    ceiling_multiplier: show(values.ceiling_multiplier),
    employee_sgk_rate: show(values.employee_sgk_rate),
    employee_unemployment_rate: show(values.employee_unemployment_rate),
    employer_sgk_rate: show(values.employer_sgk_rate),
    employer_unemployment_rate: show(values.employer_unemployment_rate),
    incentive_points: show(values.incentive_points),
    stamp_tax_per_mille: show(values.stamp_tax_per_mille),
    bes_rate: show(values.bes_rate),
    meal_exemption_daily: show(values.meal_exemption_daily),
  };
  BRACKETS.forEach((n) => (draft[`tax_bracket_${n}`] = show(values.tax_brackets[n - 1])));
  RATES.forEach((n) => (draft[`tax_rate_${n}`] = show(values.tax_rates[n - 1])));
  return draft as Draft;
}

/** Alanın sunucuya gidecek sayısı; sınır dışıysa null (web'deki kurallar). */
function number(name: keyof ParameterSetValues, text: string): string | null {
  if (AMOUNT_FIELDS.has(name)) return parseMoney(text);
  if (name === "meal_exemption_daily") return parseMoney(text, true);
  const value = normalizeDecimal(text);
  const places = name === "stamp_tax_per_mille" ? 3 : 2;
  if (!new RegExp(`^\\d{1,3}(\\.\\d{1,${places}})?$`).test(value)) return null;
  const amount = Number(value);
  if (name === "ceiling_multiplier") return amount >= 1 ? value : null;
  return amount <= 100 ? value : null;
}

function invalidMessage(name: keyof ParameterSetValues): string {
  if (AMOUNT_FIELDS.has(name) || name === "meal_exemption_daily") return py.invalidAmount;
  if (name === "stamp_tax_per_mille") return py.invalidStampTax;
  if (name === "ceiling_multiplier") return py.invalidMultiplier;
  return py.invalidRate;
}

function derived(draft: Draft): { floor: string; ceiling: string; rate: string } | null {
  const wage = number("minimum_wage", draft.minimum_wage);
  const multiplier = number("ceiling_multiplier", draft.ceiling_multiplier);
  const employer = number("employer_sgk_rate", draft.employer_sgk_rate);
  const incentive = number("incentive_points", draft.incentive_points);
  const unemployment = number("employer_unemployment_rate", draft.employer_unemployment_rate);
  if ([wage, multiplier, employer, incentive, unemployment].some((value) => value === null))
    return null;
  const floor = Math.round((Number(wage) / 30) * 100) / 100;
  const ceiling = Math.round(floor * Number(multiplier) * 100) / 100;
  const rate = Number(employer) - Number(incentive) + Number(unemployment);
  return {
    floor: formatMoney(floor),
    ceiling: formatMoney(ceiling),
    rate: String(Math.round(rate * 100) / 100).replace(".", ","),
  };
}

function serverFieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  const data = error.data as { code?: string; errors?: Record<string, unknown> } | null;
  if (data?.code !== "validation_error" || !data.errors) return {};
  return Object.fromEntries(
    Object.entries(data.errors).map(([name, messages]) => [
      name,
      Array.isArray(messages) ? messages.join(" ") : String(messages),
    ]),
  );
}

export function ParametersScreen({
  user,
  month: monthText,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  month?: string;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const year = (parseMonth(monthText) ?? previousMonth()).year;
  const sets = useLoad(listParameterSets, onSessionLost);
  const loadDefaults = useCallback(() => getParameterDefaults(year), [year]);
  const defaults = useLoad(loadDefaults, onSessionLost);
  const [selected, setSelected] = useState<number | "new" | null>(null);
  const [done, setDone] = useState("");
  const list = (sets.data ?? []).filter((set) => set.is_active);
  // Varsayılan: ayın yılının seti, yoksa yeni.
  const fallback = list.find((set) => set.year === year)?.id ?? "new";
  const current = selected ?? (sets.data ? fallback : null);
  const set =
    typeof current === "number" ? (list.find((item) => item.id === current) ?? null) : null;
  const ready = sets.data !== null && (current !== "new" || defaults.data !== null);

  return (
    <Screen
      title={py.parametersTitle}
      subtitle={`${year}`}
      onBack={onBack}
      refreshing={sets.loading}
      onRefresh={() => {
        sets.reload();
        defaults.reload();
      }}
    >
      <Text style={styles.muted}>{py.parametersIntro}</Text>
      {sets.error ? <Notice tone="error">{sets.error}</Notice> : null}
      {defaults.error ? <Notice tone="error">{defaults.error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {sets.data ? (
        <>
          <Text style={styles.label}>{py.editing}</Text>
          <View style={styles.chips}>
            {list.map((item) => (
              <Chip
                key={item.id}
                label={py.setLabel(`${item.valid_from.slice(5, 7)}.${item.valid_from.slice(0, 4)}`)}
                selected={current === item.id}
                onPress={() => {
                  setSelected(item.id);
                  setDone("");
                }}
                testID={`pp-set-${item.id}`}
              />
            ))}
            <Chip
              label={py.newSet}
              selected={current === "new"}
              onPress={() => {
                setSelected("new");
                setDone("");
              }}
              testID="pp-set-new"
            />
          </View>
        </>
      ) : null}
      {ready && current !== null ? (
        <ParametersForm
          key={String(current)}
          user={user}
          year={year}
          set={set}
          defaults={defaults.data}
          onSaved={(saved, message) => {
            setSelected(saved?.id ?? "new");
            setDone(message);
            sets.reload();
          }}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

function ParametersForm({
  user,
  year,
  set,
  defaults,
  onSaved,
  onSessionLost,
}: {
  user: CurrentUser;
  year: number;
  set: ParameterSet | null;
  defaults: ParameterDefaults | null;
  onSaved: (set: ParameterSet | null, message: string) => void;
  onSessionLost: Lost;
}) {
  const writer = can(user, "personnel.settings", "change");
  const [draft, setDraft] = useState<Draft>(() =>
    set
      ? fromSet(set)
      : defaults
        ? fromValues(defaults.values, year, defaults.legal_source)
        : fromValues(emptyValues(), year, ""),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [removing, setRemoving] = useState(false);
  const [filledNotice, setFilledNotice] = useState(!set && defaults !== null && !defaults.known);
  const { busy, error, setError, run } = useRun(onSessionLost);
  const set_ = (name: keyof Draft) => (value: string) =>
    setDraft((current) => ({ ...current, [name]: value }));
  const preview = derived(draft);
  const draftYear = Number(draft.valid_from.slice(0, 4)) || year;

  async function save() {
    const next: Record<string, string> = {};
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(draft.valid_from.trim()))
      next.valid_from = "Ayı YYYY-AA biçiminde yazın (ör. 2026-09).";
    const payload: Record<string, string> = {};
    for (const name of VALUE_FIELDS) {
      const value = number(name, draft[name]);
      if (value === null) next[name] = invalidMessage(name);
      else payload[name] = value;
    }
    setErrors(next);
    if (Object.keys(next).length) return setError("");
    const saved = await run(async () => {
      try {
        return await saveParameterSet(set?.id ?? null, {
          ...(payload as unknown as ParameterSetValues),
          valid_from: draft.valid_from.trim(),
          source: draft.source.trim(),
          note: draft.note.trim(),
        });
      } catch (err) {
        setErrors(serverFieldErrors(err));
        throw err;
      }
    });
    if (saved) onSaved(saved, py.parametersSaved_);
  }

  function fill() {
    if (!defaults) return;
    setDraft((current) => ({
      ...fromValues(defaults.values, draftYear, defaults.legal_source),
      valid_from: current.valid_from,
      note: current.note,
    }));
    setFilledNotice(!defaults.known);
  }

  const field = (
    name: keyof Draft,
    label: string,
    help?: string,
    keyboard: "decimal-pad" | "default" = "decimal-pad",
  ) => (
    <View key={name} style={styles.gap}>
      <Field
        label={label}
        value={draft[name]}
        onChangeText={set_(name)}
        editable={writer}
        keyboardType={keyboard}
        testID={`pp-${name}`}
      />
      {help ? <Text style={styles.muted}>{help}</Text> : null}
      {errors[name] ? <Text style={styles.danger}>{errors[name]}</Text> : null}
    </View>
  );

  if (removing && set) {
    return (
      <ReasonSheet
        title={py.removeSet}
        intro={py.removeSetIntro}
        label={py.removeReason}
        confirm={py.removeSet}
        submit={(reason) => removeParameterSet(set.id, reason)}
        onDone={() => onSaved(null, py.setRemoved)}
        onClose={() => setRemoving(false)}
        onSessionLost={onSessionLost}
        testID="pp-remove"
      />
    );
  }

  return (
    <>
      {filledNotice && defaults ? (
        <Notice tone="warning">{py.legalUnknown(draftYear, defaults.values_year)}</Notice>
      ) : null}
      {writer && defaults ? (
        <Button
          title={
            defaults.known ? py.fillLegal(defaults.year) : py.fillNearest(defaults.values_year)
          }
          variant="secondary"
          onPress={fill}
          testID="pp-fill"
        />
      ) : null}
      {defaults && !defaults.known && !filledNotice ? (
        <Notice tone="error">{py.yearUnknown(defaults.year)}</Notice>
      ) : null}
      <Text style={styles.muted}>{pa.parametersLocked}</Text>
      {field("valid_from", `${py.validFrom} (YYYY-AA)`, undefined, "default")}
      <Card style={styles.card}>
        <Text style={styles.title}>{py.groupWage}</Text>
        {field("minimum_wage", py.minimumWage)}
        {field("ceiling_multiplier", py.ceilingMultiplier)}
      </Card>
      <Card style={styles.card}>
        <Text style={styles.title}>{py.groupRates}</Text>
        {field("employee_sgk_rate", py.employeeSgkRate)}
        {field("employee_unemployment_rate", py.employeeUnemploymentRate)}
        {field("employer_sgk_rate", py.employerSgkRate)}
        {field("employer_unemployment_rate", py.employerUnemploymentRate)}
        <Text style={styles.label}>{py.incentivePoints}</Text>
        <View style={styles.chips}>
          {py.incentiveOptions.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={normalizeDecimal(draft.incentive_points) === option.value}
              onPress={() => (writer ? set_("incentive_points")(option.value) : undefined)}
              testID={`pp-incentive-${option.value}`}
            />
          ))}
        </View>
        <Text style={styles.muted}>{py.incentiveHelp}</Text>
        {field("bes_rate", py.besRate)}
        {field("meal_exemption_daily", py.mealExemptionDaily, py.mealExemptionHelp)}
        {preview ? (
          <Text style={styles.body}>
            {py.derived(preview.floor, preview.ceiling, preview.rate)}
          </Text>
        ) : null}
      </Card>
      <Card style={styles.card}>
        <Text style={styles.title}>{py.groupTax}</Text>
        {BRACKETS.map((n) => field(`tax_bracket_${n}`, py.bracket(n)))}
        {RATES.map((n) => field(`tax_rate_${n}`, py.rate(n)))}
        {field("stamp_tax_per_mille", py.stampTax)}
      </Card>
      {field("source", py.source, undefined, "default")}
      {field("note", py.note, undefined, "default")}
      {set?.updated_by_name ? (
        <Text style={styles.muted}>
          {py.updatedBy(set.updated_by_name, formatDateTime(set.updated_at))}
        </Text>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {writer ? (
        <View style={styles.actions}>
          <Button
            title={py.checkedAndSave}
            loading={busy}
            onPress={() => void save()}
            testID="pp-save"
          />
          {set ? (
            <Button
              title={py.removeSet}
              variant="secondary"
              onPress={() => setRemoving(true)}
              testID="pp-remove-open"
            />
          ) : null}
        </View>
      ) : null}
    </>
  );
}

function emptyValues(): PayrollValues {
  return {
    minimum_wage: "",
    daily_floor: "",
    daily_ceiling: "",
    ceiling_multiplier: "",
    employee_sgk_rate: "",
    employee_unemployment_rate: "",
    employer_sgk_rate: "",
    employer_unemployment_rate: "",
    incentive_points: "",
    employer_rate: "",
    stamp_tax_per_mille: "",
    tax_brackets: [],
    tax_rates: [],
    exemption_base: "",
    bes_rate: "",
    meal_exemption_daily: "",
  };
}
