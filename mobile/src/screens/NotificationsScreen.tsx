// Bildirimler: tümü / okunmamış; dokununca okundu sayılır.
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { errorMessage, isUnauthenticated } from "../api/client";
import type { AppNotification } from "../api/types";
import { fetchNotifications, markNotificationsRead } from "../api/workflow";
import { Screen } from "../components/Screen";
import { Button, Chip, Empty, Notice, type IconName } from "../components/ui";
import { formatDateTime } from "../format";
import { t } from "../strings";
import { colors, radius } from "../theme";

const PAGE_SIZE = 30;

type Loaded = { items: AppNotification[]; total: number; page: number } | { error: unknown };

async function loadPage(unreadOnly: boolean, page: number): Promise<Loaded> {
  try {
    const data = await fetchNotifications({
      unread: unreadOnly ? true : undefined,
      page,
      page_size: PAGE_SIZE,
    });
    return { items: data.results, total: data.count, page };
  } catch (error) {
    return { error };
  }
}

const LEVEL: Record<AppNotification["level"], { icon: IconName; color: string; bg: string }> = {
  INFO: { icon: "information-circle", color: colors.accent, bg: colors.accentSoft },
  WARNING: { icon: "warning", color: colors.warning, bg: colors.warningBg },
  CRITICAL: { icon: "alert-circle", color: colors.danger, bg: colors.dangerBg },
};

export function NotificationsScreen({
  onSessionLost,
  onUnreadChanged,
}: {
  onSessionLost: (error: unknown) => void;
  /** Okundu işaretlenince ana sayaç yenilenir. */
  onUnreadChanged: () => void;
}) {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fail = useCallback(
    (err: unknown) => {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    },
    [onSessionLost],
  );

  const fetchFirst = useCallback(
    (onlyUnread: boolean) => {
      void loadPage(onlyUnread, 1).then((result) => {
        setLoading(false);
        if ("error" in result) return fail(result.error);
        setItems(result.items);
        setTotal(result.total);
        setPage(1);
        setError("");
      });
    },
    [fail],
  );

  useEffect(() => {
    fetchFirst(unreadOnly);
  }, [fetchFirst, unreadOnly]);

  function select(onlyUnread: boolean) {
    if (onlyUnread === unreadOnly) return;
    setLoading(true);
    setItems([]);
    setUnreadOnly(onlyUnread);
  }

  function refresh() {
    setLoading(true);
    fetchFirst(unreadOnly);
    onUnreadChanged();
  }

  function more() {
    setLoading(true);
    void loadPage(unreadOnly, page + 1).then((result) => {
      setLoading(false);
      if ("error" in result) return fail(result.error);
      setItems((prev) => [
        ...prev,
        ...result.items.filter((n) => !prev.some((p) => p.id === n.id)),
      ]);
      setTotal(result.total);
      setPage(result.page);
    });
  }

  async function markRead(ids?: number[]) {
    setError("");
    try {
      await markNotificationsRead(ids);
      setItems((prev) =>
        unreadOnly
          ? prev.filter((n) => ids && !ids.includes(n.id))
          : prev.map((n) => (!ids || ids.includes(n.id) ? { ...n, is_read: true } : n)),
      );
      if (unreadOnly) setTotal((n) => (ids ? Math.max(0, n - ids.length) : 0));
      onUnreadChanged();
    } catch (err) {
      fail(err);
    }
  }

  const anyUnread = items.some((n) => !n.is_read);

  return (
    <Screen title={t.notifications.title} refreshing={loading} onRefresh={refresh}>
      <View style={styles.filters}>
        <Chip
          label={t.notifications.all}
          selected={!unreadOnly}
          onPress={() => select(false)}
          testID="filter-all"
        />
        <Chip
          label={t.notifications.unread}
          selected={unreadOnly}
          onPress={() => select(true)}
          testID="filter-unread"
        />
      </View>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {anyUnread ? (
        <Button
          title={t.notifications.markAll}
          icon="checkmark-done"
          variant="secondary"
          onPress={() => void markRead()}
          testID="mark-all"
        />
      ) : null}
      {!loading && items.length === 0 && !error ? (
        <Empty
          icon="notifications-off-outline"
          text={unreadOnly ? t.notifications.emptyUnread : t.notifications.empty}
        />
      ) : null}
      {items.map((n) => {
        const level = LEVEL[n.level] ?? LEVEL.INFO;
        return (
          <Pressable
            key={n.id}
            testID={`notification-${n.id}`}
            accessibilityRole="button"
            onPress={() => (n.is_read ? undefined : void markRead([n.id]))}
            style={({ pressed }) => [
              styles.card,
              !n.is_read && styles.unread,
              pressed && styles.pressed,
            ]}
          >
            <View style={[styles.icon, { backgroundColor: level.bg }]}>
              <Ionicons name={level.icon} size={22} color={level.color} />
            </View>
            <View style={styles.flex}>
              <View style={styles.row}>
                <Text style={[styles.title, n.is_read && styles.read]} numberOfLines={2}>
                  {n.title}
                </Text>
                {!n.is_read ? <View style={styles.dot} /> : null}
              </View>
              {n.body ? (
                <Text style={styles.body} numberOfLines={4}>
                  {n.body}
                </Text>
              ) : null}
              <Text style={styles.muted}>
                {formatDateTime(n.created_at)}
                {n.related ? ` · ${n.related.repr}` : ""}
              </Text>
            </View>
          </Pressable>
        );
      })}
      {items.length < total ? (
        <Button
          title={t.notifications.more}
          variant="secondary"
          onPress={more}
          disabled={loading}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  filters: { flexDirection: "row", gap: 10 },
  card: {
    flexDirection: "row",
    gap: 12,
    padding: 16,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  unread: { borderColor: "rgba(61,190,41,0.45)" },
  pressed: { opacity: 0.75 },
  icon: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  title: { flex: 1, fontSize: 16, fontWeight: "600", color: colors.text },
  read: { fontWeight: "400", color: "rgba(255,255,255,0.75)" },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent, marginTop: 6 },
  body: { fontSize: 14, color: "rgba(255,255,255,0.75)", lineHeight: 20 },
  muted: { fontSize: 13, color: colors.muted },
});
