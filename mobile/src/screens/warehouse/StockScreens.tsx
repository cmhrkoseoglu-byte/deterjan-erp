// Stok sorgu (lot / lokasyon bakiyeleri) ve lot listesi: web'deki Depo > Stok sorgu ve Lotlar
// sekmeleri. Satıra dokununca lot ayrıntısı açılır. Açılış stoku aktarımı (Excel) web'dedir.
import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import {
  listBalances,
  listLots,
  type LotRow,
  type LotStatus,
  type StockBalance,
} from "../../api/inventory";
import type { Paginated } from "../../api/types";
import { Screen } from "../../components/Screen";
import { Card, Chip, Empty, Notice } from "../../components/ui";
import { formatDate, formatQuantity } from "../../format";
import { t } from "../../strings";
import { colors, radius } from "../../theme";
import { useLoad } from "../../useLoad";
import { Badge } from "../quality/badges";
import { ChipRow } from "../quality/ChipRow";

const s = t.st;
const LOT_STATUSES: LotStatus[] = ["QUARANTINE", "RELEASED", "BLOCKED", "REJECTED"];

export function LotStatusBadge({ status, label }: { status: LotStatus; label?: string }) {
  const tone = status === "RELEASED" ? "accent" : status === "QUARANTINE" ? "warning" : "danger";
  return <Badge text={label ?? s.lotStatus[status] ?? status} tone={tone} />;
}

function useSearch(): [string, string, (text: string) => void] {
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  return [text, search, setText];
}

function SearchInput(props: {
  value: string;
  onChange: (text: string) => void;
  label: string;
  testID: string;
}) {
  return (
    <TextInput
      value={props.value}
      onChangeText={props.onChange}
      placeholder={props.label}
      placeholderTextColor={colors.muted}
      selectionColor={colors.accent}
      autoCorrect={false}
      style={styles.input}
      accessibilityLabel={props.label}
      testID={props.testID}
    />
  );
}

function ListBody<T extends { id: number }>({
  data,
  error,
  render,
}: {
  data: Paginated<T> | null;
  error: string;
  render: (row: T) => ReactNode;
}) {
  const rows = data?.results ?? [];
  return (
    <>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {data && rows.length === 0 ? <Empty icon="cube-outline" text={s.noRows} /> : null}
      {rows.map(render)}
      {data && data.count > rows.length ? (
        <Text style={styles.muted}>{s.more(data.count - rows.length)}</Text>
      ) : null}
    </>
  );
}

function RowCard({
  onPress,
  testID,
  children,
}: {
  onPress: () => void;
  testID: string;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      <Card style={styles.card}>
        <View style={styles.rowTop}>
          <View style={styles.flex}>{children}</View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </View>
      </Card>
    </Pressable>
  );
}

interface ListProps {
  onOpenLot: (id: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}

export function StockScreen({ onOpenLot, onBack, onSessionLost }: ListProps) {
  const [status, setStatus] = useState<LotStatus | null>(null);
  const [text, search, setText] = useSearch();
  const load = useMemo(() => () => listBalances({ search, status }), [search, status]);
  const balances = useLoad(load, onSessionLost);

  return (
    <Screen
      title={s.stock}
      subtitle={t.wh.title}
      onBack={onBack}
      refreshing={balances.loading}
      onRefresh={balances.reload}
    >
      <ChipRow
        all={s.allStatuses}
        values={LOT_STATUSES}
        labels={s.lotStatus}
        value={status}
        onChange={setStatus}
        testID="stock-status"
      />
      <SearchInput value={text} onChange={setText} label={s.searchStock} testID="stock-search" />
      <ListBody<StockBalance>
        data={balances.data}
        error={balances.error}
        render={(row) => (
          <RowCard key={row.id} onPress={() => onOpenLot(row.lot)} testID={`balance-${row.id}`}>
            <Text style={styles.title}>{`${row.material_code} - ${row.material_name}`}</Text>
            <Text style={styles.body}>{row.lot_no}</Text>
            <Text style={styles.muted}>
              {s.balanceLine(row.location_code, formatQuantity(row.quantity), row.unit)}
            </Text>
            {row.reserved_quantity && Number(row.reserved_quantity) > 0 ? (
              <Text style={styles.muted}>
                {s.reserved(
                  formatQuantity(row.reserved_quantity),
                  formatQuantity(row.available_quantity ?? "0"),
                )}
              </Text>
            ) : null}
            <View style={styles.badges}>
              <LotStatusBadge status={row.lot_status} label={row.lot_status_display} />
              {row.expiry_date ? (
                <Text style={styles.muted}>{s.expiry(formatDate(row.expiry_date))}</Text>
              ) : null}
            </View>
          </RowCard>
        )}
      />
    </Screen>
  );
}

export function LotsScreen({ onOpenLot, onBack, onSessionLost }: ListProps) {
  const [status, setStatus] = useState<LotStatus | null>(null);
  const [withStock, setWithStock] = useState(true);
  const [text, search, setText] = useSearch();
  const load = useMemo(
    () => () => listLots({ search, status, withStock }),
    [search, status, withStock],
  );
  const lots = useLoad(load, onSessionLost);

  return (
    <Screen
      title={s.lots}
      subtitle={t.wh.title}
      onBack={onBack}
      refreshing={lots.loading}
      onRefresh={lots.reload}
    >
      <ChipRow
        all={s.allStatuses}
        values={LOT_STATUSES}
        labels={s.lotStatus}
        value={status}
        onChange={setStatus}
        testID="lots-status"
      />
      <View style={styles.badges}>
        <Chip
          label={s.onlyWithStock}
          selected={withStock}
          onPress={() => setWithStock((v) => !v)}
          testID="lots-with-stock"
        />
      </View>
      <SearchInput value={text} onChange={setText} label={s.searchLots} testID="lots-search" />
      <ListBody<LotRow>
        data={lots.data}
        error={lots.error}
        render={(row) => (
          <RowCard key={row.id} onPress={() => onOpenLot(row.id)} testID={`lot-${row.id}`}>
            <Text style={styles.title}>{row.lot_no}</Text>
            <Text style={styles.body}>{`${row.material_code} - ${row.material_name}`}</Text>
            <Text style={styles.muted}>
              {s.lotTotal(
                row.source_display,
                row.total_quantity ? `${formatQuantity(row.total_quantity)} ${row.unit}` : "—",
              )}
            </Text>
            <View style={styles.badges}>
              <LotStatusBadge status={row.status} label={row.status_display} />
              {row.is_expired ? <Badge text={s.expired} tone="danger" /> : null}
              {row.expiry_date && !row.is_expired ? (
                <Text style={styles.muted}>{s.expiry(formatDate(row.expiry_date))}</Text>
              ) : null}
            </View>
          </RowCard>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  card: { gap: 4 },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  badges: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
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
