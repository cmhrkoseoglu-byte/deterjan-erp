// Sistem > Kodlama sistematiği (web'deki frontend/src/modules/system/coding; yalnız admin): ana veri
// kod biçimleri, belge ve lot numaraları, GS1 ayarları, çıktı doküman kodları, kod göçü ve
// değişiklik geçmişi. Web'deki tablolar telefonda satır kartıdır; kurallar ve metinler aynıdır.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  addOutputRevision,
  applyRecode,
  getGs1Settings,
  listCodeRevisions,
  listCodeTypes,
  listOutputs,
  listRecodeRuns,
  previewCodeType,
  previewRecode,
  previewRevert,
  revertRecode,
  updateCodeType,
  updateGs1Settings,
  updateOutput,
  type CodeFormatValues,
  type CodeMigrationRun,
  type CodePreview,
  type CodePreviewRequest,
  type CodeSchemeRevision,
  type CodeSchemeUpdate,
  type CodeTypeOption,
  type CodeTypeRow,
  type DateFormat,
  type Gs1Settings,
  type Gs1SettingsUpdate,
  type OutputDocumentRow,
  type OutputDocumentUpdate,
  type OutputRevisionCreate,
  type YearFormat,
} from "../../api/coding";
import { getSystemStatus } from "../../api/system";
import type { CurrentUser } from "../../api/types";
import { Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Field, Notice, Success } from "../../components/ui";
import { formatDate, formatDateTime, parseDate, todayIso } from "../../format";
import { colors, radius } from "../../theme";
import { useLoad } from "../../useLoad";
import { styles } from "../maintenance/shared";
import { useRun } from "../personnel/AttendanceScreens";
import { Badge } from "../quality/badges";
import { ConfirmSheet } from "../warehouse/DocActions";
import { cs } from "./codingStrings";

type Lost = (error: unknown) => void;

const SECTIONS = ["master", "documents", "lots", "gs1", "outputs", "migration", "history"] as const;
type Section = (typeof SECTIONS)[number];

/** Sıradaki numara en çok 15 hane (backend core.coding.formats.MAX_COUNTER). */
const MAX_COUNTER = 999_999_999_999_999;
const WIDTHS = { master: [2, 9], document: [4, 7], lot: [3, 5] } as const;
/** Tarih alanlarının alt sınırı (backend `invalid_date`). */
const DATE_FLOOR = "2000-01-01";
/** Göçten önce aranan başarılı yedeğin en büyük yaşı (24 saat). */
const BACKUP_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const ACTION_TONES = {
  keep: "neutral",
  change: "accent",
  problem: "danger",
  revert: "accent",
  skip: "neutral",
} as const;

/** Sayı alanı: boş "" ya da tam sayı; bozuksa null. */
function intValue(text: string): number | "" | null {
  const value = text.trim();
  if (!value) return "";
  return /^\d+$/.test(value) ? Number(value) : null;
}

/** GG.AA.YYYY → ISO; boşsa "", bozuksa null. */
function dateValue(text: string): string | null {
  return text.trim() ? parseDate(text) : "";
}

function isoToText(iso: string | null | undefined): string {
  return iso ? formatDate(iso) : "";
}

/** Değer `ms` sonra döner (yazarken önizleme beklesin). */
function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

function SheetBody({ children }: { children: ReactNode }) {
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={local.sheetBody}>
      {children}
    </ScrollView>
  );
}

function Mono({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <Text style={[styles.body, local.mono]} testID={testID}>
      {children}
    </Text>
  );
}

function SwitchRow({
  label,
  help,
  value,
  onChange,
  disabled,
  testID,
}: {
  label: string;
  help?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  testID: string;
}) {
  return (
    <View style={styles.gap}>
      <View style={styles.switchRow}>
        <Text style={[styles.body, styles.flex]}>{label}</Text>
        <Switch
          value={value}
          onValueChange={onChange}
          disabled={disabled}
          trackColor={{ true: colors.accent }}
          testID={testID}
        />
      </View>
      {help ? <Text style={styles.muted}>{help}</Text> : null}
    </View>
  );
}

// --- tür kartları ---------------------------------------------------------------------------

function StateBadge({ row }: { row: CodeTypeRow }) {
  if (row.kind === "standard") return <Badge text={cs.state.standard} />;
  if (row.locked) return <Badge text={cs.state.locked} />;
  if (row.kind !== "master") return null;
  return (
    <Badge
      text={row.is_active ? cs.state.active : cs.state.inactive}
      tone={row.is_active ? "accent" : "neutral"}
    />
  );
}

function formatLines(row: CodeTypeRow): string[] {
  if (row.kind === "standard") return [row.samples.join(", ")];
  if (row.free) return [cs.state.free];
  if (row.types.length) return row.types.map((type) => `${type.label}: ${type.format}`);
  return [row.format];
}

function TypeCards({
  rows,
  lastLabel,
  onEdit,
}: {
  rows: CodeTypeRow[];
  lastLabel?: string;
  onEdit: (row: CodeTypeRow) => void;
}) {
  return (
    <>
      {rows.map((row) => (
        <Card key={row.key} style={styles.card} testID={`cd-type-${row.key}`}>
          <View style={styles.badges}>
            <Text style={[styles.title, styles.flex]}>{row.label}</Text>
            <StateBadge row={row} />
          </View>
          <Text style={styles.label}>{cs.colFormat}</Text>
          {formatLines(row).map((line) => (
            <Text key={line} style={styles.body}>
              {line}
            </Text>
          ))}
          {row.kind === "standard" || row.free ? null : (
            <>
              <Text style={styles.label}>{cs.colNext}</Text>
              {row.types.length ? (
                row.types.map((type) => <Mono key={type.value}>{type.next}</Mono>)
              ) : (
                <Mono>{row.next}</Mono>
              )}
            </>
          )}
          {lastLabel ? (
            <Text style={styles.muted}>
              {lastLabel}: {row.last_number}
            </Text>
          ) : null}
          {row.updated_at ? (
            <Text style={styles.muted}>
              {cs.colChanged}: {formatDateTime(row.updated_at)}
              {row.updated_by ? ` · ${row.updated_by}` : ""}
            </Text>
          ) : null}
          {row.configurable ? (
            <View style={styles.actions}>
              <Button
                title={cs.edit}
                variant="secondary"
                icon="create-outline"
                onPress={() => onEdit(row)}
                testID={`cd-edit-${row.key}`}
              />
            </View>
          ) : null}
        </Card>
      ))}
    </>
  );
}

// --- biçim düzenleme ------------------------------------------------------------------------

