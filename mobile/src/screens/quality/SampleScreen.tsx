// Numune ayrıntısı (web'deki Kalite > numune sayfası): sınırlarla sonuç girişi, gerekçeli düzeltme
// ve geçmiş, spesifikasyon atama, karar, iptal ve bekleyen şartlı kabulün onayı. Sonuç girmek,
// atamak ve iptal Numuneler: Değiştirir; karar vermek Onaylar ister (denetim sunucuda). Analiz
// sertifikası (PDF) web'den alınır.
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  approvedSpecification,
  assignSpecification,
  cancelSample,
  decide,
  DECISIONS,
  getSample,
  IN_PROCESS_DECISIONS,
  OPEN_SAMPLE_STATUSES,
  recordResult,
  type DecisionType,
  type QualityDecision,
  type SampleDetail,
  type SampleLine,
  type SpecificationOption,
} from "../../api/quality";
import type { CurrentUser } from "../../api/types";
import { searchLocations, type LocationOption } from "../../api/warehouse";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Field, Notice, Success } from "../../components/ui";
import { formatDateTime } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { ReviewSheet } from "../manage/ApprovalsScreen";
import { ApprovalBadge, Badge, DecisionBadge, SampleStatusBadge } from "./badges";
import { limitText, numericOutOfSpec, parseSigned, resultText } from "./limits";

const q = t.qc;
const RELEASE_TYPES: LocationOption["location_type"][] = [
  "STORAGE",
  "PRODUCTION",
  "SHIPPING",
  "TANK",
];

