// Personel maliyeti (web'deki Maliyet > Personel maliyeti): ayın işveren maliyeti, aşamalara ve
// kişilere göre dağılım, gerçekleşen işçilikten oran ekleme ve birimlerin maliyet aşaması.
// Görme "Personel maliyeti", oran ekleme ayrıca "Gider oranları: Değiştirir".
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { can } from "../../access";
import {
  addLaborRateFromPersonnelCost,
  getPersonnelCost,
  listCostCenters,
  personnelCostExcel,
  setCostCenter,
  type CostCenterStage,
  type CostStage,
  type PersonnelCostReport,
  type StageCost,
} from "../../api/costing";
import type { CurrentUser } from "../../api/types";
import { Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Field, Notice, Success } from "../../components/ui";
import { formatDate, formatQuantity, parseDate } from "../../format";
import { colors } from "../../theme";
import { useFileShare } from "../../useFileShare";
import { useLoad } from "../../useLoad";
import { styles } from "../maintenance/shared";
import { Badge } from "../quality/badges";
import { MonthNav, useRun } from "./AttendanceScreens";
import {
  formatMoney,
  monthLabel,
  monthParam,
  monthStart,
  parseMonth,
  previousMonth,
  shiftMonth,
  type Month,
} from "./format";
import { Line } from "./PayrollScreens";
import { kp, pe } from "./strings";

type Lost = (error: unknown) => void;
const COST = "costing.personnel_cost";

function stageLabel(stage: CostCenterStage): string {
  return stage === "PRODUCTION"
    ? kp.stageProduction
    : stage === "FILLING"
      ? kp.stageFilling
      : kp.stageGeneral;
}

/** Oran eklemeyi engelleyen ilk neden; yoksa boş. */
function blocker(report: PersonnelCostReport, stage: StageCost): string {
  if (!report.attendance_approved) return kp.needsApproval;
  if (report.payroll_required && report.payroll_status !== "APPROVED") return kp.needsPayroll;
  if (Number(stage.cost) <= 0) return kp.noStageCost;
  if (stage.suggested_rate === null) return stage.unconverted > 0 ? kp.noKg : kp.noProduction;
  return "";
}