function CodeSchemeSheet({
  row,
  onClose,
  onSaved,
  onSessionLost,
}: {
  row: CodeTypeRow;
  onClose: () => void;
  onSaved: (row: CodeTypeRow) => void;
  onSessionLost: Lost;
}) {
  const [prefix, setPrefix] = useState(row.prefix);
  const [widthText, setWidthText] = useState(String(row.width));
  const [typePrefixes, setTypePrefixes] = useState<Record<string, string>>({
    ...row.type_prefixes,
  });
  const [yearFormat, setYearFormat] = useState<YearFormat>(
    (row.year_format || "YYYY") as YearFormat,
  );
  const [dateFormat, setDateFormat] = useState<DateFormat>(
    (row.date_format || "YYYYMMDD") as DateFormat,
  );
  const [active, setActive] = useState(row.is_active);
  // Elle yazılan "sıradaki numara"; yazılmamışsa (undefined) düzenlenen önekin sayacı gösterilir.
  const [typeCounters, setTypeCounters] = useState<Record<string, string>>({});
  const [nextText, setNextText] = useState<string | undefined>(undefined);
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const { busy, error, setError, run } = useRun(onSessionLost);

  const kind = row.kind;
  const sequence = kind === "master" && !row.free;
  const typed = Boolean(row.type_field);
  const hasFormat = !row.free && kind !== "standard";
  const [minWidth, maxWidth] =
    kind === "lot" ? WIDTHS.lot : kind === "document" ? WIDTHS.document : WIDTHS.master;
  const widthNumber = intValue(widthText);
  const widthError =
    typeof widthNumber === "number" && (widthNumber < minWidth || widthNumber > maxWidth)
      ? cs.widthRange(minWidth, maxWidth)
      : "";
  const width = typeof widthNumber === "number" && !widthError ? widthNumber : null;

  const values = useMemo<CodeFormatValues>(() => {
    if (!hasFormat || width === null) return {};
    if (typed) return { width, type_prefixes: typePrefixes };
    if (kind === "document") return { prefix, width, year_format: yearFormat };
    if (kind === "lot") return { prefix, width, date_format: dateFormat };
    return { prefix, width };
  }, [hasFormat, kind, typed, prefix, width, typePrefixes, yearFormat, dateFormat]);

  /** Elle yazılan sıradaki numaralar, düzenlenen önekle: {"MLZ": 25}. */
  const typedCounters = useMemo(() => {
    const result: Record<string, number> = {};
    if (!sequence) return result;
    if (typed) {
      for (const [type, text] of Object.entries(typeCounters)) {
        const value = intValue(text);
        const target = typePrefixes[type];
        if (typeof value === "number" && value >= 1 && target) result[target] = value;
      }
    } else if (nextText !== undefined && prefix) {
      const value = intValue(nextText);
      if (typeof value === "number" && value >= 1) result[prefix] = value;
    }
    return result;
  }, [sequence, typed, typeCounters, typePrefixes, nextText, prefix]);

  const request = useMemo<CodePreviewRequest | null>(() => {
    if (!hasFormat || width === null) return null;
    return Object.keys(typedCounters).length ? { ...values, counters: typedCounters } : values;
  }, [hasFormat, width, values, typedCounters]);
  const requestKey = request ? JSON.stringify(request) : "";
  const debouncedKey = useDebounced(requestKey, 300);
  const current = request !== null && debouncedKey === requestKey;
  const [preview, setPreview] = useState<{ key: string; data?: CodePreview; error?: string }>({
    key: "",
  });
  useEffect(() => {
    if (!debouncedKey) return;
    let live = true;
    previewCodeType(row.key, JSON.parse(debouncedKey) as CodePreviewRequest).then(
      (data) => live && setPreview({ key: debouncedKey, data }),
      (err: unknown) => {
        if (!live) return;
        if (isUnauthenticated(err)) onSessionLost(err);
        else setPreview({ key: debouncedKey, error: errorMessage(err) });
      },
    );
    return () => {
      live = false;
    };
  }, [debouncedKey, row.key, onSessionLost]);
  const fresh = current && preview.key === requestKey ? preview : null;
  const example = fresh?.data?.example ?? null;
  const previewError = fresh?.error
    ? fresh.error
    : fresh?.data && !fresh.data.valid
      ? (fresh.data.error?.detail ?? "")
      : "";

  const naturalNext: number | "" = example
    ? example.last_number + 1
    : prefix === row.prefix
      ? row.last_number + 1
      : "";
  function naturalTypeNext(type: CodeTypeOption): number | "" {
    const updated = example?.types.find((item) => item.value === type.value);
    if (updated) return updated.last_number + 1;
    return typePrefixes[type.value] === type.prefix ? type.last_number + 1 : "";
  }

  /** Kaydedilecek sayaçlar: elle yazılanlar; önek değiştiyse gösterilen numara da gönderilir. */
  function countersToSave(): Record<string, number> {
    const result: Record<string, number> = { ...typedCounters };
    if (!sequence) return result;
    if (typed) {
      for (const type of row.types) {
        const target = typePrefixes[type.value];
        const shown = naturalTypeNext(type);
        if (target && target !== type.prefix && typeCounters[type.value] === undefined) {
          if (typeof shown === "number") result[target] = shown;
        }
      }
    } else if (prefix && prefix !== row.prefix && nextText === undefined) {
      if (typeof naturalNext === "number") result[prefix] = naturalNext;
    }
    return result;
  }

  const counterInvalid = (text: string | undefined) => {
    if (text === undefined || text.trim() === "") return false;
    const value = intValue(text);
    return value === null || value === "" || value < 1 || value > MAX_COUNTER;
  };
  const countersOk =
    !counterInvalid(nextText) && Object.values(typeCounters).every((v) => !counterInvalid(v));
  const previewReady = !hasFormat || (fresh?.data?.valid === true && !previewError);
  const canSave = note.trim().length > 0 && previewReady && countersOk;

  async function save() {
    const body: CodeSchemeUpdate = { ...values, note };
    if (kind === "master") body.is_active = active;
    const counters = countersToSave();
    if (Object.keys(counters).length) body.counters = counters;
    const saved = await run(() => updateCodeType(row.key, body));
    setConfirming(false);
    if (saved) onSaved(saved);
  }

  const upper = (text: string) => text.toUpperCase();
  const widthField = (
    <View style={styles.gap}>
      <Field
        label={cs.width}
        value={widthText}
        onChangeText={setWidthText}
        onBlur={() => {
          const value = intValue(widthText);
          if (value === "" || value === null) setWidthText(String(row.width));
          else setWidthText(String(Math.min(maxWidth, Math.max(minWidth, value))));
        }}
        keyboardType="number-pad"
        testID="cd-width"
      />
      <Text style={widthError ? [styles.muted, styles.danger] : styles.muted}>
        {widthError || cs.widthHelp(minWidth, maxWidth)}
      </Text>
    </View>
  );

  return (
    <Sheet visible title={cs.editTitle(row.label)} onClose={onClose} testID="cd-scheme">
      <SheetBody>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {row.free ? <Text style={styles.muted}>{cs.freeHelp}</Text> : null}
        {(sequence && !typed) || kind === "document" || kind === "lot" ? (
          <View style={styles.gap}>
            <Field
              label={cs.prefix}
              value={prefix}
              maxLength={kind === "lot" ? 4 : kind === "document" ? 10 : 12}
              autoCapitalize="characters"
              onChangeText={(text) => setPrefix(upper(text))}
              testID="cd-prefix"
            />
            <Text style={styles.muted}>{kind === "lot" ? cs.lotPrefixHelp : cs.prefixHelp}</Text>
          </View>
        ) : null}
        {hasFormat ? widthField : null}
        {sequence && typed ? (
          <View style={styles.gap}>
            <Text style={styles.title}>{cs.typePrefixes}</Text>
            {row.types.map((type) => {
              const natural = naturalTypeNext(type);
              return (
                <Card key={type.value} style={styles.card}>
                  <Text style={styles.title}>{type.label}</Text>
                  <Field
                    label={cs.prefix}
                    value={typePrefixes[type.value] ?? ""}
                    maxLength={12}
                    autoCapitalize="characters"
                    onChangeText={(text) =>
                      setTypePrefixes({ ...typePrefixes, [type.value]: upper(text) })
                    }
                    testID={`cd-type-prefix-${type.value}`}
                  />
                  <Field
                    label={cs.counter}
                    value={typeCounters[type.value] ?? (natural === "" ? "" : String(natural))}
                    keyboardType="number-pad"
                    onChangeText={(text) =>
                      setTypeCounters({ ...typeCounters, [type.value]: text })
                    }
                    onBlur={() =>
                      setTypeCounters((counters) => {
                        if (counters[type.value]?.trim() !== "") return counters;
                        const next = { ...counters };
                        delete next[type.value];
                        return next;
                      })
                    }
                    testID={`cd-type-counter-${type.value}`}
                  />
                </Card>
              );
            })}
          </View>
        ) : null}
        {kind === "document" ? (
          <View style={styles.gap}>
            <Text style={styles.label}>{cs.yearFormat}</Text>
            <View style={styles.chips}>
              {(Object.keys(cs.years) as YearFormat[]).map((value) => (
                <Chip
                  key={value}
                  label={cs.years[value]}
                  selected={yearFormat === value}
                  onPress={() => setYearFormat(value)}
                  testID={`cd-year-${value}`}
                />
              ))}
            </View>
          </View>
        ) : null}
        {kind === "lot" ? (
          <View style={styles.gap}>
            <Text style={styles.label}>{cs.dateFormat}</Text>
            <View style={styles.chips}>
              {(Object.keys(cs.dates) as DateFormat[]).map((value) => (
                <Chip
                  key={value}
                  label={cs.dates[value]}
                  selected={dateFormat === value}
                  onPress={() => setDateFormat(value)}
                  testID={`cd-date-${value}`}
                />
              ))}
            </View>
          </View>
        ) : null}
        {kind === "master" ? (
          <SwitchRow
            label={cs.activate}
            help={cs.activeHelp}
            value={active}
            onChange={setActive}
            testID="cd-active"
          />
        ) : null}
        {sequence && !typed ? (
          <View style={styles.gap}>
            <Field
              label={cs.counter}
              value={nextText ?? (naturalNext === "" ? "" : String(naturalNext))}
              keyboardType="number-pad"
              onChangeText={setNextText}
              onBlur={() => setNextText((text) => (text?.trim() === "" ? undefined : text))}
              testID="cd-counter"
            />
            <Text style={styles.muted}>{cs.counterHelp}</Text>
          </View>
        ) : null}
        {hasFormat ? (
          <View
            style={[local.preview, previewError ? local.previewError : null]}
            testID="cd-preview"
          >
            <Text style={styles.label}>{cs.preview}</Text>
            {previewError ? (
              <Text style={[styles.body, styles.danger]}>{previewError}</Text>
            ) : example && example.types.length > 0 ? (
              example.types.map((type) => (
                <Text key={type.value} style={styles.body}>
                  {type.label}: <Text style={local.bold}>{type.next}</Text>
                </Text>
              ))
            ) : example ? (
              <Text style={styles.body}>
                {cs.next}: <Text style={local.bold}>{example.next}</Text> · {cs.longest}:{" "}
                {example.longest}
              </Text>
            ) : (
              <Text style={styles.muted}>…</Text>
            )}
          </View>
        ) : null}
        <Field
          label={`${cs.note} *`}
          placeholder={cs.notePlaceholder}
          value={note}
          onChangeText={(text) => {
            setNote(text);
            setError("");
          }}
          multiline
          testID="cd-note"
        />
        <Button
          title={cs.save}
          onPress={() => setConfirming(true)}
          disabled={!canSave}
          testID="cd-scheme-save"
        />
      </SheetBody>
      <ConfirmSheet
        visible={confirming}
        title={cs.editTitle(row.label)}
        body={cs.confirm}
        confirm={cs.save}
        busy={busy}
        onConfirm={() => void save()}
        onClose={() => setConfirming(false)}
        testID="cd-scheme-confirm"
      />
    </Sheet>
  );
}

