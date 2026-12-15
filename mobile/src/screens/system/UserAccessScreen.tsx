// Sistem › Kullanıcılar › Yetkiler (yalnız admin; web'deki UserAccessPage): kişinin rolleri, hassas
// verileri ve modül yetkileri; Geçmiş. Hesap web'le aynı saf modüldedir (matrix.ts); kaydetmeden
// önce sunucunun ön izlemesi (dry_run) ve gerekçe istenir. Web'deki gibi telefon düzeninde her
// bölüm bir kart, üç düzey yan yana düğmedir; sütun onay kutuları web'de kalır.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import {
  ROLES,
  fetchUserAccess,
  fetchUserAccessHistory,
  HISTORY_PAGE_SIZE,
  saveUserAccess,
  type AccessSaveInput,
  type AccessSaveResult,
  type Role,
  type SavedOverride,
  type UserAccess,
} from "../../api/access";
import { ApiError, errorMessage, isUnauthenticated } from "../../api/client";
import { Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Empty, Field, Notice, Success } from "../../components/ui";
import { formatDateTime } from "../../format";
import { roleLabel } from "../../strings";
import { colors, radius } from "../../theme";
import { useLoad } from "../../useLoad";
import { styles } from "../maintenance/shared";
import { Badge } from "../quality/badges";
import {
  ACCESS_CATALOG_HASH,
  LEVEL_LABELS,
  MODULES,
  SECTIONS,
  type AccessLevel,
} from "./access.gen";
import { END_REASONS, RECORD_NOUNS, ua } from "./accessStrings";
import {
  GRANT_LEVELS,
  cellId,
  cellInfo,
  cleanIneffective,
  defaultLetters,
  diff,
  hasLetter,
  ineffectiveCount,
  isClickable,
  joinTr,
  moduleLabel,
  openRecordsKey,
  openRecordsReaders,
  overridesFrom,
  parseCellId,
  previewAccess,
  readThroughNotes,
  removeAllInModule,
  resetAll,
  resetModule,
  section,
  settle,
  toggle,
  toOverrides,
  viewOnlyModule,
  type CellInfo,
  type Draft,
  type Letters,
  type Note,
} from "./matrix";
import { describeAccess } from "./SystemScreens";

type Lost = (error: unknown) => void;

/** Menüde yalnız ayarı olan bölümler (web'deki auth/access.ts PANEL_ONLY_SECTIONS). */
const PANEL_ONLY_SECTIONS = new Set([
  "golive.settings",
  "maintenance.cleanings",
  "personnel.settings",
  "sales.shipped_lots",
]);

/** Modül menüde görünür mü (web'deki moduleVisible): ekranı olan bölümlerinden birinde Görür. */
export function moduleVisibleFor(roles: readonly string[], letters: Letters, moduleKey: string) {
  const module = MODULES.find((item) => item.key === moduleKey);
  if (!module) return false;
  const admin = roles.includes("admin");
  return module.sections.some((key) => {
    const meta = SECTIONS[key];
    if (meta.kind !== "section" || PANEL_ONLY_SECTIONS.has(key)) return false;
    return admin ? meta.levels.includes("view") : /[v]/.test(letters[key] ?? "");
  });
}

function baseDraft(data: UserAccess): Draft {
  return {
    roles: [...data.roles],
    overrides: overridesFrom(data.overrides.filter((row) => row.known)),
  };
}

function searchText(key: string): string {
  const meta = section(key)!;
  const module = MODULES.find((item) => item.key === meta.module);
  return [module?.label ?? "", meta.label, ...Object.values(meta.help)]
    .join(" ")
    .toLocaleLowerCase("tr");
}

function helpText(key: string): string {
  const meta = section(key);
  if (!meta) return "";
  return Object.entries(meta.help)
    .map(([level, text]) => `${LEVEL_LABELS[level as AccessLevel]}: ${text}`)
    .join(" ");
}

function stateText(info: CellInfo): string {
  if (info.state === "role")
    return info.sources.length ? `${ua.states.role} (${info.sources.join(", ")})` : ua.states.role;
  if (info.state === "locked" && info.lockReason)
    return `${ua.states.locked} (${ua.lockReasons[info.lockReason]})`;
  return ua.states[info.state];
}

