// Ücretler (web'deki Personel > Ücretler): güncel brüt ücret, ücret ekleme (zam yeni geçerlilik
// tarihiyle), ücret geçmişi ve gerekçeyle kaldırma. Yazma "Ücretler: Değiştirir".
import { useCallback, useState } from "react";
import { Switch, Text, View } from "react-native";
import { can } from "../../access";
import {
  addWage,
  listWages,
  removeWage,
  type EmployeeWage,
  type WageSummaryRow,
} from "../../api/attendance";
import type { CurrentUser } from "../../api/types";
import { Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Empty, Field, Notice, Success } from "../../components/ui";
import { formatDate, formatDateTime, parseDate } from "../../format";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { styles } from "../maintenance/shared";
import { Badge } from "../quality/badges";
import { ReasonSheet, useRun } from "./AttendanceScreens";
import { currentMonth, formatMoney, monthStart, parseMoney, previousMonth } from "./format";
import { pe, required, wt } from "./strings";

type Lost = (error: unknown) => void;

export function WagesScreen({
  user,
  initialFormer = false,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  initialFormer?: boolean;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const [former, setFormer] = useState(initialFormer);
  const [adding, setAdding] = useState<number | null>(null);
  const [history, setHistory] = useState<number | null>(null);
  const [done, setDone] = useState("");
  const load = useCallback(() => listWages(former), [former]);
  const wages = useLoad(load, onSessionLost);
  const writer = can(user, "personnel.wages", "change");
  const rows = wages.data ?? [];
  // Pencere kişinin id'siyle tutulur; yenilemeden sonra satır yoksa kapanır.
  const addingRow = rows.find((row) => row.employee.id === adding) ?? null;
  const historyRow = rows.find((row) => row.employee.id === history) ?? null;

  return (
    <Screen
      title={wt.title}
      subtitle={pe.title}
      onBack={onBack}
      refreshing={wages.loading}
      onRefresh={wages.reload}
    >
      <Text style={styles.muted}>{wt.intro}</Text>
      <View style={styles.switchRow}>
        <Text style={[styles.body, styles.flex]}>{wt.showFormer}</Text>
        <Switch
          value={former}
          onValueChange={(value) => {
            setFormer(value);
            setAdding(null);
            setHistory(null);
            setDone("");
          }}
          trackColor={{ true: colors.accent }}
          testID="wt-former"
        />
      </View>
      {wages.error ? <Notice tone="error">{wages.error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {wages.data && rows.length === 0 ? <Empty icon="cash-outline" text={wt.empty} /> : null}
      {rows.map((row) => (
        <Card key={row.employee.id} style={styles.card} testID={`wt-row-${row.employee.id}`}>
          <View style={styles.badges}>
            <Text style={styles.title}>{row.employee.full_name}</Text>
            {row.employee.termination_date ? (
              <Badge text={wt.exit(formatDate(row.employee.termination_date))} />
            ) : null}
          </View>
          {row.employee.employee_no || row.employee.department ? (
            <Text style={styles.muted}>
              {[row.employee.employee_no, row.employee.department].filter(Boolean).join(" · ")}
            </Text>
          ) : null}
          <Text style={styles.body}>
            <Text style={styles.muted}>{`${wt.current}: `}</Text>
            {row.current_wage !== null ? (
              formatMoney(row.current_wage)
            ) : row.history.length ? (
              <Text style={styles.muted}>{wt.future}</Text>
            ) : (
              <Text style={{ color: colors.warning }}>{wt.missing}</Text>
            )}
          </Text>
          {row.current_valid_from ? (
            <Text
              style={styles.muted}
            >{`${wt.validFrom}: ${formatDate(row.current_valid_from)}`}</Text>
          ) : null}
          <View style={styles.actions}>
            {writer ? (
              <Button
                title={wt.add}
                variant="secondary"
                onPress={() => {
                  setDone("");
                  setAdding(row.employee.id);
                }}
                testID={`wt-add-${row.employee.id}`}
              />
            ) : null}
            <Button
              title={wt.history(row.history.length)}
              variant="secondary"
              disabled={row.history.length === 0}
              onPress={() => {
                setDone("");
                setHistory(row.employee.id);
              }}
              testID={`wt-history-${row.employee.id}`}
            />
          </View>
        </Card>
      ))}
      {addingRow ? (
        <AddWageSheet
          row={addingRow}
          onDone={() => {
            setAdding(null);
            setDone(wt.saved);
            wages.reload();
          }}
          onClose={() => setAdding(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {historyRow ? (
        <HistorySheet
          row={historyRow}
          writer={writer}
          onRemoved={() => {
            setDone(wt.removed);
            wages.reload();
          }}
          onClose={() => setHistory(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

function defaultValidFrom(row: WageSummaryRow): string {
  if (row.history.length) return monthStart(currentMonth());
  if (!row.employee.hire_date) return monthStart(previousMonth());
  return row.employee.hire_date < "2000-01-01" ? "2000-01-01" : row.employee.hire_date;
}

function AddWageSheet({
  row,
  onDone,
  onClose,
  onSessionLost,
}: {
  row: WageSummaryRow;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [amount, setAmount] = useState("");
  const [validFrom, setValidFrom] = useState(() => formatDate(defaultValidFrom(row)));
  const [note, setNote] = useState("");
  const { busy, error, setError, run } = useRun(onSessionLost);
  const parsed = parseMoney(amount);
  const showInvalid = amount.trim() !== "" && parsed === null && !/[.,]$/.test(amount.trim());
  async function save() {
    if (!parsed) return setError(wt.invalidMoney);
    if (!validFrom.trim()) return setError(`${wt.validFrom}: ${required}`);
    const iso = parseDate(validFrom);
    if (!iso) return setError(pe.invalidDate(wt.validFrom));
    const saved = await run(() =>
      addWage({
        employee: row.employee.id,
        gross_monthly: parsed,
        valid_from: iso,
        note: note.trim(),
      }),
    );
    if (saved) onDone();
  }
  return (
    <Sheet
      visible
      title={wt.addTitle(row.employee.full_name)}
      onClose={busy ? () => undefined : onClose}
      testID="wt-add-sheet"
    >
      {row.current_wage !== null ? (
        <Text style={styles.muted}>
          {wt.currentHint(formatMoney(row.current_wage, "TL"), formatDate(row.current_valid_from))}
        </Text>
      ) : row.history.length === 0 ? (
        <Text style={styles.muted}>{wt.firstWageHint(Boolean(row.employee.hire_date))}</Text>
      ) : null}
      <Field
        label={wt.gross}
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        testID="wt-amount"
      />
      {parsed ? <Text style={styles.muted}>{wt.willSave(formatMoney(parsed, "TL"))}</Text> : null}
      {showInvalid ? <Text style={styles.danger}>{wt.invalidMoney}</Text> : null}
      <Field
        label={`${wt.validFrom} (${pe.dateHint})`}
        value={validFrom}
        onChangeText={setValidFrom}
        testID="wt-valid-from"
      />
      <Field label={wt.note} value={note} onChangeText={setNote} maxLength={200} testID="wt-note" />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={pe.save}
        loading={busy}
        disabled={!parsed || !validFrom.trim()}
        onPress={() => void save()}
        testID="wt-save"
      />
    </Sheet>
  );
}

function HistorySheet({
  row,
  writer,
  onRemoved,
  onClose,
  onSessionLost,
}: {
  row: WageSummaryRow;
  writer: boolean;
  onRemoved: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [removing, setRemoving] = useState<EmployeeWage | null>(null);
  if (removing) {
    return (
      <ReasonSheet
        title={wt.historyTitle(row.employee.full_name)}
        intro={wt.removeIntro}
        extra={`${formatDate(removing.valid_from)} · ${formatMoney(removing.gross_monthly, "TL")}`}
        label={wt.removeReason}
        confirm={pe.remove}
        submit={(reason) => removeWage(removing.id, reason)}
        onDone={() => {
          setRemoving(null);
          onRemoved();
        }}
        onClose={() => setRemoving(null)}
        onSessionLost={onSessionLost}
        testID="wt-remove"
      />
    );
  }
  return (
    <Sheet
      visible
      title={wt.historyTitle(row.employee.full_name)}
      onClose={onClose}
      testID="wt-history-sheet"
    >
      {row.history.map((wage) => (
        <Card key={wage.id} style={styles.card} testID={`wt-wage-${wage.id}`}>
          <Text
            style={styles.title}
          >{`${formatDate(wage.valid_from)} · ${formatMoney(wage.gross_monthly)}`}</Text>
          {wage.note ? <Text style={styles.body}>{wage.note}</Text> : null}
          <Text style={styles.muted}>
            {`${wt.enteredBy}: ${[wage.created_by_name, formatDateTime(wage.created_at)].filter(Boolean).join(" · ")}`}
          </Text>
          {writer ? (
            <Button
              title={pe.remove}
              variant="secondary"
              onPress={() => setRemoving(wage)}
              testID={`wt-remove-${wage.id}`}
            />
          ) : null}
        </Card>
      ))}
    </Sheet>
  );
}
