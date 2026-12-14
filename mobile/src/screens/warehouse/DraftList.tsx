// Açık taslak listesi (mal kabul ve sayım için ortak): yenileme, yeni belge, belgeyi açma.
// "Tüm belgeler" kaydedilen ve iptal belgeleri de aramayla listeler (web'deki liste sekmesi).
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { errorMessage, isUnauthenticated } from "../../api/client";
import type { Paginated } from "../../api/types";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Empty, Notice, SectionHeader } from "../../components/ui";
import { formatDate } from "../../format";
import { t } from "../../strings";
import { colors, radius } from "../../theme";

export interface DraftRow {
  id: number;
  number: string;
  title: string;
  date: string;
  lineCount: number | null | undefined;
  /** Belge durumu (tüm belgelerde gösterilir). */
  status?: string;
}

export function DraftList<T>({
  title,
  subtitle,
  newLabel,
  load,
  loadAll,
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
  /** Tüm belgeler (aramalı); verilmezse yalnız taslaklar. */
  loadAll?: (search: string) => Promise<Paginated<T>>;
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
  const [all, setAll] = useState(false);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  // Art arda değişen süzgeçte yalnız son isteğin yanıtı yazılır.
  const seq = useRef(0);

  const fetchRows = useCallback(() => {
    const mine = ++seq.current;
    (all && loadAll ? loadAll(search) : load())
      .then((data) => {
        if (seq.current !== mine) return;
        setRows(data.results.map(toRow));
        setError("");
      })
      .catch((err: unknown) => {
        if (seq.current !== mine) return;
        if (isUnauthenticated(err)) onSessionLost(err);
        else setError(errorMessage(err));
      })
      .finally(() => {
        if (seq.current === mine) setLoading(false);
      });
  }, [all, search, load, loadAll, toRow, onSessionLost]);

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
      {loadAll ? (
        <View style={styles.chips}>
          <Chip
            label={t.st.draftsOnly}
            selected={!all}
            onPress={() => setAll(false)}
            testID={`${testID}-drafts`}
          />
          <Chip
            label={t.st.allDocs}
            selected={all}
            onPress={() => setAll(true)}
            testID={`${testID}-all`}
          />
        </View>
      ) : null}
      {all ? (
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={t.st.searchDocs}
          placeholderTextColor={colors.muted}
          selectionColor={colors.accent}
          autoCorrect={false}
          style={styles.input}
          accessibilityLabel={t.st.searchDocs}
          testID={`${testID}-search`}
        />
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <SectionHeader title={all ? t.st.allDocs : t.wh.drafts} />
      {!loading && rows.length === 0 && !error ? (
        <Empty icon="document-text-outline" text={all ? t.st.noRows : t.wh.noDrafts} />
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
                {all && row.status ? ` · ${row.status}` : ""}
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
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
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
});
