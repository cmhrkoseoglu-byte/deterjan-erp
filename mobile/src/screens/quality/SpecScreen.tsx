// Spesifikasyon sürümü (web'deki spesifikasyon sayfası): taslakta test satırı ekle / düzenle /
// kaldır, değişiklik notu ve onay (Spesifikasyonlar: Onaylar); onaylı ya da eski sürümden yeni
// taslak sürüm (Değiştirir). Onaylanan sürüm değiştirilmez (CLAUDE.md §4.6).
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  addSpecLine,
  approveSpecification,
  copySpecification,
  getSpecification,
  listTests,
  removeSpecLine,
  updateSpecification,
  updateSpecLine,
  type SpecificationDetail,
  type SpecLine,
  type TestDefinition,
} from "../../api/quality";
import type { CurrentUser } from "../../api/types";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Field, Notice, Success } from "../../components/ui";
import { editableQuantity, formatDateTime } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { ConfirmSheet } from "../warehouse/DocActions";
import { SpecStatusBadge } from "./badges";
import { limitText, parseSigned } from "./limits";

const q = t.qc;

export function SpecScreen({
  id,
  user,
  onOpen,
  onBack,
  onSessionLost,
}: {
  id: number;
  user: CurrentUser;
  /** Yeni sürüm açılınca o taslağa geçilir. */
  onOpen: (id: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const load = useCallback(() => getSpecification(id), [id]);
  const spec = useLoad(load, onSessionLost);
  const [saved, setSaved] = useState<SpecificationDetail | null>(null);
  const [editing, setEditing] = useState<SpecLine | "new" | null>(null);
  const [removing, setRemoving] = useState<SpecLine | null>(null);
  const [approving, setApproving] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const doc = saved ?? spec.data;

  const isLab = can(user, "quality.specs", "change");
  const canEdit = Boolean(doc?.is_editable) && isLab;
  const canApprove = Boolean(doc?.is_editable) && can(user, "quality.specs", "approve");

  /** İşlemi çalıştırır; dönen spesifikasyon varsa onu gösterir, yoksa yeniden yükler. */
  async function run(action: () => Promise<SpecificationDetail | void>, message: string) {
    setBusy(true);
    setError("");
    setDone("");
    try {
      const next = await action();
      if (next) setSaved(next);
      else {
        setSaved(null);
        spec.reload();
      }
      setDone(message);
      return true;
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
      setApproving(false);
      setRemoving(null);
    }
  }

  async function copy() {
    setBusy(true);
    setError("");
    try {
      const next = await copySpecification(id);
      onOpen(next.id);
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      title={
        doc
          ? q.specTitle(doc.material_code, q.stage[doc.sample_stage] ?? "", doc.version_no)
          : q.specs
      }
      subtitle={q.title}
      onBack={onBack}
      refreshing={spec.loading}
      onRefresh={() => {
        setDone("");
        setSaved(null);
        spec.reload();
      }}
    >
      {spec.error ? <Notice tone="error">{spec.error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {doc ? (
        <>
          <Card style={styles.card} testID="spec-header">
            <SpecStatusBadge status={doc.status} />
            <Text style={styles.title}>{`${doc.material_code} - ${doc.material_name}`}</Text>
            <Text style={styles.muted}>
              {`${q.stage[doc.sample_stage] ?? doc.sample_stage_display} · v${doc.version_no}${
                doc.copied_from_no ? ` (${q.copiedFrom(doc.copied_from_no)})` : ""
              }`}
            </Text>
            {doc.approved_at ? (
              <Text style={styles.muted}>
                {q.approvedLine(doc.approved_by_name ?? "", formatDateTime(doc.approved_at))}
              </Text>
            ) : null}
            {note === null ? (
              <>
                <Text style={styles.body}>{q.changeNoteLine(doc.change_note)}</Text>
                {canEdit ? (
                  <Chip
                    label={q.editNote}
                    selected={false}
                    onPress={() => setNote(doc.change_note)}
                    testID="spec-note-edit"
                  />
                ) : null}
              </>
            ) : (
              <>
                <Field
                  label={q.changeNote}
                  value={note}
                  onChangeText={setNote}
                  multiline
                  testID="spec-note"
                />
                <View style={styles.row}>
                  <View style={styles.flex}>
                    <Button
                      title={t.common.cancel}
                      variant="secondary"
                      onPress={() => setNote(null)}
                    />
                  </View>
                  <View style={styles.flex}>
                    <Button
                      title={t.common.save}
                      loading={busy}
                      onPress={() =>
                        void run(() => updateSpecification(id, note.trim()), q.noteSaved).then(
                          (ok) => ok && setNote(null),
                        )
                      }
                      testID="spec-note-save"
                    />
                  </View>
                </View>
              </>
            )}
          </Card>
          {doc.is_editable ? null : <Text style={styles.muted}>{q.lockedSpec}</Text>}
          {canApprove ? (
            <Button
              title={q.approveSpec}
              icon="checkmark-circle-outline"
              onPress={() => setApproving(true)}
              testID="spec-approve"
            />
          ) : null}
          {isLab && !doc.is_editable ? (
            <Button
              title={q.copySpec}
              variant="secondary"
              icon="copy-outline"
              loading={busy}
              onPress={() => void copy()}
              testID="spec-copy"
            />
          ) : null}

          <Text style={styles.heading}>{q.specLines}</Text>
          {canEdit ? (
            <Button
              title={q.addLine}
              variant="secondary"
              icon="add"
              onPress={() => setEditing("new")}
              testID="spec-add-line"
            />
          ) : null}
          {doc.lines.length === 0 ? <Text style={styles.muted}>{q.noLines}</Text> : null}
          {doc.lines.map((line) => (
            <Card key={line.id} style={styles.card} testID={`spec-line-${line.id}`}>
              <Text
                style={styles.body}
              >{`${line.sequence}. ${line.test_code} - ${line.test_name}`}</Text>
              <Text style={styles.muted}>
                {`${line.is_mandatory ? q.mandatory : q.optional} · ${q.limit(limitText(line) || "—")}`}
              </Text>
              {line.target_value ? (
                <Text style={styles.muted}>
                  {q.targetLine(editableQuantity(line.target_value))}
                </Text>
              ) : null}
              {canEdit ? (
                <View style={styles.row}>
                  <View style={styles.flex}>
                    <Button
                      title={q.removeLine}
                      variant="secondary"
                      onPress={() => setRemoving(line)}
                      testID={`spec-remove-${line.id}`}
                    />
                  </View>
                  <View style={styles.flex}>
                    <Button
                      title={q.edit}
                      variant="secondary"
                      onPress={() => setEditing(line)}
                      testID={`spec-edit-${line.id}`}
                    />
                  </View>
                </View>
              ) : null}
            </Card>
          ))}

          {editing ? (
            <LineSheet
              specId={doc.id}
              line={editing === "new" ? null : editing}
              onClose={() => setEditing(null)}
              onSessionLost={onSessionLost}
              onDone={() => {
                setEditing(null);
                setSaved(null);
                setDone(q.lineSaved);
                spec.reload();
              }}
            />
          ) : null}
          <ConfirmSheet
            visible={approving}
            title={q.approveSpecTitle}
            body={q.approveSpecConfirm}
            confirm={q.approveSpec}
            busy={busy}
            onConfirm={() => void run(() => approveSpecification(id), q.specApproved)}
            onClose={() => setApproving(false)}
            testID="spec-approve-confirm"
          />
          <ConfirmSheet
            visible={removing !== null}
            title={q.removeLine}
            body={removing ? q.removeLineConfirm(removing.test_code) : ""}
            confirm={q.removeLine}
            busy={busy}
            onConfirm={() => {
              const line = removing;
              if (line) void run(() => removeSpecLine(line.id), q.lineRemoved);
            }}
            onClose={() => setRemoving(null)}
            testID="spec-remove-confirm"
          />
        </>
      ) : null}
    </Screen>
  );
}

function searchActiveTests(search: string) {
  return listTests({ search, active: true });
}

/** Ondalık alanı: boşsa null, geçersizse undefined. */
function decimalOrNull(text: string): string | null | undefined {
  if (!text.trim()) return null;
  return parseSigned(text) ?? undefined;
}

function LineSheet({
  specId,
  line,
  onClose,
  onDone,
  onSessionLost,
}: {
  specId: number;
  line: SpecLine | null;
  onClose: () => void;
  onDone: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [test, setTest] = useState<TestDefinition | null>(null);
  const [picking, setPicking] = useState(false);
  const [min, setMin] = useState(editableQuantity(line?.min_value));
  const [max, setMax] = useState(editableQuantity(line?.max_value));
  const [target, setTarget] = useState(editableQuantity(line?.target_value));
  const [text, setText] = useState(line?.text_expected ?? "");
  const [mandatory, setMandatory] = useState(line?.is_mandatory ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const testId = line ? line.test : (test?.id ?? null);
  const numeric = (test?.result_type ?? line?.result_type) === "NUMERIC";
  const values = numeric ? [min, max, target].map(decimalOrNull) : [];
  const invalid = values.some((value) => value === undefined);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const [low, high, goal] = values as (string | null)[];
      const payload = {
        test: testId,
        min_value: numeric ? low : null,
        max_value: numeric ? high : null,
        target_value: numeric ? goal : null,
        text_expected: numeric ? "" : text.trim(),
        is_mandatory: mandatory,
      };
      if (line) await updateSpecLine(line.id, payload);
      else await addSpecLine(specId, payload);
      onDone();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const testLabel = line
    ? `${line.test_code} - ${line.test_name}`
    : test
      ? `${test.code} - ${test.name}`
      : "";

  return (
    <Sheet
      visible
      title={line ? line.test_code : q.addLine}
      onClose={onClose}
      testID="spec-line-sheet"
    >
      <PickerField
        label={q.lineTest}
        value={testLabel}
        disabled={line !== null}
        onPress={() => setPicking(true)}
        testID="spec-line-test"
      />
      {testId === null ? null : numeric ? (
        <View style={styles.row}>
          <View style={styles.flex}>
            <Field
              label={q.minValue}
              value={min}
              onChangeText={setMin}
              keyboardType="numeric"
              testID="spec-line-min"
            />
          </View>
          <View style={styles.flex}>
            <Field
              label={q.maxValue}
              value={max}
              onChangeText={setMax}
              keyboardType="numeric"
              testID="spec-line-max"
            />
          </View>
          <View style={styles.flex}>
            <Field
              label={q.target}
              value={target}
              onChangeText={setTarget}
              keyboardType="numeric"
              testID="spec-line-target"
            />
          </View>
        </View>
      ) : (
        <Field label={q.textExpected} value={text} onChangeText={setText} testID="spec-line-text" />
      )}
      {invalid ? <Text style={styles.dangerText}>{q.invalidNumber}</Text> : null}
      <View style={styles.row}>
        <Chip
          label={q.mandatory}
          selected={mandatory}
          onPress={() => setMandatory(true)}
          testID="spec-line-mandatory"
        />
        <Chip
          label={q.optional}
          selected={!mandatory}
          onPress={() => setMandatory(false)}
          testID="spec-line-optional"
        />
      </View>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={t.common.save}
        onPress={() => void submit()}
        disabled={testId === null || invalid}
        loading={busy}
        testID="spec-line-save"
      />
      <SearchPicker<TestDefinition>
        visible={picking}
        title={q.lineTest}
        search={searchActiveTests}
        toItem={(row) => ({
          id: row.id,
          title: `${row.code} - ${row.name}`,
          subtitle: q.testLine(q.resultType[row.result_type] ?? "", row.unit),
        })}
        onPick={(row) => {
          setTest(row);
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
        testID="spec-test-picker"
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: 6 },
  row: { flexDirection: "row", gap: 10 },
  heading: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 4 },
  title: { color: colors.text, fontSize: 17, fontWeight: "700" },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  dangerText: { color: colors.danger, fontSize: 13 },
});
