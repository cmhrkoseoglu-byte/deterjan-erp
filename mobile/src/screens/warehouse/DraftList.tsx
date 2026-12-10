// Açık taslak listesi (mal kabul ve sayım için ortak): yenileme, yeni belge, belgeyi açma.
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { errorMessage, isUnauthenticated } from "../../api/client";
import type { Paginated } from "../../api/types";
import { Screen } from "../../components/Screen";
import { Button, Card, Empty, Notice, SectionHeader } from "../../components/ui";
import { formatDate } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";

export interface DraftRow {
  id: number;
  number: string;
  title: string;
  date: string;
  lineCount: number | null | undefined;
}

export function DraftList<T>({
  title,
  subtitle,
  newLabel,
  load,
  toRow,
  onOpen,
  onBack,
  onSessionLost,
  canCreate,
  testID,
}: {
  title: string;
  subtitle: string;
  newLabel: string;
  load: () => Promise<Paginated<T>>;
  toRow: (doc: T) => DraftRow;
  onOpen: (id: number | null) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
  canCreate: boolean;
  testID: string;
}) {
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchRows = useCallback(() => {
    load()
      .then((data) => {
        setRows(data.results.map(toRow));
        setError("");
      })
      .catch((err: unknown) => {
        if (isUnauthenticated(err)) onSessionLost(err);
        else setError(errorMessage(err));
      })
      .finally(() => setLoading(false));
  }, [load, toRow, onSessionLost]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  function refresh() {
    setLoading(true);
    fetchRows();
  }

  return (
    <Screen
      title={title}
      subtitle={subtitle}
      onBack={onBack}
      refreshing={loading}
      onRefresh={refresh}
    >
      {canCreate ? (
        <Button title={newLabel} icon="add" onPress={() => onOpen(null)} testID={`${testID}-new`} />
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <SectionHeader title={t.wh.drafts} />
      {!loading && rows.length === 0 && !error ? (
        <Empty icon="document-text-outline" text={t.wh.noDrafts} />
      ) : null}
      {rows.map((row) => (
        <Pressable
          key={row.id}
          accessibilityRole="button"
          onPress={() => onOpen(row.id)}
          testID={`${testID}-${row.id}`}
        >
          <Card style={styles.row}>
            <View style={styles.flex}>
              <Text style={styles.number}>{row.number}</Text>
              {row.title ? <Text style={styles.title}>{row.title}</Text> : null}
              <Text style={styles.muted}>
                {formatDate(row.date)}
                {row.lineCount != null ? ` · ${t.wh.lines(row.lineCount)}` : ""}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.muted} />
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  row: { flexDirection: "row", alignItems: "center" },
  number: { color: colors.accent, fontSize: 14, fontWeight: "700" },
  title: { color: colors.text, fontSize: 17, fontWeight: "600" },
  muted: { color: colors.muted, fontSize: 14 },
});
