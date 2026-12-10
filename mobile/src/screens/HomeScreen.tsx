import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { errorMessage, isUnauthenticated } from "../api/client";
import type { CurrentUser, Task } from "../api/types";
import { fetchMyOpenTasks, fetchUnreadCount } from "../api/workflow";
import { Button, Notice } from "../components/ui";
import { APP_VERSION } from "../config";
import { roleLabel, t } from "../strings";
import { colors } from "../theme";

interface Summary {
  unread: number;
  tasks: Task[];
  total: number;
}

async function loadSummary(): Promise<{ summary: Summary } | { error: unknown }> {
  try {
    const [unread, page] = await Promise.all([fetchUnreadCount(), fetchMyOpenTasks()]);
    return { summary: { unread, tasks: page.results, total: page.count } };
  } catch (error) {
    return { error };
  }
}

export function HomeScreen({
  user,
  onOpenWeb,
  onLogout,
  onSessionLost,
}: {
  user: CurrentUser;
  /** Web ekranını uygulama içinde açar (yol, ör. "/bildirimler"). */
  onOpenWeb: (path: string) => void;
  onLogout: () => void;
  /** Sunucu oturumu kapattı (401): giriş ekranına dönülür. */
  onSessionLost: (error: unknown) => void;
}) {
  const blocked = user.password_change_required || user.otp_setup_required;
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(!blocked);
  const [error, setError] = useState("");

  const fetchSummary = useCallback(() => {
    void loadSummary().then((result) => {
      setLoading(false);
      if ("summary" in result) {
        setSummary(result.summary);
        setError("");
      } else if (isUnauthenticated(result.error)) {
        onSessionLost(result.error);
      } else {
        setError(errorMessage(result.error));
      }
    });
  }, [onSessionLost]);

  useEffect(() => {
    if (!blocked) fetchSummary();
  }, [blocked, fetchSummary]);

  const load = useCallback(() => {
    setLoading(true);
    fetchSummary();
  }, [fetchSummary]);

  const name = user.full_name.trim() || user.username;

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    >
      <View style={styles.header}>
        <Text style={styles.greeting}>{t.home.greeting(name)}</Text>
        <Text style={styles.muted}>
          {t.home.roles}: {user.roles.length ? user.roles.map(roleLabel).join(", ") : t.home.noRole}
        </Text>
      </View>

      {blocked ? (
        <>
          <Notice tone="warning">
            {user.password_change_required ? t.home.blockedPassword : t.home.blockedOtp}
          </Notice>
          <Button title={t.home.openSecurity} onPress={() => onOpenWeb("/guvenlik")} />
        </>
      ) : (
        <>
          {error ? <Notice tone="error">{error}</Notice> : null}
          {summary ? (
            <>
              <View style={styles.card}>
                <Text style={styles.cardTitle} testID="unread">
                  {t.home.unread(summary.unread)}
                </Text>
                <Button
                  title={t.home.notifications}
                  variant="secondary"
                  onPress={() => onOpenWeb("/bildirimler")}
                />
              </View>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{t.home.tasks}</Text>
                {summary.tasks.length === 0 ? (
                  <Text style={styles.muted}>{t.home.noTasks}</Text>
                ) : (
                  summary.tasks.map((task) => <TaskRow key={task.id} task={task} />)
                )}
                {summary.total > summary.tasks.length ? (
                  <Text style={styles.muted}>
                    {t.home.moreTasks(summary.total - summary.tasks.length)}
                  </Text>
                ) : null}
              </View>
            </>
          ) : null}
        </>
      )}

      <Button title={t.home.web} onPress={() => onOpenWeb("/")} testID="open-web" />
      {!blocked ? (
        <Button title={t.home.refresh} variant="secondary" onPress={load} disabled={loading} />
      ) : null}
      <Button title={t.home.logout} variant="secondary" onPress={onLogout} testID="logout" />
      <Text style={[styles.muted, styles.center]}>{t.home.version(APP_VERSION)}</Text>
    </ScrollView>
  );
}

function TaskRow({ task }: { task: Task }) {
  const urgent = task.priority >= 3;
  return (
    <View style={styles.task} testID={`task-${task.id}`}>
      <Text style={styles.taskTitle}>{task.title}</Text>
      <Text style={[styles.muted, urgent && styles.urgent]}>
        {task.status_label} · {task.priority_label}
        {task.related ? ` · ${task.related.repr}` : ""}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    gap: 16,
    backgroundColor: colors.background,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  header: { gap: 4 },
  greeting: { fontSize: 24, fontWeight: "700", color: colors.brand },
  muted: { fontSize: 15, color: colors.muted },
  center: { textAlign: "center" },
  card: {
    gap: 12,
    padding: 16,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTitle: { fontSize: 18, fontWeight: "600", color: colors.text },
  task: { gap: 2, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border },
  taskTitle: { fontSize: 16, color: colors.text },
  urgent: { color: colors.danger, fontWeight: "600" },
});