function ineffectiveText(info: CellInfo): string | null {
  if (!info.ineffective) return null;
  if (info.ineffective === "redundant")
    return info.state === "revoked" ? ua.ineffective.redundantRevoke : ua.ineffective.redundant;
  return ua.ineffective[info.ineffective];
}

function detailText(info: CellInfo, saved: SavedOverride | undefined): string {
  const parts: string[] = [];
  if (info.state === "role" && info.sources.length)
    parts.push(
      info.sources.length === 1 && info.sources[0] === "Herkes"
        ? ua.everyoneSource
        : ua.fromRole(info.sources.join(", ")),
    );
  else parts.push(stateText(info));
  const why = ineffectiveText(info);
  if (why) parts.push(why);
  if (saved && !info.dirty)
    parts.push(
      ua.savedBy(formatDateTime(saved.created_at), saved.created_by_name ?? ua.system, saved.note),
    );
  return parts.join(" · ");
}

const CELL_COLORS: Record<CellInfo["state"], string> = {
  role: "#4dabf7",
  granted: colors.accent,
  revoked: colors.danger,
  none: colors.muted,
  locked: colors.muted,
  absent: colors.muted,
};

const CELL_ICON: Partial<Record<CellInfo["state"], string>> = {
  role: "✓ ",
  granted: "+ ",
  revoked: "− ",
  locked: "🔒 ",
};

interface RowProps {
  draft: Draft;
  saved: ReadonlyMap<string, "grant" | "revoke">;
  savedRows: ReadonlyMap<string, SavedOverride>;
  defaults: Letters;
  preview: Letters;
  notes: Note[];
  effects: Record<string, string[]>;
  readOnly: boolean;
  onToggle: (key: string, level: AccessLevel) => void;
  onDetail: (title: string, text: string) => void;
}

function rowNotes(key: string, props: RowProps): { text: string; error?: boolean }[] {
  const meta = section(key)!;
  const items: { text: string; error?: boolean }[] = props.notes
    .filter((note) => note.key === key)
    .map((note) => ({ text: note.text, error: note.error }));
  if (meta.kind === "open_records") {
    if (!hasLetter(props.preview, key, "read")) {
      const readers = openRecordsReaders(props.preview, meta.module);
      items.push({ text: readers.length > 0 ? ua.stillReads(joinTr(readers)) : ua.noLongerReads });
      const effects = props.effects[meta.module] ?? [];
      if (effects.length > 0) items.push({ text: ua.affectedScreens(effects.join(" ")) });
    }
    return items;
  }
  for (const text of readThroughNotes(props.preview, key, RECORD_NOUNS)) items.push({ text });
  if (meta.read === "open" && !hasLetter(props.preview, key, "view")) {
    const records = openRecordsKey(meta.module);
    if (records && hasLetter(props.preview, records, "read")) items.push({ text: ua.openReadNote });
  }
  return items;
}

function Dot() {
  return (
    <View
      accessibilityElementsHidden
      style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.warning }}
    />
  );
}