export function SampleScreen({
  id,
  user,
  onBack,
  onSessionLost,
}: {
  id: number;
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const load = useCallback(() => getSample(id), [id]);
  const sample = useLoad(load, onSessionLost);
  // İşlemin döndürdüğü güncel numune; ekran yenilenene kadar o gösterilir.
  const [saved, setSaved] = useState<SampleDetail | null>(null);
  const [done, setDone] = useState("");
  const [deciding, setDeciding] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [review, setReview] = useState<{ row: QualityDecision; approve: boolean } | null>(null);
  const doc = saved ?? sample.data;

  const applied = useCallback((next: SampleDetail, message: string) => {
    setSaved(next);
    setDone(message);
  }, []);

  const isLab = can(user, "quality.samples", "change");
  const isOpen = doc ? OPEN_SAMPLE_STATUSES.includes(doc.status) : false;
  const inTest = doc ? doc.status === "PENDING" || doc.status === "IN_TEST" : false;
  const canEnter = isLab && inTest;
  const canDecide = can(user, "quality.samples", "approve") && inTest;
  const pending = doc?.decisions.find((row) => row.approval_status === "PENDING");

  return (
    <Screen
      title={doc ? q.sampleTitle(doc.number) : q.samples}
      subtitle={q.title}
      onBack={onBack}
      refreshing={sample.loading}
      onRefresh={() => {
        setDone("");
        setSaved(null);
        sample.reload();
      }}
    >
      {sample.error ? <Notice tone="error">{sample.error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {doc ? (
        <>
          <HeaderCard sample={doc} />
          {canDecide && doc.specification ? (
            <Button
              title={q.decide}
              icon="hammer-outline"
              onPress={() => setDeciding(true)}
              testID="qc-decide"
            />
          ) : null}
          {pending ? (
            can(user, "quality.conditional", "approve") ? (
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Button
                    title={t.mg.refuse}
                    variant="secondary"
                    onPress={() => setReview({ row: pending, approve: false })}
                    testID="qc-refuse"
                  />
                </View>
                <View style={styles.flex}>
                  <Button
                    title={t.mg.approve}
                    onPress={() => setReview({ row: pending, approve: true })}
                    testID="qc-approve"
                  />
                </View>
              </View>
            ) : (
              <Notice tone="warning">{q.pendingReview}</Notice>
            )
          ) : null}

          {!doc.specification && isOpen ? (
            <AssignSpec
              sample={doc}
              canAssign={isLab}
              onSessionLost={onSessionLost}
              onDone={(next) => applied(next, "")}
            />
          ) : null}

          {doc.specification ? (
            <View style={styles.section}>
              <Text style={styles.heading}>{q.results}</Text>
              {isOpen && doc.missing_tests.length > 0 ? (
                <Notice tone="warning">{q.missing(doc.missing_tests.join(", "))}</Notice>
              ) : null}
              {doc.out_of_spec_tests.length > 0 ? (
                <Notice tone="error">{q.outOfSpecList(doc.out_of_spec_tests.join(", "))}</Notice>
              ) : null}
              {doc.lines.map((row) => (
                <ResultCard
                  // Yeni sonuç gelince giriş alanları boşalır.
                  key={`${row.line.id}-${row.current?.id ?? 0}`}
                  sample={doc}
                  row={row}
                  editable={canEnter}
                  onSessionLost={onSessionLost}
                  onSaved={(next) => applied(next, q.saved(row.line.test_code))}
                />
              ))}
            </View>
          ) : null}

          {doc.decisions.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.heading}>{q.decisions}</Text>
              {doc.decisions.map((row) => (
                <Card key={row.id} style={styles.card} testID={`qc-decision-${row.id}`}>
                  <View style={styles.wrapRow}>
                    <DecisionBadge decision={row.decision} label={row.decision_display} />
                    {row.approval_status !== "NOT_REQUIRED" ? (
                      <ApprovalBadge status={row.approval_status} />
                    ) : null}
                    {row.release_location_code ? <Badge text={row.release_location_code} /> : null}
                  </View>
                  <Text style={styles.muted}>
                    {q.decisionBy(row.decided_by_name ?? "", formatDateTime(row.decided_at))}
                  </Text>
                  {row.reason ? <Text style={styles.body}>{row.reason}</Text> : null}
                  {row.approved_at ? (
                    <Text style={styles.muted}>
                      {q.approvedBy(
                        row.approved_by_name ?? "",
                        formatDateTime(row.approved_at),
                        row.approval_note,
                      )}
                    </Text>
                  ) : null}
                </Card>
              ))}
            </View>
          ) : null}

          {doc.coa_available ? <Text style={styles.muted}>{q.coaOnWeb}</Text> : null}
          {isLab && doc.allowed_transitions.includes("CANCELLED") ? (
            <Button
              title={q.cancelSample}
              variant="secondary"
              icon="close-circle-outline"
              onPress={() => setCancelling(true)}
              testID="qc-cancel"
            />
          ) : null}

          {deciding ? (
            <DecisionSheet
              sample={doc}
              onClose={() => setDeciding(false)}
              onSessionLost={onSessionLost}
              onDone={(next) => {
                setDeciding(false);
                applied(next, q.decided);
              }}
            />
          ) : null}
          <CancelSampleSheet
            visible={cancelling}
            sampleId={doc.id}
            onClose={() => setCancelling(false)}
            onSessionLost={onSessionLost}
            onDone={(next) => {
              setCancelling(false);
              applied(next, q.cancelled);
            }}
          />
          <ReviewSheet
            target={review}
            onClose={() => setReview(null)}
            onSessionLost={onSessionLost}
            onDone={() => {
              setReview(null);
              setDone(t.mg.reviewed);
              setSaved(null);
              sample.reload();
            }}
          />
        </>
      ) : null}
    </Screen>
  );
}

function HeaderCard({ sample }: { sample: SampleDetail }) {
  return (
    <Card style={styles.card} testID="qc-header">
      <View style={styles.wrapRow}>
        <SampleStatusBadge status={sample.status} />
      </View>
      <Text style={styles.title}>{`${sample.material_code} - ${sample.material_name}`}</Text>
      <Text style={styles.body}>{q.lotLine(sample.lot_no, sample.lot_status)}</Text>
      <Text style={styles.muted}>{q.stage[sample.stage] ?? sample.stage_display}</Text>
      {sample.specification_label ? (
        <Text style={styles.muted}>{q.spec(sample.specification_label)}</Text>
      ) : null}
      <Text style={styles.muted}>{q.origin(sample.origin_display)}</Text>
      {sample.taken_by_name || sample.taken_at ? (
        <Text style={styles.muted}>
          {q.takenBy(
            [sample.taken_by_name, formatDateTime(sample.taken_at)].filter(Boolean).join(" · "),
          )}
        </Text>
      ) : null}
      {sample.decided_at ? (
        <Text style={styles.muted}>{q.decidedAt(formatDateTime(sample.decided_at))}</Text>
      ) : null}
      {sample.note ? <Text style={styles.muted}>{q.noteLine(sample.note)}</Text> : null}
      {sample.status === "CANCELLED" ? (
        <Text style={[styles.muted, styles.danger]}>
          {q.cancelReasonLine(sample.cancel_reason)}
        </Text>
      ) : null}
    </Card>
  );
}

/** Onaylı spesifikasyon yoksa uyarı; varsa laboratuvara "ata" düğmesi. */
function AssignSpec({
  sample,
  canAssign,
  onDone,
  onSessionLost,
}: {
  sample: SampleDetail;
  canAssign: boolean;
  onDone: (next: SampleDetail) => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [spec, setSpec] = useState<SpecificationOption | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    approvedSpecification(sample.material, sample.stage).then(
      (row) => live && setSpec(row),
      (err: unknown) => {
        if (!live) return;
        if (isUnauthenticated(err)) onSessionLost(err);
        else setError(errorMessage(err));
      },
    );
    return () => {
      live = false;
    };
  }, [sample.material, sample.stage, onSessionLost]);

  async function assign() {
    if (!spec) return;
    setBusy(true);
    setError("");
    try {
      onDone(await assignSpecification(sample.id, spec.id));
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (spec === undefined && !error) return null;
  return (
    <Card style={styles.card} testID="qc-assign">
      <Text style={styles.body}>{spec ? q.assignSpecHint : q.noSpec}</Text>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {canAssign && spec ? (
        <Button
          title={q.assignSpec(spec.version_no)}
          icon="link-outline"
          onPress={() => void assign()}
          loading={busy}
          testID="qc-assign-spec"
        />
      ) : null}
    </Card>
  );
}

/** Bir test: sınır, geçerli sonuç (dışıysa kırmızı), geçmiş, giriş ve gerekçeli düzeltme. */
function ResultCard({
  sample,
  row,
  editable,
  onSaved,
  onSessionLost,
}: {
  sample: SampleDetail;
  row: SampleLine;
  editable: boolean;
  onSaved: (next: SampleDetail) => void;
  onSessionLost: (error: unknown) => void;
}) {
  const { line, current, history } = row;
  const [editing, setEditing] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [value, setValue] = useState("");
  const [passed, setPassed] = useState(true);
  const [instrument, setInstrument] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isCorrection = current !== null;
  const showInput = editable && (!current || editing);
  const numeric = line.result_type === "NUMERIC";
  const parsed = numeric ? parseSigned(value) : null;
  const invalid = numeric && value.trim() !== "" && parsed === null;
  const preview = numericOutOfSpec(line, value);
  const filled =
    line.result_type === "PASS_FAIL" || (numeric ? parsed !== null : value.trim() !== "");
  const canSave = filled && (!isCorrection || note.trim() !== "");
  const code = line.test_code;

  async function save() {
    setBusy(true);
    setError("");
    try {
      const next = await recordResult(sample.id, {
        spec_line: line.id,
        numeric_value: numeric ? parsed : null,
        text_value: line.result_type === "TEXT" ? value.trim() : "",
        passed: line.result_type === "PASS_FAIL" ? passed : null,
        instrument: instrument.trim(),
        note: note.trim(),
      });
      onSaved(next);
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={styles.card} testID={`qc-line-${code}`}>
      <Text style={styles.title}>{line.test_name}</Text>
      <Text style={styles.muted}>
        {`${line.is_mandatory ? q.mandatory : q.optional} · ${q.limit(limitText(line) || "—")}`}
      </Text>
      {current ? (
        <>
          <View style={styles.wrapRow}>
            <Text
              style={[
                styles.result,
                { color: current.is_within_spec ? colors.accent : colors.danger },
              ]}
              testID={`qc-result-${code}`}
            >
              {resultText(line, current)}
            </Text>
            {current.is_within_spec ? null : <Badge text={q.outOfSpec} tone="danger" />}
          </View>
          <Text style={styles.muted}>
            {q.measured(
              current.measured_by_name ?? "",
              formatDateTime(current.measured_at),
              current.instrument,
            )}
          </Text>
          {current.note ? <Text style={styles.muted}>{current.note}</Text> : null}
          {history.length > 0 ? (
            <Chip
              label={showHistory ? q.hideHistory : q.history(history.length)}
              selected={showHistory}
              onPress={() => setShowHistory((v) => !v)}
              testID={`qc-history-${code}`}
            />
          ) : null}
          {showHistory
            ? history.map((old) => (
                <Text key={old.id} style={[styles.muted, styles.old]}>
                  {`${resultText(line, old)} · ${q.measured(
                    old.measured_by_name ?? "",
                    formatDateTime(old.measured_at),
                    old.instrument,
                  )}${old.note ? ` · ${old.note}` : ""}`}
                </Text>
              ))
            : null}
          {editable && !editing ? (
            <Button
              title={q.correct}
              variant="secondary"
              icon="create-outline"
              onPress={() => setEditing(true)}
              testID={`qc-correct-${code}`}
            />
          ) : null}
        </>
      ) : showInput ? null : (
        <Text style={styles.muted}>—</Text>
      )}

      {showInput ? (
        <View style={styles.form}>
          {line.result_type === "PASS_FAIL" ? (
            <View style={styles.row}>
              <Chip
                label={q.pass}
                selected={passed}
                onPress={() => setPassed(true)}
                testID={`qc-pass-${code}`}
              />
              <Chip
                label={q.fail}
                selected={!passed}
                onPress={() => setPassed(false)}
                testID={`qc-fail-${code}`}
              />
            </View>
          ) : (
            <Field
              label={`${line.test_name}${line.unit ? ` (${line.unit})` : ""}`}
              value={value}
              onChangeText={setValue}
              keyboardType={numeric ? "numeric" : "default"}
              testID={`qc-value-${code}`}
            />
          )}
          {invalid ? <Text style={styles.dangerText}>{q.invalidNumber}</Text> : null}
          {preview ? <Text style={styles.dangerText}>{q.outOfSpec}</Text> : null}
          <Field
            label={q.instrument}
            value={instrument}
            onChangeText={setInstrument}
            testID={`qc-instrument-${code}`}
          />
          {isCorrection ? (
            <>
              <Field
                label={q.correctionReason}
                value={note}
                onChangeText={setNote}
                testID={`qc-note-${code}`}
              />
              <Text style={styles.muted}>{q.correctionHint}</Text>
            </>
          ) : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          <View style={styles.row}>
            {editing ? (
              <View style={styles.flex}>
                <Button
                  title={t.common.cancel}
                  variant="secondary"
                  onPress={() => {
                    setEditing(false);
                    setError("");
                  }}
                />
              </View>
            ) : null}
            <View style={styles.flex}>
              <Button
                title={q.save}
                onPress={() => void save()}
                disabled={!canSave}
                loading={busy}
                testID={`qc-save-${code}`}
              />
            </View>
          </View>
        </View>
      ) : null}
    </Card>
  );
}

function DecisionSheet({
  sample,
  onClose,
  onDone,
  onSessionLost,
}: {
  sample: SampleDetail;
  onClose: () => void;
  onDone: (next: SampleDetail) => void;
  onSessionLost: (error: unknown) => void;
}) {
  const inProcess = sample.stage === "IN_PROCESS";
  const options = (inProcess ? IN_PROCESS_DECISIONS : DECISIONS).filter(
    (value) => value !== "REWORK" || sample.material_type === "BULK" || sample.stage === "RETURN",
  );
  const hasOutOfSpec = sample.out_of_spec_tests.length > 0;
  // Sunucu zorunlu testlerin hepsi girilmeden hiçbir kararı kabul etmez.
  const testsMissing = sample.missing_tests.length > 0;
  const [decision, setDecision] = useState<DecisionType>(
    hasOutOfSpec ? (inProcess ? "REJECT" : "CONDITIONAL_RELEASE") : "RELEASE",
  );
  const [reason, setReason] = useState("");
  const [location, setLocation] = useState<LocationOption | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const releasing = !inProcess && (decision === "RELEASE" || decision === "CONDITIONAL_RELEASE");
  const reasonRequired = decision !== "RELEASE";
  const label = (value: DecisionType) =>
    (inProcess ? q.inProcessDecision[value] : q.decision[value]) ?? value;
  const search = useCallback((text: string) => searchLocations(text, RELEASE_TYPES), []);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const next = await decide(sample.id, {
        decision,
        reason: reason.trim(),
        // Boş bırakılırsa sunucu varsayılan lokasyonu (mal kabulün depolama yeri) kullanır.
        release_location: releasing && location ? location.id : null,
      });
      onDone(next);
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      visible
      title={q.decisionTitle(sample.lot_no)}
      onClose={onClose}
      testID="qc-decision-sheet"
    >
      {testsMissing ? (
        <Notice tone="warning">{q.decisionBlockedMissing(sample.missing_tests.join(", "))}</Notice>
      ) : null}
      {hasOutOfSpec ? (
        <Notice tone="error">{q.outOfSpecList(sample.out_of_spec_tests.join(", "))}</Notice>
      ) : null}
      <View style={styles.wrapRow}>
        {options.map((value) => {
          const blocked = testsMissing || (value === "RELEASE" && hasOutOfSpec && !inProcess);
          return (
            <Chip
              key={value}
              label={label(value)}
              selected={decision === value}
              onPress={() => {
                if (!blocked) setDecision(value);
              }}
              testID={`qc-decision-${value}`}
            />
          );
        })}
      </View>
      <Text style={styles.muted}>
        {inProcess
          ? q.inProcessHint
          : decision === "REWORK" && sample.stage === "RETURN"
            ? q.returnReworkHint
            : q.decisionHint[decision]}
      </Text>
      {releasing ? (
        <>
          <PickerField
            label={q.releaseLocation}
            value={location ? `${location.code} · ${location.name}` : ""}
            placeholder={sample.default_release_location ? q.defaultLocation : undefined}
            onPress={() => setPicking(true)}
            testID="qc-location"
          />
          <Text style={styles.muted}>{q.releaseLocationHint}</Text>
        </>
      ) : null}
      <Field
        label={reasonRequired ? q.reasonRequired : q.reason}
        value={reason}
        onChangeText={setReason}
        multiline
        testID="qc-reason"
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={q.decide}
        onPress={() => void submit()}
        disabled={testsMissing || (reasonRequired && !reason.trim())}
        loading={busy}
        testID="qc-decide-confirm"
      />
      <SearchPicker<LocationOption>
        visible={picking}
        title={q.releaseLocation}
        search={search}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setLocation(row);
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
        testID="qc-location-picker"
      />
    </Sheet>
  );
}

function CancelSampleSheet({
  visible,
  sampleId,
  onClose,
  onDone,
  onSessionLost,
}: {
  visible: boolean;
  sampleId: number;
  onClose: () => void;
  onDone: (next: SampleDetail) => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const next = await cancelSample(sampleId, reason.trim());
      setReason("");
      onDone(next);
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible={visible} title={q.cancelSample} onClose={onClose}>
      <Field
        label={q.cancelReason}
        value={reason}
        onChangeText={setReason}
        testID="qc-cancel-reason"
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={q.cancelSample}
        onPress={() => void submit()}
        disabled={!reason.trim()}
        loading={busy}
        testID="qc-cancel-confirm"
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: 10 },
  form: { gap: 10, marginTop: 6 },
  heading: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 4 },
  card: { gap: 6 },
  row: { flexDirection: "row", gap: 10 },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  title: { color: colors.text, fontSize: 17, fontWeight: "700" },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  result: { fontSize: 18, fontWeight: "700" },
  old: { textDecorationLine: "line-through" },
  danger: { color: colors.danger },
  dangerText: { color: colors.danger, fontSize: 13 },
});