// --- GS1 ------------------------------------------------------------------------------------

/** Firma öneki: 6-12 rakam ya da boş (backend `invalid_gs1_prefix`). */
const PREFIX_PATTERN = /^\d{6,12}$/;

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.gap}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

function Gs1Section({ onSessionLost }: { onSessionLost: Lost }) {
  const gs1 = useLoad(getGs1Settings, onSessionLost);
  const [settings, setSettings] = useState<Gs1Settings | null>(null);
  const [editing, setEditing] = useState(false);
  const [done, setDone] = useState("");
  const data = settings ?? gs1.data;
  return (
    <View style={styles.gap}>
      <Text style={styles.muted}>{cs.gs1Intro}</Text>
      {gs1.error ? <Notice tone="error">{gs1.error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {data ? (
        <Card style={styles.card} testID="cd-gs1">
          <InfoRow label={cs.gs1Prefix}>
            {data.company_prefix ? (
              <Mono>{data.company_prefix}</Mono>
            ) : (
              <Text style={styles.muted}>{cs.gs1None}</Text>
            )}
          </InfoRow>
          <InfoRow label={cs.gs1Extension}>
            <Text style={styles.body}>{data.extension_digit}</Text>
          </InfoRow>
          <InfoRow label={cs.gs1NextSerial}>
            <Text style={styles.body}>{data.next_sscc_serial}</Text>
          </InfoRow>
          <InfoRow label={cs.gs1Reference}>
            {data.next_item_reference === null ? (
              <Text style={styles.muted}>{cs.gs1None}</Text>
            ) : (
              <Text style={styles.body}>
                {data.next_item_reference}
                {data.item_reference_digits !== null
                  ? ` (${cs.gs1Digits(data.item_reference_digits)})`
                  : ""}
              </Text>
            )}
          </InfoRow>
          <View style={styles.badges}>
            <Badge
              text={data.sscc_enabled ? cs.gs1State.ssccOn : cs.gs1State.ssccOff}
              tone={data.sscc_enabled ? "accent" : "neutral"}
            />
            <Badge
              text={data.gtin_suggestion_enabled ? cs.gs1State.gtinOn : cs.gs1State.gtinOff}
              tone={data.gtin_suggestion_enabled ? "accent" : "neutral"}
            />
          </View>
          {data.updated_at ? (
            <Text style={styles.muted}>
              {cs.colChanged}: {formatDateTime(data.updated_at)}
              {data.updated_by_name ? ` · ${data.updated_by_name}` : ""}
            </Text>
          ) : null}
          <View style={styles.actions}>
            <Button
              title={cs.edit}
              variant="secondary"
              icon="create-outline"
              onPress={() => {
                setDone("");
                setEditing(true);
              }}
              testID="cd-gs1-edit"
            />
          </View>
        </Card>
      ) : null}
      {editing && data ? (
        <Gs1Sheet
          settings={data}
          onClose={() => setEditing(false)}
          onSaved={(saved) => {
            setSettings(saved);
            setEditing(false);
            setDone(cs.gs1Saved);
          }}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </View>
  );
}

function Gs1Sheet({
  settings,
  onClose,
  onSaved,
  onSessionLost,
}: {
  settings: Gs1Settings;
  onClose: () => void;
  onSaved: (settings: Gs1Settings) => void;
  onSessionLost: Lost;
}) {
  const [prefix, setPrefix] = useState(settings.company_prefix);
  const [extensionText, setExtensionText] = useState(String(settings.extension_digit));
  const [referenceText, setReferenceText] = useState(
    settings.next_item_reference === null ? "" : String(settings.next_item_reference),
  );
  const [referenceTyped, setReferenceTyped] = useState(false);
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const { busy, error, run } = useRun(onSessionLost);

  const cleanPrefix = prefix.trim();
  const prefixChanged = cleanPrefix !== settings.company_prefix;
  const prefixError = cleanPrefix && !PREFIX_PATTERN.test(cleanPrefix) ? cs.gs1PrefixInvalid : "";
  const digits = cleanPrefix && !prefixError ? 12 - cleanPrefix.length : null;
  const shownReference = !cleanPrefix || (prefixChanged && !referenceTyped) ? "" : referenceText;
  const referenceParsed = intValue(shownReference);
  const referenceValue = typeof referenceParsed === "number" ? referenceParsed : null;
  const referenceError =
    referenceParsed === null
      ? cs.gs1ReferenceInvalid(digits ?? 0)
      : digits !== null && referenceValue !== null && referenceValue >= 10 ** digits
        ? cs.gs1ReferenceInvalid(digits)
        : "";
  const extensionParsed = intValue(extensionText);
  const extension =
    typeof extensionParsed === "number" ? Math.min(9, Math.max(0, extensionParsed)) : "";

  const body: Gs1SettingsUpdate = { note: note.trim() };
  if (prefixChanged) body.company_prefix = cleanPrefix;
  if (extension !== "" && extension !== settings.extension_digit) body.extension_digit = extension;
  if (referenceValue !== settings.next_item_reference) body.next_item_reference = referenceValue;
  const changed = Object.keys(body).length > 1;
  const valid = !prefixError && !referenceError && extension !== "";
  const canSave = changed && valid && body.note.length > 0 && !busy;

  async function save() {
    const saved = await run(() => updateGs1Settings(body));
    setConfirming(false);
    if (saved) onSaved(saved);
  }

  return (
    <Sheet visible title={cs.gs1Title} onClose={onClose} testID="cd-gs1-sheet">
      <SheetBody>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Field
          label={cs.gs1Prefix}
          value={prefix}
          maxLength={12}
          keyboardType="number-pad"
          onChangeText={(text) => setPrefix(text.replace(/\D/g, ""))}
          testID="cd-gs1-prefix"
        />
        <Text style={prefixError ? [styles.muted, styles.danger] : styles.muted}>
          {prefixError || cs.gs1PrefixHelp}
        </Text>
        <Field
          label={cs.gs1Extension}
          value={extensionText}
          maxLength={1}
          keyboardType="number-pad"
          onChangeText={setExtensionText}
          onBlur={() =>
            setExtensionText((text) =>
              text.trim() === "" ? String(settings.extension_digit) : text,
            )
          }
          testID="cd-gs1-extension"
        />
        <Text style={styles.muted}>{cs.gs1ExtensionHelp}</Text>
        <Field
          label={cs.gs1Reference}
          value={shownReference}
          editable={digits !== null}
          keyboardType="number-pad"
          onChangeText={(text) => {
            setReferenceText(text);
            setReferenceTyped(true);
          }}
          testID="cd-gs1-reference"
        />
        <Text style={referenceError ? [styles.muted, styles.danger] : styles.muted}>
          {referenceError ||
            (digits === null
              ? cs.gs1ReferenceNeedsPrefix
              : `${prefixChanged ? `${cs.gs1ReferenceReset} ` : ""}${cs.gs1ReferenceHelp(digits)}`)}
        </Text>
        <Field
          label={cs.gs1NextSerial}
          value={String(settings.next_sscc_serial)}
          editable={false}
        />
        <Text style={styles.muted}>{cs.gs1NextSerialHelp}</Text>
        <Field
          label={`${cs.note} *`}
          placeholder={cs.auditNotePlaceholder}
          value={note}
          onChangeText={setNote}
          multiline
          testID="cd-gs1-note"
        />
        <Button
          title={cs.save}
          disabled={!canSave}
          loading={busy && !confirming}
          onPress={() => (prefixChanged ? setConfirming(true) : void save())}
          testID="cd-gs1-save"
        />
      </SheetBody>
      <ConfirmSheet
        visible={confirming}
        title={cs.gs1Title}
        body={cleanPrefix ? cs.gs1PrefixConfirm : cs.gs1PrefixClearConfirm}
        confirm={cs.save}
        busy={busy}
        onConfirm={() => void save()}
        onClose={() => setConfirming(false)}
        testID="cd-gs1-confirm"
      />
    </Sheet>
  );
}

// --- çıktılar -------------------------------------------------------------------------------

const collator = new Intl.Collator("tr");

function grouped(rows: OutputDocumentRow[]): [string, OutputDocumentRow[]][] {
  const groups = new Map<string, OutputDocumentRow[]>();
  for (const row of rows) groups.set(row.group, [...(groups.get(row.group) ?? []), row]);
  return [...groups.entries()]
    .sort(([a], [b]) => collator.compare(a, b))
    .map(([group, items]) => [
      group,
      [...items].sort((a, b) => collator.compare(a.label, b.label)),
    ]);
}

function OutputsSection({ onSessionLost }: { onSessionLost: Lost }) {
  const outputs = useLoad(listOutputs, onSessionLost);
  const [rows, setRows] = useState<OutputDocumentRow[] | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const list = rows ?? outputs.data ?? [];
  const open = list.find((row) => row.key === openKey) ?? null;
  function saved(row: OutputDocumentRow) {
    setRows(list.map((item) => (item.key === row.key ? row : item)));
  }
  return (
    <View style={styles.gap}>
      <Text style={styles.muted}>{cs.outputsIntro}</Text>
      <Text style={styles.muted}>{cs.outputsHow}</Text>
      {outputs.error ? <Notice tone="error">{outputs.error}</Notice> : null}
      {grouped(list).map(([group, items]) => (
        <View key={group} style={styles.gap}>
          <Text style={styles.heading}>{group}</Text>
          {items.map((row) => (
            <Card key={row.key} style={styles.card} testID={`cd-output-${row.key}`}>
              <View style={styles.badges}>
                <Text style={[styles.title, styles.flex]}>{row.label}</Text>
                {row.formats.map((format) => (
                  <Badge key={format} text={format} />
                ))}
              </View>
              <Text style={styles.label}>{cs.colDocCode}</Text>
              {row.doc_code ? (
                <Mono>{row.doc_code}</Mono>
              ) : (
                <Text style={styles.muted}>{cs.suggested(row.suggested_code)}</Text>
              )}
              {row.revision_no !== null ? (
                <Text style={styles.muted}>
                  {cs.colRevision}: {cs.revNo(row.revision_no)}
                  {row.revision_date ? ` · ${formatDate(row.revision_date)}` : ""}
                </Text>
              ) : null}
              <View style={styles.badges}>
                <Badge
                  text={row.is_active ? cs.outputState.on : cs.outputState.off}
                  tone={row.is_active ? "accent" : "neutral"}
                />
                {row.template_changed ? <Badge text={cs.templateChanged} tone="warning" /> : null}
                {row.legal ? <Badge text={cs.legal} tone="warning" /> : null}
              </View>
              <View style={styles.actions}>
                <Button
                  title={cs.edit}
                  variant="secondary"
                  icon="create-outline"
                  onPress={() => setOpenKey(row.key)}
                  testID={`cd-output-edit-${row.key}`}
                />
              </View>
            </Card>
          ))}
        </View>
      ))}
      {open ? (
        <OutputSheet
          key={open.key}
          row={open}
          onClose={() => setOpenKey(null)}
          onSaved={saved}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </View>
  );
}

/** Alt sınırdan önceki ya da bozuk tarihin satır içi hatası (boş tarih hata değildir). */
function dateFieldError(text: string): string {
  const value = dateValue(text);
  if (value === null) return cs.dateFloor;
  return value && value < DATE_FLOOR ? cs.dateFloor : "";
}

function OutputSheet({
  row,
  onClose,
  onSaved,
  onSessionLost,
}: {
  row: OutputDocumentRow;
  onClose: () => void;
  onSaved: (row: OutputDocumentRow) => void;
  onSessionLost: Lost;
}) {
  const today = formatDate(todayIso());
  const [docCode, setDocCode] = useState(row.doc_code);
  const [firstIssue, setFirstIssue] = useState(isoToText(row.first_issue_date));
  const [active, setActive] = useState(row.is_active);
  const [note, setNote] = useState("");
  const [revisionDate, setRevisionDate] = useState(today);
  const [approvedOn, setApprovedOn] = useState(today);
  const [approver, setApprover] = useState("");
  const [changeNote, setChangeNote] = useState("");
  const [firstNumberText, setFirstNumberText] = useState("0");
  const [revisionCode, setRevisionCode] = useState(row.doc_code);
  const [revisionIssue, setRevisionIssue] = useState(isoToText(row.first_issue_date));
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState("");
  const saveRun = useRun(onSessionLost);
  const revisionRun = useRun(onSessionLost);

  const locked = row.doc_locked;
  const code = docCode.trim().toUpperCase();
  const firstIssueIso = dateValue(firstIssue);
  const changes: OutputDocumentUpdate = { note };
  if (!locked) {
    if (code !== row.doc_code) changes.doc_code = code;
    if (firstIssueIso && firstIssueIso !== (row.first_issue_date ?? "")) {
      changes.first_issue_date = firstIssueIso;
    }
  }
  if (active !== row.is_active) changes.is_active = active;
  const changed = Object.keys(changes).length > 1;
  const firstIssueError = locked ? "" : dateFieldError(firstIssue);
  const shownIssue = locked ? (row.first_issue_date ?? "") : (firstIssueIso ?? "");
  const ready = Boolean((locked ? row.doc_code : code) && shownIssue && row.revisions.length);
  const canSave = note.trim().length > 0 && changed && !firstIssueError && !saveRun.busy;

  const firstNumber = intValue(firstNumberText);
  const nextNumber = row.revisions.length ? row.revisions[0].revision_no + 1 : null;
  const revisionLabel =
    nextNumber === null
      ? cs.revNo(typeof firstNumber === "number" ? firstNumber : 0)
      : cs.revNo(nextNumber);
  const revisionDocCode = locked ? revisionCode.trim().toUpperCase() : code;
  const revisionFirstIssue = locked ? dateValue(revisionIssue) : firstIssueIso;
  const revisionCodeError = locked && !revisionDocCode ? cs.revisionDocRequired : "";
  const revisionIssueError = !locked
    ? ""
    : revisionIssue.trim()
      ? dateFieldError(revisionIssue)
      : cs.revisionIssueRequired;
  const revisionDateIso = dateValue(revisionDate);
  const approvedOnIso = dateValue(approvedOn);
  const revisionDateError = dateFieldError(revisionDate);
  const approvedOnError = dateFieldError(approvedOn);
  const hasDoc = Boolean(revisionDocCode && revisionFirstIssue);
  const canAdd =
    Boolean(revisionDateIso && approvedOnIso && approver.trim() && changeNote.trim()) &&
    hasDoc &&
    !(firstIssueError || revisionIssueError || revisionDateError || approvedOnError) &&
    typeof firstNumber === "number" &&
    firstNumber <= 99 &&
    !revisionRun.busy;

  async function save() {
    setDone("");
    const saved = await saveRun.run(() => updateOutput(row.key, changes));
    if (!saved) return;
    setDone(cs.outputSaved(saved.label));
    setNote("");
    setDocCode(saved.doc_code);
    setFirstIssue(isoToText(saved.first_issue_date));
    setActive(saved.is_active);
    onSaved(saved);
  }

  async function addRevision() {
    setDone("");
    const body: OutputRevisionCreate = {
      revision_date: revisionDateIso as string,
      change_note: changeNote,
      approved_by_name: approver,
      approved_on: approvedOnIso as string,
    };
    if (nextNumber === null && typeof firstNumber === "number" && firstNumber !== 0) {
      body.revision_no = firstNumber;
    }
    if (!locked || revisionDocCode !== row.doc_code) body.doc_code = revisionDocCode;
    if (!locked || revisionFirstIssue !== (row.first_issue_date ?? "")) {
      body.first_issue_date = revisionFirstIssue ?? "";
    }
    const saved = await revisionRun.run(() => addOutputRevision(row.key, body));
    setConfirming(false);
    if (!saved) return;
    const added = saved.revisions[0];
    setDone(
      added
        ? cs.revisionAdded(saved.label, cs.revNo(added.revision_no))
        : cs.outputSaved(saved.label),
    );
    setRevisionDate(today);
    setApprovedOn(today);
    setApprover("");
    setChangeNote("");
    setFirstNumberText("0");
    setRevisionCode(saved.doc_code);
    setRevisionIssue(isoToText(saved.first_issue_date));
    onSaved(saved);
  }

  const errorText = (text: string) =>
    text ? <Text style={[styles.muted, styles.danger]}>{text}</Text> : null;

  return (
    <Sheet visible title={cs.outputTitle(row.label)} onClose={onClose} testID="cd-output-sheet">
      <SheetBody>
        {done ? <Success>{done}</Success> : null}
        {row.legal ? <Notice tone="warning">{cs.legalHelp}</Notice> : null}
        {row.template_changed ? <Notice tone="warning">{cs.templateChangedHelp}</Notice> : null}
        {saveRun.error ? <Notice tone="error">{saveRun.error}</Notice> : null}
        <Field
          label={cs.docCode}
          value={locked ? row.doc_code : docCode}
          placeholder={row.suggested_code}
          editable={!locked}
          maxLength={32}
          autoCapitalize="characters"
          onChangeText={(text) => setDocCode(text.toUpperCase())}
          testID="cd-doc-code"
        />
        <Text style={styles.muted}>{locked ? cs.docLockedHelp : cs.docCodeHelp}</Text>
        <Field
          label={cs.firstIssue}
          value={locked ? isoToText(row.first_issue_date) : firstIssue}
          placeholder="GG.AA.YYYY"
          editable={!locked}
          onChangeText={setFirstIssue}
          testID="cd-first-issue"
        />
        {errorText(firstIssueError)}
        <SwitchRow
          label={cs.printBand}
          help={cs.printBandHelp}
          value={active}
          onChange={setActive}
          disabled={!active && !ready}
          testID="cd-print-band"
        />
        <Field
          label={`${cs.note} *`}
          placeholder={cs.auditNotePlaceholder}
          value={note}
          onChangeText={setNote}
          multiline
          testID="cd-output-note"
        />
        <Button
          title={cs.save}
          onPress={() => void save()}
          disabled={!canSave}
          loading={saveRun.busy}
          testID="cd-output-save"
        />

        <Text style={styles.heading}>{cs.revisions}</Text>
        {row.revisions.length === 0 ? (
          <Text style={styles.muted}>{cs.revisionsEmpty}</Text>
        ) : (
          row.revisions.map((revision) => (
            <Card key={revision.id} style={styles.card} testID={`cd-revision-${revision.id}`}>
              <View style={styles.badges}>
                <Text style={styles.title}>{cs.revNo(revision.revision_no)}</Text>
                {revision.doc_code ? <Mono>{revision.doc_code}</Mono> : null}
              </View>
              <Text style={styles.muted}>
                {cs.colEffective}: {formatDate(revision.revision_date)}
              </Text>
              <Text style={styles.body}>{revision.change_note}</Text>
              <Text style={styles.muted}>
                {cs.colApprover}: {revision.approved_by_name} · {formatDate(revision.approved_on)}
              </Text>
              <Text style={styles.muted}>
                {cs.colEntered}: {revision.created_by_name} · {formatDate(revision.created_at)}
              </Text>
            </Card>
          ))
        )}

        <Text style={styles.heading}>
          {nextNumber === null ? cs.firstRevision : cs.newRevision(revisionLabel)}
        </Text>
        {!locked ? (
          <Text style={hasDoc ? styles.muted : [styles.muted, { color: colors.warning }]}>
            {hasDoc ? cs.firstRevisionWithDoc : cs.firstRevisionNeedsDoc}
          </Text>
        ) : null}
        {revisionRun.error ? <Notice tone="error">{revisionRun.error}</Notice> : null}
        {nextNumber === null ? (
          <>
            <Field
              label={cs.firstRevisionNo}
              value={firstNumberText}
              keyboardType="number-pad"
              maxLength={2}
              onChangeText={setFirstNumberText}
              testID="cd-rev-number"
            />
            <Text style={styles.muted}>{cs.firstRevisionNoHelp}</Text>
          </>
        ) : null}
        {locked ? (
          <>
            <Field
              label={`${cs.docCode} *`}
              value={revisionCode}
              maxLength={32}
              autoCapitalize="characters"
              onChangeText={(text) => setRevisionCode(text.toUpperCase())}
              testID="cd-rev-doc-code"
            />
            {errorText(revisionCodeError)}
            <Field
              label={`${cs.firstIssue} *`}
              value={revisionIssue}
              placeholder="GG.AA.YYYY"
              onChangeText={setRevisionIssue}
              testID="cd-rev-first-issue"
            />
            {errorText(revisionIssueError)}
          </>
        ) : null}
        <Field
          label={`${cs.effectiveDate} *`}
          value={revisionDate}
          placeholder="GG.AA.YYYY"
          onChangeText={setRevisionDate}
          testID="cd-rev-date"
        />
        {errorText(revisionDateError)}
        <Field
          label={`${cs.approver} *`}
          value={approver}
          maxLength={150}
          onChangeText={setApprover}
          testID="cd-rev-approver"
        />
        <Field
          label={`${cs.approvedOn} *`}
          value={approvedOn}
          placeholder="GG.AA.YYYY"
          onChangeText={setApprovedOn}
          testID="cd-rev-approved-on"
        />
        <Text style={approvedOnError ? [styles.muted, styles.danger] : styles.muted}>
          {approvedOnError || cs.approvalHelp}
        </Text>
        <Field
          label={`${cs.changeNote} *`}
          value={changeNote}
          onChangeText={setChangeNote}
          multiline
          testID="cd-rev-change"
        />
        <Button
          title={cs.addRevision}
          variant="secondary"
          onPress={() => setConfirming(true)}
          disabled={!canAdd}
          testID="cd-rev-add"
        />
      </SheetBody>
      <ConfirmSheet
        visible={confirming}
        title={cs.outputTitle(row.label)}
        body={cs.revisionConfirm}
        confirm={cs.addRevision}
        busy={revisionRun.busy}
        onConfirm={() => void addRevision()}
        onClose={() => setConfirming(false)}
        testID="cd-rev-confirm"
      />
    </Sheet>
  );
}

// --- kod göçü -------------------------------------------------------------------------------

function BackupNotice({
  onSessionLost,
  onOpenStatus,
}: {
  onSessionLost: Lost;
  onOpenStatus: () => void;
}) {
  const status = useLoad(getSystemStatus, onSessionLost);
  const backups = (status.data?.runs ?? []).filter((run) => run.kind === "backup");
  const latest = backups[0];
  const recent = backups.some(
    (run) =>
      run.status === "ok" &&
      // Yaş, durumun yüklendiği ana göre (render saf kalsın).
      (status.loadedAt?.getTime() ?? 0) - new Date(run.finished_at).getTime() <= BACKUP_MAX_AGE_MS,
  );
  const stale = Boolean(status.data) && !recent;
  return (
    <View testID="cd-backup">
      <Notice tone={stale ? "error" : "warning"}>
        {[
          cs.migrationBackup,
          status.error
            ? cs.backupError(status.error)
            : status.data
              ? latest
                ? cs.lastBackup(formatDateTime(latest.finished_at), latest.status_display)
                : cs.noBackup
              : "",
          stale ? cs.backupStale : "",
        ]
          .filter(Boolean)
          .join("\n")}
      </Notice>
      <Button
        title={cs.backupLink}
        variant="secondary"
        icon="server-outline"
        onPress={onOpenStatus}
        testID="cd-backup-link"
      />
    </View>
  );
}

function MigrationRuns({
  runs,
  onRevert,
}: {
  runs: CodeMigrationRun[];
  onRevert?: (run: CodeMigrationRun) => void;
}) {
  if (!runs.length) return <Text style={styles.muted}>{cs.runsEmpty}</Text>;
  return (
    <>
      {runs.map((run) => (
        <Card key={run.id} style={styles.card} testID={`cd-run-${run.id}`}>
          <View style={styles.badges}>
            <Text style={[styles.title, styles.flex]}>
              {run.label} ({cs.runTitle(run.id)})
            </Text>
            {run.reverted ? <Badge text={cs.reverted} /> : null}
          </View>
          <Text style={styles.body}>
            {cs.runKind[run.kind]} · {cs.runCount(run.count)}
          </Text>
          <Text style={styles.muted}>
            {formatDateTime(run.created_at)} · {run.created_by_name}
          </Text>
          {run.note ? <Text style={styles.body}>{run.note}</Text> : null}
          {onRevert && run.kind === "apply" && !run.reverted ? (
            <View style={styles.actions}>
              <Button
                title={cs.revert}
                variant="secondary"
                icon="arrow-undo-outline"
                onPress={() => onRevert(run)}
                testID={`cd-revert-${run.id}`}
              />
            </View>
          ) : null}
        </Card>
      ))}
    </>
  );
}

function RecodeSection({
  types,
  onSessionLost,
  onOpenStatus,
}: {
  types: CodeTypeRow[];
  onSessionLost: Lost;
  onOpenStatus: () => void;
}) {
  const options = types.filter((row) => row.kind === "master" && !row.free);
  const [key, setKey] = useState<string | null>(null);
  const [onlyChanges, setOnlyChanges] = useState(true);
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [reverting, setReverting] = useState<CodeMigrationRun | null>(null);
  const [done, setDone] = useState("");
  const loadPreview = useMemo(() => (key ? () => previewRecode(key) : null), [key]);
  const preview = useLoad(loadPreview, onSessionLost);
  const loadRuns = useCallback(() => listRecodeRuns(), []);
  const runs = useLoad(loadRuns, onSessionLost);
  const apply = useRun(onSessionLost);

  const plan = preview.data;
  const rows = plan ? plan.rows.filter((row) => !onlyChanges || row.action !== "keep") : [];
  const label = options.find((option) => option.key === key)?.label ?? "";

  async function applyNow() {
    if (!key || !plan) return;
    const run = await apply.run(() => applyRecode(key, plan.checksum, note));
    setConfirming(false);
    if (run) {
      setDone(cs.migrationDone(run.count));
      setNote("");
      runs.reload();
    }
    preview.reload();
  }

  return (
    <View style={styles.gap}>
      <Text style={styles.muted}>{cs.migrationIntro}</Text>
      {done ? <Success>{done}</Success> : null}
      {apply.error ? <Notice tone="error">{apply.error}</Notice> : null}
      <Text style={styles.label}>{cs.migrationType}</Text>
      <View style={styles.chips}>
        {options.map((option) => (
          <Chip
            key={option.key}
            label={option.label}
            selected={key === option.key}
            onPress={() => {
              setKey(option.key);
              setNote("");
              setDone("");
            }}
            testID={`cd-recode-type-${option.key}`}
          />
        ))}
      </View>
      <SwitchRow
        label={cs.onlyChanges}
        value={onlyChanges}
        onChange={setOnlyChanges}
        testID="cd-only-changes"
      />
      {preview.error ? <Notice tone="error">{preview.error}</Notice> : null}
      {plan && !preview.loading ? (
        plan.change_count === 0 && rows.length === 0 ? (
          <Text style={styles.muted}>{cs.migrationNothing}</Text>
        ) : (
          <View style={styles.gap}>
            <Text style={styles.title} testID="cd-recode-summary">
              {cs.migrationSummary(plan.change_count, plan.keep_count)}
            </Text>
            {!plan.active ? <Text style={styles.muted}>{cs.migrationInactiveScheme}</Text> : null}
            {rows.map((row) => (
              <Card key={row.id} style={styles.card} testID={`cd-recode-row-${row.id}`}>
                <View style={styles.badges}>
                  <Text style={[styles.title, styles.flex]}>
                    {row.label}
                    {!row.is_active ? ` (${cs.inactiveRecord})` : ""}
                  </Text>
                  <Badge text={cs.action[row.action]} tone={ACTION_TONES[row.action]} />
                </View>
                <Text style={styles.body}>
                  {cs.colOld}: <Text style={local.mono}>{row.old}</Text>
                </Text>
                <Text style={styles.body}>
                  {cs.colNew}: <Text style={local.mono}>{row.new}</Text>
                </Text>
                {row.problem ? (
                  <Text style={[styles.muted, styles.danger]}>{row.problem}</Text>
                ) : null}
              </Card>
            ))}
            {plan.change_count === 0 ? (
              <Text style={plan.problem_count > 0 ? [styles.body, styles.danger] : styles.muted}>
                {plan.problem_count > 0 ? cs.migrationProblem : cs.migrationNothing}
              </Text>
            ) : (
              <View style={styles.gap}>
                <BackupNotice onSessionLost={onSessionLost} onOpenStatus={onOpenStatus} />
                <Field
                  label={`${cs.migrationNote} *`}
                  value={note}
                  onChangeText={setNote}
                  multiline
                  testID="cd-recode-note"
                />
                <Button
                  title={cs.migrationApply(plan.change_count)}
                  onPress={() => setConfirming(true)}
                  disabled={!note.trim() || plan.problem_count > 0}
                  testID="cd-recode-apply"
                />
              </View>
            )}
          </View>
        )
      ) : null}
      <Text style={styles.heading}>{cs.runs}</Text>
      {runs.error ? <Notice tone="error">{runs.error}</Notice> : null}
      {runs.data ? <MigrationRuns runs={runs.data.results} onRevert={setReverting} /> : null}
      {plan ? (
        <ConfirmSheet
          visible={confirming}
          title={cs.sections.migration}
          body={cs.migrationConfirm(plan.change_count, label)}
          confirm={cs.migrationApply(plan.change_count)}
          busy={apply.busy}
          onConfirm={() => void applyNow()}
          onClose={() => setConfirming(false)}
          testID="cd-recode-confirm"
        />
      ) : null}
      {reverting ? (
        <RevertSheet
          key={reverting.id}
          run={reverting}
          onClose={() => setReverting(null)}
          onDone={(message) => {
            setReverting(null);
            setDone(message);
            runs.reload();
            preview.reload();
          }}
          onAlready={() => runs.reload()}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </View>
  );
}

function RevertSheet({
  run,
  onClose,
  onDone,
  onAlready,
  onSessionLost,
}: {
  run: CodeMigrationRun;
  onClose: () => void;
  onDone: (message: string) => void;
  onAlready: () => void;
  onSessionLost: Lost;
}) {
  const [note, setNote] = useState("");
  const load = useCallback(() => previewRevert(run.id), [run.id]);
  const plan = useLoad(load, onSessionLost);
  const revert = useRun(onSessionLost);
  const already = plan.data?.already_reverted ?? false;
  useEffect(() => {
    if (already) onAlready();
  }, [already, onAlready]);

  async function submit() {
    const result = await revert.run(() => revertRecode(run.id, note));
    if (result) onDone(cs.revertDone(result.count));
  }

  return (
    <Sheet visible title={cs.revertTitle(run.id)} onClose={onClose} testID="cd-revert-sheet">
      <SheetBody>
        <Text style={styles.muted}>{cs.revertIntro}</Text>
        {plan.error ? <Notice tone="error">{plan.error}</Notice> : null}
        {revert.error ? <Notice tone="error">{revert.error}</Notice> : null}
        {already ? <Notice tone="warning">{cs.alreadyReverted}</Notice> : null}
        {(plan.data?.rows ?? []).map((row) => (
          <Card key={row.id} style={styles.card}>
            <View style={styles.badges}>
              <Text style={[styles.title, styles.flex]}>{row.label}</Text>
              <Badge text={cs.action[row.action]} tone={ACTION_TONES[row.action]} />
            </View>
            <Text style={styles.body}>
              {cs.colOld}: <Text style={local.mono}>{row.old}</Text>
            </Text>
            <Text style={styles.body}>
              {cs.colNew}: <Text style={local.mono}>{row.current}</Text>
            </Text>
          </Card>
        ))}
        <Field
          label={`${cs.revertNote} *`}
          value={note}
          onChangeText={setNote}
          multiline
          testID="cd-revert-note"
        />
        <Button
          title={cs.revertApply(plan.data?.revert_count ?? 0)}
          onPress={() => void submit()}
          loading={revert.busy}
          disabled={!plan.data || already || !note.trim() || plan.data.revert_count === 0}
          testID="cd-revert-apply"
        />
      </SheetBody>
    </Sheet>
  );
}

// --- geçmiş ---------------------------------------------------------------------------------

export function describeRevision(revision: CodeSchemeRevision): string {
  const parts: string[] = [];
  const prefixes = Object.values(revision.type_prefixes);
  if (prefixes.length) parts.push(`${cs.prefix}: ${prefixes.join(", ")}`);
  else if (revision.prefix) parts.push(`${cs.prefix}: ${revision.prefix}`);
  parts.push(`${cs.width}: ${revision.width}`);
  if (revision.year_format) parts.push(`${cs.yearFormat}: ${revision.year_format}`);
  if (revision.date_format) parts.push(`${cs.dateFormat}: ${revision.date_format}`);
  if (!revision.key.startsWith("document.") && !revision.key.startsWith("lot.")) {
    parts.push(revision.is_active ? cs.state.active : cs.state.inactive);
  }
  for (const [prefix, next] of Object.entries(revision.counters)) {
    parts.push(cs.counterSet(prefix, next));
  }
  return parts.join(" · ");
}

function HistorySection({ onSessionLost }: { onSessionLost: Lost }) {
  const [page, setPage] = useState(1);
  const load = useCallback(() => listCodeRevisions(page), [page]);
  const revisions = useLoad(load, onSessionLost);
  const loadRuns = useCallback(() => listRecodeRuns(), []);
  const runs = useLoad(loadRuns, onSessionLost);
  const rows = revisions.data?.results ?? [];
  const pages = Math.max(1, Math.ceil((revisions.data?.count ?? 0) / 50));
  return (
    <View style={styles.gap}>
      <Text style={styles.heading}>{cs.revisionsTitle}</Text>
      {revisions.error ? <Notice tone="error">{revisions.error}</Notice> : null}
      {revisions.data && rows.length === 0 ? (
        <Text style={styles.muted}>{cs.historyEmpty}</Text>
      ) : null}
      {rows.map((revision) => (
        <Card key={revision.id} style={styles.card} testID={`cd-history-${revision.id}`}>
          <Text style={styles.title}>
            {revision.label} ({cs.revision(revision.revision)})
          </Text>
          <Text style={styles.muted}>
            {formatDateTime(revision.changed_at)} · {revision.changed_by_name}
          </Text>
          <Text style={styles.body}>{describeRevision(revision)}</Text>
          {revision.note ? <Text style={styles.body}>{revision.note}</Text> : null}
        </Card>
      ))}
      {pages > 1 ? (
        <View style={styles.actions}>
          <Button
            title="‹"
            variant="secondary"
            disabled={page <= 1}
            onPress={() => setPage(page - 1)}
            testID="cd-history-prev"
          />
          <Text style={[styles.body, local.pageLabel]}>
            {page} / {pages}
          </Text>
          <Button
            title="›"
            variant="secondary"
            disabled={page >= pages}
            onPress={() => setPage(page + 1)}
            testID="cd-history-next"
          />
        </View>
      ) : null}
      <Text style={styles.heading}>{cs.runs}</Text>
      <Text style={styles.muted}>{cs.runsHistoryHelp}</Text>
      {runs.error ? <Notice tone="error">{runs.error}</Notice> : null}
      {runs.data ? <MigrationRuns runs={runs.data.results} /> : null}
    </View>
  );
}

// --- ekran ----------------------------------------------------------------------------------

/** Sistem > Kodlama sistematiği (yalnız admin). */
export function CodingScreen({
  user: _user,
  onBack,
  onSessionLost,
  onOpenStatus,
}: {
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: Lost;
  onOpenStatus: () => void;
}) {
  const [section, setSection] = useState<Section>("master");
  const [editing, setEditing] = useState<CodeTypeRow | null>(null);
  const [done, setDone] = useState("");
  const loadTypes = useCallback(() => listCodeTypes(), []);
  const types = useLoad(loadTypes, onSessionLost);
  const rows = types.data ?? [];
  const typeSection = section === "master" || section === "documents" || section === "lots";

  return (
    <Screen
      title="Kodlama sistematiği"
      subtitle="Sistem"
      onBack={onBack}
      withNav={false}
      refreshing={typeSection ? types.loading : false}
      onRefresh={typeSection ? types.reload : undefined}
    >
      <Card style={styles.card}>
        <Text style={styles.muted}>{cs.intro}</Text>
        <Text style={styles.muted}>{cs.iso}</Text>
      </Card>
      <View style={styles.chips}>
        {SECTIONS.map((key) => (
          <Chip
            key={key}
            label={cs.sections[key]}
            selected={section === key}
            onPress={() => {
              setSection(key);
              setDone("");
            }}
            testID={`cd-section-${key}`}
          />
        ))}
      </View>
      {typeSection && types.error ? <Notice tone="error">{types.error}</Notice> : null}
      {typeSection && done ? <Success>{done}</Success> : null}
      {section === "master" && types.data ? (
        <TypeCards
          rows={rows.filter((row) => row.kind === "master" || row.kind === "standard")}
          onEdit={setEditing}
        />
      ) : null}
      {section === "documents" && types.data ? (
        <>
          <TypeCards
            rows={rows.filter((row) => row.kind === "document")}
            lastLabel={cs.colLastYear}
            onEdit={setEditing}
          />
          <Text style={styles.muted}>{cs.lockedHelp}</Text>
        </>
      ) : null}
      {section === "lots" && types.data ? (
        <TypeCards
          rows={rows.filter((row) => row.kind === "lot")}
          lastLabel={cs.colLastToday}
          onEdit={setEditing}
        />
      ) : null}
      {section === "gs1" ? <Gs1Section onSessionLost={onSessionLost} /> : null}
      {section === "outputs" ? <OutputsSection onSessionLost={onSessionLost} /> : null}
      {section === "migration" && types.data ? (
        <RecodeSection types={rows} onSessionLost={onSessionLost} onOpenStatus={onOpenStatus} />
      ) : null}
      {section === "history" ? <HistorySection onSessionLost={onSessionLost} /> : null}
      {editing ? (
        <CodeSchemeSheet
          key={editing.key}
          row={editing}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setEditing(null);
            setDone(cs.saved(saved.label));
            types.reload();
          }}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

const local = StyleSheet.create({
  sheetBody: { gap: 12, paddingBottom: 8 },
  mono: { fontFamily: "monospace" },
  bold: { fontWeight: "700", color: colors.text },
  preview: {
    gap: 4,
    padding: 12,
    borderRadius: radius.field,
    backgroundColor: colors.surfaceHigh,
  },
  previewError: { borderWidth: 1, borderColor: colors.danger },
  pageLabel: { alignSelf: "center" },
});