function SectionCard({ sectionKey, props }: { sectionKey: string; props: RowProps }) {
  const meta = section(sectionKey)!;
  const help = helpText(sectionKey);
  const notes = rowNotes(sectionKey, props);
  let body;
  if (meta.kind === "open_records") {
    const id = cellId(sectionKey, "read");
    const closed = props.draft.overrides.get(id) === "revoke";
    const dirty = props.draft.overrides.get(id) !== props.saved.get(id);
    const text = closed ? ua.openRecordsClosed : ua.openRecordsOpen;
    body = (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${moduleLabel(meta.module)}: ${ua.openRecords} — ${text}${dirty ? ua.unsaved : ""}`}
        accessibilityState={{ disabled: props.readOnly, selected: !closed }}
        disabled={props.readOnly}
        onPress={() => props.onToggle(sectionKey, "read")}
        testID={`ua-cell-${sectionKey}-read`}
        style={({ pressed }) => [
          {
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            padding: 10,
            borderRadius: radius.field,
            borderWidth: 1,
            borderColor: closed ? colors.danger : colors.border,
          },
          pressed && styles.pressed,
        ]}
      >
        <Text style={[styles.body, styles.flex, { color: closed ? colors.danger : colors.text }]}>
          {text}
        </Text>
        {dirty ? <Dot /> : null}
      </Pressable>
    );
  } else {
    body = (
      <View style={{ flexDirection: "row", gap: 6 }}>
        {GRANT_LEVELS.map((level) => {
          const info = cellInfo(
            props.draft,
            props.saved,
            sectionKey,
            level,
            props.defaults,
            props.preview,
          );
          const levelLabel = LEVEL_LABELS[level];
          if (info.state === "absent")
            return (
              <View
                key={level}
                accessibilityLabel={`${meta.label}: ${levelLabel} — ${ua.states.absent}`}
                style={{ flex: 1, alignItems: "center", padding: 8 }}
              >
                <Text style={styles.muted}>{levelLabel}</Text>
                <Text style={styles.muted}>—</Text>
              </View>
            );
          const why = ineffectiveText(info);
          const label = `${meta.label}: ${levelLabel} — ${stateText(info)}${why ? ` · ${why}` : ""}${info.dirty ? ua.unsaved : ""}`;
          const color = CELL_COLORS[info.state];
          const disabled = props.readOnly || !isClickable(info);
          return (
            <Pressable
              key={level}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={() => props.onToggle(sectionKey, level)}
              onLongPress={() =>
                props.onDetail(
                  `${meta.label}: ${levelLabel}`,
                  detailText(info, props.savedRows.get(cellId(sectionKey, level))),
                )
              }
              testID={`ua-cell-${sectionKey}-${level}`}
              style={({ pressed }) => [
                {
                  flex: 1,
                  padding: 8,
                  gap: 2,
                  borderRadius: radius.field,
                  borderWidth: 1,
                  borderColor: info.state === "none" ? colors.border : color,
                  opacity: disabled && !props.readOnly ? 0.6 : 1,
                },
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.row}>
                <Text style={[styles.muted, styles.flex]} numberOfLines={1}>
                  {levelLabel}
                </Text>
                {info.dirty ? <Dot /> : null}
              </View>
              <Text style={{ color, fontWeight: "600" }} numberOfLines={2}>
                {CELL_ICON[info.state] ?? ""}
                {ua.states[info.state]}
                {why ? " ⚠" : ""}
              </Text>
            </Pressable>
          );
        })}
      </View>
    );
  }
  return (
    <View style={{ gap: 6 }} testID={`ua-section-${sectionKey}`}>
      <Pressable
        disabled={!help}
        onPress={() => props.onDetail(meta.label, help)}
        accessibilityRole={help ? "button" : undefined}
        accessibilityHint={help || undefined}
      >
        <Text style={styles.title}>
          {meta.label}
          {help ? <Text style={styles.muted}> ⓘ</Text> : null}
        </Text>
      </Pressable>
      {body}
      {notes.map((note) => (
        <Text key={note.text} style={note.error ? styles.danger : styles.muted}>
          {note.text}
        </Text>
      ))}
    </View>
  );
}

function ModuleCard({
  moduleKey,
  keys,
  open,
  inMenu,
  overrideCount,
  props,
  onToggleOpen,
  onBulk,
}: {
  moduleKey: string;
  keys: string[];
  open: boolean;
  inMenu: boolean;
  overrideCount: number;
  props: RowProps;
  onToggleOpen: () => void;
  onBulk: (action: "reset" | "viewOnly" | "removeAll") => void;
}) {
  const module = MODULES.find((item) => item.key === moduleKey)!;
  return (
    <Card style={styles.gap} testID={`ua-module-${moduleKey}`}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={onToggleOpen}
        testID={`ua-module-toggle-${moduleKey}`}
        style={styles.row}
      >
        <Text style={[styles.heading, styles.flex]}>
          {open ? "▾ " : "▸ "}
          {module.label}
        </Text>
      </Pressable>
      <View style={styles.badges}>
        {module.menu ? (
          <Badge text={inMenu ? ua.inMenu : ua.notInMenu} tone={inMenu ? "accent" : "neutral"} />
        ) : null}
        {overrideCount > 0 ? <Badge text={ua.overrideCount(overrideCount)} tone="warning" /> : null}
      </View>
      {open ? (
        <>
          {!props.readOnly ? (
            <View style={styles.actions}>
              <Button
                title={ua.resetModule}
                variant="secondary"
                onPress={() => onBulk("reset")}
                testID={`ua-bulk-reset-${moduleKey}`}
              />
              <Button
                title={ua.viewOnly}
                variant="secondary"
                onPress={() => onBulk("viewOnly")}
                testID={`ua-bulk-view-${moduleKey}`}
              />
              <Button
                title={ua.removeAll}
                variant="secondary"
                onPress={() => onBulk("removeAll")}
                testID={`ua-bulk-remove-${moduleKey}`}
              />
            </View>
          ) : null}
          {keys.map((key) => (
            <SectionCard key={key} sectionKey={key} props={props} />
          ))}
        </>
      ) : null}
    </Card>
  );
}

function SaveSummarySheet({
  userId,
  input,
  name,
  onClose,
  onSaved,
  onReload,
  onSessionLost,
}: {
  userId: number;
  input: Omit<AccessSaveInput, "note" | "dry_run"> | null;
  name: string;
  onClose: () => void;
  onSaved: (result: AccessSaveResult) => void;
  onReload: () => void;
  onSessionLost: Lost;
}) {
  // Pencere her kayıt denemesinde yeniden kurulur (çağıran `key` verir).
  const [result, setResult] = useState<AccessSaveResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ code: string; text: string } | null>(null);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState("");
  const [busy, setBusy] = useState(false);

  const fail = useCallback(
    (err: unknown) => {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError({ code: err instanceof ApiError ? err.code : "", text: errorMessage(err) });
    },
    [onSessionLost],
  );

  useEffect(() => {
    if (!input) return;
    let alive = true;
    saveUserAccess(userId, { ...input, dry_run: true })
      .then((preview) => alive && setResult(preview))
      .catch((err: unknown) => alive && fail(err))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [input, userId, fail]);

  async function confirm() {
    if (!input) return;
    const trimmed = note.trim();
    if (trimmed.length < 5) {
      setNoteError(ua.noteRequired);
      return;
    }
    setNoteError("");
    setBusy(true);
    setError(null);
    try {
      onSaved(await saveUserAccess(userId, { ...input, note: trimmed }));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  const cell = (c: { key: string; level: AccessLevel }) =>
    describeAccess(c.key, c.level) ?? `${c.key} (${c.level})`;
  const rolesText = (roles: readonly string[]) =>
    roles.length ? roles.map(roleLabel).join(", ") : ua.noRoles;
  const changed = result?.access;
  const list = (title: string, items: string[]) =>
    items.length ? (
      <View style={{ gap: 2 }}>
        <Text style={styles.label}>{title}</Text>
        {items.map((item) => (
          <Text key={item} style={styles.body}>
            • {item}
          </Text>
        ))}
      </View>
    ) : null;

  return (
    <Sheet visible={input !== null} title={ua.summaryTitle} onClose={onClose} testID="ua-summary">
      <View style={styles.gap}>
        {loading ? <Text style={styles.muted}>{ua.summaryLoading}</Text> : null}
        {result ? (
          <>
            {result.roles.before.join() !== result.roles.after.join() ? (
              <View>
                <Text style={styles.label}>{ua.rolesChange}</Text>
                <Text style={styles.body}>
                  {rolesText(result.roles.before)} → {rolesText(result.roles.after)}
                </Text>
              </View>
            ) : null}
            {list(ua.granted, changed!.granted.map(cell))}
            {list(ua.removed, changed!.removed.map(cell))}
            {list(
              ua.ended,
              result.overrides.ended.map((row) => `${END_REASONS[row.reason]}: ${cell(row)}`),
            )}
            {!changed!.granted.length && !changed!.removed.length ? (
              <Text style={styles.muted}>{ua.noEffect}</Text>
            ) : null}
            {result.warnings.length ? (
              <Notice tone="warning">
                {[ua.warnings, ...result.warnings.map((w) => `• ${w.text}`)].join("\n")}
              </Notice>
            ) : null}
            <Field
              label={ua.note}
              value={note}
              onChangeText={setNote}
              placeholder={ua.notePlaceholder}
              maxLength={1000}
              multiline
              testID="ua-note"
            />
            {noteError ? <Text style={styles.danger}>{noteError}</Text> : null}
          </>
        ) : null}
        {error ? <Notice tone="error">{error.text}</Notice> : null}
        {error?.code === "access_changed" ? (
          <Button title={ua.reloadPage} variant="secondary" onPress={onReload} testID="ua-reload" />
        ) : null}
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button title={ua.discard} variant="secondary" onPress={onClose} />
          </View>
          <View style={styles.flex}>
            <Button
              title={ua.confirmSave}
              onPress={() => void confirm()}
              loading={busy}
              disabled={!result || !result.changed || error?.code === "access_changed"}
              testID="ua-confirm"
            />
          </View>
        </View>
      </View>
    </Sheet>
  );
}

function AccessHistory({ userId, onSessionLost }: { userId: number; onSessionLost: Lost }) {
  const [page, setPage] = useState(1);
  const load = useCallback(() => fetchUserAccessHistory(userId, page), [userId, page]);
  const history = useLoad(load, onSessionLost);
  const rows = history.data?.results ?? [];
  const pages = Math.max(1, Math.ceil((history.data?.count ?? 0) / HISTORY_PAGE_SIZE));
  const cell = (key: string, level: AccessLevel) =>
    describeAccess(key, level) ?? `${key} (${level})`;
  const rolesText = (roles: readonly string[]) =>
    roles.length ? roles.map(roleLabel).join(", ") : ua.noRoles;
  return (
    <View style={styles.gap}>
      {history.error ? <Notice tone="error">{history.error}</Notice> : null}
      {history.data && rows.length === 0 ? (
        <Empty icon="time-outline" text={ua.historyEmpty} />
      ) : null}
      {rows.map((entry) => (
        <Card key={entry.id} style={{ gap: 4 }} testID={`ua-history-${entry.id}`}>
          <Text style={styles.muted}>
            {formatDateTime(entry.timestamp)} · {entry.actor_name ?? ua.system}
          </Text>
          {entry.note ? (
            <Text style={[styles.body, { fontStyle: "italic" }]}>“{entry.note}”</Text>
          ) : null}
          {entry.roles ? (
            <Text style={styles.body}>
              {ua.historyRoles(rolesText(entry.roles.before), rolesText(entry.roles.after))}
            </Text>
          ) : null}
          {entry.lines.map((line, index) => {
            const text = cell(line.key, line.level);
            return (
              <Text key={index} style={styles.body}>
                {line.kind === "granted"
                  ? ua.historyGranted(text)
                  : line.kind === "revoked"
                    ? ua.historyRevoked(text)
                    : ua.historyEnded(
                        line.reason_label || (line.reason ? END_REASONS[line.reason] : "") || "",
                        text,
                      )}
              </Text>
            );
          })}
        </Card>
      ))}
      {pages > 1 ? (
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button
              title="‹"
              variant="secondary"
              disabled={page <= 1}
              onPress={() => setPage(page - 1)}
            />
          </View>
          <Text style={styles.body}>
            {page} / {pages}
          </Text>
          <View style={styles.flex}>
            <Button
              title="›"
              variant="secondary"
              disabled={page >= pages}
              onPress={() => setPage(page + 1)}
              testID="ua-history-next"
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

export function UserAccessScreen({
  id,
  initialHistory = false,
  onBack,
  onSessionLost,
}: {
  id: number;
  initialHistory?: boolean;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const [tab, setTab] = useState<"access" | "history">(initialHistory ? "history" : "access");
  const load = useCallback(() => fetchUserAccess(id), [id]);
  const query = useLoad(load, onSessionLost);
  const [source, setSource] = useState<UserAccess | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [expanded, setExpanded] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [search, setSearch] = useState("");
  const [onlyPersonal, setOnlyPersonal] = useState(false);
  const [saving, setSaving] = useState<Omit<AccessSaveInput, "note" | "dry_run"> | null>(null);
  const [detail, setDetail] = useState<{ title: string; text: string } | null>(null);
  const [message, setMessage] = useState("");

  const base = useMemo(() => (source ? baseDraft(source) : null), [source]);
  const changes = base && draft ? diff(base, draft) : null;
  const dirty = Boolean(changes && changes.count > 0);

  const adopt = useCallback((data: UserAccess) => {
    setSource(data);
    setDraft(baseDraft(data));
    setNotes([]);
  }, []);

  // Yeni veri gelince taslak boşsa ya da değişmemişse benimsenir (web'deki gibi çizim sırasında);
  // değişmişse taslak korunur ve eşzamanlı değişiklik uyarısı çıkar.
  const data = query.data;
  if (data && data !== source && (!source || !dirty)) adopt(data);
  const stale = Boolean(data && source && dirty && data.version !== source.version);

  const savedRows = useMemo(
    () =>
      new Map<string, SavedOverride>(
        (source?.overrides ?? []).map((row) => [cellId(row.key, row.level), row]),
      ),
    [source],
  );
  const savedIneffective = useMemo(
    () =>
      new Set(
        (source?.overrides ?? [])
          .filter((row) => row.ineffective)
          .map((row) => `${cellId(row.key, row.level)}|${row.effect}`),
      ),
    [source],
  );
  const defaults = useMemo(() => (draft ? defaultLetters(draft.roles) : {}), [draft]);
  const preview = useMemo(
    () => (draft ? previewAccess(draft.roles, draft.overrides) : {}),
    [draft],
  );

  if (!source || !draft || !base || !changes) {
    return (
      <Screen title={ua.tabAccess} subtitle={sxTitle} onBack={onBack} withNav={false}>
        {query.error ? <Notice tone="error">{query.error}</Notice> : null}
      </Screen>
    );
  }

  const user = source.user;
  const name = user.full_name.trim() || user.username;
  const adminTarget = user.is_superuser || draft.roles.includes("admin");
  const readOnly = source.is_self;
  const catalogStale = source.catalog_hash !== ACCESS_CATALOG_HASH;
  const unknownRows = source.overrides.filter((row) => !row.known);
  const kvkkGrants = [...base.overrides].some(
    ([idText, effect]) =>
      effect === "grant" && Boolean(section(parseCellId(idText).key)?.restrictedToRole),
  );

  function change(next: Draft, rowNotes: Note[] = [], keys: string[] = []) {
    const settled = settle(next, base!.overrides);
    setDraft(settled.draft);
    setMessage("");
    setNotes((current) => [
      ...current.filter((note) => !keys.includes(note.key)),
      ...rowNotes,
      ...settled.notes,
    ]);
  }

  function onToggle(key: string, level: AccessLevel) {
    const result = toggle(draft!, key, level, base!.overrides);
    change(result.draft, result.notes, [key]);
  }

  function onBulk(moduleKey: string, action: "reset" | "viewOnly" | "removeAll") {
    const next =
      action === "reset"
        ? resetModule(draft!, moduleKey)
        : action === "viewOnly"
          ? viewOnlyModule(draft!, moduleKey)
          : removeAllInModule(draft!, moduleKey);
    const keys = MODULES.find((item) => item.key === moduleKey)?.sections ?? [];
    change(next, [], [...keys]);
  }

  function setRoles(roles: Role[]) {
    change({ ...draft!, roles });
  }

  function startSave() {
    const rolesChanged = changes!.rolesAdded.length > 0 || changes!.rolesRemoved.length > 0;
    setSaving({
      version: source!.version,
      ...(rolesChanged ? { roles: draft!.roles } : {}),
      overrides: toOverrides(adminTarget ? base!.overrides : draft!.overrides),
    });
  }

  function onSaved(result: AccessSaveResult) {
    setSaving(null);
    if (result.matrix) adopt(result.matrix);
    else query.reload();
    setMessage(ua.saved(name));
  }

  const needle = search.trim().toLocaleLowerCase("tr");
  const personalKeys = new Set(
    [...draft.overrides.keys(), ...base.overrides.keys()].map((idText) => parseCellId(idText).key),
  );
  const filtering = Boolean(needle) || onlyPersonal;
  const visibleKeys = (keys: readonly string[]) =>
    keys.filter(
      (key) =>
        (!needle || searchText(key).includes(needle)) && (!onlyPersonal || personalKeys.has(key)),
    );

  const rowProps: RowProps = {
    draft,
    saved: base.overrides,
    savedRows,
    defaults,
    preview,
    notes,
    effects: source.open_records_effects,
    readOnly,
    onToggle,
    onDetail: (title, text) => setDetail({ title, text }),
  };
  const sensitiveKeys = visibleKeys(MODULES.find((item) => item.key === "sensitive")!.sections);
  const modules = MODULES.filter((item) => item.key !== "sensitive")
    .map((item) => ({ item, keys: visibleKeys(item.sections) }))
    .filter(({ keys }) => keys.length > 0);
  const cleanable = ineffectiveCount(draft, savedIneffective, base.roles);
  const ownAdmin = source.is_self && base.roles.includes("admin");
  const becomesAdmin = draft.roles.includes("admin") && !base.roles.includes("admin");
  const losesManagement = base.roles.includes("yonetim") && !draft.roles.includes("yonetim");

  return (
    <Screen title={ua.title(name)} subtitle={sxTitle} onBack={onBack} withNav={false}>
      <View style={styles.gap}>
        <Text style={[styles.muted, { fontFamily: "monospace" }]}>{user.username}</Text>
        <View style={styles.badges}>
          {!user.is_active ? <Badge text={ua.inactive} /> : null}
          {user.is_superuser ? <Badge text={ua.superuser} tone="warning" /> : null}
          {!user.otp_enabled ? <Badge text={ua.noOtp} /> : null}
        </View>
        <View style={styles.chips}>
          <Chip
            label={ua.tabAccess}
            selected={tab === "access"}
            onPress={() => setTab("access")}
            testID="ua-tab-access"
          />
          <Chip
            label={ua.tabHistory}
            selected={tab === "history"}
            onPress={() => setTab("history")}
            testID="ua-tab-history"
          />
        </View>
        {tab === "history" ? (
          <AccessHistory userId={id} onSessionLost={onSessionLost} />
        ) : (
          <>
            {message ? <Success>{message}</Success> : null}
            {catalogStale ? <Notice tone="error">{ua.staleCatalog}</Notice> : null}
            {stale ? (
              <View style={styles.gap}>
                <Notice tone="warning">{ua.changedWhileEditing}</Notice>
                <Button
                  title={ua.discardAndReload}
                  variant="secondary"
                  onPress={() => data && adopt(data)}
                  testID="ua-adopt"
                />
              </View>
            ) : null}
            {!user.is_active || draft.roles.length === 0 || source.is_self ? (
              <Card style={{ gap: 4 }}>
                {!user.is_active ? <Text style={styles.body}>{ua.inactiveWarning}</Text> : null}
                {draft.roles.length === 0 ? (
                  <Text style={styles.body}>{ua.noRoleWarning}</Text>
                ) : null}
                {source.is_self ? <Text style={styles.body}>{ua.selfWarning}</Text> : null}
              </Card>
            ) : null}
            <Card style={styles.gap}>
              <Text style={styles.heading}>{ua.roles}</Text>
              <Text style={styles.muted}>{ua.rolesHelp}</Text>
              <View style={styles.chips}>
                {ROLES.map((role) => (
                  <Chip
                    key={role}
                    label={roleLabel(role)}
                    selected={draft.roles.includes(role)}
                    testID={`ua-role-${role}`}
                    onPress={() => {
                      if (ownAdmin && role === "admin") return;
                      const next = draft.roles.includes(role)
                        ? draft.roles.filter((r) => r !== role)
                        : [...draft.roles, role];
                      setRoles(ROLES.filter((r) => next.includes(r)).sort());
                    }}
                  />
                ))}
              </View>
              {ownAdmin ? <Text style={styles.muted}>{ua.ownAdminLocked}</Text> : null}
              {becomesAdmin && base.overrides.size > 0 ? (
                <Text style={{ color: colors.warning }}>
                  {ua.adminWillEnd(base.overrides.size)}
                </Text>
              ) : null}
              {losesManagement && kvkkGrants ? (
                <Text style={{ color: colors.warning }}>{ua.kvkkWillEnd}</Text>
              ) : null}
            </Card>
            {adminTarget ? (
              <Card>
                <Text style={styles.body}>{ua.adminText}</Text>
              </Card>
            ) : (
              <>
                <Field
                  label={ua.search}
                  value={search}
                  onChangeText={setSearch}
                  testID="ua-search"
                />
                <View style={styles.switchRow}>
                  <Text style={[styles.body, styles.flex]}>{ua.onlyPersonal}</Text>
                  <Switch
                    value={onlyPersonal}
                    onValueChange={setOnlyPersonal}
                    testID="ua-only-personal"
                  />
                </View>
                {!readOnly ? (
                  <View style={styles.actions}>
                    <Button
                      title={ua.resetAll}
                      variant="secondary"
                      disabled={draft.overrides.size === 0}
                      onPress={() => change(resetAll(draft))}
                      testID="ua-reset-all"
                    />
                    <Button
                      title={ua.cleanIneffective}
                      variant="secondary"
                      disabled={cleanable === 0}
                      onPress={() => change(cleanIneffective(draft, savedIneffective, base.roles))}
                      testID="ua-clean"
                    />
                  </View>
                ) : null}
                {unknownRows.length ? (
                  <Card style={{ gap: 4 }}>
                    <Text style={styles.title}>{ua.retiredTitle}</Text>
                    <Text style={styles.muted}>{ua.retiredHelp}</Text>
                    {unknownRows.map((row) => (
                      <Text key={row.id} style={[styles.body, { fontFamily: "monospace" }]}>
                        {row.key} ({row.level}, {row.effect})
                      </Text>
                    ))}
                  </Card>
                ) : null}
                {sensitiveKeys.length ? (
                  <Card style={styles.gap} testID="ua-sensitive">
                    <Text style={styles.heading}>{ua.sensitiveTitle}</Text>
                    {sensitiveKeys.map((key) => (
                      <SectionCard key={key} sectionKey={key} props={rowProps} />
                    ))}
                    <Text style={styles.muted}>{ua.kvkkNote}</Text>
                  </Card>
                ) : null}
                <Text style={styles.heading}>{ua.modulesTitle}</Text>
                {modules.length === 0 ? <Text style={styles.muted}>{ua.noMatch}</Text> : null}
                {modules.map(({ item, keys }) => {
                  const overrideCount = [...draft.overrides.keys()].filter(
                    (idText) => section(parseCellId(idText).key)?.module === item.key,
                  ).length;
                  const savedInModule = [...base.overrides.keys()].some(
                    (idText) => section(parseCellId(idText).key)?.module === item.key,
                  );
                  const open = filtering || (expanded.get(item.key) ?? savedInModule);
                  return (
                    <ModuleCard
                      key={item.key}
                      moduleKey={item.key}
                      keys={keys}
                      open={open}
                      inMenu={moduleVisibleFor(draft.roles, preview, item.key)}
                      overrideCount={overrideCount}
                      props={rowProps}
                      onToggleOpen={() => setExpanded((prev) => new Map(prev).set(item.key, !open))}
                      onBulk={(action) => onBulk(item.key, action)}
                    />
                  );
                })}
              </>
            )}
            {dirty ? (
              <Card style={styles.gap} testID="ua-savebar">
                <Text style={styles.title}>{ua.unsavedCount(changes.count)}</Text>
                <View style={styles.row}>
                  <View style={styles.flex}>
                    <Button
                      title={ua.discard}
                      variant="secondary"
                      onPress={() => {
                        setDraft(base);
                        setNotes([]);
                      }}
                      testID="ua-discard"
                    />
                  </View>
                  <View style={styles.flex}>
                    <Button
                      title={ua.saveEllipsis}
                      onPress={startSave}
                      disabled={catalogStale || stale}
                      testID="ua-save"
                    />
                  </View>
                </View>
              </Card>
            ) : null}
          </>
        )}
      </View>
      <SaveSummarySheet
        key={saving ? JSON.stringify(saving) : "none"}
        userId={id}
        input={saving}
        name={name}
        onClose={() => setSaving(null)}
        onSaved={onSaved}
        onReload={() => {
          setSaving(null);
          setSource(null);
          query.reload();
        }}
        onSessionLost={onSessionLost}
      />
      <Sheet visible={detail !== null} title={detail?.title ?? ""} onClose={() => setDetail(null)}>
        <Text style={styles.body}>{detail?.text}</Text>
      </Sheet>
    </Screen>
  );
}

const sxTitle = "Sistem › Kullanıcılar";
