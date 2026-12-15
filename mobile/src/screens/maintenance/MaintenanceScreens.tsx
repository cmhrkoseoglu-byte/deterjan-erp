// Bakım: duruşlar (açık duruşlar, başlat, bitir, son 30 günün kayıtları ve özeti), bakım planları,
// kalibrasyon durumu, temizliksiz geçişler ve ayarlar (web'deki Bakım sekmeleri).
import { useEffect, useMemo, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  createChangeoverRule,
  DOWNTIME_REASONS,
  endDowntime,
  getCalibrationStatus,
  getDowntimeSummary,
  getMaintenanceSettings,
  listChangeoverRules,
  listDowntimes,
  listPlans,
  MAINTENANCE_ROLES,
  PLAN_KINDS,
  saveMaintenanceSettings,
  savePlan,
  searchBulkProducts,
  searchEquipment,
  setChangeoverRuleActive,
  setPlanActive,
  startDowntime,
  type Downtime,
  type DowntimeReason,
  type EquipmentOption,
  type MaintenancePlan,
  type MaintenanceSettings,
  type PlanKind,
} from "../../api/maintenance";
import type { CurrentUser } from "../../api/types";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Empty, Field, Notice, Success } from "../../components/ui";
import { formatDate, formatDateTime, formatMinutes, parseDate, todayIso } from "../../format";
import { roleLabel, t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { listStyles } from "../filling/FillOrdersScreen";
import { Badge } from "../quality/badges";
import { ChecklistEditor, cleanItems, parseDateTime, styles, type Ref } from "./shared";

const m = t.mt;
type Lost = (error: unknown) => void;

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

// --- duruşlar ---

export function DowntimesScreen({
  user,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const [range] = useState(() => ({ dateFrom: daysAgo(30), dateTo: todayIso() }));
  const openLoad = useMemo(() => () => listDowntimes({ isOpen: true }), []);
  const open = useLoad(openLoad, onSessionLost);
  const historyLoad = useMemo(() => () => listDowntimes(range), [range]);
  const history = useLoad(historyLoad, onSessionLost);
  const summaryLoad = useMemo(() => () => getDowntimeSummary(range), [range]);
  const summary = useLoad(summaryLoad, onSessionLost);
  const [starting, setStarting] = useState(false);
  const [ending, setEnding] = useState<Downtime | null>(null);
  const [done, setDone] = useState("");
  const writer = can(user, "maintenance.downtimes", "change");
  const reload = () => {
    open.reload();
    history.reload();
    summary.reload();
  };
  const openRows = open.data?.results ?? [];
  return (
    <Screen
      title={m.downtimes}
      subtitle={m.title}
      onBack={onBack}
      refreshing={open.loading}
      onRefresh={() => {
        setDone("");
        reload();
      }}
    >
      {done ? <Success>{done}</Success> : null}
      {writer ? (
        <Button
          title={m.startDowntime}
          icon="pause"
          onPress={() => setStarting(true)}
          testID="mdt-start"
        />
      ) : null}
      {open.error ? <Notice tone="error">{open.error}</Notice> : null}
      <Text style={styles.heading}>{m.openDowntimes}</Text>
      {open.data && openRows.length === 0 ? (
        <Text style={styles.muted}>{m.noOpenDowntimes}</Text>
      ) : null}
      {openRows.map((row) => (
        <Card key={row.id} style={styles.card} testID={`mdt-open-${row.id}`}>
          <View style={styles.badges}>
            <Text style={styles.title}>{`${row.equipment_code} - ${row.equipment_name}`}</Text>
            <Badge text={row.reason_display} tone="danger" />
          </View>
          <Text style={styles.muted}>{m.since(formatDateTime(row.started_at))}</Text>
          {row.work_order_number ? <Text style={styles.muted}>{row.work_order_number}</Text> : null}
          {row.note ? <Text style={styles.body}>{row.note}</Text> : null}
          {writer ? (
            <Button
              title={m.endDowntime}
              variant="secondary"
              onPress={() => setEnding(row)}
              testID={`mdt-end-${row.id}`}
            />
          ) : null}
        </Card>
      ))}

      <Text style={styles.heading}>{m.summary}</Text>
      {summary.data && summary.data.length === 0 ? (
        <Text style={styles.muted}>{m.noSummary}</Text>
      ) : null}
      {(summary.data ?? []).map((row) => (
        <Card key={`${row.equipment_id}-${row.reason}`} style={styles.card}>
          <Text style={styles.body}>{`${row.equipment_code} · ${row.reason_display}`}</Text>
          <Text style={styles.muted}>{m.summaryLine(row.count, formatMinutes(row.minutes))}</Text>
        </Card>
      ))}

      <Text style={styles.heading}>{m.history}</Text>
      {(history.data?.results ?? []).map((row) => (
        <Card key={row.id} style={styles.card} testID={`mdt-${row.id}`}>
          <Text style={styles.body}>{`${row.equipment_code} · ${row.reason_display}`}</Text>
          <Text style={styles.muted}>
            {m.range(
              formatDateTime(row.started_at),
              row.ended_at ? formatDateTime(row.ended_at) : m.ongoing,
            )}
            {row.minutes !== null ? ` · ${formatMinutes(row.minutes)}` : ""}
          </Text>
          {row.note || row.end_note ? (
            <Text style={styles.muted}>{[row.note, row.end_note].filter(Boolean).join(" · ")}</Text>
          ) : null}
        </Card>
      ))}

      {starting ? (
        <StartDowntimeSheet
          onDone={() => {
            setStarting(false);
            setDone(m.downtimeStarted);
            reload();
          }}
          onClose={() => setStarting(false)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {ending ? (
        <EndDowntimeSheet
          downtime={ending}
          onDone={() => {
            setEnding(null);
            setDone(m.downtimeEnded);
            reload();
          }}
          onClose={() => setEnding(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

function StartDowntimeSheet({
  onDone,
  onClose,
  onSessionLost,
}: {
  onDone: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [equipment, setEquipment] = useState<Ref | null>(null);
  const [reason, setReason] = useState<DowntimeReason | null>(null);
  const [startedAt, setStartedAt] = useState("");
  const [note, setNote] = useState("");
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    if (!equipment || !reason) return setError(m.downtimeIncomplete);
    const at = parseDateTime(startedAt);
    if (at === null) return setError(m.startedAtInvalid);
    setBusy(true);
    setError("");
    try {
      await startDowntime({
        equipment: equipment.id,
        reason,
        ...(at ? { started_at: at } : {}),
        note: note.trim(),
      });
      onDone();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Sheet visible={!picking} title={m.startDowntime} onClose={onClose} testID="mdt-start-sheet">
        <PickerField
          label={m.equipment}
          value={equipment?.label ?? ""}
          onPress={() => setPicking(true)}
          testID="mdt-equipment"
        />
        <Text style={styles.label}>{m.reasonLabel}</Text>
        <View style={styles.chips}>
          {DOWNTIME_REASONS.map((value) => (
            <Chip
              key={value}
              label={m.reason[value]}
              selected={reason === value}
              onPress={() => setReason(value)}
              testID={`mdt-reason-${value}`}
            />
          ))}
        </View>
        <Field
          label={m.startedAtLabel}
          value={startedAt}
          onChangeText={setStartedAt}
          keyboardType="numbers-and-punctuation"
          testID="mdt-started-at"
        />
        <Field label={m.note} value={note} onChangeText={setNote} multiline testID="mdt-note" />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button
          title={m.startDowntime}
          loading={busy}
          onPress={() => void save()}
          testID="mdt-save"
        />
      </Sheet>
      <SearchPicker<EquipmentOption>
        visible={picking}
        title={m.equipment}
        search={searchEquipment}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setEquipment({ id: row.id, label: `${row.code} - ${row.name}` });
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
        testID="mdt-equipment-picker"
      />
    </>
  );
}

function EndDowntimeSheet({
  downtime,
  onDone,
  onClose,
  onSessionLost,
}: {
  downtime: Downtime;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    setBusy(true);
    setError("");
    try {
      await endDowntime(downtime.id, note.trim());
      onDone();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet visible title={m.endDowntimeTitle} onClose={onClose} testID="mdt-end-sheet">
      <Text style={styles.title}>{`${downtime.equipment_code} · ${downtime.reason_display}`}</Text>
      <Field label={m.note} value={note} onChangeText={setNote} multiline testID="mdt-end-note" />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={m.endDowntime}
        loading={busy}
        onPress={() => void save()}
        testID="mdt-end-confirm"
      />
    </Sheet>
  );
}

// --- planlar ---

function periodText(plan: MaintenancePlan): string {
  if (plan.interval_runs) return m.periodRuns(plan.interval_runs);
  return plan.interval_days ? m.periodDays(plan.interval_days) : "";
}

export function PlansScreen({
  user,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<MaintenancePlan | "new" | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const load = useMemo(() => () => listPlans({ search, showInactive }), [search, showInactive]);
  const plans = useLoad(load, onSessionLost);
  const writer = can(user, "maintenance.plans", "change");
  const rows = plans.data?.results ?? [];

  async function toggle(plan: MaintenancePlan) {
    setError("");
    try {
      await setPlanActive(plan.id, !plan.is_active);
      setDone(m.planSaved);
      plans.reload();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    }
  }

  return (
    <Screen
      title={m.plans}
      subtitle={m.title}
      onBack={onBack}
      refreshing={plans.loading}
      onRefresh={plans.reload}
    >
      {done ? <Success>{done}</Success> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {writer ? (
        <Button title={m.newPlan} icon="add" onPress={() => setEditing("new")} testID="mpl-new" />
      ) : null}
      <View style={styles.chips}>
        <Chip
          label={m.showInactive}
          selected={showInactive}
          onPress={() => setShowInactive((value) => !value)}
          testID="mpl-inactive"
        />
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={m.searchPlans}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        autoCorrect={false}
        style={listStyles.input}
        accessibilityLabel={m.searchPlans}
        testID="mpl-search"
      />
      {plans.error ? <Notice tone="error">{plans.error}</Notice> : null}
      {plans.data && rows.length === 0 ? <Empty icon="calendar-outline" text={m.noRows} /> : null}
      {rows.map((plan) => (
        <Card key={plan.id} style={styles.card} testID={`mpl-${plan.id}`}>
          <View style={styles.badges}>
            <Text style={styles.title}>{plan.title}</Text>
            <Badge text={plan.kind_display} tone="neutral" />
            {plan.is_overdue ? (
              <Badge text={m.planOverdue} tone="danger" />
            ) : plan.is_due ? (
              <Badge text={m.planDue} tone="warning" />
            ) : null}
            {!plan.is_active ? <Badge text={m.inactive} tone="neutral" /> : null}
          </View>
          <Text style={styles.muted}>{`${plan.equipment_code} - ${plan.equipment_name}`}</Text>
          <Text style={styles.muted}>
            {m.planLine(periodText(plan), plan.next_due_date ? formatDate(plan.next_due_date) : "")}
          </Text>
          {plan.interval_runs && plan.runs_done !== null ? (
            <Text style={styles.muted}>{m.runsDone(plan.runs_done)}</Text>
          ) : null}
          {plan.last_done_at ? (
            <Text style={styles.muted}>{m.lastDone(formatDateTime(plan.last_done_at))}</Text>
          ) : null}
          {plan.responsible_role_display ? (
            <Text style={styles.muted}>{plan.responsible_role_display}</Text>
          ) : null}
          {writer ? (
            <View style={styles.actions}>
              <Button
                title={m.editPlan}
                variant="secondary"
                onPress={() => setEditing(plan)}
                testID={`mpl-edit-${plan.id}`}
              />
              <Button
                title={plan.is_active ? m.deactivate : m.activate}
                variant="secondary"
                onPress={() => void toggle(plan)}
                testID={`mpl-toggle-${plan.id}`}
              />
            </View>
          ) : null}
        </Card>
      ))}
      {editing ? (
        <PlanSheet
          plan={editing === "new" ? null : editing}
          onDone={() => {
            setEditing(null);
            setDone(m.planSaved);
            plans.reload();
          }}
          onClose={() => setEditing(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

function PlanSheet({
  plan,
  onDone,
  onClose,
  onSessionLost,
}: {
  plan: MaintenancePlan | null;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [equipment, setEquipment] = useState<Ref | null>(
    plan ? { id: plan.equipment, label: `${plan.equipment_code} - ${plan.equipment_name}` } : null,
  );
  const [kind, setKind] = useState<PlanKind>(plan?.kind ?? "PERIODIC");
  const [title, setTitle] = useState(plan?.title ?? "");
  const [byRuns, setByRuns] = useState(Boolean(plan?.interval_runs));
  const [period, setPeriod] = useState(String(plan?.interval_runs ?? plan?.interval_days ?? ""));
  const [nextDue, setNextDue] = useState(plan?.next_due_date ? formatDate(plan.next_due_date) : "");
  const [role, setRole] = useState(plan?.responsible_role ?? "");
  const [items, setItems] = useState<string[]>(plan?.checklist ?? []);
  const [note, setNote] = useState(plan?.note ?? "");
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const days = !byRuns || kind === "CALIBRATION";

  async function save() {
    const value = period.trim();
    if (!equipment || !title.trim() || !/^\d+$/.test(value) || Number(value) <= 0) {
      return setError(m.planIncomplete);
    }
    const next = days && nextDue.trim() ? parseDate(nextDue) : null;
    if (days && nextDue.trim() && !next) return setError(t.so.invalidDate(m.nextDue));
    setBusy(true);
    setError("");
    try {
      await savePlan(plan?.id ?? null, {
        equipment: equipment.id,
        kind,
        title: title.trim(),
        interval_days: days ? Number(value) : null,
        interval_runs: days ? null : Number(value),
        checklist: cleanItems(items),
        responsible_role: role,
        next_due_date: next,
        note: note.trim(),
      });
      onDone();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Sheet
        visible={!picking}
        title={plan ? m.editPlan : m.newPlan}
        onClose={onClose}
        testID="mpl-sheet"
      >
        <PickerField
          label={m.equipment}
          value={equipment?.label ?? ""}
          onPress={() => setPicking(true)}
          testID="mpl-equipment"
        />
        <View style={styles.chips}>
          {PLAN_KINDS.map((value) => (
            <Chip
              key={value}
              label={m.kind[value]}
              selected={kind === value}
              onPress={() => setKind(value)}
              testID={`mpl-kind-${value}`}
            />
          ))}
        </View>
        <Field label={m.titleLabel} value={title} onChangeText={setTitle} testID="mpl-title" />
        {kind !== "CALIBRATION" ? (
          <View style={styles.chips}>
            <Chip
              label={m.byDays}
              selected={!byRuns}
              onPress={() => setByRuns(false)}
              testID="mpl-by-days"
            />
            <Chip
              label={m.byRuns}
              selected={byRuns}
              onPress={() => setByRuns(true)}
              testID="mpl-by-runs"
            />
          </View>
        ) : null}
        <Field
          label={`${m.periodValue} (${days ? m.byDays : m.byRuns})`}
          value={period}
          onChangeText={setPeriod}
          keyboardType="number-pad"
          testID="mpl-period"
        />
        {!days ? <Text style={styles.muted}>{m.runsHint}</Text> : null}
        {days ? (
          <>
            <Field
              label={m.nextDue}
              value={nextDue}
              onChangeText={setNextDue}
              keyboardType="numbers-and-punctuation"
              testID="mpl-next"
            />
            <Text style={styles.muted}>{m.nextDueHint}</Text>
          </>
        ) : null}
        <Text style={styles.label}>{m.responsibleRole}</Text>
        <View style={styles.chips}>
          <Chip
            label={m.autoRole}
            selected={role === ""}
            onPress={() => setRole("")}
            testID="mpl-role-auto"
          />
          {MAINTENANCE_ROLES.map((value) => (
            <Chip
              key={value}
              label={roleLabel(value)}
              selected={role === value}
              onPress={() => setRole(value)}
              testID={`mpl-role-${value}`}
            />
          ))}
        </View>
        <ChecklistEditor items={items} onChange={setItems} testID="mpl-item" />
        <Field label={m.note} value={note} onChangeText={setNote} multiline testID="mpl-note" />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button
          title={t.common.save}
          loading={busy}
          onPress={() => void save()}
          testID="mpl-save"
        />
      </Sheet>
      <SearchPicker<EquipmentOption>
        visible={picking}
        title={m.equipment}
        search={searchEquipment}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setEquipment({ id: row.id, label: `${row.code} - ${row.name}` });
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
        testID="mpl-equipment-picker"
      />
    </>
  );
}

// --- kalibrasyon ---

export function CalibrationScreen({
  onBack,
  onSessionLost,
}: {
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const status = useLoad(getCalibrationStatus, onSessionLost);
  const rows = status.data ?? [];
  return (
    <Screen
      title={m.calibration}
      subtitle={m.title}
      onBack={onBack}
      refreshing={status.loading}
      onRefresh={status.reload}
    >
      <Text style={styles.muted}>{m.calibrationIntro}</Text>
      {status.error ? <Notice tone="error">{status.error}</Notice> : null}
      {status.data && rows.length === 0 ? (
        <Empty icon="speedometer-outline" text={m.noScales} />
      ) : null}
      {rows.map((row) => (
        <Card key={row.equipment} style={styles.card} testID={`mcal-${row.equipment}`}>
          <View style={styles.badges}>
            <Text style={styles.title}>{`${row.equipment_code} - ${row.equipment_name}`}</Text>
            <Badge
              text={row.label}
              tone={
                row.status === "OVERDUE"
                  ? "danger"
                  : row.status === "DUE_SOON"
                    ? "warning"
                    : row.status === "OK"
                      ? "accent"
                      : "neutral"
              }
            />
            {row.is_down ? <Badge text={m.isDown} tone="danger" /> : null}
          </View>
          {row.next_due_date ? (
            <Text style={styles.muted}>
              {`${formatDate(row.next_due_date)}${row.days_left !== null ? ` · ${m.daysLeft(row.days_left)}` : ""}`}
            </Text>
          ) : null}
        </Card>
      ))}
    </Screen>
  );
}

// --- temizliksiz geçişler ---

export function ChangeoversScreen({
  user,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const rules = useLoad(listChangeoverRules, onSessionLost);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const writer = can(user, "maintenance.uncleaned", "change");
  const rows = rules.data?.results ?? [];
  async function toggle(id: number, active: boolean) {
    setError("");
    try {
      await setChangeoverRuleActive(id, !active);
      setDone(m.ruleChanged);
      rules.reload();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    }
  }
  return (
    <Screen
      title={m.changeovers}
      subtitle={m.title}
      onBack={onBack}
      refreshing={rules.loading}
      onRefresh={rules.reload}
    >
      <Text style={styles.muted}>{m.changeoverIntro}</Text>
      {done ? <Success>{done}</Success> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {writer ? (
        <Button title={m.newRule} icon="add" onPress={() => setCreating(true)} testID="mco-new" />
      ) : null}
      {rules.error ? <Notice tone="error">{rules.error}</Notice> : null}
      {rules.data && rows.length === 0 ? <Empty icon="swap-horizontal" text={m.noRules} /> : null}
      {rows.map((rule) => (
        <Card key={rule.id} style={styles.card} testID={`mco-${rule.id}`}>
          <View style={styles.badges}>
            <Text
              style={styles.title}
            >{`${rule.from_product_code} → ${rule.to_product_code}`}</Text>
            {!rule.is_active ? <Badge text={m.inactive} tone="neutral" /> : null}
          </View>
          <Text style={styles.muted}>{`${rule.from_product_name} → ${rule.to_product_name}`}</Text>
          {rule.note ? <Text style={styles.muted}>{rule.note}</Text> : null}
          {writer ? (
            <Button
              title={rule.is_active ? m.deactivate : m.activate}
              variant="secondary"
              onPress={() => void toggle(rule.id, rule.is_active)}
              testID={`mco-toggle-${rule.id}`}
            />
          ) : null}
        </Card>
      ))}
      {creating ? (
        <ChangeoverSheet
          onDone={() => {
            setCreating(false);
            setDone(m.ruleSaved);
            rules.reload();
          }}
          onClose={() => setCreating(false)}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

function ChangeoverSheet({
  onDone,
  onClose,
  onSessionLost,
}: {
  onDone: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [from, setFrom] = useState<Ref | null>(null);
  const [to, setTo] = useState<Ref | null>(null);
  const [note, setNote] = useState("");
  const [picking, setPicking] = useState<"from" | "to" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    if (!from || !to) return setError(m.ruleIncomplete);
    setBusy(true);
    setError("");
    try {
      await createChangeoverRule({ from_product: from.id, to_product: to.id, note: note.trim() });
      onDone();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Sheet visible={picking === null} title={m.newRule} onClose={onClose} testID="mco-sheet">
        <PickerField
          label={m.fromProduct}
          value={from?.label ?? ""}
          onPress={() => setPicking("from")}
          testID="mco-from"
        />
        <PickerField
          label={m.toProduct}
          value={to?.label ?? ""}
          onPress={() => setPicking("to")}
          testID="mco-to"
        />
        <Field label={m.note} value={note} onChangeText={setNote} testID="mco-note" />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button
          title={t.common.save}
          loading={busy}
          onPress={() => void save()}
          testID="mco-save"
        />
      </Sheet>
      <SearchPicker<EquipmentOption>
        visible={picking !== null}
        title={picking === "from" ? m.fromProduct : m.toProduct}
        search={searchBulkProducts}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          const value = { id: row.id, label: `${row.code} - ${row.name}` };
          if (picking === "from") setFrom(value);
          else setTo(value);
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="mco-product-picker"
      />
    </>
  );
}

// --- ayarlar ---

export function MaintenanceSettingsScreen({
  user,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const settings = useLoad(getMaintenanceSettings, onSessionLost);
  const [done, setDone] = useState("");
  return (
    <Screen
      title={m.settings}
      subtitle={m.title}
      onBack={onBack}
      refreshing={settings.loading}
      onRefresh={settings.reload}
    >
      {settings.error ? <Notice tone="error">{settings.error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {settings.data ? (
        <SettingsForm
          key={`${settings.data.calibration_warning_days}-${settings.data.plan_lead_days}`}
          data={settings.data}
          editable={can(user, "maintenance.settings", "change")}
          onSaved={() => {
            setDone(m.settingsSaved);
            settings.reload();
          }}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

function SettingsForm({
  data,
  editable,
  onSaved,
  onSessionLost,
}: {
  data: MaintenanceSettings;
  editable: boolean;
  onSaved: () => void;
  onSessionLost: Lost;
}) {
  const [warning, setWarning] = useState(String(data.calibration_warning_days));
  const [lead, setLead] = useState(String(data.plan_lead_days));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    if (!/^\d+$/.test(warning.trim()) || !/^\d+$/.test(lead.trim()))
      return setError(m.settingsInvalid);
    setBusy(true);
    setError("");
    try {
      await saveMaintenanceSettings({
        calibration_warning_days: Number(warning),
        plan_lead_days: Number(lead),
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
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Field
        label={m.calibrationWarningDays}
        value={warning}
        onChangeText={setWarning}
        keyboardType="number-pad"
        editable={editable}
        testID="mset-warning"
      />
      <Text style={styles.muted}>{m.calibrationWarningHint}</Text>
      <Field
        label={m.planLeadDays}
        value={lead}
        onChangeText={setLead}
        keyboardType="number-pad"
        editable={editable}
        testID="mset-lead"
      />
      <Text style={styles.muted}>{m.planLeadHint}</Text>
      {editable ? (
        <Button
          title={t.common.save}
          loading={busy}
          onPress={() => void save()}
          testID="mset-save"
        />
      ) : null}
    </>
  );
}
