// Ön bordro (web'deki Personel > Bordro): ay hazırlığı, brütten nete bordro, işveren maliyeti, ek
// ödeme ve kesintiler, mali müşavir rakamları, onay / yeniden açma / ödeme tarihi, onay geçmişi,
// çıktılar (PDF, Excel) ve kişi dökümü (hesap, kalemler, devir). Yazma "Bordro: Değiştirir", onay
// "Bordro: Onaylar".
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { can } from "../../access";
import { ApiError } from "../../api/client";
import {
  addPayrollItem,
  approvePayroll,
  DEDUCTION_CATEGORIES,
  DESCRIBED_CATEGORIES,
  EXTRA_CATEGORIES,
  getGateErrors,
  getPayrollMonth,
  itemKind,
  listPayrollItems,
  payrollOutput,
  removeExternalFigure,
  removeOpening,
  removePayrollItem,
  reopenPayroll,
  saveOpening,
  setExternalFigure,
  setFollowCard,
  setPaymentDate,
  updatePayrollItem,
  type PayrollGate,
  type PayrollItemCategory,
  type PayrollItemRecord,
  type PayrollMonth,
  type PayrollOutput,
  type PayrollRow,
} from "../../api/payroll";
import type { CurrentUser } from "../../api/types";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Empty, Field, Notice, Success } from "../../components/ui";
import { formatDate, formatDateTime, parseDate } from "../../format";
import { colors } from "../../theme";
import { useFileShare } from "../../useFileShare";
import { useLoad } from "../../useLoad";
import { styles } from "../maintenance/shared";
import { Badge } from "../quality/badges";
import { MonthNav, ReasonSheet, useRun } from "./AttendanceScreens";
import { asPage } from "./EmployeeScreens";
import {
  compareToday,
  formatMoney,
  monthLabel,
  monthParam,
  parseMoney,
  parseMonth,
  previousMonth,
  shiftMonth,
  type Month,
} from "./format";
import {
  CATEGORY_LABELS,
  gateLabel,
  isFutureMonth,
  isPastMonth,
  itemLabel,
  missingOpenings,
  monthItems,
  externalItems,
  monthsEmployedBefore,
  paymentBounds,
  staleOpenings,
  warningHelp,
  warningLabel,
} from "./payrollFormat";
import { pa, pe, pn, py, required } from "./strings";

type Lost = (error: unknown) => void;
type View_ = "bordro" | "maliyet" | "kalemler";
const PAYROLL = "personnel.payroll";
const RED_WARNINGS = [
  "opening_missing",
  "negative_payable",
  "below_minimum_wage",
  "pay_without_sgk_days",
];

/** Para; `negative` ise "−" ile. */
function money(value: string | number | null | undefined, negative = false): string {
  if (value === null || value === undefined || value === "") return "";
  const text = formatMoney(value);
  return negative && Number(value) !== 0 ? `−${text.replace(/^−/, "")}` : text;
}

/** Etiket / değer satırı (dökümler). */
export function Line({
  label,
  value,
  bold,
  testID,
}: {
  label: string;
  value: string;
  bold?: boolean;
  testID?: string;
}) {
  return (
    <View style={local.line} testID={testID}>
      <Text style={[styles.body, styles.flex, bold && local.bold]}>{label}</Text>
      <Text style={[styles.body, local.value, bold && local.bold]}>{value}</Text>
    </View>
  );
}

function WarningBadge({ warnings }: { warnings: string[] }) {
  if (!warnings.length) return null;
  const red = warnings.some((code) => RED_WARNINGS.includes(code));
  return (
    <Badge
      text={warnings.length === 1 ? warningLabel(warnings[0]) : pn.warningCount(warnings.length)}
      tone={red ? "danger" : "warning"}
    />
  );
}

function StatusBadges({ data }: { data: PayrollMonth }) {
  const params = data.parameters;
  return (
    <View style={styles.badges}>
      {data.payroll.approved && data.payroll.approval ? (
        <Badge
          text={pa.statusApproved(
            data.payroll.number,
            formatDate(data.payroll.approval.payment_date),
          )}
          tone="accent"
          testID="py-status"
        />
      ) : data.net ? (
        <Badge text={pa.statusDraft} testID="py-status" />
      ) : null}
      <Badge
        text={
          data.attendance_approved
            ? py.attendanceApproved(data.attendance_number)
            : py.attendanceOpen
        }
        tone={data.attendance_approved ? "accent" : "neutral"}
      />
      {params.origin === "saved" ? (
        <Badge
          text={py.parametersSaved(
            params.valid_from
              ? `${params.valid_from.slice(5, 7)}.${params.valid_from.slice(0, 4)}`
              : "",
          )}
          tone="accent"
        />
      ) : params.origin === "legal_default" ? (
        <Badge text={py.parametersDefault} tone="warning" />
      ) : (
        <Badge text={py.parametersFallback} tone="danger" />
      )}
    </View>
  );
}

// --- bordro ekranı ---