export function PersonnelCostScreen({
  user,
  initialMonth,
  onOpenPayroll,
  onOpenWages,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  initialMonth?: string;
  onOpenPayroll?: (month: string) => void;
  onOpenWages?: (former: boolean) => void;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const [month, setMonth] = useState<Month>(() => parseMonth(initialMonth) ?? previousMonth());
  const [rules, setRules] = useState(false);
  const [rateFor, setRateFor] = useState<StageCost | null>(null);
  const [done, setDone] = useState("");
  const load = useCallback(() => getPersonnelCost(month.year, month.month), [month]);
  const report = useLoad(load, onSessionLost);
  const centers = useLoad(listCostCenters, onSessionLost);
  const file = useFileShare(onSessionLost);
  const centerRun = useRun(onSessionLost);
  const data = report.data;
  const canRate = can(user, COST, "change") && can(user, "costing.rates", "change");
  const canCenters = can(user, COST, "change");

  const go = (delta: number) => {
    setMonth((current) => shiftMonth(current, delta));
    setDone("");
    setRateFor(null);
  };

  async function changeCenter(department: string, stage: CostCenterStage) {
    const saved = await centerRun.run(() => setCostCenter({ department, stage }));
    if (saved) {
      setDone(kp.costCenterSaved);
      centers.reload();
      report.reload();
    }
  }

  const nonExternal = data?.rows.filter((row) => !row.payroll_external) ?? [];
  const missingWages = nonExternal.filter((row) => row.missing_wage);
  const missingFigures = data?.rows.filter((row) => row.payroll_external && row.missing_wage) ?? [];

  return (
    <Screen
      title={kp.title}
      subtitle={pe.title}
      onBack={onBack}
      refreshing={report.loading}
      onRefresh={() => {
        report.reload();
        centers.reload();
      }}
    >
      <MonthNav
        label={data?.period_label ?? monthLabel(month)}
        onPrev={() => go(-1)}
        onNext={() => go(1)}
      />
      <Text style={styles.muted}>{kp.personnelLead}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => setRules((value) => !value)}
        testID="kp-rules"
      >
        <Text style={local.link}>{rules ? kp.rulesHide : kp.rulesShow}</Text>
      </Pressable>
      {rules
        ? kp.rules.map((rule, index) => (
            <Text key={index} style={styles.muted}>
              {`${index + 1}. ${rule}`}
            </Text>
          ))
        : null}
      {data ? (
        <View style={styles.badges}>
          <Badge
            text={
              data.attendance_approved
                ? kp.attendanceApproved(data.attendance_number)
                : kp.attendanceOpen
            }
            tone={data.attendance_approved ? "accent" : "neutral"}
          />
          {data.payroll_status === "APPROVED" ? (
            <Badge text={kp.payrollApproved(data.payroll_number)} tone="accent" />
          ) : data.payroll_status === "OPEN" ? (
            <Badge text={kp.payrollOpen} />
          ) : null}
          {data.parameters_origin === "saved" ? (
            <Badge text={kp.parametersSaved(data.parameters_year)} tone="accent" />
          ) : data.parameters_origin === "legal_default" ? (
            <Badge text={kp.parametersDefault} tone="warning" />
          ) : (
            <Badge text={kp.parametersFallback(data.parameters_year)} tone="danger" />
          )}
        </View>
      ) : null}
      <View style={styles.actions}>
        {onOpenPayroll && can(user, "personnel.payroll") ? (
          <Button
            title={kp.openPayroll}
            variant="secondary"
            onPress={() => onOpenPayroll(monthParam(month))}
            testID="kp-payroll"
          />
        ) : null}
        <Button
          title="Excel"
          icon="share-outline"
          variant="secondary"
          loading={file.busy === "xlsx"}
          onPress={() => void file.share("xlsx", () => personnelCostExcel(month.year, month.month))}
          testID="kp-excel"
        />
      </View>
      {report.error ? <Notice tone="error">{report.error}</Notice> : null}
      {file.error ? <Notice tone="error">{file.error}</Notice> : null}
      {file.message ? <Success>{file.message}</Success> : null}
      {centerRun.error ? <Notice tone="error">{centerRun.error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {data && !data.attendance_approved ? (
        <Notice tone="warning">{kp.attendanceOpenHint}</Notice>
      ) : null}
      {data && data.attendance_approved && data.payroll_status === "OPEN" ? (
        <Notice tone="warning">{kp.payrollOpenHint}</Notice>
      ) : null}
      {missingWages.length ? (
        <Card style={styles.card}>
          <Text style={{ color: colors.warning }}>{kp.missingWages(missingWages.length)}</Text>
          {onOpenWages && can(user, "personnel.wages") ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => onOpenWages(missingWages.some((row) => !row.employee.is_active))}
              testID="kp-wages"
            >
              <Text style={local.link}>{kp.goToWages}</Text>
            </Pressable>
          ) : null}
        </Card>
      ) : null}
      {missingFigures.length ? (
        <Card style={styles.card}>
          <Text style={{ color: colors.warning }}>
            {kp.figuresMissingHint(missingFigures.length)}
          </Text>
          {onOpenPayroll && can(user, "personnel.payroll") ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => onOpenPayroll(monthParam(month))}
              testID="kp-figures"
            >
              <Text style={local.link}>{kp.enterFigures}</Text>
            </Pressable>
          ) : null}
        </Card>
      ) : null}
      {data ? (
        <Card style={styles.card} testID="kp-totals">
          <Line label={kp.totalPersonnelCost} value={formatMoney(data.total_cost)} bold />
          <Line label={kp.grossSalary} value={formatMoney(data.gross_salary)} />
          <Line label={kp.overtimePay} value={formatMoney(data.overtime_pay)} />
          <Line label={kp.extrasTotal} value={formatMoney(data.extras_total)} />
          <Line
            label={kp.employerShare(formatMoney(data.employer_rate))}
            value={formatMoney(data.employer_share)}
          />
        </Card>
      ) : null}
      {data?.stages.length ? <Text style={styles.heading}>{kp.stageCosts}</Text> : null}
      {data?.stages.map((stage) => {
        const reason = stage.stage ? blocker(data, stage) : "";
        return (
          <Card
            key={stage.stage || "general"}
            style={styles.card}
            testID={`kp-stage-${stage.stage || "general"}`}
          >
            <Text style={styles.title}>{stageLabel(stage.stage)}</Text>
            <Line label={kp.employeeCount} value={String(stage.employee_count)} />
            <Line label={kp.cost} value={formatMoney(stage.cost)} />
            {stage.stage ? (
              <>
                <Line
                  label={kp.producedKg}
                  value={stage.kg === null ? "—" : formatQuantity(stage.kg)}
                />
                {stage.unconverted > 0 ? (
                  <Text style={{ color: colors.warning }}>{kp.unconverted(stage.unconverted)}</Text>
                ) : null}
                <Line
                  label={kp.actualLabor}
                  value={stage.suggested_rate === null ? "—" : formatMoney(stage.suggested_rate)}
                  bold
                />
                <Line
                  label={kp.currentLabor}
                  value={stage.current_rate === null ? "—" : formatMoney(stage.current_rate)}
                />
                {canRate ? (
                  <>
                    <Button
                      title={kp.useAsRate}
                      variant="secondary"
                      disabled={reason !== ""}
                      onPress={() => {
                        setDone("");
                        setRateFor(stage);
                      }}
                      testID={`kp-rate-${stage.stage}`}
                    />
                    {reason && reason !== kp.needsApproval ? (
                      <Text style={styles.muted}>{reason}</Text>
                    ) : null}
                  </>
                ) : null}
              </>
            ) : null}
          </Card>
        );
      })}
      {data?.rows.length ? <Text style={styles.heading}>{kp.employeeCosts}</Text> : null}
      {data?.rows.map((row) => (
        <Card key={row.employee.id} style={styles.card} testID={`kp-row-${row.employee.id}`}>
          <View style={styles.badges}>
            <Text style={styles.title}>{row.employee.full_name}</Text>
            {row.payroll_external ? <Badge text={kp.payrollExternal} /> : null}
            {row.missing_wage ? (
              <Badge
                text={row.payroll_external ? kp.figuresMissing : kp.missingWage}
                tone="warning"
              />
            ) : null}
            {row.employee.termination_date ? (
              <Badge text={kp.leftOn(formatDate(row.employee.termination_date))} />
            ) : null}
          </View>
          <Text style={styles.muted}>
            {[row.employee.employee_no, row.employee.department, stageLabel(row.stage)]
              .filter(Boolean)
              .join(" · ")}
          </Text>
          <Line label={kp.grossMonthly} value={formatMoney(row.gross_monthly)} />
          <Line label={kp.paidDays} value={String(row.paid_days)} />
          {row.unpaid_days ? <Line label={kp.unpaidDays} value={String(row.unpaid_days)} /> : null}
          {Number(row.overtime_hours) ? (
            <Line
              label={kp.overtimeHours}
              value={String(Number(row.overtime_hours)).replace(".", ",")}
            />
          ) : null}
          <Line label={kp.grossSalary} value={formatMoney(row.gross_salary)} />
          {Number(row.overtime_pay) ? (
            <Line label={kp.overtimePay} value={formatMoney(row.overtime_pay)} />
          ) : null}
          {Number(row.extras_total) ? (
            <Line label={kp.extrasTotal} value={formatMoney(row.extras_total)} />
          ) : null}
          <Line label={kp.employerShareShort} value={formatMoney(row.employer_share)} />
          <Line label="Toplam (TL)" value={formatMoney(row.total_cost)} bold />
        </Card>
      ))}
      {centers.data?.length ? (
        <Card style={styles.card} testID="kp-centers">
          <Text style={styles.heading}>{kp.costCenters}</Text>
          <Text style={styles.muted}>{kp.costCentersHint}</Text>
          {centers.error ? <Notice tone="error">{centers.error}</Notice> : null}
          {centers.data.map((center) => (
            <View key={center.department} style={styles.gap}>
              <Text style={styles.body}>{center.department}</Text>
              <View style={styles.chips}>
                {(["", "PRODUCTION", "FILLING"] as CostCenterStage[]).map((stage) => (
                  <Chip
                    key={stage || "general"}
                    label={stageLabel(stage)}
                    selected={center.stage === stage}
                    onPress={() => {
                      if (canCenters && center.stage !== stage)
                        void changeCenter(center.department, stage);
                    }}
                    testID={`kp-center-${center.department}-${stage || "general"}`}
                  />
                ))}
              </View>
            </View>
          ))}
        </Card>
      ) : null}
      {rateFor && data ? (
        <LaborRateSheet
          report={data}
          stage={rateFor}
          month={month}
          onDone={() => {
            setRateFor(null);
            setDone(kp.laborRateAdded);
            report.reload();
          }}
          onClose={() => setRateFor(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

function LaborRateSheet({
  report,
  stage,
  month,
  onDone,
  onClose,
  onSessionLost,
}: {
  report: PersonnelCostReport;
  stage: StageCost;
  month: Month;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [validFrom, setValidFrom] = useState(formatDate(monthStart(shiftMonth(month, 1))));
  const { busy, error, setError, run } = useRun(onSessionLost);
  async function save() {
    const iso = parseDate(validFrom);
    if (!iso) return setError(pe.invalidDate("Geçerlilik başlangıcı"));
    const saved = await run(() =>
      addLaborRateFromPersonnelCost(month.year, month.month, {
        stage: stage.stage as CostStage,
        valid_from: iso,
      }),
    );
    if (saved) onDone();
  }
  return (
    <Sheet
      visible
      title={kp.laborRateTitle(stageLabel(stage.stage))}
      onClose={busy ? () => undefined : onClose}
      testID="kp-rate-sheet"
    >
      <Text style={styles.muted}>
        {kp.laborRateIntro(
          report.period_label,
          formatMoney(stage.cost, "TL"),
          formatQuantity(stage.kg ?? "0"),
        )}
      </Text>
      <Line label={kp.actualLabor} value={formatMoney(stage.suggested_rate)} bold />
      <Line
        label={kp.currentLabor}
        value={stage.current_rate === null ? "—" : formatMoney(stage.current_rate)}
      />
      {stage.missing_wage_count ? (
        <Notice tone="warning">{kp.rateMissingWages(stage.missing_wage_count)}</Notice>
      ) : null}
      {stage.unconverted ? (
        <Notice tone="warning">{kp.rateUnconverted(stage.unconverted)}</Notice>
      ) : null}
      <Field
        label={`Geçerlilik başlangıcı (${pe.dateHint})`}
        value={validFrom}
        onChangeText={setValidFrom}
        testID="kp-rate-valid-from"
      />
      <Text style={styles.muted}>{kp.laborRateEffect}</Text>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={kp.useAsRate}
        loading={busy}
        onPress={() => void save()}
        testID="kp-rate-save"
      />
    </Sheet>
  );
}

const local = StyleSheet.create({
  link: { color: colors.accent, fontSize: 14, fontWeight: "600" },
});
