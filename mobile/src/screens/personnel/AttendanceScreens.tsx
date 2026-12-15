// Puantaj (aylık çizelge, gün ve aralık girişi, ay onayı) ve tatil takvimi (resmi tatiller,
// puantaj ayarları). Web'deki Personel > Puantaj ve Tatil takvimi. Yazma "Puantaj: Değiştirir",
// ay onayı ve yeniden açma "Puantaj: Onaylar", ayarlar "Personel ayarları".
import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { can } from "../../access";
import {
  addFixedHolidays,
  approveMonth,
  attendanceExcel,
  getAttendance,
  getAttendanceSettings,
  listHolidays,
  OVERTIME_STATUSES,
  removeHoliday,
  reopenMonth,
  saveAttendanceSettings,
  saveDay,
  saveHoliday,
  saveRange,
  STATUSES,
  type AttendanceCell,
  type AttendanceColumn,
  type AttendanceEmployee,
  type AttendanceGrid,
  type AttendanceRow,
  type AttendanceStatus,
  type PublicHoliday,
} from "../../api/attendance";
import { errorMessage, isUnauthenticated } from "../../api/client";
import { listDepartments } from "../../api/personnel";
import type { CurrentUser } from "../../api/types";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Empty, Field, IconButton, Notice, Success } from "../../components/ui";
import { formatDate, formatDateTime, parseDate } from "../../format";
import { colors } from "../../theme";
import { useFileShare } from "../../useFileShare";
import { useLoad } from "../../useLoad";
import { styles } from "../maintenance/shared";
import { Badge } from "../quality/badges";
import { ConfirmSheet } from "../warehouse/DocActions";
import { asPage } from "./EmployeeScreens";
import {
  calendarStatus,
  currentMonth,
  dayLabel,
  formatHours,
  formatWorkedHours,
  monthLabel,
  parseHours,
  parseMonth,
  parseWorkedHours,
  shiftMonth,
  SHORT_DAY_COLOR,
  STATUS_CODES,
  STATUS_COLORS,
  STATUS_LABELS,
  statusOption,
  WEEKDAYS,
  WEEKDAYS_SHORT,
  type Month,
} from "./format";
import { at, pe, required } from "./strings";

type Lost = (error: unknown) => void;
const ATTENDANCE = "personnel.attendance";