export function PayrollScreen({
  user,
  initialMonth,
  onOpenEmployee,
  onOpenAttendance,
  onOpenWages,
  onOpenParameters,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  initialMonth?: string;
  onOpenEmployee: (month: string, id: number, tab?: "opening") => void;
  onOpenAttendance: (month: string) => void;
  onOpenWages: (former: boolean) => void;
  onOpenParameters: (month: string) => void;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const [month, setMonth] = useState<Month>(() => parseMonth(initialMonth) ?? previousMonth());
  const [view, setView] = useState<View_>("bordro");
  const [onlyWarnings, setOnlyWarnings] = useState(false);
  const [open, setOpen] = useState<"approve" | "reopen" | "payment" | "history" | null>(null);
  const [figure, setFigure] = useState<number | null>(null);
  const [done, setDone] = useState("");
  const load = useCallback(() => getPayrollMonth(month.year, month.month), [month]);
  const payroll = useLoad(load, onSessionLost);
  const file = useFileShare(onSessionLost);
  const follow = useRun(onSessionLost);
  const data = payroll.data;
  const writer = can(user, PAYROLL, "change");
  const approver = can(user, PAYROLL, "approve");
  const locked = Boolean(data?.payroll.approved);
  const label = data?.period_label ?? monthLabel(month);
  const shown: View_ = data && !data.net ? "maliyet" : view;
  const figureRow = data?.rows.find((row) => row.employee.id === figure) ?? null;

  const go = (delta: number) => {
    setMonth((current) => shiftMonth(current, delta));
    setOpen(null);
    setFigure(null);
    setDone("");
  };
  const finish = (message: string) => {
    setOpen(null);
    setFigure(null);
    setDone(message);
    payroll.reload();
  };
  const output = (kind: PayrollOutput, options: { employee?: number; approval?: number } = {}) =>
    void file.share(`${kind}-${options.approval ?? ""}`, () =>
      payrollOutput(month.year, month.month, kind, options),
    );

  async function toggleFollow(employee: number, name: string, following: boolean) {
    const result = await follow.run(() =>
      setFollowCard(month.year, month.month, { employee, follow: !following }),
    );
    if (result) finish(following ? pa.unfollowed(name) : pa.followed(name));
  }

  return (
    <Screen
      title={pe.title}
      subtitle={pn.viewPayroll}
      onBack={onBack}
      refreshing={payroll.loading}
      onRefresh={payroll.reload}
    >
      <MonthNav label={label} onPrev={() => go(-1)} onNext={() => go(1)} />
      <Text style={styles.muted}>{py.intro}</Text>
      {data ? <StatusBadges data={data} /> : null}
      {data ? (
        <View style={styles.actions}>
          {can(user, "personnel.settings") ? (
            <Button
              title={py.parameters}
              variant="secondary"
              onPress={() => onOpenParameters(monthParam(month))}
              testID="py-parameters"
            />
          ) : null}
          {data.net ? (
            <Button
              title={pn.registerPdf}
              icon="share-outline"
              variant="secondary"
              loading={file.busy === "register-"}
              onPress={() => output("register")}
              testID="py-register"
            />
          ) : null}
          <Button
            title={py.employerCostPdf}
            icon="share-outline"
            variant="secondary"
            loading={file.busy === "employer-cost-"}
            onPress={() => output("employer-cost")}
            testID="py-employer-cost"
          />
          <Button
            title={py.excel}
            icon="share-outline"
            variant="secondary"
            loading={file.busy === "xlsx-"}
            onPress={() => output("xlsx")}
            testID="py-excel"
          />
          {locked ? (
            <Button
              title={pa.payslips}
              icon="share-outline"
              variant="secondary"
              loading={file.busy === "payslips-"}
              onPress={() => output("payslips")}
              testID="py-payslips"
            />
          ) : null}
          {data.payroll.history.length ? (
            <Button
              title={pa.history}
              variant="secondary"
              onPress={() => setOpen("history")}
              testID="py-history"
            />
          ) : null}
          {locked && approver ? (
            <Button
              title={pa.paymentFix}
              variant="secondary"
              onPress={() => setOpen("payment")}
              testID="py-payment"
            />
          ) : null}
          {locked && approver ? (
            <Button
              title={pa.reopen}
              variant="secondary"
              disabled={!data.payroll.can_reopen}
              onPress={() => setOpen("reopen")}
              testID="py-reopen"
            />
          ) : null}
          {data.net && !locked && approver ? (
            <Button
              title={pa.approve}
              disabled={data.payroll.gates === null}
              onPress={() => setOpen("approve")}
              testID="py-approve"
            />
          ) : null}
        </View>
      ) : null}
      {locked ? <Text style={styles.muted}>{pa.payslipHint}</Text> : null}
      {locked && approver && data && !data.payroll.can_reopen ? (
        <Text style={styles.muted}>{pa.reopenOnlyLatest}</Text>
      ) : null}
      {payroll.error ? <Notice tone="error">{payroll.error}</Notice> : null}
      {file.error ? <Notice tone="error">{file.error}</Notice> : null}
      {file.message ? <Success>{file.message}</Success> : null}
      {follow.error ? <Notice tone="error">{follow.error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {data && !data.net ? (
        <Notice tone="warning">
          {pn.beforeStart(monthLabel(parseMonth(data.start) ?? month))}
        </Notice>
      ) : null}
      {data ? (
        <Checklist
          data={data}
          user={user}
          month={month}
          writer={writer}
          followBusy={follow.busy}
          onAttendance={() => onOpenAttendance(monthParam(month))}
          onParameters={() => onOpenParameters(monthParam(month))}
          onOpening={(id) => onOpenEmployee(monthParam(month), id, "opening")}
          onWages={onOpenWages}
          onView={setView}
          onPrevious={() => go(-1)}
          onFollow={(id, name, following) => void toggleFollow(id, name, following)}
        />
      ) : null}
      {data?.net ? (
        <View style={styles.chips}>
          {(
            [
              ["bordro", pn.viewPayroll],
              ["maliyet", pn.viewEmployerCost],
              ["kalemler", pn.viewItems],
            ] as [View_, string][]
          ).map(([value, text]) => (
            <Chip
              key={value}
              label={text}
              selected={shown === value}
              onPress={() => setView(value)}
              testID={`py-view-${value}`}
            />
          ))}
        </View>
      ) : null}
      {data && shown === "bordro" ? (
        <NetView
          data={data}
          onlyWarnings={onlyWarnings}
          setOnlyWarnings={setOnlyWarnings}
          onOpen={(id) => onOpenEmployee(monthParam(month), id)}
        />
      ) : null}
      {data && shown === "maliyet" ? (
        <CostView
          data={data}
          canEnter={writer && !locked}
          onFigure={setFigure}
          onOpen={(id) => onOpenEmployee(monthParam(month), id)}
        />
      ) : null}
      {data && shown === "kalemler" ? (
        <ItemsView
          data={data}
          writer={writer}
          onChanged={(message) => finish(message)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {figureRow && data ? (
        <FigureSheet
          data={data}
          row={figureRow}
          onDone={(message) => finish(message)}
          onClose={() => setFigure(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {open === "approve" && data ? (
        <ApproveSheet
          data={data}
          onDone={(number) => finish(pa.approved(label, number))}
          onFailed={() => payroll.reload()}
          onClose={() => setOpen(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {open === "reopen" ? (
        <ReasonSheet
          title={pa.reopenTitle(label)}
          intro={pa.reopenIntro}
          label={pa.reopenReason}
          confirm={pa.reopen}
          submit={(reason) => reopenPayroll(month.year, month.month, reason)}
          onDone={() => finish(pa.reopened(label))}
          onClose={() => setOpen(null)}
          onSessionLost={onSessionLost}
          testID="py-reopen-sheet"
        />
      ) : null}
      {open === "payment" && data?.payroll.approval ? (
        <PaymentDateSheet
          data={data}
          onDone={() => finish(pa.paymentFixed)}
          onClose={() => setOpen(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {open === "history" && data ? (
        <HistorySheet data={data} file={file} onOutput={output} onClose={() => setOpen(null)} />
      ) : null}
    </Screen>
  );
}

type Tone = "ok" | "warn" | "error";
interface CheckLine {
  key: string;
  tone: Tone;
  text: string;
  action?: { label: string; onPress: () => void };
}

const TONE_ICON: Record<
  Tone,
  { name: "checkmark-circle" | "alert-circle" | "close-circle"; color: string }
> = {
  ok: { name: "checkmark-circle", color: colors.accent },
  warn: { name: "alert-circle", color: colors.warning },
  error: { name: "close-circle", color: colors.danger },
};

function Checklist({
  data,
  user,
  month,
  writer,
  followBusy,
  onAttendance,
  onParameters,
  onOpening,
  onWages,
  onView,
  onPrevious,
  onFollow,
}: {
  data: PayrollMonth;
  user: CurrentUser;
  month: Month;
  writer: boolean;
  followBusy: boolean;
  onAttendance: () => void;
  onParameters: () => void;
  onOpening: (id: number) => void;
  onWages: (former: boolean) => void;
  onView: (view: View_) => void;
  onPrevious: () => void;
  onFollow: (id: number, name: string, following: boolean) => void;
}) {
  if (data.payroll.approved) {
    return (
      <Card style={styles.card} testID="py-checklist">
        <Text style={styles.heading}>{pn.checklistTitle}</Text>
        <Text style={styles.body}>{pa.lockedLine(data.payroll.number)}</Text>
      </Card>
    );
  }
  const lines: CheckLine[] = [];
  const canAttendance = can(user, "personnel.attendance");
  lines.push(
    data.attendance_approved
      ? { key: "att", tone: "ok", text: pn.checkAttendanceOk(data.attendance_number) }
      : {
          key: "att",
          tone: "warn",
          text: py.attendanceOpenHint,
          action: canAttendance ? { label: py.openAttendance, onPress: onAttendance } : undefined,
        },
  );
  const params = data.parameters;
  const paramAction = can(user, "personnel.settings")
    ? { label: py.openParameters, onPress: onParameters }
    : undefined;
  lines.push(
    params.origin === "saved"
      ? { key: "par", tone: "ok", text: pn.checkParametersOk }
      : params.origin === "legal_default"
        ? {
            key: "par",
            tone: "warn",
            text: py.parametersDefaultHint(data.year),
            action: paramAction,
          }
        : {
            key: "par",
            tone: "error",
            text: py.parametersFallbackHint(data.year, params.year),
            action: paramAction,
          },
  );
  const firstWith = (predicate: (row: PayrollRow) => boolean) =>
    data.rows.find(predicate)?.employee.id;
  if (data.net) {
    const missing = missingOpenings(data);
    if (!missing.length) lines.push({ key: "open", tone: "ok", text: pn.checkOpeningsOk });
    for (const [entry, count] of missing) {
      const future = isFutureMonth(data.year, entry);
      const id = firstWith(
        (row) => !row.external && row.opening_needed && row.entry_month === entry,
      );
      lines.push({
        key: `open-${entry}`,
        tone: "error",
        text:
          pn.checkOpeningsMissing(count, monthLabel({ year: data.year, month: entry })) +
          (future ? ` · ${pn.futureOpeningLater}` : ""),
        action:
          writer && !future && id
            ? { label: pn.openingEnter, onPress: () => onOpening(id) }
            : undefined,
      });
    }
  }
  for (const [entry, count] of staleOpenings(data)) {
    const id = firstWith((row) =>
      row.carry_months.some(
        (link) =>
          link.month === entry && link.kind === "opening" && link.flags.includes("opening_stale"),
      ),
    );
    lines.push({
      key: `stale-${entry}`,
      tone: "warn",
      text: pn.checkStaleOpenings(count, monthLabel({ year: data.year, month: entry })),
      action:
        writer && id ? { label: pn.staleOpeningAction, onPress: () => onOpening(id) } : undefined,
    });
  }
  const missingWage = data.rows.filter(
    (row) => !row.external && row.warnings.includes("missing_wage"),
  );
  if (missingWage.length)
    lines.push({
      key: "wages",
      tone: "warn",
      text: py.missingWages(missingWage.length),
      action: can(user, "personnel.wages")
        ? {
            label: py.goToWages,
            onPress: () => onWages(missingWage.some((row) => !row.employee.is_active)),
          }
        : undefined,
    });
  const figures = data.rows.filter((row) => row.warnings.includes("external_missing"));
  if (figures.length)
    lines.push({
      key: "figures",
      tone: "warn",
      text: py.externalMissing(figures.length),
      action: { label: py.enterFigures, onPress: () => onView("maliyet") },
    });
  if (data.net) {
    const negative = data.rows.filter((row) => row.warnings.includes("negative_payable")).length;
    if (negative) lines.push({ key: "neg", tone: "error", text: pn.checkNegative(negative) });
    const carry = data.rows.filter((row) => row.warnings.includes("carry_incomplete")).length;
    if (carry) lines.push({ key: "carry", tone: "warn", text: pn.checkCarry(carry) });
  }
  if (data.orphan_items.length)
    lines.push({
      key: "orphans",
      tone: "warn",
      text: pn.checkOrphans(data.orphan_items.length),
      action: { label: pn.viewItems, onPress: () => onView("kalemler") },
    });
  const extItems = externalItems(data.rows).length;
  if (extItems)
    lines.push({
      key: "ext-items",
      tone: "warn",
      text: pn.checkExternalItems(extItems),
      action: { label: pn.viewItems, onPress: () => onView("kalemler") },
    });
  if (data.net && data.payroll.previous_open)
    lines.push({
      key: "prev",
      tone: "error",
      text: pa.previousOpenLine(monthLabel(shiftMonth(month, -1))),
      action: { label: pa.openPrevious, onPress: onPrevious },
    });
  if (data.net && data.payroll.gates !== null) {
    const blocking = data.payroll.gates.filter((gate) => gate.level !== "notice").length;
    lines.push(
      blocking
        ? { key: "gates", tone: "warn", text: pa.notReadyLine(blocking) }
        : { key: "gates", tone: "ok", text: pa.readyLine },
    );
  }
  return (
    <Card style={styles.card} testID="py-checklist">
      <Text style={styles.heading}>{pn.checklistTitle}</Text>
      {lines.map((line) => (
        <View key={line.key} style={local.check} testID={`py-check-${line.key}`}>
          <Ionicons name={TONE_ICON[line.tone].name} size={18} color={TONE_ICON[line.tone].color} />
          <View style={styles.flex}>
            <Text style={styles.body}>{line.text}</Text>
            {line.action ? (
              <Pressable
                accessibilityRole="button"
                onPress={line.action.onPress}
                testID={`py-check-${line.key}-action`}
              >
                <Text style={local.link}>{line.action.label}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ))}
      {data.payroll.card_changes.length ? (
        <View style={styles.gap} testID="py-card-changes">
          <Text style={styles.title}>{pa.cardChangesTitle}</Text>
          <Text style={styles.muted}>{pa.cardChangesHint}</Text>
          {data.payroll.card_changes.map((change) => (
            <View key={change.employee} style={styles.gap}>
              <Text style={styles.body}>
                {pa.cardChange(
                  change.full_name,
                  pa.flags(change.approved_external, change.approved_bes),
                  pa.flags(change.card_external, change.card_bes),
                )}
              </Text>
              {change.following ? <Badge text={pa.followingBadge} tone="accent" /> : null}
              {change.figure_keeps_external ? (
                <Text style={styles.muted}>{pa.figureKeepsExternal}</Text>
              ) : null}
              {writer ? (
                <Button
                  title={change.following ? pa.unfollow : pa.follow}
                  variant="secondary"
                  loading={followBusy}
                  onPress={() => onFollow(change.employee, change.full_name, change.following)}
                  testID={`py-follow-${change.employee}`}
                />
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

function Stat({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={local.stat}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.title, bold && { color: colors.accent }]}>{value}</Text>
    </View>
  );
}

function NetView({
  data,
  onlyWarnings,
  setOnlyWarnings,
  onOpen,
}: {
  data: PayrollMonth;
  onlyWarnings: boolean;
  setOnlyWarnings: (value: boolean) => void;
  onOpen: (id: number) => void;
}) {
  const totals = data.totals;
  const computed = data.rows.filter((row) => !row.external);
  const rows = onlyWarnings ? computed.filter((row) => row.warnings.length) : computed;
  const external = data.rows.filter((row) => row.external);
  return (
    <>
      <View style={local.stats} testID="py-net-stats">
        <Stat label={pn.statPeople} value={`${computed.length} / ${totals.external_count}`} />
        <Stat label={pn.statGross} value={money(totals.computed_gross_total)} />
        <Stat label={pn.statIncomeTax} value={money(totals.income_tax)} />
        <Stat label={pn.statStampTax} value={money(totals.stamp_tax)} />
        <Stat label={pn.statNet} value={money(totals.net_pay)} />
        <Stat label={pn.statPayable} value={money(totals.payable)} bold />
      </View>
      <View style={styles.switchRow}>
        <Text style={[styles.body, styles.flex]}>{pn.onlyWarnings}</Text>
        <Switch
          value={onlyWarnings}
          onValueChange={setOnlyWarnings}
          trackColor={{ true: colors.accent }}
          testID="py-only-warnings"
        />
      </View>
      {rows.length === 0 ? <Empty icon="document-text-outline" text={pn.emptyComputed} /> : null}
      {rows.map((row) => {
        const line = row.line;
        const negative = Number(line.payable ?? 0) < 0;
        return (
          <Pressable
            key={row.employee.id}
            accessibilityRole="button"
            accessibilityLabel={pn.openBreakdown(row.employee.full_name)}
            onPress={() => onOpen(row.employee.id)}
            testID={`py-row-${row.employee.id}`}
            style={({ pressed }) => [pressed && styles.pressed]}
          >
            <Card style={styles.card}>
              <View style={styles.badges}>
                <Text style={styles.title}>{row.employee.full_name}</Text>
                <WarningBadge warnings={row.warnings} />
              </View>
              <Text style={styles.muted}>
                {[
                  row.employee.employee_no,
                  row.employee.department,
                  `${pn.col.sgkDays} ${line.sgk_days}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
              <Line label={pn.col.gross} value={money(line.gross_total)} />
              <Line label={pn.col.incomeTax} value={money(line.income_tax)} />
              <Line label={pn.col.stampTax} value={money(line.stamp_tax)} />
              <Line label={pn.col.net} value={money(line.net_pay)} />
              <View style={local.line}>
                <Text style={[styles.body, styles.flex, local.bold]}>{pn.col.payable}</Text>
                <Text style={[styles.body, local.value, local.bold, negative && styles.danger]}>
                  {money(line.payable)}
                </Text>
              </View>
            </Card>
          </Pressable>
        );
      })}
      {external.length ? (
        <Text style={styles.muted}>
          {pn.externalLine(
            external.length,
            money(Number(totals.gross_total) - Number(totals.computed_gross_total)),
            money(Number(totals.employer_cost) - Number(totals.computed_employer_cost)),
          )}
        </Text>
      ) : null}
    </>
  );
}

function CostView({
  data,
  canEnter,
  onFigure,
  onOpen,
}: {
  data: PayrollMonth;
  canEnter: boolean;
  onFigure: (id: number) => void;
  onOpen: (id: number) => void;
}) {
  const totals = data.totals;
  const values = data.parameters.values;
  const cols = py.col;
  return (
    <>
      <View style={local.stats} testID="py-cost-stats">
        <Stat label={py.totalCost} value={money(totals.employer_cost)} bold />
        <Stat label={py.grossTotal} value={money(totals.gross_total)} />
        <Stat label={py.employerSgk} value={money(totals.employer_sgk)} />
        <Stat label={py.employerUnemployment} value={money(totals.employer_unemployment)} />
        <Stat label={py.employerRate} value={`%${values.employer_rate.replace(".", ",")}`} />
      </View>
      <Text style={styles.heading}>{py.employerCostTitle}</Text>
      <Text style={styles.muted}>{py.employerCostHint}</Text>
      {data.rows.length === 0 ? <Empty icon="document-text-outline" text={py.empty} /> : null}
      {data.rows.map((row) => {
        const line = row.line;
        const gross = row.external ? row.figure?.gross_total : row.gross_total;
        const cost = row.external ? row.figure?.employer_cost : row.employer_cost;
        const share =
          gross && cost && Number(gross) > 0
            ? `%${((Number(cost) / Number(gross)) * 100).toFixed(2).replace(".", ",")}`
            : "";
        const warnings = row.warnings.filter((code) => code in py.warning);
        return (
          <Card key={row.employee.id} style={styles.card} testID={`py-cost-${row.employee.id}`}>
            <Pressable
              accessibilityRole="button"
              disabled={row.external}
              onPress={() => onOpen(row.employee.id)}
            >
              <Text style={styles.title}>{row.employee.full_name}</Text>
            </Pressable>
            <View style={styles.badges}>
              {row.external ? <Badge text={py.external} /> : null}
              {warnings.map((code) => (
                <Badge
                  key={code}
                  text={warningLabel(code)}
                  tone={
                    code === "below_minimum_wage" || code === "pay_without_sgk_days"
                      ? "danger"
                      : code === "exit_in_month"
                        ? "neutral"
                        : "warning"
                  }
                />
              ))}
              {!row.external && line.floor_applied ? (
                <Badge text={py.floorApplied} tone="accent" />
              ) : null}
              {!row.external && line.ceiling_applied ? (
                <Badge text={py.ceilingApplied} tone="accent" />
              ) : null}
            </View>
            <Text style={styles.muted}>
              {[
                row.employee.employee_no,
                row.employee.department,
                row.external ? "" : `${cols.sgkDays} ${line.sgk_days}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
            <Line label={cols.grossTotal} value={money(gross)} />
            {row.external ? null : (
              <>
                <Line label={cols.sgkBase} value={money(line.sgk_base)} />
                <Line
                  label={cols.employerSgk(values.employer_sgk_rate.replace(".", ","))}
                  value={money(line.employer_sgk_gross)}
                />
                <Line
                  label={cols.incentive(values.incentive_points)}
                  value={money(line.incentive, true)}
                />
                <Line
                  label={cols.employerUnemployment(
                    values.employer_unemployment_rate.replace(".", ","),
                  )}
                  value={money(line.employer_unemployment)}
                />
                {Number(line.floor_gap) ? (
                  <Line label={cols.floorGap} value={money(line.floor_gap)} />
                ) : null}
              </>
            )}
            <Line label={cols.employerCost} value={money(cost)} bold />
            {share ? <Line label={cols.share} value={share} /> : null}
            {warnings.map((code) =>
              warningHelp(code) ? (
                <Text key={code} style={styles.muted}>
                  {warningHelp(code)}
                </Text>
              ) : null,
            )}
            {row.external && canEnter ? (
              <Button
                title={row.figure ? py.editFigures : py.enterFigures}
                variant="secondary"
                onPress={() => onFigure(row.employee.id)}
                testID={`py-figure-${row.employee.id}`}
              />
            ) : null}
          </Card>
        );
      })}
      <Card style={styles.card}>
        <Text style={styles.title}>{py.totals}</Text>
        <Line label={cols.grossTotal} value={money(totals.gross_total)} />
        <Line label={cols.sgkBase} value={money(totals.sgk_base)} />
        <Line label={py.employerSgk} value={money(totals.employer_sgk)} />
        <Line
          label={cols.incentive(values.incentive_points)}
          value={money(totals.incentive, true)}
        />
        <Line label={py.employerUnemployment} value={money(totals.employer_unemployment)} />
        <Line label={cols.floorGap} value={money(totals.floor_gap)} />
        <Line label={cols.employerCost} value={money(totals.employer_cost)} bold />
      </Card>
    </>
  );
}

// --- ek ödeme ve kesintiler ---

function ItemsView({
  data,
  writer,
  onChanged,
  onSessionLost,
}: {
  data: PayrollMonth;
  writer: boolean;
  onChanged: (message: string) => void;
  onSessionLost: Lost;
}) {
  const [category, setCategory] = useState<PayrollItemCategory | null>(null);
  const [showRemoved, setShowRemoved] = useState(false);
  const [editing, setEditing] = useState<PayrollItemRecord | "new" | null>(null);
  const [removing, setRemoving] = useState<PayrollItemRecord | null>(null);
  const loadRemoved = useCallback(
    () =>
      listPayrollItems({ year: data.year, month: data.month, is_active: false, page_size: 500 }),
    [data.year, data.month],
  );
  const removed = useLoad(showRemoved ? loadRemoved : null, onSessionLost);
  const locked = data.payroll.approved;
  const future = isFutureMonth(data.year, data.month);
  const active = monthItems(data.rows, data.orphan_items);
  const orphanIds = new Set(data.orphan_items.map((item) => item.id));
  const external = externalItems(data.rows);
  const externalIds = new Set(external.map((item) => item.id));
  const all = [...active, ...(showRemoved ? (removed.data?.results ?? []) : [])];
  const rows = category ? all.filter((item) => item.category === category) : all;
  const totals = new Map<PayrollItemCategory, number>();
  for (const item of active)
    if (!orphanIds.has(item.id) && !externalIds.has(item.id))
      totals.set(item.category, (totals.get(item.category) ?? 0) + Number(item.amount));
  return (
    <>
      {locked ? <Notice tone="warning">{pa.locked}</Notice> : null}
      {future ? <Notice tone="warning">{pn.futureItemsHint}</Notice> : null}
      {data.orphan_items.length ? (
        <Notice tone="warning">{pn.orphanAlert(data.orphan_items.length)}</Notice>
      ) : null}
      {external.length ? (
        <Notice tone="warning">{pn.externalItemsAlert(external.length)}</Notice>
      ) : null}
      {writer ? (
        <Button
          title={pn.addItem}
          icon="add"
          disabled={locked || future}
          onPress={() => setEditing("new")}
          testID="py-item-add"
        />
      ) : null}
      <View style={styles.chips}>
        <Chip
          label={pe.statusAll}
          selected={category === null}
          onPress={() => setCategory(null)}
          testID="py-item-cat-all"
        />
        {[...EXTRA_CATEGORIES, ...DEDUCTION_CATEGORIES].map((code) => (
          <Chip
            key={code}
            label={CATEGORY_LABELS[code]}
            selected={category === code}
            onPress={() => setCategory(code)}
            testID={`py-item-cat-${code}`}
          />
        ))}
      </View>
      <View style={styles.switchRow}>
        <Text style={[styles.body, styles.flex]}>{pn.showRemoved}</Text>
        <Switch
          value={showRemoved}
          onValueChange={setShowRemoved}
          trackColor={{ true: colors.accent }}
          testID="py-item-removed"
        />
      </View>
      {totals.size ? (
        <View style={styles.badges}>
          <Text style={styles.label}>{`${pn.categoryTotals}:`}</Text>
          {[...totals.entries()].map(([code, sum]) => (
            <Badge
              key={code}
              text={`${CATEGORY_LABELS[code]} ${money(sum, itemKind(code) === "DEDUCTION")}`}
            />
          ))}
        </View>
      ) : null}
      {removed.error ? <Notice tone="error">{removed.error}</Notice> : null}
      {rows.length === 0 ? <Empty icon="receipt-outline" text={pn.itemsEmpty} /> : null}
      {rows.map((item) => (
        <Card
          key={item.id}
          style={[styles.card, !item.is_active && local.removed]}
          testID={`py-item-${item.id}`}
        >
          <View style={styles.badges}>
            <Text style={[styles.title, !item.is_active && local.strike]}>
              {item.employee_name}
            </Text>
            {orphanIds.has(item.id) ? <Badge text={pn.itemNotEmployed} tone="warning" /> : null}
            {externalIds.has(item.id) ? <Badge text={pn.itemExternal} /> : null}
          </View>
          <Line label={itemLabel(item)} value={money(item.amount, item.kind === "DEDUCTION")} />
          <Text style={styles.muted}>
            {item.is_active
              ? pn.enteredAt(
                  item.updated_by_name ?? item.created_by_name ?? "",
                  formatDateTime(item.updated_at),
                )
              : pn.itemRemovedReason(
                  item.removed_by_name ?? "",
                  formatDateTime(item.removed_at),
                  item.removal_reason,
                )}
          </Text>
          {writer && item.is_active && !locked ? (
            <View style={styles.actions}>
              <Button
                title={pn.editItem}
                variant="secondary"
                onPress={() => setEditing(item)}
                testID={`py-item-edit-${item.id}`}
              />
              <Button
                title={pn.removeItem}
                variant="secondary"
                onPress={() => setRemoving(item)}
                testID={`py-item-remove-${item.id}`}
              />
            </View>
          ) : null}
        </Card>
      ))}
      {editing ? (
        <ItemSheet
          data={data}
          item={editing === "new" ? null : editing}
          onDone={() => {
            setEditing(null);
            onChanged(pn.itemSaved);
          }}
          onClose={() => setEditing(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {removing ? (
        <ReasonSheet
          title={pn.removeItemTitle}
          intro={pn.removeItemIntro}
          extra={`${removing.employee_name} · ${itemLabel(removing)} · ${money(removing.amount, removing.kind === "DEDUCTION")}`}
          label={pn.removeReason}
          confirm={pn.removeItem}
          submit={(reason) => removePayrollItem(removing.id, reason)}
          onDone={() => {
            setRemoving(null);
            removed.reload();
            onChanged(pn.itemRemoved);
          }}
          onClose={() => setRemoving(null)}
          onSessionLost={onSessionLost}
          testID="py-item-remove-sheet"
        />
      ) : null}
    </>
  );
}

export function ItemSheet({
  data,
  item,
  employee,
  onDone,
  onClose,
  onSessionLost,
}: {
  data: PayrollMonth;
  item: PayrollItemRecord | null;
  employee?: number;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const people = useMemo(
    () => data.rows.filter((row) => !row.external).map((row) => row.employee),
    [data.rows],
  );
  const [person, setPerson] = useState<number | null>(item?.employee ?? employee ?? null);
  const [category, setCategory] = useState<PayrollItemCategory | null>(item?.category ?? null);
  const [description, setDescription] = useState(item?.description ?? "");
  const [amount, setAmount] = useState(item ? item.amount.replace(".", ",") : "");
  const [picking, setPicking] = useState(false);
  const { busy, error, setError, run } = useRun(onSessionLost);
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
  const chosen = people.find((row) => row.id === person) ?? null;
  const kinds = item ? (item.kind === "EXTRA" ? EXTRA_CATEGORIES : DEDUCTION_CATEGORIES) : null;
  const limit = Number(data.parameters.values.meal_exemption_daily);

  async function save() {
    const missing: string[] = [];
    if (!person) missing.push(pn.itemPerson);
    if (!category) missing.push(pn.itemCategory);
    if (!amount.trim()) missing.push(pn.itemAmount);
    if (missing.length) return setError(`${missing.join(", ")}: ${required}`);
    if (category && DESCRIBED_CATEGORIES.includes(category) && !description.trim())
      return setError(pn.descriptionRequired);
    const parsed = parseMoney(amount);
    if (!parsed) return setError(py.invalidAmount);
    const payload = {
      category: category as PayrollItemCategory,
      description: description.trim(),
      amount: parsed,
    };
    const saved = await run(() =>
      item
        ? updatePayrollItem(item.id, payload)
        : addPayrollItem(data.year, data.month, { employee: person as number, ...payload }),
    );
    if (saved) onDone();
  }

  const group = (title: string, codes: PayrollItemCategory[]) => (
    <>
      <Text style={styles.label}>{title}</Text>
      <View style={styles.chips}>
        {codes.map((code) => (
          <Chip
            key={code}
            label={CATEGORY_LABELS[code]}
            selected={category === code}
            onPress={() => setCategory(code)}
            testID={`py-item-category-${code}`}
          />
        ))}
      </View>
    </>
  );

  return (
    <>
      <Sheet
        visible={!picking}
        title={item ? pn.itemTitleEdit(item.employee_name) : pn.itemTitleNew}
        onClose={busy ? () => undefined : onClose}
        testID="py-item-sheet"
      >
        <Text style={styles.muted}>{data.period_label}</Text>
        <PickerField
          label={pn.itemPerson}
          value={
            chosen
              ? chosen.employee_no
                ? `${chosen.full_name} (${chosen.employee_no})`
                : chosen.full_name
              : (item?.employee_name ?? "")
          }
          disabled={Boolean(item)}
          onPress={() => setPicking(true)}
          testID="py-item-person"
        />
        {!kinds || kinds === EXTRA_CATEGORIES ? group(pn.groupExtra, EXTRA_CATEGORIES) : null}
        {!kinds || kinds === DEDUCTION_CATEGORIES
          ? group(pn.groupDeduction, DEDUCTION_CATEGORIES)
          : null}
        {item ? <Text style={styles.muted}>{pn.itemKindLocked}</Text> : null}
        {category === "GARNISHMENT" ? <Text style={styles.muted}>{pn.garnishmentHelp}</Text> : null}
        {category === "MEAL" ? (
          limit > 0 ? (
            <Text style={styles.muted}>{pn.mealHelp(formatMoney(limit))}</Text>
          ) : (
            <Text style={{ color: colors.warning }}>{pn.mealNoLimit}</Text>
          )
        ) : null}
        <Field
          label={pn.itemDescription}
          value={description}
          onChangeText={setDescription}
          maxLength={100}
          testID="py-item-description"
        />
        <Text style={styles.muted}>{pn.descriptionHelp}</Text>
        <Field
          label={pn.itemAmount}
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          testID="py-item-amount"
        />
        {isPastMonth(data.year, data.month) ? (
          <Text style={styles.muted}>{pn.laterMonthsHint}</Text>
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button title={pn.save} loading={busy} onPress={() => void save()} testID="py-item-save" />
      </Sheet>
      {picking ? (
        <SearchPicker
          visible
          title={pn.itemPerson}
          search={search}
          toItem={(row) => ({
            id: row.id,
            title: row.full_name,
            subtitle: [row.employee_no, row.department].filter(Boolean).join(" · "),
          })}
          onPick={(row) => {
            setPerson(row.id);
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
          testID="py-item-picker"
        />
      ) : null}
    </>
  );
}

// --- mali müşavir rakamları ---

export function FigureSheet({
  data,
  row,
  onDone,
  onClose,
  onSessionLost,
}: {
  data: PayrollMonth;
  row: PayrollRow;
  onDone: (message: string) => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const figure = row.figure;
  const [gross, setGross] = useState(figure ? figure.gross_total.replace(".", ",") : "");
  const [cost, setCost] = useState(figure ? figure.employer_cost.replace(".", ",") : "");
  const [note, setNote] = useState(figure?.note ?? "");
  const [removing, setRemoving] = useState(false);
  const { busy, error, setError, run } = useRun(onSessionLost);
  async function save() {
    if (!gross.trim() || !cost.trim()) return setError(required);
    const g = parseMoney(gross, true);
    const c = parseMoney(cost, true);
    if (g === null || c === null) return setError(py.invalidAmount);
    if (Number(c) < Number(g)) return setError(py.figureCostBelowGross);
    const saved = await run(() =>
      setExternalFigure(data.year, data.month, {
        employee: row.employee.id,
        gross_total: g,
        employer_cost: c,
        note: note.trim(),
      }),
    );
    if (saved) onDone(py.figuresSaved);
  }
  if (removing && figure) {
    return (
      <ReasonSheet
        title={pn.removeFigures}
        intro={pn.removeFiguresIntro}
        label={pn.removeReason}
        confirm={pn.removeFigures}
        submit={(reason) => removeExternalFigure(figure.id, reason)}
        onDone={() => onDone(pn.figuresRemoved)}
        onClose={() => setRemoving(false)}
        onSessionLost={onSessionLost}
        testID="py-figure-remove"
      />
    );
  }
  return (
    <Sheet
      visible
      title={py.figuresTitle(row.employee.full_name)}
      onClose={busy ? () => undefined : onClose}
      testID="py-figure-sheet"
    >
      <Text style={styles.muted}>{py.figuresIntro(data.period_label)}</Text>
      <Field
        label={py.figureGross}
        value={gross}
        onChangeText={setGross}
        keyboardType="decimal-pad"
        testID="py-figure-gross"
      />
      <Field
        label={py.figureCost}
        value={cost}
        onChangeText={setCost}
        keyboardType="decimal-pad"
        testID="py-figure-cost"
      />
      <Field
        label={py.figureNote}
        value={note}
        onChangeText={setNote}
        maxLength={200}
        testID="py-figure-note"
      />
      <Text style={styles.muted}>{py.figureNoteHelp}</Text>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button title={py.save} loading={busy} onPress={() => void save()} testID="py-figure-save" />
      {figure ? (
        <Button
          title={pn.removeFigures}
          variant="secondary"
          onPress={() => setRemoving(true)}
          testID="py-figure-remove-open"
        />
      ) : null}
    </Sheet>
  );
}

// --- onay ---

function gateKey(gate: PayrollGate): string {
  return `${gate.code}:${gate.employees.map((person) => person.id).join(",")}`;
}

function ApproveSheet({
  data,
  onDone,
  onFailed,
  onClose,
  onSessionLost,
}: {
  data: PayrollMonth;
  onDone: (number: string) => void;
  onFailed: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [ticked, setTicked] = useState<string[]>([]);
  const [payment, setPayment] = useState("");
  const [serverGates, setServerGates] = useState<PayrollGate[] | null>(null);
  const { busy, error, setError, run } = useRun(onSessionLost);
  const gates = serverGates ?? data.payroll.gates ?? [];
  const bounds = paymentBounds(data.year, data.month);
  const iso = payment.trim() ? parseDate(payment) : null;
  const outOfRange = iso !== null && (iso < bounds.first || iso > bounds.last);
  const late = iso !== null && !outOfRange && iso > bounds.late;
  const block = gates.filter((gate) => gate.level === "block");
  const acknowledge = gates.filter((gate) => gate.level === "acknowledge");
  const notice = gates.filter((gate) => gate.level === "notice");
  const allTicked = acknowledge.every((gate) => ticked.includes(gateKey(gate)));
  const totals = data.totals;
  const ready =
    block.length === 0 &&
    allTicked &&
    iso !== null &&
    !outOfRange &&
    data.payroll.fingerprint !== null;
  const names = (gate: PayrollGate, max = 5) =>
    pa.people(
      gate.employees.slice(0, max).map((person) => person.full_name),
      Math.max(0, gate.employees.length - max),
    );

  async function approve() {
    if (!payment.trim()) return setError(`${pa.paymentDate}: ${required}`);
    if (!iso) return setError(pe.invalidDate(pa.paymentDate));
    const result = await run(async () => {
      try {
        return await approvePayroll(data.year, data.month, {
          payment_date: iso,
          fingerprint: data.payroll.fingerprint ?? "",
          acknowledged: acknowledge
            .filter((gate) => ticked.includes(gateKey(gate)))
            .map((gate) => gate.code),
        });
      } catch (err) {
        const fresh = getGateErrors(err);
        if (fresh.length) setServerGates(fresh);
        if (err instanceof ApiError) onFailed();
        throw err;
      }
    });
    if (result) onDone(result.number);
  }

  return (
    <Sheet
      visible
      title={pa.approveTitle(data.period_label)}
      onClose={busy ? () => undefined : onClose}
      testID="py-approve-sheet"
    >
      <Text style={styles.muted}>{pa.approveIntro}</Text>
      <Text style={styles.body}>
        {pa.totalsPeople(totals.employee_count - totals.external_count, totals.external_count)}
      </Text>
      <Line label={pn.col.gross} value={money(totals.gross_total)} />
      <Line label={pn.col.net} value={money(totals.net_pay)} />
      <Line label={pn.col.payable} value={money(totals.payable)} />
      <Line label={py.totalCost} value={money(totals.employer_cost)} bold />
      {block.length ? (
        <Notice tone="error">
          {`${pa.blockingTitle}\n${block
            .map((gate) =>
              gate.employees.length
                ? `${gateLabel(gate.code)}: ${names(gate)}`
                : gateLabel(gate.code),
            )
            .join("\n")}`}
        </Notice>
      ) : null}
      {acknowledge.length ? (
        <View style={styles.gap}>
          <Text style={styles.title}>{pa.acknowledgeTitle}</Text>
          {acknowledge.map((gate) => {
            const key = gateKey(gate);
            return (
              <View key={key} style={styles.gap}>
                <View style={styles.switchRow}>
                  <Text
                    style={[styles.body, styles.flex]}
                  >{`${pa.acknowledge}: ${gateLabel(gate.code)}`}</Text>
                  <Switch
                    value={ticked.includes(key)}
                    onValueChange={(value) =>
                      setTicked((current) =>
                        value ? [...current, key] : current.filter((k) => k !== key),
                      )
                    }
                    trackColor={{ true: colors.accent }}
                    testID={`py-ack-${gate.code}`}
                  />
                </View>
                {gate.employees.length ? (
                  <Text style={styles.muted}>
                    {gate.employees.map((person) => person.full_name).join(", ")}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}
      {notice.length ? (
        <View style={styles.gap}>
          <Text style={styles.title}>{pa.noticeTitle}</Text>
          {notice.map((gate) => (
            <Text key={gateKey(gate)} style={styles.muted}>
              {gate.employees.length
                ? `${gateLabel(gate.code)}: ${names(gate)}`
                : gateLabel(gate.code)}
            </Text>
          ))}
        </View>
      ) : null}
      {data.payroll.card_changes.length ? (
        <View style={styles.gap}>
          <Text style={styles.title}>{pa.cardChangesTitle}</Text>
          <Text style={styles.muted}>{pa.cardChangesApproveHint}</Text>
          {data.payroll.card_changes.map((change) => (
            <Text key={change.employee} style={styles.body}>
              {`${pa.cardChange(
                change.full_name,
                pa.flags(change.approved_external, change.approved_bes),
                pa.flags(change.card_external, change.card_bes),
              )}${change.following ? ` · ${pa.followingBadge}` : ""}\n${pa.storedAs(
                pa.flags(change.stored_external, change.stored_bes),
              )}`}
            </Text>
          ))}
        </View>
      ) : null}
      <Field
        label={`${pa.paymentDate} (${pe.dateHint})`}
        value={payment}
        onChangeText={setPayment}
        testID="py-approve-payment"
      />
      <Text style={styles.muted}>{pa.paymentDateHelp}</Text>
      {outOfRange ? (
        <Text style={styles.danger}>
          {pa.paymentDateRange(formatDate(bounds.first), formatDate(bounds.last))}
        </Text>
      ) : null}
      {late ? <Text style={{ color: colors.warning }}>{pa.paymentDateLate}</Text> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={pa.approveConfirm}
        loading={busy}
        disabled={!ready}
        onPress={() => void approve()}
        testID="py-approve-confirm"
      />
    </Sheet>
  );
}

function PaymentDateSheet({
  data,
  onDone,
  onClose,
  onSessionLost,
}: {
  data: PayrollMonth;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const current = data.payroll.approval?.payment_date ?? "";
  const [payment, setPayment] = useState(formatDate(current));
  const [reason, setReason] = useState("");
  const { busy, error, setError, run } = useRun(onSessionLost);
  const bounds = paymentBounds(data.year, data.month);
  const iso = payment.trim() ? parseDate(payment) : null;
  const outOfRange = iso !== null && (iso < bounds.first || iso > bounds.last);
  const changed = iso !== null && iso !== current;
  async function save() {
    if (!iso) return setError(pe.invalidDate(pa.paymentDate));
    if (!reason.trim()) return setError(`${pa.paymentFixReason}: ${required}`);
    const result = await run(() =>
      setPaymentDate(data.year, data.month, { payment_date: iso, reason: reason.trim() }),
    );
    if (result) onDone();
  }
  return (
    <Sheet
      visible
      title={pa.paymentFixTitle(data.period_label)}
      onClose={busy ? () => undefined : onClose}
      testID="py-payment-sheet"
    >
      <Text style={styles.muted}>{pa.paymentFixIntro}</Text>
      <Field
        label={`${pa.paymentDate} (${pe.dateHint})`}
        value={payment}
        onChangeText={setPayment}
        testID="py-payment-date"
      />
      {outOfRange ? (
        <Text style={styles.danger}>
          {pa.paymentDateRange(formatDate(bounds.first), formatDate(bounds.last))}
        </Text>
      ) : null}
      {changed && !outOfRange && iso > bounds.late ? (
        <Text style={{ color: colors.warning }}>{pa.paymentDateLate}</Text>
      ) : null}
      <Field
        label={pa.paymentFixReason}
        value={reason}
        onChangeText={setReason}
        multiline
        maxLength={500}
        testID="py-payment-reason"
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={pn.save}
        loading={busy}
        disabled={!changed || outOfRange}
        onPress={() => void save()}
        testID="py-payment-save"
      />
    </Sheet>
  );
}

function HistorySheet({
  data,
  file,
  onOutput,
  onClose,
}: {
  data: PayrollMonth;
  file: { busy: string | null; error: string; message: string };
  onOutput: (kind: PayrollOutput, options: { approval?: number }) => void;
  onClose: () => void;
}) {
  const history = [...data.payroll.history].reverse();
  const current = data.payroll.approval?.sequence;
  return (
    <Sheet
      visible
      title={pa.historyTitle(data.period_label)}
      onClose={onClose}
      testID="py-history-sheet"
    >
      {file.error ? <Notice tone="error">{file.error}</Notice> : null}
      {history.map((approval) => {
        const valid = approval.sequence === current && !approval.reopened_at;
        return (
          <Card
            key={approval.sequence}
            style={styles.card}
            testID={`py-approval-${approval.sequence}`}
          >
            <View style={styles.badges}>
              <Text style={[styles.body, styles.flex]}>
                {pa.historyLine(
                  approval.sequence,
                  approval.approved_by_name ?? "",
                  formatDateTime(approval.approved_at),
                  formatDate(approval.payment_date),
                )}
              </Text>
              <Badge
                text={valid ? pa.historyCurrent : pa.historySuperseded}
                tone={valid ? "accent" : "neutral"}
              />
            </View>
            <Text style={styles.muted}>
              {pa.historyTotals(
                money(approval.net_pay),
                money(approval.payable),
                money(approval.employer_cost),
              )}
            </Text>
            {approval.reopened_at ? (
              <Text style={styles.muted}>
                {pa.historyReopened(
                  approval.reopened_by_name ?? "",
                  formatDateTime(approval.reopened_at),
                  approval.reopen_reason,
                )}
              </Text>
            ) : null}
            <View style={styles.actions}>
              {(
                [
                  ["register", pn.registerPdf],
                  ["payslips", pa.payslips],
                  ["xlsx", py.excel],
                ] as [PayrollOutput, string][]
              ).map(([kind, text]) => (
                <Button
                  key={kind}
                  title={text}
                  icon="share-outline"
                  variant="secondary"
                  loading={file.busy === `${kind}-${approval.sequence}`}
                  onPress={() => onOutput(kind, { approval: approval.sequence })}
                  testID={`py-approval-${approval.sequence}-${kind}`}
                />
              ))}
            </View>
          </Card>
        );
      })}
    </Sheet>
  );
}

// --- kişi dökümü ---

type Tab = "calc" | "items" | "opening";

export function PayrollEmployeeScreen({
  user,
  month: monthText,
  id,
  initialTab,
  onOpen,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  month: string;
  id: number;
  initialTab?: "opening";
  onOpen: (id: number) => void;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const month = parseMonth(monthText) ?? previousMonth();
  const load = useCallback(
    () => getPayrollMonth(month.year, month.month),
    [month.year, month.month],
  );
  const payroll = useLoad(load, onSessionLost);
  const file = useFileShare(onSessionLost);
  const [tab, setTab] = useState<Tab>(initialTab === "opening" ? "opening" : "calc");
  const [done, setDone] = useState("");
  const [sheet, setSheet] = useState<
    | { kind: "item"; item: PayrollItemRecord | null }
    | { kind: "removeItem"; item: PayrollItemRecord }
    | { kind: "figure" }
    | { kind: "opening"; target: number }
    | { kind: "removeOpening" }
    | null
  >(null);
  const data = payroll.data;
  const row = data?.rows.find((item) => item.employee.id === id) ?? null;
  const writer = can(user, PAYROLL, "change");
  const locked = Boolean(data?.payroll.approved);
  const computed = data ? data.rows.filter((item) => !item.external) : [];
  const index = computed.findIndex((item) => item.employee.id === id);
  const finish = (message: string) => {
    setSheet(null);
    setDone(message);
    payroll.reload();
  };

  return (
    <Screen
      title={row?.employee.full_name ?? pn.viewPayroll}
      subtitle={data ? data.period_label : pe.title}
      onBack={onBack}
      refreshing={payroll.loading}
      onRefresh={payroll.reload}
    >
      {payroll.error ? <Notice tone="error">{payroll.error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {file.error ? <Notice tone="error">{file.error}</Notice> : null}
      {file.message ? <Success>{file.message}</Success> : null}
      {data && row && !row.external && computed.length > 1 ? (
        <View style={styles.actions}>
          <Button
            title={pn.previous}
            variant="secondary"
            disabled={index <= 0}
            onPress={() => onOpen(computed[index - 1].employee.id)}
            testID="py-emp-prev"
          />
          <Button
            title={pn.next}
            variant="secondary"
            disabled={index < 0 || index >= computed.length - 1}
            onPress={() => onOpen(computed[index + 1].employee.id)}
            testID="py-emp-next"
          />
        </View>
      ) : null}
      {row?.warnings.length ? (
        <View style={styles.gap}>
          <View style={styles.badges}>
            {row.warnings.map((code) => (
              <Badge
                key={code}
                text={warningLabel(code)}
                tone={RED_WARNINGS.includes(code) ? "danger" : "warning"}
              />
            ))}
          </View>
          {row.warnings.map((code) =>
            warningHelp(code) ? (
              <Text key={code} style={styles.muted}>
                {warningHelp(code)}
              </Text>
            ) : null,
          )}
        </View>
      ) : null}
      {data && row && row.external ? (
        <>
          <Notice tone="warning">{pn.externalDrawer}</Notice>
          {row.figure ? (
            <Card style={styles.card}>
              <Text style={styles.title}>{py.external}</Text>
              <Line label={py.figureGross} value={money(row.figure.gross_total)} />
              <Line label={py.figureCost} value={money(row.figure.employer_cost)} bold />
            </Card>
          ) : null}
          {writer && !locked ? (
            <Button
              title={row.figure ? py.editFigures : py.enterFigures}
              variant="secondary"
              onPress={() => setSheet({ kind: "figure" })}
              testID="py-emp-figure"
            />
          ) : null}
        </>
      ) : null}
      {data && row && !row.external ? (
        <>
          {locked ? (
            <Button
              title={pa.payslip}
              icon="share-outline"
              variant="secondary"
              loading={file.busy === "payslip"}
              onPress={() =>
                void file.share("payslip", () =>
                  payrollOutput(month.year, month.month, "payslips", { employee: id }),
                )
              }
              testID="py-emp-payslip"
            />
          ) : null}
          <View style={styles.chips}>
            <Chip
              label={pn.tabCalc}
              selected={tab === "calc"}
              onPress={() => setTab("calc")}
              testID="py-tab-calc"
            />
            {data.net ? (
              <Chip
                label={`${pn.tabItems} (${row.items.length})`}
                selected={tab === "items"}
                onPress={() => setTab("items")}
                testID="py-tab-items"
              />
            ) : null}
            {data.net ? (
              <Chip
                label={pn.tabOpening}
                selected={tab === "opening"}
                onPress={() => setTab("opening")}
                testID="py-tab-opening"
              />
            ) : null}
          </View>
          {tab === "calc" ? <Breakdown data={data} row={row} /> : null}
          {tab === "items" && data.net ? (
            <EmployeeItems
              data={data}
              row={row}
              writer={writer}
              onAdd={() => setSheet({ kind: "item", item: null })}
              onEdit={(item) => setSheet({ kind: "item", item })}
              onRemove={(item) => setSheet({ kind: "removeItem", item })}
            />
          ) : null}
          {tab === "opening" && data.net ? (
            <EmployeeOpening
              data={data}
              row={row}
              writer={writer}
              onEnter={(target) => setSheet({ kind: "opening", target })}
              onRemove={() => setSheet({ kind: "removeOpening" })}
            />
          ) : null}
        </>
      ) : null}
      {data && !payroll.loading && !row ? <Empty icon="person-outline" text={pe.empty} /> : null}
      {data && row && sheet?.kind === "item" ? (
        <ItemSheet
          data={data}
          item={sheet.item}
          employee={row.employee.id}
          onDone={() => finish(pn.itemSaved)}
          onClose={() => setSheet(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {sheet?.kind === "removeItem" ? (
        <ReasonSheet
          title={pn.removeItemTitle}
          intro={pn.removeItemIntro}
          extra={`${itemLabel(sheet.item)} · ${money(sheet.item.amount, sheet.item.kind === "DEDUCTION")}`}
          label={pn.removeReason}
          confirm={pn.removeItem}
          submit={(reason) => removePayrollItem(sheet.item.id, reason)}
          onDone={() => finish(pn.itemRemoved)}
          onClose={() => setSheet(null)}
          onSessionLost={onSessionLost}
          testID="py-emp-item-remove"
        />
      ) : null}
      {data && row && sheet?.kind === "figure" ? (
        <FigureSheet
          data={data}
          row={row}
          onDone={finish}
          onClose={() => setSheet(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {data && row && sheet?.kind === "opening" ? (
        <OpeningSheet
          data={data}
          row={row}
          target={sheet.target}
          onDone={() => finish(pn.openingSaved(1))}
          onClose={() => setSheet(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {row?.opening && sheet?.kind === "removeOpening" ? (
        <ReasonSheet
          title={pn.removeOpening}
          intro={pn.removeOpeningIntro}
          label={pn.removeReason}
          confirm={pn.removeOpening}
          submit={(reason) => removeOpening(row.opening?.id ?? 0, reason)}
          onDone={() => finish(pn.openingRemoved)}
          onClose={() => setSheet(null)}
          onSessionLost={onSessionLost}
          testID="py-emp-opening-remove"
        />
      ) : null}
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      {children}
    </Card>
  );
}

function Breakdown({ data, row }: { data: PayrollMonth; row: PayrollRow }) {
  const line = row.line;
  const values = data.parameters.values;
  const rate = (value: string) => value.replace(".", ",");
  const daysInMonth = new Date(data.year, data.month, 0).getDate();
  const extras = row.items.filter((item) => item.kind === "EXTRA");
  const deductions = row.items.filter((item) => item.kind === "DEDUCTION");
  const hasMeal =
    Number(line.meal_exemption) > 0 || row.items.some((item) => item.category === "MEAL");
  const limit = Number(values.meal_exemption_daily);
  const bracketCrossed = (() => {
    if (line.cumulative_tax_base_before === null || line.cumulative_tax_base_after === null)
      return false;
    const bracket = (value: number) =>
      values.tax_brackets.filter((top) => value > Number(top)).length;
    return (
      bracket(Number(line.cumulative_tax_base_before)) !==
      bracket(Number(line.cumulative_tax_base_after))
    );
  })();
  const sgkSuffix = line.floor_applied
    ? ` (${pn.floorApplied})`
    : line.ceiling_applied
      ? ` (${pn.ceilingApplied})`
      : "";
  const chainSource = (kind: string, month: number) =>
    kind === "opening"
      ? pn.chainOpening(monthLabel({ year: data.year, month }))
      : kind === "approved"
        ? pa.chainApproved
        : kind === "missing"
          ? pa.chainMissing
          : kind === "external"
            ? pn.chainExternal
            : pn.chainErp;
  return (
    <>
      <Section title={pn.sectionDays}>
        <Line label={pn.employedDays} value={String(line.employed_days)} />
        <Line label={pn.paidDays} value={String(line.paid_days)} />
        <Line
          label={
            line.employed_days === daysInMonth && line.unpaid_days === 0
              ? pn.sgkDaysFull
              : pn.sgkDaysPartial(line.employed_days, line.unpaid_days)
          }
          value={String(line.sgk_days)}
          bold
        />
        <Line label={pn.workedDays} value={String(line.worked_days)} />
        {line.short_days ? <Line label={pn.shortDays} value={String(line.short_days)} /> : null}
        {line.sick_days ? <Line label={pn.sickDays} value={String(line.sick_days)} /> : null}
        {line.unpaid_leave_days ? (
          <Line label={pn.unpaidLeaveDays} value={String(line.unpaid_leave_days)} />
        ) : null}
        {line.absent_days ? <Line label={pn.absentDays} value={String(line.absent_days)} /> : null}
      </Section>
      <Section title={pn.sectionEarnings}>
        <Line label={pn.monthlyWage} value={money(line.monthly_wage)} />
        <Line label={pn.normalSalary} value={money(line.salary)} />
        {Number(line.short_day_deduction) ? (
          <Line
            label={pn.shortDayDeduction(line.short_days)}
            value={money(line.short_day_deduction, true)}
          />
        ) : null}
        {Number(line.overtime_worked_pay) ? (
          <Line
            label={pn.overtimeWorked(rate(String(Number(line.overtime_worked_hours))))}
            value={money(line.overtime_worked_pay)}
          />
        ) : null}
        {Number(line.overtime_rest_pay) ? (
          <Line
            label={pn.overtimeRest(rate(String(Number(line.overtime_rest_hours))))}
            value={money(line.overtime_rest_pay)}
          />
        ) : null}
        {Number(line.holiday_pay) ? (
          <Line
            label={pn.holidayPay(
              line.holiday_days,
              line.holiday_half_days,
              rate(String(Number(line.holiday_extra_hours))),
            )}
            value={money(line.holiday_pay)}
          />
        ) : null}
        {extras.map((item) => (
          <Line key={item.id} label={itemLabel(item)} value={money(item.amount)} />
        ))}
        <Line label={pn.grossTotal} value={money(line.gross_total)} bold />
      </Section>
      <Section title={pn.sectionSgk}>
        {hasMeal ? (
          <>
            <Line
              label={pn.mealExemption + (limit === 0 ? ` (${pn.mealNoLimitShort})` : "")}
              value={money(line.meal_exemption, true)}
            />
            <Line label={pn.sgkGross} value={money(line.sgk_gross)} />
          </>
        ) : null}
        <Line label={pn.sgkBase + sgkSuffix} value={money(line.sgk_base)} bold />
        <Line
          label={pn.employeeSgk(rate(values.employee_sgk_rate))}
          value={money(line.employee_sgk)}
        />
        <Line
          label={pn.employeeUnemployment(rate(values.employee_unemployment_rate))}
          value={money(line.employee_unemployment)}
        />
        {Number(line.floor_gap) ? <Line label={pn.floorGap} value={money(line.floor_gap)} /> : null}
      </Section>
      {data.net ? (
        <>
          <Section title={pn.sectionIncomeTax}>
            <Line label={pn.taxBase} value={money(line.tax_base)} />
            <Line label={pn.cumulativeBefore} value={money(line.cumulative_tax_base_before)} />
            <Line label={pn.cumulativeAfter} value={money(line.cumulative_tax_base_after)} />
            <Line label={pn.incomeTaxComputed} value={money(line.income_tax_computed)} />
            <Line label={pn.exemptionBefore} value={money(line.exemption_base_before)} />
            <Line label={pn.exemptionAdded} value={money(line.exemption_base_added)} />
            <Line label={pn.incomeTaxExemption} value={money(line.income_tax_exemption, true)} />
            <Line label={pn.incomeTax} value={money(line.income_tax)} bold />
            {bracketCrossed ? <Text style={styles.muted}>{pn.bracketCrossed}</Text> : null}
          </Section>
          <Section title={pn.sectionStamp}>
            <Line
              label={pn.stampComputed(rate(values.stamp_tax_per_mille))}
              value={money(line.stamp_tax_computed)}
            />
            <Line label={pn.stampExemption} value={money(line.stamp_tax_exemption, true)} />
            <Line label={pn.stampTax} value={money(line.stamp_tax)} bold />
          </Section>
          <Section title={pn.sectionDeductions}>
            <Line label={pn.netPay} value={money(line.net_pay)} bold />
            {Number(line.bes_deduction ?? 0) ? (
              <Line
                label={pn.besDeduction(rate(values.bes_rate))}
                value={money(line.bes_deduction, true)}
              />
            ) : null}
            {deductions.map((item) => (
              <Line key={item.id} label={itemLabel(item)} value={money(item.amount, true)} />
            ))}
            <Line label={pn.payable} value={money(line.payable)} bold testID="py-emp-payable" />
          </Section>
        </>
      ) : null}
      <Section title={pn.sectionEmployer}>
        <Line
          label={pn.employerSgk(rate(values.employer_sgk_rate))}
          value={money(line.employer_sgk_gross)}
        />
        <Line label={pn.incentive(values.incentive_points)} value={money(line.incentive, true)} />
        <Line
          label={pn.employerUnemployment(rate(values.employer_unemployment_rate))}
          value={money(line.employer_unemployment)}
        />
        {Number(line.floor_gap) ? <Line label={pn.floorGap} value={money(line.floor_gap)} /> : null}
        <Line label={pn.employerCost} value={money(line.employer_cost)} bold />
      </Section>
      {data.net ? (
        <Section title={pn.sectionChain}>
          {row.carry_months.length === 0 ? <Text style={styles.muted}>{pn.chainEmpty}</Text> : null}
          {row.carry_months.map((link) => (
            <View key={`${link.month}-${link.kind}`} style={styles.gap}>
              <Text style={styles.body}>
                {`${monthLabel({ year: data.year, month: link.month })} · ${chainSource(link.kind, link.month)}`}
              </Text>
              <Text style={styles.muted}>
                {`${pn.chainTaxBase}: ${money(link.tax_base)} · ${pn.chainExemption}: ${money(link.exemption_base)}`}
              </Text>
              {link.flags.length ? (
                <View style={styles.badges}>
                  {link.flags.map((flag) => (
                    <Badge
                      key={flag}
                      text={pn.chainFlags[flag as keyof typeof pn.chainFlags] ?? flag}
                      tone="warning"
                    />
                  ))}
                </View>
              ) : null}
            </View>
          ))}
        </Section>
      ) : null}
    </>
  );
}

function EmployeeItems({
  data,
  row,
  writer,
  onAdd,
  onEdit,
  onRemove,
}: {
  data: PayrollMonth;
  row: PayrollRow;
  writer: boolean;
  onAdd: () => void;
  onEdit: (item: PayrollItemRecord) => void;
  onRemove: (item: PayrollItemRecord) => void;
}) {
  const locked = data.payroll.approved;
  const future = isFutureMonth(data.year, data.month);
  return (
    <>
      {writer ? (
        <Button
          title={pn.addItem}
          icon="add"
          disabled={locked || future}
          onPress={onAdd}
          testID="py-emp-item-add"
        />
      ) : null}
      {locked ? (
        <Text style={styles.muted}>{pa.locked}</Text>
      ) : future ? (
        <Text style={styles.muted}>{pn.futureItemsHint}</Text>
      ) : null}
      {row.items.length === 0 ? <Text style={styles.muted}>{pn.itemsEmpty}</Text> : null}
      {row.items.map((item) => (
        <Card key={item.id} style={styles.card} testID={`py-emp-item-${item.id}`}>
          <Line label={itemLabel(item)} value={money(item.amount, item.kind === "DEDUCTION")} />
          <Text style={styles.muted}>
            {pn.enteredAt(
              item.updated_by_name ?? item.created_by_name ?? "",
              formatDateTime(item.updated_at),
            )}
          </Text>
          {writer && !locked ? (
            <View style={styles.actions}>
              <Button
                title={pn.editItem}
                variant="secondary"
                onPress={() => onEdit(item)}
                testID={`py-emp-item-edit-${item.id}`}
              />
              <Button
                title={pn.removeItem}
                variant="secondary"
                onPress={() => onRemove(item)}
                testID={`py-emp-item-remove-${item.id}`}
              />
            </View>
          ) : null}
        </Card>
      ))}
    </>
  );
}

function EmployeeOpening({
  data,
  row,
  writer,
  onEnter,
  onRemove,
}: {
  data: PayrollMonth;
  row: PayrollRow;
  writer: boolean;
  onEnter: (target: number) => void;
  onRemove: () => void;
}) {
  const locked = data.payroll.approved;
  const opening = row.opening;
  const entry = row.entry_month;
  const before = monthsEmployedBefore(row.employee, data.year, data.month);
  const canReanchor =
    !isFutureMonth(data.year, data.month) &&
    opening?.month !== data.month &&
    entry !== data.month &&
    before > 0;
  return (
    <>
      {row.opening_needed ? (
        <Notice tone="error">
          {warningHelp("opening_missing") ?? warningLabel("opening_missing")}
        </Notice>
      ) : null}
      {row.opening_needed && writer && entry !== null ? (
        <Button
          title={pn.openingEnter}
          disabled={locked || isFutureMonth(data.year, entry)}
          onPress={() => onEnter(entry)}
          testID="py-emp-opening-enter"
        />
      ) : null}
      {opening ? (
        <Section title={pn.openingUsed(monthLabel({ year: opening.year, month: opening.month }))}>
          <Line
            label={pn.openingTaxBase(
              monthLabel(shiftMonth({ year: opening.year, month: opening.month }, -1)),
            )}
            value={money(opening.tax_base)}
          />
          <Line label={pn.openingMonths} value={String(opening.exemption_months)} />
          <Line label={pn.exemptionBefore} value={money(opening.exemption_base)} />
          <Line
            label={pn.itemEnteredBy}
            value={pn.enteredAt(
              opening.updated_by_name ?? opening.created_by_name ?? "",
              formatDateTime(opening.updated_at),
            )}
          />
          {opening.note ? <Line label={pn.openingNote} value={opening.note} /> : null}
        </Section>
      ) : (
        <Text style={styles.muted}>{pn.openingNone}</Text>
      )}
      {locked ? <Text style={styles.muted}>{pa.locked}</Text> : null}
      {isFutureMonth(data.year, data.month) ? (
        <Text style={styles.muted}>{pn.futureOpeningsHint}</Text>
      ) : null}
      {writer && !locked ? (
        <View style={styles.actions}>
          {opening ? (
            <>
              <Button
                title={pn.openingEdit}
                variant="secondary"
                onPress={() => onEnter(opening.month)}
                testID="py-emp-opening-edit"
              />
              <Button
                title={pn.removeOpening}
                variant="secondary"
                onPress={onRemove}
                testID="py-emp-opening-remove-open"
              />
            </>
          ) : null}
          {canReanchor ? (
            <Button
              title={pn.openingReanchor}
              variant="secondary"
              onPress={() => onEnter(data.month)}
              testID="py-emp-opening-reanchor"
            />
          ) : null}
        </View>
      ) : null}
    </>
  );
}

function OpeningSheet({
  data,
  row,
  target,
  onDone,
  onClose,
  onSessionLost,
}: {
  data: PayrollMonth;
  row: PayrollRow;
  target: number;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const existing = row.openings.find((item) => item.month === target) ?? null;
  const max = monthsEmployedBefore(row.employee, data.year, target);
  const suggestion = row.entry_month === target ? row.suggestion_months : max;
  const [taxBase, setTaxBase] = useState(existing ? existing.tax_base.replace(".", ",") : "");
  const [months, setMonths] = useState(String(existing?.exemption_months ?? suggestion));
  const [note, setNote] = useState(existing?.note ?? "");
  const [overrideNeeded, setOverrideNeeded] = useState(
    row.entry_month !== null && row.entry_month < target,
  );
  const [confirmed, setConfirmed] = useState(false);
  const { busy, error, setError, run } = useRun(onSessionLost);
  const targetMonth = { year: data.year, month: target };
  const previous = monthLabel(shiftMonth(targetMonth, -1));
  const future = compareToday(targetMonth) > 0;

  async function save() {
    if (!taxBase.trim()) return setError(`${pn.openingTaxBase(previous)}: ${required}`);
    const base = parseMoney(taxBase, true);
    if (base === null) return setError(py.invalidAmount);
    const count = Number(months.trim());
    if (!/^\d+$/.test(months.trim()) || count > max) return setError(pn.invalidMonths(max));
    const result = await run(async () => {
      try {
        return await saveOpening(data.year, target, {
          employee: row.employee.id,
          tax_base: base,
          exemption_months: count,
          note: note.trim(),
          confirm_override: overrideNeeded && confirmed,
        });
      } catch (err) {
        if (err instanceof ApiError && err.code === "opening_overrides_chain")
          setOverrideNeeded(true);
        throw err;
      }
    });
    if (result) onDone();
  }

  return (
    <Sheet
      visible
      title={pn.openingTitle(monthLabel(targetMonth), previous)}
      onClose={busy ? () => undefined : onClose}
      testID="py-opening-sheet"
    >
      <Text style={styles.muted}>{pn.openingIntro(previous)}</Text>
      {future ? <Notice tone="warning">{pn.futureOpeningsHint}</Notice> : null}
      <Text style={styles.body}>
        {row.employee.hire_date
          ? pn.openingHire(formatDate(row.employee.hire_date))
          : pn.openingHireUnknown}
      </Text>
      <Field
        label={pn.openingTaxBase(previous)}
        value={taxBase}
        onChangeText={setTaxBase}
        keyboardType="decimal-pad"
        editable={!future}
        testID="py-opening-tax-base"
      />
      <Field
        label={pn.openingMonths}
        value={months}
        onChangeText={setMonths}
        keyboardType="number-pad"
        editable={!future}
        testID="py-opening-months"
      />
      <Text style={styles.muted}>
        {pn.openingSuggestion(suggestion, money(row.suggestion_base))}
      </Text>
      <Text style={styles.muted}>{pn.openingMonthsHelp}</Text>
      <Field
        label={pn.openingNote}
        value={note}
        onChangeText={setNote}
        maxLength={200}
        editable={!future}
        testID="py-opening-note"
      />
      {overrideNeeded ? (
        <View style={styles.switchRow}>
          <Text style={[styles.body, styles.flex]}>{pn.openingOverride}</Text>
          <Switch
            value={confirmed}
            onValueChange={setConfirmed}
            trackColor={{ true: colors.accent }}
            testID="py-opening-override"
          />
        </View>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={pn.save}
        loading={busy}
        disabled={future || (overrideNeeded && !confirmed)}
        onPress={() => void save()}
        testID="py-opening-save"
      />
    </Sheet>
  );
}

const local = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  value: { textAlign: "right" },
  bold: { fontWeight: "700" },
  check: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  link: { color: colors.accent, fontSize: 14, fontWeight: "600", marginTop: 2 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  stat: { minWidth: "45%", gap: 2 },
  removed: { opacity: 0.6 },
  strike: { textDecorationLine: "line-through" },
});
