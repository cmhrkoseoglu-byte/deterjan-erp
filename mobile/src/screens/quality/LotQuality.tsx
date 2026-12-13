// Okutulan lot kartının kalite bölümü (web'deki lot sayfasının "Kalite kontrol" bölümü): lotun
// numuneleri ve karantinadaki / bloke lota numune açma. Yeniden işleme emri web'dedir.
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import type { LotDetail } from "../../api/inventory";
import {
  createSample,
  listSamples,
  OPEN_SAMPLE_STATUSES,
  STAGES,
  type SampleStage,
} from "../../api/quality";
import type { CurrentUser } from "../../api/types";
import { Sheet } from "../../components/forms";
import { Button, Card, Chip, Field, Notice } from "../../components/ui";
import { formatDateTime } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { SampleStatusBadge } from "./badges";

const q = t.qc;
const SAMPLEABLE = ["QUARANTINE", "BLOCKED"];

/** Bölüm lotu görebilen ya da numune okuyabilene görünür (sunucu lot verilen listeyi Lotlar
 * okumasıyla açar). */
export function showLotQuality(user: CurrentUser): boolean {
  return can(user, "quality.samples") || can(user, "inventory.lots");
}

export function LotQuality({
  lot,
  user,
  onOpenSample,
  onSessionLost,
}: {
  lot: LotDetail;
  user: CurrentUser;
  onOpenSample: (id: number) => void;
  onSessionLost: (error: unknown) => void;
}) {
  const load = useCallback(() => listSamples({ lot: lot.id }), [lot.id]);
  const samples = useLoad(load, onSessionLost);
  const [opening, setOpening] = useState(false);
  const rows = samples.data?.results ?? [];
  const hasOpen = rows.some((row) => OPEN_SAMPLE_STATUSES.includes(row.status));
  const canOpen =
    Boolean(samples.data) &&
    can(user, "quality.samples", "change") &&
    SAMPLEABLE.includes(lot.status) &&
    !hasOpen;
  // Numune sayfasını açamayana numara düz metindir.
  const canView = can(user, "quality.samples");

  return (
    <Card style={styles.card} testID="lot-quality">
      <Text style={styles.heading}>{q.lotQc}</Text>
      {samples.error ? <Notice tone="error">{samples.error}</Notice> : null}
      {samples.data && rows.length === 0 ? (
        <Text style={styles.muted}>{q.lotNoSamples}</Text>
      ) : null}
      {rows.map((row) => (
        <Pressable
          key={row.id}
          accessibilityRole={canView ? "button" : undefined}
          disabled={!canView}
          onPress={() => onOpenSample(row.id)}
          testID={`lot-sample-${row.id}`}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <View style={styles.flex}>
            <Text style={[styles.body, canView && styles.link]}>{row.number}</Text>
            <Text style={styles.muted}>
              {[
                q.stage[row.stage] ?? row.stage_display,
                row.specification_label,
                formatDateTime(row.decided_at ?? row.taken_at),
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </View>
          <SampleStatusBadge status={row.status} />
        </Pressable>
      ))}
      {canOpen ? (
        <Button
          title={q.openSample}
          variant="secondary"
          icon="flask-outline"
          onPress={() => setOpening(true)}
          testID="lot-open-sample"
        />
      ) : null}
      {opening ? (
        <OpenSampleSheet
          lot={lot}
          onClose={() => setOpening(false)}
          onSessionLost={onSessionLost}
          onDone={(id) => {
            setOpening(false);
            onOpenSample(id);
          }}
        />
      ) : null}
    </Card>
  );
}

function OpenSampleSheet({
  lot,
  onClose,
  onDone,
  onSessionLost,
}: {
  lot: LotDetail;
  onClose: () => void;
  onDone: (id: number) => void;
  onSessionLost: (error: unknown) => void;
}) {
  const raw = lot.material_type === "RAW" || lot.material_type === "PACKAGING";
  const [stage, setStage] = useState<SampleStage>(raw ? "INCOMING" : "FINAL");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const sample = await createSample({ lot: lot.id, stage, note: note.trim() });
      onDone(sample.id);
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible title={q.openSampleTitle(lot.lot_no)} onClose={onClose} testID="open-sample">
      <View style={styles.chips}>
        {STAGES.map((value) => (
          <Chip
            key={value}
            label={q.stage[value] ?? value}
            selected={stage === value}
            onPress={() => setStage(value)}
            testID={`open-stage-${value}`}
          />
        ))}
      </View>
      <Field label={q.note} value={note} onChangeText={setNote} multiline testID="open-note" />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={q.openSample}
        onPress={() => void submit()}
        loading={busy}
        testID="open-confirm"
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 },
  heading: { color: colors.text, fontSize: 16, fontWeight: "700" },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  link: { color: colors.accent, fontWeight: "600" },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  pressed: { opacity: 0.75 },
});