export function useRun(onSessionLost: Lost) {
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

/** Ay seçici: ‹ Ekim 2026 ›. */
export function MonthNav({
  label,
  onPrev,
  onNext,
  prevLabel = at.prevMonth,
  nextLabel = at.nextMonth,
}: {
  label: string;
  onPrev: () => void;
  onNext: () => void;
  prevLabel?: string;
  nextLabel?: string;
}) {
  return (
    <View style={local.nav}>
      <IconButton icon="chevron-back" label={prevLabel} onPress={onPrev} size={44} />
      <Text style={[styles.heading, local.navLabel]} testID="month-label">
        {label}
      </Text>
      <IconButton icon="chevron-forward" label={nextLabel} onPress={onNext} size={44} />
    </View>
  );
}

// --- puantaj ---

export function AttendanceScreen({
  user,
  initialMonth,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  initialMonth?: string;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const [month, setMonth] = useState<Month>(() => parseMonth(initialMonth) ?? currentMonth());
  const [department, setDepartment] = useState<string | null>(null);
  const [day, setDay] = useState<{
    row: AttendanceRow;
    column: AttendanceColumn;
    cell: AttendanceCell;
  } | null>(null);
  const [open, setOpen] = useState<"range" | "approve" | "reopen" | null>(null);
  const [done, setDone] = useState("");
  const load = useCallback(
    () => getAttendance(month.year, month.month, department ?? undefined),
    [month, department],
  );
  const grid = useLoad(load, onSessionLost);
  const departments = useLoad(listDepartments, onSessionLost);
  const file = useFileShare(onSessionLost);
  const approveRun = useRun(onSessionLost);
  const writer = can(user, ATTENDANCE, "change");
  const approver = can(user, ATTENDANCE, "approve");
  const data = grid.data;
  const label = data?.period_label ?? monthLabel(month);
  const approved = data?.status === "APPROVED";
  const record = data?.month_record ?? null;

  const go = (delta: number) => {
    setMonth((current) => shiftMonth(current, delta));
    setDone("");
    setOpen(null);
    setDay(null);
  };
  const finish = (message: string) => {
    setOpen(null);
    setDay(null);
    setDone(message);
    grid.reload();
  };

  async function approve() {
    const saved = await approveRun.run(() => approveMonth(month.year, month.month));
    if (saved) finish(at.approved(label));
    else grid.reload();
  }

  return (
    <Screen
      title={at.title}
      subtitle={pe.title}
      onBack={onBack}
      refreshing={grid.loading}
      onRefresh={grid.reload}
    >
      <MonthNav label={label} onPrev={() => go(-1)} onNext={() => go(1)} />
      <Text style={styles.muted}>{at.intro}</Text>
      {data ? (
        <View style={styles.badges}>
          {approved && record ? (
            <Badge text={at.approvedBadge(record.number)} tone="accent" testID="at-status" />
          ) : (
            <Badge text={record ? at.openNumbered(record.number) : at.open} testID="at-status" />
          )}
        </View>
      ) : null}
      {approved && record?.approved_by_name && record.approved_at ? (
        <Text style={styles.muted}>
          {at.approvedBy(record.approved_by_name, formatDateTime(record.approved_at))}
        </Text>
      ) : null}
      {data ? (
        <Text style={styles.muted}>
          {data.daily_hours === null
            ? approved
              ? at.dailyHoursNotStored
              : at.dailyHoursNotSet
            : at.dailyHours(formatWorkedHours(data.daily_hours))}
        </Text>
      ) : null}
      {departments.data?.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          <Chip
            label={pe.allDepartments}
            selected={department === null}
            onPress={() => setDepartment(null)}
            testID="at-dept-all"
          />
          {departments.data.map((name) => (
            <Chip
              key={name}
              label={name}
              selected={department === name}
              onPress={() => setDepartment(name)}
              testID={`at-dept-${name}`}
            />
          ))}
        </ScrollView>
      ) : null}
      <View style={styles.actions}>
        {writer ? (
          <Button
            title={at.range}
            variant="secondary"
            disabled={!data || approved}
            onPress={() => setOpen("range")}
            testID="at-range"
          />
        ) : null}
        <Button
          title={at.excel}
          icon="share-outline"
          variant="secondary"
          loading={file.busy === "xlsx"}
          onPress={() =>
            void file.share("xlsx", () =>
              attendanceExcel(month.year, month.month, department ?? undefined),
            )
          }
          testID="at-excel"
        />
        {approver && data && approved ? (
          <Button
            title={at.reopen}
            variant="secondary"
            disabled={data.payroll?.status === "APPROVED"}
            onPress={() => setOpen("reopen")}
            testID="at-reopen"
          />
        ) : null}
        {approver && data && !approved ? (
          <Button
            title={at.approve}
            disabled={!data.finished}
            onPress={() => setOpen("approve")}
            testID="at-approve"
          />
        ) : null}
      </View>
      {approver && data && approved && data.payroll?.status === "APPROVED" ? (
        <Text style={styles.muted}>{at.reopenLocked(data.payroll.number)}</Text>
      ) : null}
      {approver && data && !approved && !data.finished ? (
        <Text style={styles.muted}>{at.notFinished}</Text>
      ) : null}
      {grid.error ? <Notice tone="error">{grid.error}</Notice> : null}
      {file.error ? <Notice tone="error">{file.error}</Notice> : null}
      {file.message ? <Success>{file.message}</Success> : null}
      {done ? <Success>{done}</Success> : null}
      {data && data.rows.length === 0 ? <Empty icon="calendar-outline" text={at.noRows} /> : null}
      {data && data.rows.length ? <Legend /> : null}
      {data?.rows.map((row) => (
        <EmployeeMonth
          key={row.employee.id}
          row={row}
          days={data.days}
          writer={writer}
          onDay={(column, cell) => setDay({ row, column, cell })}
        />
      ))}
      {day ? (
        <DaySheet
          {...day}
          onDone={() => finish(at.daySaved)}
          onClose={() => setDay(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {open === "range" && data ? (
        <RangeSheet
          grid={data}
          departments={departments.data ?? []}
          onDone={(updated) => finish(updated === 0 ? at.rangeNone : at.rangeUpdated(updated))}
          onClose={() => setOpen(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {open === "reopen" ? (
        <ReasonSheet
          title={at.reopenTitle(label)}
          intro={at.reopenIntro}
          label={at.reason}
          confirm={at.reopen}
          submit={(reason) => reopenMonth(month.year, month.month, reason)}
          onDone={() => finish(at.reopened(label))}
          onClose={() => setOpen(null)}
          onSessionLost={onSessionLost}
          testID="at-reopen-sheet"
        />
      ) : null}
      <ConfirmSheet
        visible={open === "approve"}
        title={pe.confirmTitle}
        body={
          at.confirmApprove(label, formatWorkedHours(data?.daily_hours)) +
          (approveRun.error ? `\n\n${approveRun.error}` : "")
        }
        confirm={at.approve}
        busy={approveRun.busy}
        onConfirm={() => void approve()}
        onClose={() => setOpen(null)}
        testID="at-approve-confirm"
      />
    </Screen>
  );
}

function Legend() {
  return (
    <View style={styles.badges}>
      {STATUSES.map((status) => (
        <View
          key={status}
          style={[local.legend, { backgroundColor: STATUS_COLORS[status] ?? colors.surfaceHigh }]}
        >
          <Text style={local.legendText}>{`${STATUS_CODES[status]} ${STATUS_LABELS[status]}`}</Text>
        </View>
      ))}
      <View style={[local.legend, { backgroundColor: SHORT_DAY_COLOR }]}>
        <Text style={local.legendText}>{at.legendShort}</Text>
      </View>
      <View style={[local.legend, local.legendOutline]}>
        <Text style={local.legendText}>{at.legendHalf}</Text>
      </View>
    </View>
  );
}

function cellColor(cell: AttendanceCell): string | undefined {
  if (cell.short_day) return SHORT_DAY_COLOR;
  if (!cell.status) return undefined;
  return STATUS_COLORS[cell.status] ?? undefined;
}

function cellLabel(cell: AttendanceCell): string {
  const label = cell.status ? STATUS_LABELS[cell.status] : "";
  return cell.short_day ? `${label}, yarım gün` : label;
}

/** Bir kişinin ayı: toplamlar ve yatay kaydırılan gün hücreleri. */
function EmployeeMonth({
  row,
  days,
  writer,
  onDay,
}: {
  row: AttendanceRow;
  days: AttendanceColumn[];
  writer: boolean;
  onDay: (column: AttendanceColumn, cell: AttendanceCell) => void;
}) {
  const { employee, totals } = row;
  const summary = [
    `${at.totals.full} ${totals.full_days}`,
    totals.short_days ? `${at.totals.short} ${totals.short_days}` : "",
    ...(
      ["ANNUAL_LEAVE", "PAID_LEAVE", "UNPAID_LEAVE", "SICK_LEAVE", "ABSENT"] as AttendanceStatus[]
    ).map((status) =>
      totals.days[status] ? `${STATUS_CODES[status]} ${totals.days[status]}` : "",
    ),
    totals.missing_days ? `${at.totals.missing} ${totals.missing_days}` : "",
    formatHours(totals.overtime_total)
      ? `${at.totals.overtime} ${formatHours(totals.overtime_total)}`
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Card style={styles.card} testID={`at-row-${employee.id}`}>
      <Text style={styles.title}>{employee.full_name}</Text>
      {employee.employee_no || employee.department ? (
        <Text style={styles.muted}>
          {[employee.employee_no, employee.department].filter(Boolean).join(" · ")}
        </Text>
      ) : null}
      <Text style={styles.body} testID={`at-totals-${employee.id}`}>
        {summary}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={local.strip}
      >
        {days.map((column, index) => {
          const cell = row.cells[index];
          const tappable = writer && cell.editable;
          const head =
            column.holiday_name && !column.half_day
              ? local.headHoliday
              : column.rest
                ? local.headRest
                : null;
          const code = cell.status
            ? cell.holiday_half_worked && column.half_day
              ? `${cell.code}½`
              : cell.code
            : "·";
          return (
            <Pressable
              key={column.date}
              disabled={!tappable}
              onPress={() => onDay(column, cell)}
              accessibilityRole="button"
              accessibilityLabel={`${employee.full_name} ${formatDate(column.date)}: ${cellLabel(cell)}`}
              testID={`at-cell-${employee.id}-${column.date}`}
              style={({ pressed }) => [local.cell, pressed && styles.pressed]}
            >
              <View style={[local.head, head]}>
                <Text style={local.headText}>{Number(column.date.slice(8))}</Text>
                <Text style={local.headText}>
                  {WEEKDAYS_SHORT[column.weekday]}
                  {column.half_day ? " ½" : ""}
                </Text>
              </View>
              <View style={[local.body, { backgroundColor: cellColor(cell) }]}>
                <Text style={[local.code, cell.explicit && local.bold, !cell.status && local.dim]}>
                  {code}
                </Text>
                {cell.worked_hours ? (
                  <Text style={local.small}>{formatWorkedHours(cell.worked_hours)}</Text>
                ) : null}
                {formatHours(cell.overtime_hours) ? (
                  <Text style={local.small}>{`+${formatHours(cell.overtime_hours)}`}</Text>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </Card>
  );
}

function SwitchRow({
  label,
  value,
  onChange,
  disabled,
  testID,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <View style={styles.switchRow}>
      <Text style={[styles.body, styles.flex, disabled && local.dim]}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: colors.accent }}
        testID={testID}
      />
    </View>
  );
}

function StatusChips({
  value,
  onChange,
  testID,
}: {
  value: AttendanceStatus | null;
  onChange: (status: AttendanceStatus) => void;
  testID: string;
}) {
  return (
    <View style={styles.chips}>
      {STATUSES.map((status) => (
        <Chip
          key={status}
          label={statusOption(status)}
          selected={value === status}
          onPress={() => onChange(status)}
          testID={`${testID}-${status}`}
        />
      ))}
    </View>
  );
}

function DaySheet({
  row,
  column,
  cell,
  onDone,
  onClose,
  onSessionLost,
}: {
  row: AttendanceRow;
  column: AttendanceColumn;
  cell: AttendanceCell;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [status, setStatus] = useState<AttendanceStatus>(cell.status || calendarStatus(column));
  const [hoursText, setHoursText] = useState(formatWorkedHours(cell.worked_hours));
  const [overtimeText, setOvertimeText] = useState(formatHours(cell.overtime_hours));
  const [note, setNote] = useState(cell.note);
  const [halfWorked, setHalfWorked] = useState(cell.holiday_half_worked);
  const [shortChoice, setShortChoice] = useState<boolean | null>(null);
  const [errors, setErrors] = useState<{ hours?: string; overtime?: string }>({});
  const { busy, error, run } = useRun(onSessionLost);

  const overtimeAllowed = OVERTIME_STATUSES.includes(status);
  const halfAllowed = column.half_day && status === "WORKED";
  const expected = column.expected_hours === null ? null : Number(column.expected_hours);
  const expectedText = formatWorkedHours(column.expected_hours);
  const hoursAllowed = status === "WORKED" && expected !== null;
  const parsed = parseWorkedHours(hoursText);
  const entered = hoursAllowed && parsed.kind === "value" ? parsed : null;
  const short = Boolean(entered && expected !== null && entered.number < expected);
  const shortDay = !short
    ? false
    : shortChoice !== null
      ? shortChoice
      : cell.worked_hours !== null && entered?.number === Number(cell.worked_hours)
        ? cell.short_day
        : true;
  const hoursHelp =
    status !== "WORKED"
      ? at.workedOnlyWorked
      : expected === null
        ? at.workedNoDaily
        : column.half_day
          ? at.workedHoursHalfHolidayHelp(expectedText)
          : at.workedHoursHelp(expectedText);
  const shortHint = !short
    ? ""
    : !shortDay
      ? at.shortNotDay
      : calendarStatus(column) === "WORKED"
        ? at.shortDeducted
        : at.shortHoliday;

  async function save() {
    const overtime = overtimeAllowed ? parseHours(overtimeText) : "0";
    const next: { hours?: string; overtime?: string } = {};
    if (hoursAllowed && expected !== null) {
      if (parsed.kind === "invalid") next.hours = at.workedHoursInvalid;
      else if (entered && entered.number > expected)
        next.hours = column.half_day
          ? at.workedHoursTooManyHalfHoliday(expectedText)
          : at.workedHoursTooMany(expectedText);
      else if (short && halfAllowed && halfWorked) next.hours = at.workedHoursWithHalfHoliday;
    }
    if (overtime === null) next.overtime = at.overtimeInvalid;
    else if (short && Number(overtime) > 0) next.overtime = at.overtimeWithShort;
    setErrors(next);
    if (next.hours || next.overtime || overtime === null) return;
    const saved = await run(() =>
      saveDay({
        employee: row.employee.id,
        date: column.date,
        status,
        worked_hours: entered?.value ?? null,
        short_day: shortDay,
        overtime_hours: overtime,
        holiday_half_worked: halfAllowed && halfWorked,
        note: note.trim(),
      }),
    );
    if (saved !== undefined) onDone();
  }

  return (
    <Sheet
      visible
      title={at.dayTitle(row.employee.full_name, dayLabel(column.date))}
      onClose={onClose}
      testID="at-day-sheet"
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={local.sheetBody}>
        <Text style={styles.muted}>
          {column.holiday_name
            ? at.holiday(column.holiday_name, column.half_day)
            : at.byCalendar(STATUS_LABELS[calendarStatus(column)])}
        </Text>
        <Text style={styles.label}>{at.status}</Text>
        <StatusChips value={status} onChange={setStatus} testID="at-day-status" />
        <Field
          label={at.workedHours}
          value={hoursAllowed ? hoursText : ""}
          onChangeText={setHoursText}
          editable={hoursAllowed}
          keyboardType="decimal-pad"
          testID="at-day-hours"
        />
        <Text style={styles.muted}>{hoursHelp}</Text>
        {errors.hours ? <Text style={styles.danger}>{errors.hours}</Text> : null}
        {shortHint ? <Text style={styles.body}>{shortHint}</Text> : null}
        {status === "WORKED" ? (
          <>
            <SwitchRow
              label={at.shortDay}
              value={shortDay}
              onChange={setShortChoice}
              disabled={!short}
              testID="at-day-short"
            />
            <Text style={styles.muted}>{at.shortDayHelp}</Text>
          </>
        ) : null}
        <Field
          label={at.overtime}
          value={overtimeAllowed ? overtimeText : ""}
          onChangeText={setOvertimeText}
          editable={overtimeAllowed}
          keyboardType="decimal-pad"
          testID="at-day-overtime"
        />
        <Text style={styles.muted}>{at.overtimeFieldHelp}</Text>
        {errors.overtime ? <Text style={styles.danger}>{errors.overtime}</Text> : null}
        {column.half_day ? (
          <>
            <SwitchRow
              label={at.halfWorked}
              value={halfAllowed && halfWorked}
              onChange={setHalfWorked}
              disabled={!halfAllowed}
              testID="at-day-half"
            />
            <Text style={styles.muted}>{at.halfHolidayWorkedHelp}</Text>
          </>
        ) : null}
        <Field
          label={pe.noteOptional}
          value={note}
          onChangeText={setNote}
          maxLength={200}
          testID="at-day-note"
        />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button title={at.save} loading={busy} onPress={() => void save()} testID="at-day-save" />
      </ScrollView>
    </Sheet>
  );
}

type Scope = "person" | "department" | "all";

function RangeSheet({
  grid,
  departments,
  onDone,
  onClose,
  onSessionLost,
}: {
  grid: AttendanceGrid;
  departments: string[];
  onDone: (updated: number) => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [scope, setScope] = useState<Scope>("person");
  const [person, setPerson] = useState<AttendanceEmployee | null>(null);
  const [department, setDepartment] = useState<string | null>(null);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [status, setStatus] = useState<AttendanceStatus | null>(null);
  const [note, setNote] = useState("");
  const [picking, setPicking] = useState(false);
  const { busy, error, setError, run } = useRun(onSessionLost);
  const people = useMemo(() => grid.rows.map((row) => row.employee), [grid.rows]);
  const search = useCallback(
    async (query: string) => {
      const q = query.trim().toLocaleLowerCase("tr");
      return asPage(
        people.filter((row) =>
          `${row.full_name} ${row.employee_no}`.toLocaleLowerCase("tr").includes(q),
        ),
      );
    },
    [people],
  );

  async function apply() {
    const missing: string[] = [];
    if (scope === "person" && !person) missing.push(at.person);
    if (scope === "department" && !department) missing.push(at.scopeDepartment);
    const from = start.trim() ? parseDate(start) : null;
    const to = end.trim() ? parseDate(end) : null;
    if (!start.trim()) missing.push(at.start);
    if (!end.trim()) missing.push(at.end);
    if (!status) missing.push(at.status);
    if (missing.length) return setError(`${missing.join(", ")}: ${required}`);
    if (!from) return setError(pe.invalidDate(at.start));
    if (!to) return setError(pe.invalidDate(at.end));
    if (to < from) return setError(at.endBeforeStart);
    const result = await run(() =>
      saveRange({
        employee: scope === "person" && person ? person.id : null,
        department: scope === "department" && department ? department : "",
        start: from,
        end: to,
        status: status as AttendanceStatus,
        note: note.trim(),
      }),
    );
    if (result) onDone(result.updated);
  }

  return (
    <>
      <Sheet visible={!picking} title={at.range} onClose={onClose} testID="at-range-sheet">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={local.sheetBody}>
          <Text style={styles.label}>{at.scope}</Text>
          <View style={styles.chips}>
            {(
              [
                ["person", at.scopePerson],
                ["department", at.scopeDepartment],
                ["all", at.scopeAll],
              ] as [Scope, string][]
            ).map(([value, label]) => (
              <Chip
                key={value}
                label={label}
                selected={scope === value}
                onPress={() => setScope(value)}
                testID={`at-scope-${value}`}
              />
            ))}
          </View>
          {scope === "person" ? (
            <PickerField
              label={at.person}
              value={
                person
                  ? person.employee_no
                    ? `${person.full_name} (${person.employee_no})`
                    : person.full_name
                  : ""
              }
              onPress={() => setPicking(true)}
              testID="at-range-person"
            />
          ) : null}
          {scope === "department" ? (
            <View style={styles.chips}>
              {departments.map((name) => (
                <Chip
                  key={name}
                  label={name}
                  selected={department === name}
                  onPress={() => setDepartment(name)}
                  testID={`at-range-dept-${name}`}
                />
              ))}
            </View>
          ) : null}
          <Field
            label={`${at.start} (${pe.dateHint})`}
            value={start}
            onChangeText={setStart}
            testID="at-range-start"
          />
          <Field
            label={`${at.end} (${pe.dateHint})`}
            value={end}
            onChangeText={setEnd}
            testID="at-range-end"
          />
          <Text style={styles.label}>{at.status}</Text>
          <StatusChips value={status} onChange={setStatus} testID="at-range-status" />
          <Field
            label={pe.noteOptional}
            value={note}
            onChangeText={setNote}
            maxLength={200}
            testID="at-range-note"
          />
          <Text style={styles.muted}>{at.rangeRule}</Text>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button
            title={at.apply}
            loading={busy}
            onPress={() => void apply()}
            testID="at-range-apply"
          />
        </ScrollView>
      </Sheet>
      {picking ? (
        <SearchPicker<AttendanceEmployee>
          visible
          title={at.person}
          search={search}
          toItem={(row) => ({ id: row.id, title: row.full_name, subtitle: row.employee_no })}
          onPick={(row) => {
            setPerson(row);
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
          testID="at-range-picker"
        />
      ) : null}
    </>
  );
}

/** Gerekçe isteyen pencere (yeniden açma, kaldırma). */
export function ReasonSheet({
  title,
  intro,
  label,
  confirm,
  extra,
  submit,
  onDone,
  onClose,
  onSessionLost,
  testID,
}: {
  title: string;
  intro: string;
  label: string;
  confirm: string;
  extra?: string;
  submit: (reason: string) => Promise<unknown>;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: Lost;
  testID: string;
}) {
  const [reason, setReason] = useState("");
  const { busy, error, setError, run } = useRun(onSessionLost);
  async function go() {
    if (!reason.trim()) return setError(required);
    const result = await run(() => submit(reason.trim()));
    if (result !== undefined) onDone();
  }
  return (
    <Sheet visible title={title} onClose={onClose} testID={testID}>
      <Text style={styles.body}>{intro}</Text>
      {extra ? <Text style={styles.title}>{extra}</Text> : null}
      <Field
        label={label}
        value={reason}
        onChangeText={setReason}
        multiline
        maxLength={500}
        testID={`${testID}-reason`}
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={confirm}
        loading={busy}
        onPress={() => void go()}
        testID={`${testID}-confirm`}
      />
    </Sheet>
  );
}

// --- tatil takvimi ---

export function HolidaysScreen({
  user,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [editing, setEditing] = useState<PublicHoliday | "new" | null>(null);
  const [removing, setRemoving] = useState<PublicHoliday | null>(null);
  const [done, setDone] = useState("");
  const load = useCallback(() => listHolidays(year), [year]);
  const holidays = useLoad(load, onSessionLost);
  const showSettings = can(user, "personnel.settings");
  const settings = useLoad(showSettings ? getAttendanceSettings : null, onSessionLost);
  const writer = can(user, ATTENDANCE, "change");
  const fixed = useRun(onSessionLost);
  const removeRun = useRun(onSessionLost);
  const finish = (message: string) => {
    setEditing(null);
    setRemoving(null);
    setDone(message);
    holidays.reload();
  };

  async function addFixed() {
    const created = await fixed.run(() => addFixedHolidays(year));
    if (created) finish(at.fixedAdded(created.length));
  }
  async function remove() {
    if (!removing) return;
    const result = await removeRun.run(() => removeHoliday(removing.id));
    if (result !== undefined) finish(at.holidayRemoved);
  }

  return (
    <Screen
      title={at.holidaysTitle}
      subtitle={pe.title}
      onBack={onBack}
      refreshing={holidays.loading}
      onRefresh={() => {
        holidays.reload();
        settings.reload();
      }}
    >
      <MonthNav
        label={String(year)}
        onPrev={() => {
          setYear((y) => Math.max(2000, y - 1));
          setDone("");
        }}
        onNext={() => {
          setYear((y) => Math.min(2100, y + 1));
          setDone("");
        }}
        prevLabel={at.prevYear}
        nextLabel={at.nextYear}
      />
      <Text style={styles.muted}>{at.holidaysIntro}</Text>
      {writer ? (
        <View style={styles.actions}>
          <Button
            title={at.addFixed}
            variant="secondary"
            loading={fixed.busy}
            onPress={() => void addFixed()}
            testID="hol-fixed"
          />
          <Button
            title={at.addHoliday}
            icon="add"
            onPress={() => setEditing("new")}
            testID="hol-add"
          />
        </View>
      ) : null}
      {fixed.error ? <Notice tone="error">{fixed.error}</Notice> : null}
      {holidays.error ? <Notice tone="error">{holidays.error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {holidays.data && holidays.data.length === 0 ? (
        <Empty icon="calendar-outline" text={at.noHolidays} />
      ) : null}
      {holidays.data?.map((holiday) => (
        <Card key={holiday.id} style={styles.card} testID={`hol-${holiday.id}`}>
          <View style={styles.badges}>
            <Text style={styles.title}>{holiday.name}</Text>
            {holiday.half_day ? <Badge text={at.halfDayBadge} /> : null}
          </View>
          <Text style={styles.muted}>{dayLabel(holiday.date)}</Text>
          {writer ? (
            <View style={styles.actions}>
              <Button
                title={at.edit}
                variant="secondary"
                onPress={() => setEditing(holiday)}
                testID={`hol-edit-${holiday.id}`}
              />
              <Button
                title={at.remove}
                variant="secondary"
                onPress={() => setRemoving(holiday)}
                testID={`hol-remove-${holiday.id}`}
              />
            </View>
          ) : null}
        </Card>
      ))}
      {showSettings && settings.data ? (
        <SettingsCard
          key={`${settings.data.rest_weekdays.join(",")}|${settings.data.daily_hours ?? ""}`}
          settings={settings.data}
          editable={can(user, "personnel.settings", "change")}
          onSaved={() => settings.reload()}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {settings.error ? <Notice tone="error">{settings.error}</Notice> : null}
      {editing ? (
        <HolidaySheet
          year={year}
          holiday={editing === "new" ? null : editing}
          onDone={() => finish(at.holidaySaved)}
          onClose={() => setEditing(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      <ConfirmSheet
        visible={removing !== null}
        title={pe.confirmTitle}
        body={
          removing
            ? at.confirmRemoveHoliday(formatDate(removing.date), removing.name) +
              (removeRun.error ? `\n\n${removeRun.error}` : "")
            : ""
        }
        confirm={at.remove}
        busy={removeRun.busy}
        onConfirm={() => void remove()}
        onClose={() => setRemoving(null)}
        testID="hol-remove-confirm"
      />
    </Screen>
  );
}

function HolidaySheet({
  year,
  holiday,
  onDone,
  onClose,
  onSessionLost,
}: {
  year: number;
  holiday: PublicHoliday | null;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [date, setDate] = useState(formatDate(holiday?.date));
  const [name, setName] = useState(holiday?.name ?? "");
  const [halfDay, setHalfDay] = useState(holiday?.half_day ?? false);
  const { busy, error, setError, run } = useRun(onSessionLost);
  async function save() {
    if (!date.trim() || !name.trim()) return setError(required);
    const iso = parseDate(date);
    if (!iso) return setError(pe.invalidDate(at.date));
    if (!iso.startsWith(`${year}-`)) return setError(at.holidayYear(year));
    const saved = await run(() =>
      saveHoliday(holiday?.id ?? null, { date: iso, name: name.trim(), half_day: halfDay }),
    );
    if (saved) onDone();
  }
  return (
    <Sheet
      visible
      title={holiday ? at.editHoliday : at.addHoliday}
      onClose={onClose}
      testID="hol-sheet"
    >
      <Field
        label={`${at.date} (${pe.dateHint})`}
        value={date}
        onChangeText={setDate}
        testID="hol-date"
      />
      <Field
        label={at.name}
        value={name}
        onChangeText={setName}
        maxLength={100}
        testID="hol-name"
      />
      <SwitchRow label={at.halfDayField} value={halfDay} onChange={setHalfDay} testID="hol-half" />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button title={at.save} loading={busy} onPress={() => void save()} testID="hol-save" />
    </Sheet>
  );
}

function SettingsCard({
  settings,
  editable,
  onSaved,
  onSessionLost,
}: {
  settings: { rest_weekdays: number[]; daily_hours: string | null };
  editable: boolean;
  onSaved: () => void;
  onSessionLost: Lost;
}) {
  const [days, setDays] = useState<number[]>(settings.rest_weekdays);
  const [hours, setHours] = useState(formatWorkedHours(settings.daily_hours));
  const [done, setDone] = useState("");
  const { busy, error, setError, run } = useRun(onSessionLost);
  const toggle = (day: number) =>
    setDays((current) =>
      current.includes(day) ? current.filter((d) => d !== day) : [...current, day].sort(),
    );
  async function save() {
    setDone("");
    if (days.length === 0 || days.length > 6) return setError(at.restDaysInvalid);
    const parsed = parseWorkedHours(hours);
    if (parsed.kind === "invalid") return setError(at.dailyHoursInvalid);
    if (parsed.kind === "empty" && settings.daily_hours !== null)
      return setError(at.dailyHoursRequired);
    const saved = await run(() =>
      saveAttendanceSettings({
        rest_weekdays: days,
        ...(parsed.kind === "value" ? { daily_hours: parsed.value } : {}),
      }),
    );
    if (saved) {
      setDone(at.settingsSaved);
      onSaved();
    }
  }
  return (
    <Card style={styles.card} testID="hol-settings">
      <Text style={styles.heading}>{at.settings}</Text>
      {done ? <Success>{done}</Success> : null}
      <Text style={styles.label}>{at.restDays}</Text>
      <View style={styles.chips}>
        {WEEKDAYS.map((name, index) => (
          <Chip
            key={name}
            label={name}
            selected={days.includes(index)}
            onPress={() => (editable ? toggle(index) : undefined)}
            testID={`hol-rest-${index}`}
          />
        ))}
      </View>
      <Text style={styles.muted}>{at.restDaysHelp}</Text>
      <Field
        label={at.dailyHoursField}
        value={hours}
        onChangeText={setHours}
        editable={editable}
        keyboardType="decimal-pad"
        testID="hol-daily-hours"
      />
      <Text style={styles.muted}>{at.dailyHoursHelp}</Text>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {editable ? (
        <Button
          title={at.save}
          loading={busy}
          onPress={() => void save()}
          testID="hol-settings-save"
        />
      ) : null}
    </Card>
  );
}

const local = StyleSheet.create({
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  navLabel: { flex: 1, textAlign: "center", marginTop: 0 },
  legend: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  legendOutline: { borderWidth: 1, borderColor: colors.border },
  legendText: { color: colors.text, fontSize: 12 },
  strip: { gap: 4, paddingTop: 4 },
  cell: { width: 40, alignItems: "stretch" },
  head: {
    alignItems: "center",
    paddingVertical: 2,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  headRest: { backgroundColor: "rgba(160,160,170,0.22)" },
  headHoliday: { backgroundColor: "rgba(230,73,128,0.25)" },
  headText: { color: colors.muted, fontSize: 11 },
  body: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
  },
  code: { color: colors.text, fontSize: 13 },
  bold: { fontWeight: "700" },
  dim: { color: colors.muted },
  small: { color: colors.muted, fontSize: 10 },
  sheetBody: { gap: 10, paddingBottom: 8 },
});
