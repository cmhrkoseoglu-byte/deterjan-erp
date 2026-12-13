// Numuneler: laboratuvar kuyruğu (kararı verilmemiş, en eski önce, bekleme süresiyle) ve tüm
// numuneler (arama, aşama ve durum süzgeci). Web'deki Kalite > Numune kuyruğu / Tüm numuneler.
import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { can } from "../../access";
import {
  listSamples,
  SAMPLE_STATUSES,
  sampleQueue,
  STAGES,
  type Sample,
  type SampleStage,
  type SampleStatus,
} from "../../api/quality";
import type { CurrentUser } from "../../api/types";
import { Screen } from "../../components/Screen";
import { Card, Chip, Empty, Notice } from "../../components/ui";
import { formatDateTime, formatMinutes } from "../../format";
import { t } from "../../strings";
import { colors, radius } from "../../theme";
import { useLoad } from "../../useLoad";
import { SampleStatusBadge } from "./badges";

const q = t.qc;

export function SamplesScreen({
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
  // Kuyruk sonuç girene (Numuneler: Değiştirir) açılır; ötekiler tüm numunelerde başlar.
  const showQueue = can(user, "quality.samples", "change");
  const [queue, setQueue] = useState(showQueue);
  const [stage, setStage] = useState<SampleStage | null>(null);
  const [status, setStatus] = useState<SampleStatus | null>(null);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const load = useMemo(
    () => (queue ? () => sampleQueue(stage) : () => listSamples({ search, stage, status })),
    [queue, search, stage, status],
  );
  const samples = useLoad(load, onSessionLost);
  const rows = samples.data?.results ?? [];

  return (
    <Screen
      title={q.samples}
      subtitle={q.title}
      onBack={onBack}
      refreshing={samples.loading}
      onRefresh={samples.reload}
    >
      {showQueue ? (
        <View style={styles.chips}>
          <Chip label={q.queue} selected={queue} onPress={() => setQueue(true)} testID="qc-queue" />
          <Chip label={q.all} selected={!queue} onPress={() => setQueue(false)} testID="qc-all" />
        </View>
      ) : null}
      <ChipRow
        all={q.allStages}
        values={STAGES}
        labels={q.stage}
        value={stage}
        onChange={setStage}
        testID="qc-stage"
      />
      {queue ? null : (
        <>
          <ChipRow
            all={q.allStatuses}
            values={SAMPLE_STATUSES}
            labels={q.sampleStatus}
            value={status}
            onChange={setStatus}
            testID="qc-status"
          />
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={q.search}
            placeholderTextColor={colors.muted}
            selectionColor={colors.accent}
            autoCorrect={false}
            style={styles.input}
            accessibilityLabel={q.search}
            testID="qc-search"
          />
        </>
      )}
      {samples.error ? <Notice tone="error">{samples.error}</Notice> : null}
      {samples.data && rows.length === 0 ? (
        <Empty icon="flask-outline" text={queue ? q.queueEmpty : q.noSamples} />
      ) : null}
      {rows.map((sample) => (
        <SampleCard
          key={sample.id}
          sample={sample}
          showWaiting={queue}
          onOpen={() => onOpen(sample.id)}
        />
      ))}
      {samples.data && samples.data.count > rows.length ? (
        <Text style={styles.muted}>{q.more(samples.data.count - rows.length)}</Text>
      ) : null}
    </Screen>
  );
}

/** Yatay kayan süzgeç: "Tümü" ve değerler. */
function ChipRow<T extends string>({
  all,
  values,
  labels,
  value,
  onChange,
  testID,
}: {
  all: string;
  values: T[];
  labels: Record<string, string>;
  value: T | null;
  onChange: (value: T | null) => void;
  testID: string;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      <Chip label={all} selected={value === null} onPress={() => onChange(null)} testID={testID} />
      {values.map((item) => (
        <Chip
          key={item}
          label={labels[item] ?? item}
          selected={value === item}
          onPress={() => onChange(item)}
          testID={`${testID}-${item}`}
        />
      ))}
    </ScrollView>
  );
}

function SampleCard({
  sample,
  showWaiting,
  onOpen,
}: {
  sample: Sample;
  showWaiting: boolean;
  onOpen: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onOpen}
      testID={`sample-${sample.id}`}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      <Card style={styles.card}>
        <View style={styles.rowTop}>
          <Text style={styles.title}>{sample.number}</Text>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </View>
        <Text style={styles.body}>{`${sample.material_code} - ${sample.material_name}`}</Text>
        <Text style={styles.muted}>
          {q.openedLine(
            q.stage[sample.stage] ?? sample.stage_display,
            formatDateTime(sample.created_at),
          )}
        </Text>
        <Text style={styles.muted}>{`Lot ${sample.lot_no}`}</Text>
        {sample.specification_label ? (
          <Text style={styles.muted}>{q.spec(sample.specification_label)}</Text>
        ) : null}
        <View style={styles.row}>
          <SampleStatusBadge status={sample.status} />
          {showWaiting && sample.waiting_minutes !== null ? (
            <Text style={styles.muted}>{q.waiting(formatMinutes(sample.waiting_minutes))}</Text>
          ) : null}
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  card: { gap: 4 },
  title: { color: colors.text, fontSize: 17, fontWeight: "700" },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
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
