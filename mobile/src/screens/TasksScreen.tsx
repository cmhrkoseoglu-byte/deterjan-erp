// Görevlerim: bana ya da rollerime açık görevler; üstlenme ve tamamlama (yetki sunucuda).
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useState } from "react";
import { Modal, StyleSheet, Text, View } from "react-native";
import { errorMessage, isUnauthenticated } from "../api/client";
import type { Task } from "../api/types";
import { claimTask, completeTask, fetchMyOpenTasks } from "../api/workflow";
import { Screen } from "../components/Screen";
import { Button, Card, Empty, Field, Notice, Success } from "../components/ui";
import { formatDateTime } from "../format";
import { t } from "../strings";
import { colors, radius } from "../theme";

const PAGE_SIZE = 20;

type Loaded = { tasks: Task[]; total: number; page: number } | { error: unknown };

async function loadPage(page: number): Promise<Loaded> {
  try {
    const data = await fetchMyOpenTasks(PAGE_SIZE, page);
    return { tasks: data.results, total: data.count, page };
  } catch (error) {
    return { error };
  }
}

export function TasksScreen({ onSessionLost }: { onSessionLost: (error: unknown) => void }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [completing, setCompleting] = useState<Task | null>(null);
  const [note, setNote] = useState("");

  const fail = useCallback(
    (err: unknown) => {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    },
    [onSessionLost],
  );

  const fetchFirst = useCallback(() => {
    void loadPage(1).then((result) => {
      setLoading(false);
      if ("error" in result) return fail(result.error);
      setTasks(result.tasks);
      setTotal(result.total);
      setPage(1);
      setError("");
    });
  }, [fail]);

  useEffect(() => {
    fetchFirst();
  }, [fetchFirst]);

  function refresh() {
    setLoading(true);
    setMessage("");
    fetchFirst();
  }

  function more() {
    setLoading(true);
    void loadPage(page + 1).then((result) => {
      setLoading(false);
      if ("error" in result) return fail(result.error);
      setTasks((prev) => [
        ...prev,
        ...result.tasks.filter((t2) => !prev.some((p) => p.id === t2.id)),
      ]);
      setTotal(result.total);
      setPage(result.page);
    });
  }

  async function claim(task: Task) {
    setBusyId(task.id);
    setError("");
    setMessage("");
    try {
      const updated = await claimTask(task.id);
      setTasks((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      setMessage(t.tasks.claimed(task.title));
    } catch (err) {
      fail(err);
    } finally {
      setBusyId(null);
    }
  }

  async function complete() {
    if (!completing) return;
    const task = completing;
    setBusyId(task.id);
    setError("");
    setMessage("");
    try {
      await completeTask(task.id, note.trim());
      setTasks((prev) => prev.filter((x) => x.id !== task.id));
      setTotal((n) => Math.max(0, n - 1));
      setMessage(t.tasks.completed(task.title));
      setCompleting(null);
      setNote("");
    } catch (err) {
      setCompleting(null);
      fail(err);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Screen
      title={t.tasks.title}
      subtitle={t.tasks.subtitle}
      refreshing={loading}
      onRefresh={refresh}
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {message ? <Success>{message}</Success> : null}
      {!loading && tasks.length === 0 && !error ? (
        <Empty icon="checkmark-done-outline" text={t.tasks.empty} />
      ) : null}
      {tasks.map((task) => (
        <TaskCard
          key={task.id}
          task={task}
          busy={busyId === task.id}
          onClaim={() => void claim(task)}
          onComplete={() => {
            setNote("");
            setCompleting(task);
          }}
        />
      ))}
      {tasks.length < total ? (
        <Button title={t.tasks.more} variant="secondary" onPress={more} disabled={loading} />
      ) : null}

      <Modal
        visible={completing !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setCompleting(null)}
      >
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{t.tasks.completeTitle}</Text>
            <Text style={styles.muted}>{completing?.title}</Text>
            <Field
              label={t.tasks.note}
              value={note}
              onChangeText={setNote}
              multiline
              testID="complete-note"
            />
            <Button
              title={t.tasks.complete}
              icon="checkmark"
              onPress={() => void complete()}
              loading={busyId !== null}
              testID="complete-confirm"
            />
            <Button
              title={t.tasks.cancel}
              variant="secondary"
              onPress={() => setCompleting(null)}
            />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function TaskCard({
  task,
  busy,
  onClaim,
  onComplete,
}: {
  task: Task;
  busy: boolean;
  onClaim: () => void;
  onComplete: () => void;
}) {
  const urgent = task.priority >= 3;
  return (
    <Card>
      <View style={styles.top} testID={`task-${task.id}`}>
        <View style={[styles.chip, urgent && styles.chipUrgent]}>
          <Text style={[styles.chipText, urgent && styles.chipUrgentText]}>
            {task.priority_label}
          </Text>
        </View>
        <Text style={styles.muted}>{task.status_label}</Text>
      </View>
      <Text style={styles.title}>{task.title}</Text>
      {task.description ? (
        <Text style={styles.body} numberOfLines={4}>
          {task.description}
        </Text>
      ) : null}
      {task.related ? <Meta icon="document-text-outline" text={task.related.repr} /> : null}
      {task.due_at ? (
        <Meta icon="time-outline" text={t.tasks.due(formatDateTime(task.due_at))} />
      ) : null}
      {task.claimed_by ? (
        <Meta
          icon="person-outline"
          text={t.tasks.claimedBy(task.claimed_by.full_name || task.claimed_by.username)}
        />
      ) : null}
      {task.can_act ? (
        <View style={styles.actions}>
          {task.status === "OPEN" ? (
            <View style={styles.flex}>
              <Button
                title={t.tasks.claim}
                variant="secondary"
                onPress={onClaim}
                loading={busy}
                testID={`claim-${task.id}`}
              />
            </View>
          ) : null}
          <View style={styles.flex}>
            <Button
              title={t.tasks.complete}
              onPress={onComplete}
              disabled={busy}
              testID={`complete-${task.id}`}
            />
          </View>
        </View>
      ) : null}
    </Card>
  );
}

function Meta({
  icon,
  text,
}: {
  icon: "time-outline" | "person-outline" | "document-text-outline";
  text: string;
}) {
  return (
    <View style={styles.meta}>
      <Ionicons name={icon} size={16} color={colors.muted} />
      <Text style={styles.muted}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
  },
  chipText: { fontSize: 12, fontWeight: "600", color: colors.accent },
  chipUrgent: { backgroundColor: colors.dangerBg },
  chipUrgentText: { color: colors.danger },
  title: { fontSize: 18, fontWeight: "600", color: colors.text },
  body: { fontSize: 15, color: "rgba(255,255,255,0.8)", lineHeight: 21 },
  meta: { flexDirection: "row", alignItems: "center", gap: 6 },
  muted: { fontSize: 14, color: colors.muted },
  actions: { flexDirection: "row", gap: 10, marginTop: 4 },
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.6)" },
  sheet: {
    gap: 14,
    padding: 24,
    paddingBottom: 32,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    backgroundColor: colors.surface,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  sheetTitle: { fontSize: 22, fontWeight: "600", color: colors.text },
});
