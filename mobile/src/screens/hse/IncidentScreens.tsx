// İSG olayları (web'deki İSG > Olaylar, olay sayfası ve olay bildirimi): liste (durum, tür, arama),
// bildirim, inceleme bilgileri, incelemeye alma, kapanış ve iptal (geçişler sunucunun
// `allowed_transitions` listesine göre).
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, Switch, Text, TextInput, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  cancelIncident,
  closeIncident,
  getIncident,
  INCIDENT_TYPES,
  listIncidents,
  OPEN_INCIDENT_STATUSES,
  reportIncident,
  saveInvestigation,
  searchEquipment,
  searchLocations,
  SEVERITIES,
  startInvestigation,
  type Incident,
  type IncidentStatus,
  type IncidentType,
  type InvestigationPayload,
  type Option,
  type Severity,
} from "../../api/hse";
import type { CurrentUser } from "../../api/types";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Empty, Field, Notice, Success } from "../../components/ui";
import { formatDate, formatDateTime, parseDate } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { listStyles } from "../filling/FillOrdersScreen";
import { parseDateTime, styles, type Ref } from "../maintenance/shared";
import { Badge } from "../quality/badges";

const h = t.hs;
type Lost = (error: unknown) => void;

export function IncidentBadges({ incident }: { incident: Incident }) {
  const statusTone =
    incident.status === "CANCELLED"
      ? "neutral"
      : incident.status === "INVESTIGATING"
        ? "warning"
        : incident.status === "CLOSED"
          ? "neutral"
          : "accent";
  return (
    <>
      <Badge text={incident.status_display} tone={statusTone} />
      <Badge
        text={incident.severity_display}
        tone={
          incident.severity === "HIGH"
            ? "danger"
            : incident.severity === "MEDIUM"
              ? "warning"
              : "neutral"
        }
      />
    </>
  );
}

