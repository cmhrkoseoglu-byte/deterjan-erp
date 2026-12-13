// Spesifikasyonlar (web'deki Kalite > Spesifikasyonlar): arama, aşama ve durum süzgeci (onaylılar
// önce); Spesifikasyonlar: Değiştirir olana yeni spesifikasyon (malzeme + aşama, taslak açılır).
import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  createSpecification,
  listSpecifications,
  searchMaterials,
  SPEC_STATUSES,
  STAGES,
  type MaterialPick,
  type SampleStage,
  type Specification,
  type SpecStatus,
} from "../../api/quality";
import type { CurrentUser } from "../../api/types";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Empty, Field, Notice } from "../../components/ui";
import { t } from "../../strings";
import { colors, radius } from "../../theme";
import { useLoad } from "../../useLoad";
import { SpecStatusBadge } from "./badges";
import { ChipRow } from "./ChipRow";

const q = t.qc;

export function SpecsScreen({
  user,
  onOpen,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onOpen: (id: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [stage, setStage] = useState<SampleStage | null>(null);
  const [status, setStatus] = useState<SpecStatus | null>("APPROVED");
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const load = useMemo(
    () => () => listSpecifications({ search, stage, status }),
    [search, stage, status],
  );
  const specs = useLoad(load, onSessionLost);
  const rows = specs.data?.results ?? [];

  return (
    <Screen
      title={q.specs}
      subtitle={q.title}
      onBack={onBack}
      refreshing={specs.loading}
      onRefresh={specs.reload}
    >
      {can(user, "quality.specs", "change") ? (
        <Button title={q.newSpec} icon="add" onPress={() => setCreating(true)} testID="spec-new" />
      ) : null}
      <ChipRow
        all={q.allStatuses}
        values={SPEC_STATUSES}
        labels={q.specStatus}
        value={status}
        onChange={setStatus}
        testID="spec-status"
      />
      <ChipRow
        all={q.allStages}
        values={STAGES}
        labels={q.stage}
        value={stage}
        onChange={setStage}
        testID="spec-stage"
      />
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={q.searchSpecs}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        autoCorrect={false}
        style={styles.input}
        accessibilityLabel={q.searchSpecs}
        testID="spec-search"
      />
      {specs.error ? <Notice tone="error">{specs.error}</Notice> : null}
      {specs.data && rows.length === 0 ? <Empty icon="list-outline" text={q.noSpecs} /> : null}
      {rows.map((spec) => (
        <SpecCard key={spec.id} spec={spec} onOpen={() => onOpen(spec.id)} />
      ))}
      {specs.data && specs.data.count > rows.length ? (
        <Text style={styles.muted}>{t.mg.more(specs.data.count - rows.length)}</Text>
      ) : null}
      {creating ? (
        <NewSpecSheet
          onClose={() => setCreating(false)}
          onSessionLost={onSessionLost}
          onDone={(id) => {
            setCreating(false);
            onOpen(id);
          }}
        />
      ) : null}
    </Screen>
  );
}

function SpecCard({ spec, onOpen }: { spec: Specification; onOpen: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onOpen}
      testID={`spec-${spec.id}`}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      <Card style={styles.card}>
        <View style={styles.rowTop}>
          <Text style={styles.title}>{`${spec.material_code} - ${spec.material_name}`}</Text>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </View>
        <Text style={styles.muted}>
          {q.specLine(
            q.stage[spec.sample_stage] ?? spec.sample_stage_display,
            spec.version_no,
            spec.line_count,
          )}
        </Text>
        {spec.change_note ? <Text style={styles.muted}>{spec.change_note}</Text> : null}
        <SpecStatusBadge status={spec.status} />
      </Card>
    </Pressable>
  );
}

function NewSpecSheet({
  onClose,
  onDone,
  onSessionLost,
}: {
  onClose: () => void;
  onDone: (id: number) => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [material, setMaterial] = useState<MaterialPick | null>(null);
  const [picking, setPicking] = useState(false);
  const [stage, setStage] = useState<SampleStage>("INCOMING");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!material) return;
    setBusy(true);
    setError("");
    try {
      const spec = await createSpecification({
        material: material.id,
        sample_stage: stage,
        change_note: note.trim(),
      });
      onDone(spec.id);
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible title={q.newSpec} onClose={onClose} testID="spec-new-sheet">
      <PickerField
        label={q.material}
        value={material ? `${material.code} - ${material.name}` : ""}
        onPress={() => setPicking(true)}
        testID="spec-material"
      />
      <Text style={styles.label}>{q.stageLabel}</Text>
      <View style={styles.chips}>
        {STAGES.map((value) => (
          <Chip
            key={value}
            label={q.stage[value] ?? value}
            selected={stage === value}
            onPress={() => setStage(value)}
            testID={`spec-new-stage-${value}`}
          />
        ))}
      </View>
      <Field
        label={q.changeNote}
        value={note}
        onChangeText={setNote}
        multiline
        testID="spec-new-note"
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={t.common.save}
        onPress={() => void submit()}
        disabled={!material}
        loading={busy}
        testID="spec-new-confirm"
      />
      <SearchPicker<MaterialPick>
        visible={picking}
        title={q.material}
        search={searchMaterials}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setMaterial(row);
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
        testID="spec-material-picker"
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  rowTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  card: { gap: 4 },
  title: { flex: 1, color: colors.text, fontSize: 17, fontWeight: "700" },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  label: { color: colors.muted, fontSize: 14, fontWeight: "600" },
  input: {
    height: 52,
    borderRadius: radius.field,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: 20,
  },
  pressed: { opacity: 0.75 },
});
