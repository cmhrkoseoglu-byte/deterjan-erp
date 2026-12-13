import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { errorMessage, isUnauthenticated } from "../api/client";
import type { CurrentUser, Task } from "../api/types";
import { fetchMyOpenTasks, fetchUnreadCount } from "../api/workflow";
import type { Tab } from "../components/BottomNav";
import { Screen } from "../components/Screen";
import { WarehouseTiles, type WarehousePage } from "../components/WarehouseTiles";
import { Card, Empty, IconButton, Notice, SectionHeader, type IconName } from "../components/ui";
import { UpdateBanner } from "../components/UpdateViews";
import { APP_VERSION } from "../config";
import { roleLabel, t } from "../strings";
import { colors, radius } from "../theme";

const HOME_TASKS = 5;

interface Summary {
  unread: number;
  tasks: Task[];
  total: number;
}

async function loadSummary(): Promise<{ summary: Summary } | { error: unknown }> {
  try {
    const [unread, page] = await Promise.all([fetchUnreadCount(), fetchMyOpenTasks(HOME_TASKS)]);
    return { summary: { unread, tasks: page.results, total: page.count } };
  } catch (error) {
    return { error };
  }
}

export function HomeScreen({
  user,
  onNavigate,
  onUnread,
  onSessionLost,
  onOpenWarehouse,
}: {
  user: CurrentUser;
  onNavigate: (tab: Tab) => void;
  /** Depo işlemi kutucuğu (mal kabul, transfer, sayım, lot sorgula). */
  onOpenWarehouse: (page: WarehousePage) => void;
  /** Okunmamış bildirim sayısı (alttaki menünün rozeti için). */
  onUnread: (count: number) => void;
  /** Sunucu oturumu kapattı (401): giriş ekranına dönülür. */
  onSessionLost: (error: unknown) => void;
}) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchSummary = useCallback(() => {
    void loadSummary().then((result) => {
      setLoading(false);
      if ("summary" in result) {
        setSummary(result.summary);
        setError("");
        onUnread(result.summary.unread);
      } else if (isUnauthenticated(result.error)) {
        onSessionLost(result.error);
      } else {
        setError(errorMessage(result.error));
      }
    });
  }, [onSessionLost, onUnread]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const load = useCallback(() => {
    setLoading(true);
    fetchSummary();
  }, [fetchSummary]);

  const name = user.full_name.trim() || user.username;
  const unread = summary?.unread ?? 0;

  return (
    <Screen refreshing={loading} onRefresh={load}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.nav.account}
          onPress={() => onNavigate("account")}
          style={styles.avatar}
        >
          <Text style={styles.avatarText}>{initials(name)}</Text>
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.welcome}>{t.home.welcome}</Text>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
        </View>
        <IconButton
          icon="notifications-outline"
          label={t.nav.notifications}
          badge={unread}
          onPress={() => onNavigate("notifications")}
        />
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => onNavigate("notifications")}
        style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
      >
        <View style={styles.pillIcon}>
          <Ionicons name="notifications" size={20} color={colors.accent} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.pillTitle}>{t.home.summaryTitle}</Text>
          <Text style={styles.pillText} testID="unread">
            {summary ? t.home.unread(summary.unread) : t.common.loading}
          </Text>
        </View>
        <View style={styles.pillAction}>
          <Text style={styles.pillActionText}>{t.home.open}</Text>
        </View>
      </Pressable>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <UpdateBanner />

      <WarehouseTiles user={user} onOpen={onOpenWarehouse} />

      <SectionHeader title={t.home.rolesTitle} />
      {user.roles.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.roles}>
            {user.roles.map((role) => (
              <View key={role} style={styles.role}>
                <View style={styles.roleCircle}>
                  <Ionicons name={roleIcon(role)} size={24} color={colors.text} />
                </View>
                <Text style={styles.roleLabel} numberOfLines={1}>
                  {roleLabel(role)}
                </Text>
              </View>
            ))}
          </View>
        </ScrollView>
      ) : (
        <Text style={styles.muted}>{t.home.noRole}</Text>
      )}

      {summary ? (
        <>
          <SectionHeader
            title={t.home.tasks}
            action={t.home.seeAll}
            onAction={() => onNavigate("tasks")}
          />
          {summary.tasks.length === 0 ? (
            <Empty icon="checkmark-done-outline" text={t.home.noTasks} />
          ) : (
            summary.tasks.map((task) => (
              <TaskCard key={task.id} task={task} onOpen={() => onNavigate("tasks")} />
            ))
          )}
          {summary.total > summary.tasks.length ? (
            <Text style={[styles.muted, styles.center]}>
              {t.home.moreTasks(summary.total - summary.tasks.length)}
            </Text>
          ) : null}
        </>
      ) : null}

      <Text style={[styles.muted, styles.center, styles.version]}>
        {t.home.version(APP_VERSION)}
      </Text>
    </Screen>
  );
}