export function IncidentsScreen({
  user,
  onOpen,
  onReport,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onOpen: (id: number) => void;
  onReport: () => void;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const [openOnly, setOpenOnly] = useState(true);
  const [type, setType] = useState<IncidentType | null>(null);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const load = useMemo(
    () => () => listIncidents({ search, type, statuses: openOnly ? OPEN_INCIDENT_STATUSES : [] }),
    [search, type, openOnly],
  );
  const incidents = useLoad(load, onSessionLost);
  const rows = incidents.data?.results ?? [];
  return (
    <Screen
      title={h.incidents}
      subtitle={h.title}
      onBack={onBack}
      refreshing={incidents.loading}
      onRefresh={incidents.reload}
    >
      {can(user, "hse.incident_report", "change") ? (
        <Button
          title={h.report}
          icon="alert-circle-outline"
          onPress={onReport}
          testID="hsi-report"
        />
      ) : null}
      {!can(user, "hse.incidents") ? <Text style={styles.muted}>{h.onlyOwn}</Text> : null}
      <View style={styles.chips}>
        <Chip
          label={h.openStatuses}
          selected={openOnly}
          onPress={() => setOpenOnly(true)}
          testID="hsi-open"
        />
        <Chip
          label={h.allStatuses}
          selected={!openOnly}
          onPress={() => setOpenOnly(false)}
          testID="hsi-all"
        />
      </View>
      <View style={styles.chips}>
        <Chip
          label={h.allTypes}
          selected={type === null}
          onPress={() => setType(null)}
          testID="hsi-type-all"
        />
        {INCIDENT_TYPES.map((value) => (
          <Chip
            key={value}
            label={h.incidentType[value]}
            selected={type === value}
            onPress={() => setType(value)}
            testID={`hsi-type-${value}`}
          />
        ))}
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={h.searchIncidents}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        autoCorrect={false}
        style={listStyles.input}
        accessibilityLabel={h.searchIncidents}
        testID="hsi-search"
      />
      {incidents.error ? <Notice tone="error">{incidents.error}</Notice> : null}
      {incidents.data && rows.length === 0 ? <Empty icon="medkit-outline" text={h.noRows} /> : null}
      {rows.map((row) => (
        <Pressable
          key={row.id}
          accessibilityRole="button"
          onPress={() => onOpen(row.id)}
          testID={`hsi-${row.id}`}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <Card style={styles.card}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <View style={styles.badges}>
                  <Text style={styles.number}>{row.number}</Text>
                  <IncidentBadges incident={row} />
                </View>
                <Text style={styles.title}>{row.place}</Text>
                <Text style={styles.muted}>
                  {h.incidentLine(row.incident_type_display, formatDateTime(row.occurred_at))}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </View>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

export function ReportIncidentScreen({
  onSaved,
  onBack,
  onSessionLost,
}: {
  onSaved: (incident: Incident) => void;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const [type, setType] = useState<IncidentType>("NEAR_MISS");
  const [occurredAt, setOccurredAt] = useState("");
  const [place, setPlace] = useState("");
  const [location, setLocation] = useState<Ref | null>(null);
  const [equipment, setEquipment] = useState<Ref | null>(null);
  const [description, setDescription] = useState("");
  const [injury, setInjury] = useState(false);
  const [injured, setInjured] = useState("");
  const [severity, setSeverity] = useState<Severity>("LOW");
  const [picking, setPicking] = useState<"location" | "equipment" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send() {
    if (!place.trim() || !description.trim()) return setError(h.reportIncomplete);
    const at = parseDateTime(occurredAt);
    if (at === null) return setError(h.occurredAtInvalid);
    setBusy(true);
    setError("");
    try {
      onSaved(
        await reportIncident({
          incident_type: type,
          occurred_at: at ?? new Date().toISOString(),
          place: place.trim(),
          location: location?.id ?? null,
          equipment: equipment?.id ?? null,
          description: description.trim(),
          injury,
          injured_person: injury ? injured.trim() : "",
          severity,
        }),
      );
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title={h.reportTitle} subtitle={h.title} onBack={onBack}>
      <Text style={styles.muted}>{h.reportIntro}</Text>
      <Text style={styles.label}>{h.incidentTypeLabel}</Text>
      <View style={styles.chips}>
        {INCIDENT_TYPES.map((value) => (
          <Chip
            key={value}
            label={h.incidentType[value]}
            selected={type === value}
            onPress={() => setType(value)}
            testID={`hsr-type-${value}`}
          />
        ))}
      </View>
      <Field
        label={h.occurredAt}
        value={occurredAt}
        onChangeText={setOccurredAt}
        keyboardType="numbers-and-punctuation"
        testID="hsr-at"
      />
      <Field label={h.place} value={place} onChangeText={setPlace} testID="hsr-place" />
      <PickerField
        label={h.location}
        value={location?.label ?? ""}
        onPress={() => setPicking("location")}
        testID="hsr-location"
      />
      <PickerField
        label={h.equipment}
        value={equipment?.label ?? ""}
        onPress={() => setPicking("equipment")}
        testID="hsr-equipment"
      />
      <Field
        label={h.description}
        value={description}
        onChangeText={setDescription}
        multiline
        testID="hsr-description"
      />
      <View style={styles.switchRow}>
        <Text style={styles.body}>{h.injury}</Text>
        <Switch
          value={injury}
          onValueChange={setInjury}
          trackColor={{ true: colors.accent }}
          testID="hsr-injury"
        />
      </View>
      {injury ? (
        <Field
          label={h.injuredPerson}
          value={injured}
          onChangeText={setInjured}
          testID="hsr-injured"
        />
      ) : null}
      <Text style={styles.label}>{h.severityLabel}</Text>
      <View style={styles.chips}>
        {SEVERITIES.map((value) => (
          <Chip
            key={value}
            label={h.severity[value]}
            selected={severity === value}
            onPress={() => setSeverity(value)}
            testID={`hsr-sev-${value}`}
          />
        ))}
      </View>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button title={h.send} loading={busy} onPress={() => void send()} testID="hsr-send" />
      <SearchPicker<Option>
        visible={picking !== null}
        title={picking === "location" ? h.location : h.equipment}
        search={picking === "location" ? searchLocations : searchEquipment}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          const value = { id: row.id, label: `${row.code} - ${row.name}` };
          if (picking === "location") setLocation(value);
          else setEquipment(value);
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
        testID="hsr-picker"
      />
    </Screen>
  );
}

interface Draft {
  severity: Severity;
  rootCause: string;
  corrective: string;
  owner: string;
  due: string;
}

const draftOf = (incident: Incident): Draft => ({
  severity: incident.severity,
  rootCause: incident.root_cause,
  corrective: incident.corrective_action,
  owner: incident.action_owner,
  due: incident.action_due ? formatDate(incident.action_due) : "",
});

/** Taslağı yüke çevirir; termin bozuksa null. */
function payloadOf(draft: Draft): InvestigationPayload | null {
  const due = draft.due.trim() ? parseDate(draft.due) : null;
  if (draft.due.trim() && !due) return null;
  return {
    severity: draft.severity,
    root_cause: draft.rootCause.trim(),
    corrective_action: draft.corrective.trim(),
    action_owner: draft.owner.trim(),
    action_due: due,
  };
}

function InvestigationFields({
  draft,
  onChange,
}: {
  draft: Draft;
  onChange: (draft: Draft) => void;
}) {
  return (
    <>
      <Text style={styles.label}>{h.severityLabel}</Text>
      <View style={styles.chips}>
        {SEVERITIES.map((value) => (
          <Chip
            key={value}
            label={h.severity[value]}
            selected={draft.severity === value}
            onPress={() => onChange({ ...draft, severity: value })}
            testID={`hsd-sev-${value}`}
          />
        ))}
      </View>
      <Field
        label={h.rootCause}
        value={draft.rootCause}
        onChangeText={(text) => onChange({ ...draft, rootCause: text })}
        multiline
        testID="hsd-root"
      />
      <Field
        label={h.correctiveAction}
        value={draft.corrective}
        onChangeText={(text) => onChange({ ...draft, corrective: text })}
        multiline
        testID="hsd-corrective"
      />
      <Field
        label={h.actionOwner}
        value={draft.owner}
        onChangeText={(text) => onChange({ ...draft, owner: text })}
        testID="hsd-owner"
      />
      <Field
        label={h.actionDue}
        value={draft.due}
        onChangeText={(text) => onChange({ ...draft, due: text })}
        keyboardType="numbers-and-punctuation"
        testID="hsd-due"
      />
    </>
  );
}

export function IncidentScreen({
  id,
  user,
  onBack,
  onSessionLost,
}: {
  id: number;
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const load = useCallback(() => getIncident(id), [id]);
  const incident = useLoad(load, onSessionLost);
  const [done, setDone] = useState("");
  const doc = incident.data;
  if (!doc) {
    return (
      <Screen title={h.incidents} subtitle={h.title} onBack={onBack} refreshing={incident.loading}>
        {incident.error ? <Notice tone="error">{incident.error}</Notice> : null}
      </Screen>
    );
  }
  return (
    <IncidentView
      key={`${doc.id}-${doc.status}`}
      doc={doc}
      done={done}
      setDone={setDone}
      user={user}
      loading={incident.loading}
      reload={incident.reload}
      onBack={onBack}
      onSessionLost={onSessionLost}
    />
  );
}

function IncidentView({
  doc,
  done,
  setDone,
  user,
  loading,
  reload,
  onBack,
  onSessionLost,
}: {
  doc: Incident;
  done: string;
  setDone: (message: string) => void;
  user: CurrentUser;
  loading: boolean;
  reload: () => void;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const [draft, setDraft] = useState(() => draftOf(doc));
  const [open, setOpen] = useState<"close" | "cancel" | null>(null);
  const [closingNote, setClosingNote] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const manager = can(user, "hse.incidents", "change");
  const isOpen = OPEN_INCIDENT_STATUSES.includes(doc.status);
  const allowed = (status: IncidentStatus) => doc.allowed_transitions.includes(status);

  async function run(call: (payload: InvestigationPayload) => Promise<unknown>, message: string) {
    const payload = payloadOf(draft);
    if (!payload) return setError(t.so.invalidDate(h.actionDue));
    setBusy(true);
    setError("");
    try {
      await call(payload);
      setOpen(null);
      setDone(message);
      reload();
    } catch (err) {
      setOpen(null);
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      title={doc.number}
      subtitle={doc.status_display}
      onBack={onBack}
      refreshing={loading}
      onRefresh={() => {
        setDone("");
        reload();
      }}
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      <Card style={styles.card} testID="hsd-header">
        <View style={styles.badges}>
          <IncidentBadges incident={doc} />
        </View>
        <Text style={styles.title}>{doc.place}</Text>
        <Text style={styles.muted}>
          {h.incidentLine(doc.incident_type_display, formatDateTime(doc.occurred_at))}
        </Text>
        {doc.location_code || doc.equipment_code ? (
          <Text style={styles.muted}>
            {[doc.location_code, doc.equipment_code].filter(Boolean).join(" · ")}
          </Text>
        ) : null}
        <Text style={styles.body}>{doc.description}</Text>
        {doc.injury ? (
          <Text style={[styles.body, styles.danger]}>{h.injuryLine(doc.injured_person)}</Text>
        ) : null}
        {doc.created_by_name ? (
          <Text style={styles.muted}>{h.reportedBy(doc.created_by_name)}</Text>
        ) : null}
        {doc.closed_note ? <Text style={styles.muted}>{h.closedInfo(doc.closed_note)}</Text> : null}
        {doc.cancel_reason ? (
          <Text style={[styles.muted, styles.danger]}>{h.cancelInfo(doc.cancel_reason)}</Text>
        ) : null}
      </Card>

      {manager && isOpen ? (
        <View style={styles.actions}>
          {allowed("INVESTIGATING") ? (
            <Button
              title={h.investigate}
              icon="search"
              loading={busy && open === null}
              onPress={() => void run((p) => startInvestigation(doc.id, p), h.investigationStarted)}
              testID="hsd-investigate"
            />
          ) : null}
          {allowed("CLOSED") ? (
            <Button
              title={h.closeIncident}
              icon="checkmark"
              onPress={() => setOpen("close")}
              testID="hsd-close"
            />
          ) : null}
          {allowed("CANCELLED") ? (
            <Button
              title={h.cancelIncident}
              variant="secondary"
              icon="close"
              onPress={() => setOpen("cancel")}
              testID="hsd-cancel"
            />
          ) : null}
        </View>
      ) : null}

      <Text style={styles.heading}>{h.investigation}</Text>
      {manager && isOpen ? (
        <>
          <InvestigationFields draft={draft} onChange={setDraft} />
          <Button
            title={h.saveInvestigation}
            variant="secondary"
            loading={busy && open === null}
            onPress={() => void run((p) => saveInvestigation(doc.id, p), h.investigationSaved)}
            testID="hsd-save"
          />
        </>
      ) : doc.root_cause || doc.corrective_action ? (
        <Card style={styles.card}>
          {doc.root_cause ? (
            <Text style={styles.body}>{`${h.rootCause}: ${doc.root_cause}`}</Text>
          ) : null}
          {doc.corrective_action ? (
            <Text style={styles.body}>{`${h.correctiveAction}: ${doc.corrective_action}`}</Text>
          ) : null}
          {doc.action_owner ? (
            <Text style={styles.muted}>
              {`${doc.action_owner}${doc.action_due ? ` · ${formatDate(doc.action_due)}` : ""}`}
            </Text>
          ) : null}
        </Card>
      ) : (
        <Text style={styles.muted}>{h.noInvestigation}</Text>
      )}

      <Sheet
        visible={open === "close"}
        title={h.closeTitle}
        onClose={() => setOpen(null)}
        testID="hsd-close-sheet"
      >
        <Text style={styles.muted}>{h.closeHint}</Text>
        <Field
          label={h.closedNote}
          value={closingNote}
          onChangeText={setClosingNote}
          multiline
          testID="hsd-closed-note"
        />
        <Button
          title={h.closeIncident}
          loading={busy}
          onPress={() =>
            void run(
              (p) => closeIncident(doc.id, { ...p, closed_note: closingNote.trim() }),
              h.closedMsg,
            )
          }
          testID="hsd-close-confirm"
        />
      </Sheet>
      <Sheet
        visible={open === "cancel"}
        title={h.cancelIncident}
        onClose={() => setOpen(null)}
        testID="hsd-cancel-sheet"
      >
        <Field
          label={h.reasonRequired}
          value={reason}
          onChangeText={setReason}
          multiline
          testID="hsd-reason"
        />
        <Button
          title={h.cancelIncident}
          disabled={!reason.trim()}
          loading={busy}
          onPress={() => void run(() => cancelIncident(doc.id, reason.trim()), h.cancelled)}
          testID="hsd-cancel-confirm"
        />
      </Sheet>
    </Screen>
  );
}