function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts;
  return letters.map((p) => p.charAt(0).toLocaleUpperCase("tr")).join("") || "?";
}

const ROLE_ICONS: Record<string, IconName> = {
  admin: "settings-outline",
  yonetim: "briefcase-outline",
  planlama: "calendar-outline",
  depo: "cube-outline",
  uretim: "flask-outline",
  laboratuvar: "beaker-outline",
  dolum: "water-outline",
  sevkiyat: "car-outline",
  satin_alma: "cart-outline",
};

function roleIcon(role: string): IconName {
  return ROLE_ICONS[role] ?? "person-outline";
}

function TaskCard({ task, onOpen }: { task: Task; onOpen: () => void }) {
  const urgent = task.priority >= 3;
  return (
    <Card>
      <View style={styles.taskTop} testID={`task-${task.id}`}>
        <View style={[styles.chip, urgent && styles.chipUrgent]}>
          <Text style={[styles.chipText, urgent && styles.chipUrgentText]}>
            {task.priority_label}
          </Text>
        </View>
        <Text style={styles.muted}>{task.status_label}</Text>
      </View>
      <Text style={styles.taskTitle}>{task.title}</Text>
      {task.related ? (
        <View style={styles.meta}>
          <Ionicons name="document-text-outline" size={16} color={colors.muted} />
          <Text style={styles.muted}>{task.related.repr}</Text>
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={onOpen}
        style={({ pressed }) => [styles.details, pressed && styles.pressed]}
      >
        <Text style={styles.detailsText}>{t.home.details}</Text>
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8 },
  headerText: { flex: 1 },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 18, fontWeight: "700", color: colors.onLight },
  welcome: { fontSize: 14, color: "rgba(255,255,255,0.8)" },
  name: { fontSize: 22, fontWeight: "600", color: colors.text },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 8,
    borderRadius: radius.pill,
    backgroundColor: "rgba(0,0,0,0.35)",
    borderWidth: 1,
    borderColor: colors.border,
  },
  pillIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  pillTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  pillText: { fontSize: 13, color: colors.muted },
  pillAction: {
    paddingHorizontal: 18,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.glassStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  pillActionText: { fontSize: 14, fontWeight: "600", color: colors.text },
  pressed: { opacity: 0.75 },
  roles: { flexDirection: "row", gap: 14 },
  role: { alignItems: "center", gap: 6, width: 76 },
  roleCircle: {
    width: 60,
    height: 60,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHigh,
    borderWidth: 2,
    borderColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  roleLabel: { fontSize: 12, color: colors.text },
  muted: { fontSize: 14, color: colors.muted },
  center: { textAlign: "center" },
  version: { marginTop: 8 },
  taskTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
  },
  chipText: { fontSize: 12, fontWeight: "600", color: colors.accent },
  chipUrgent: { backgroundColor: colors.dangerBg },
  chipUrgentText: { color: colors.danger },
  taskTitle: { fontSize: 18, fontWeight: "600", color: colors.text },
  meta: { flexDirection: "row", alignItems: "center", gap: 6 },
  details: {
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  detailsText: { fontSize: 14, fontWeight: "500", color: colors.text },
});
