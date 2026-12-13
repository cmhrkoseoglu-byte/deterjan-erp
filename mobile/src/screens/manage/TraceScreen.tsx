// İzlenebilirlik: geri ve ileri izleme, geri çağırma simülasyonu (web'deki /izlenebilirlik ile aynı
// uç noktalar ve metinler). Lot okutularak ya da lot no / malzeme yazılarak seçilir.
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { errorMessage, isUnauthenticated } from "../../api/client";
import { searchLots, type ScanLot } from "../../api/inventory";
import {
  getBackwardTrace,
  getForwardTrace,
  getRecall,
  type BackwardNode,
  type ForwardNode,
  type RecallResult,
} from "../../api/traceability";
import { ScanBox, SearchPicker } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Notice } from "../../components/ui";
import { formatDate, formatQuantity } from "../../format";
import { t } from "../../strings";
import { colors, radius } from "../../theme";
import { useLoad } from "../../useLoad";
import { ScanMismatch, scanLots } from "../warehouse/lookup";

const m = t.mg;

export type TraceMode = "backward" | "forward" | "recall";

/** Seçili lot: kimlik ve listede görünen ad. */
export interface TraceLot {
  id: number;
  label: string;
}

export function lotLabel(lot: Pick<ScanLot, "lot_no" | "material_code" | "material_name">) {
  return `${lot.lot_no} · ${lot.material_code} - ${lot.material_name}`;
}

const qty = (value: string | null, unit: string | null) =>
  `${formatQuantity(value)} ${unit ?? ""}`.trim();

export function TraceScreen({
  initialMode = "backward",
  initialLot,
  onBack,
  onSessionLost,
}: {
  initialMode?: TraceMode;
  initialLot?: TraceLot;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [mode, setMode] = useState<TraceMode>(initialMode);
  const [lots, setLots] = useState<TraceLot[]>(initialLot ? [initialLot] : []);
  /** Geri çağırmada "Simüle et"e basıldığı andaki lotlar. */
  const [run, setRun] = useState<number[] | null>(null);
  const [choices, setChoices] = useState<ScanLot[]>([]);
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const lot = lots[0] ?? null;
  const load = useMemo(() => {
    if (mode === "recall") return run?.length ? () => getRecall(run) : null;
    if (!lot) return null;
    const id = lot.id;
    return mode === "backward" ? () => getBackwardTrace(id) : () => getForwardTrace(id);
  }, [mode, lot, run]);
  const result = useLoad<BackwardNode | ForwardNode | RecallResult>(load, onSessionLost);

  const choose = useCallback(
    (picked: ScanLot) => {
      setChoices([]);
      setError("");
      const item = { id: picked.id, label: lotLabel(picked) };
      if (mode === "recall") {
        setLots((prev) => (prev.some((l) => l.id === item.id) ? prev : [...prev, item]));
      } else {
        setLots([item]);
      }
    },
    [mode],
  );

  const onCode = useCallback(
    async (code: string) => {
      setBusy(true);
      setError("");
      setChoices([]);
      try {
        const found = await scanLots(code);
        if (found.length === 1) choose(found[0]);
        else setChoices(found);
      } catch (err) {
        if (isUnauthenticated(err)) onSessionLost(err);
        else setError(err instanceof ScanMismatch ? err.message : errorMessage(err));
      } finally {
        setBusy(false);
      }
    },
    [choose, onSessionLost],
  );

  function switchMode(next: TraceMode) {
    setMode(next);
    setRun(null);
    setChoices([]);
    // Geri/ileri izleme tek lotla çalışır (web'de de sekme değişince ilk lot kalır).
    if (next !== "recall") setLots((prev) => prev.slice(0, 1));
  }

  const hint =
    mode === "backward" ? m.backwardHint : mode === "forward" ? m.forwardHint : m.recallHint;

  return (
    <Screen
      title={m.trace}
      subtitle={m.title}
      onBack={onBack}
      refreshing={result.loading}
      onRefresh={load ? result.reload : undefined}
    >
      <View style={styles.chips}>
        {(["backward", "forward", "recall"] as const).map((key) => (
          <Chip
            key={key}
            label={m.tabs[key]}
            selected={mode === key}
            onPress={() => switchMode(key)}
            testID={`trace-mode-${key}`}
          />
        ))}
      </View>
      <Text style={styles.muted}>{hint}</Text>

      <Card style={styles.gap}>
        <ScanBox
          label={m.lotField}
          onCode={(code) => void onCode(code)}
          busy={busy}
          testID="trace-lot"
        />
        <Button
          title={m.find}
          variant="secondary"
          icon="search"
          onPress={() => setPicker(true)}
          testID="trace-search"
        />
        {error ? <Notice tone="error">{error}</Notice> : null}
        {choices.length > 0 ? (
          <>
            <Text style={styles.muted}>{t.scan.manyLots(choices.length)}</Text>
            {choices.map((item) => (
              <Option
                key={item.id}
                title={lotLabel(item)}
                subtitle={item.status_display}
                onPress={() => choose(item)}
                testID={`trace-choice-${item.id}`}
              />
            ))}
          </>
        ) : null}
        {mode === "recall" ? (
          <>
            <Text style={styles.label}>{m.recallLots(lots.length)}</Text>
            {lots.map((item) => (
              <View key={item.id} style={styles.selected}>
                <Text style={[styles.body, styles.flex]}>{item.label}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={m.remove}
                  onPress={() => setLots((prev) => prev.filter((l) => l.id !== item.id))}
                  hitSlop={10}
                  testID={`trace-remove-${item.id}`}
                >
                  <Ionicons name="close-circle" size={22} color={colors.muted} />
                </Pressable>
              </View>
            ))}
            <Button
              title={m.run}
              icon="play"
              disabled={lots.length === 0}
              onPress={() => setRun(lots.map((l) => l.id))}
              testID="trace-run"
            />
          </>
        ) : lot ? (
          <View style={styles.selected} testID="trace-selected">
            <Ionicons name="pricetag-outline" size={18} color={colors.accent} />
            <Text style={[styles.body, styles.flex]}>{lot.label}</Text>
          </View>
        ) : null}
      </Card>

      {mode !== "recall" && !lot ? <Text style={styles.muted}>{m.pickLot}</Text> : null}
      {mode === "recall" && !run ? <Text style={styles.muted}>{m.pickLots}</Text> : null}
      {result.error ? <Notice tone="error">{result.error}</Notice> : null}
      {result.data && mode === "backward" && "supplier_lot_no" in result.data ? (
        <TreeCard root={result.data} render={(node) => <BackwardInfo node={node} />} />
      ) : null}
      {result.data && mode === "forward" && "on_hand" in result.data ? (
        <TreeCard root={result.data} render={(node) => <ForwardInfo node={node} />} />
      ) : null}
      {result.data && mode === "recall" && "summary" in result.data ? (
        <RecallView result={result.data} />
      ) : null}

      <SearchPicker<ScanLot>
        visible={picker}
        title={m.find}
        search={searchLots}
        toItem={(row) => ({ id: row.id, title: lotLabel(row), subtitle: row.status_display })}
        onPick={(row) => {
          setPicker(false);
          choose(row);
        }}
        onClose={() => setPicker(false)}
        testID="trace-picker"
      />
    </Screen>
  );
}

function Option({
  title,
  subtitle,
  onPress,
  testID,
}: {
  title: string;
  subtitle: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.option, pressed && styles.pressed]}
    >
      <Text style={styles.body}>{title}</Text>
      <Text style={styles.muted}>{subtitle}</Text>
    </Pressable>
  );
}

// --- ağaç -------------------------------------------------------------------------------------

type Node = BackwardNode | ForwardNode;

function TreeCard<N extends Node>({ root, render }: { root: N; render: (node: N) => ReactNode }) {
  return (
    <Card style={styles.gap} testID="trace-tree">
      <TreeRow node={root} depth={0} render={render} />
      {root.children.length === 0 ? <Text style={styles.muted}>{m.noChildren}</Text> : null}
    </Card>
  );
}

function TreeRow<N extends Node>({
  node,
  depth,
  render,
}: {
  node: N;
  depth: number;
  render: (node: N) => ReactNode;
}) {
  return (
    <>
      <View style={[styles.node, { marginLeft: Math.min(depth, 6) * 14 }]} testID="trace-row">
        <View style={styles.nodeHead}>
          {depth > 0 ? (
            <Ionicons name="return-down-forward" size={16} color={colors.muted} />
          ) : null}
          <Text style={styles.lotNo}>{node.lot_no}</Text>
          <View style={styles.status}>
            <Text style={styles.statusText}>{node.status_display}</Text>
          </View>
        </View>
        <Text style={styles.body}>{`${node.material_code} - ${node.material_name}`}</Text>
        {node.quantity !== null ? (
          <Text style={styles.muted}>
            {m.used(qty(node.quantity, node.quantity_unit ?? node.unit))}
          </Text>
        ) : null}
        {render(node)}
      </View>
      {(node.children as N[]).map((child) => (
        <TreeRow key={`${node.id}-${child.id}`} node={child} depth={depth + 1} render={render} />
      ))}
    </>
  );
}

function BackwardInfo({ node }: { node: BackwardNode }) {
  return (
    <>
      {node.supplier_name ? (
        <Text style={styles.muted}>{m.supplier(node.supplier_name)}</Text>
      ) : null}
      {node.supplier_lot_no ? (
        <Text style={styles.muted}>{m.supplierLot(node.supplier_lot_no)}</Text>
      ) : null}
      {node.receipt_number ? (
        <Text style={styles.muted}>
          {m.receipt(node.receipt_number, formatDate(node.receipt_date))}
        </Text>
      ) : null}
    </>
  );
}

function ForwardInfo({ node }: { node: ForwardNode }) {
  return (
    <>
      <Text style={styles.muted}>{m.onHand(qty(node.on_hand, node.unit))}</Text>
      {Number(node.shipped) > 0 ? (
        <Text style={styles.muted}>{m.shipped(qty(node.shipped, node.unit))}</Text>
      ) : null}
      {Number(node.returned) > 0 ? (
        <Text style={styles.muted}>{m.returned(qty(node.returned, node.unit))}</Text>
      ) : null}
      {node.shipments.map((s) => (
        <Text key={`${s.document_number}-${s.shipped_at}`} style={styles.muted}>
          {m.shipmentLine(
            s.document_number,
            s.customer_name ?? m.noCustomer,
            qty(s.quantity, node.unit),
          )}
        </Text>
      ))}
    </>
  );
}

// --- geri çağırma -----------------------------------------------------------------------------

function customerLabel(row: { customer_code: string | null; customer_name: string | null }) {
  return row.customer_name ? `${row.customer_code} - ${row.customer_name}` : m.noCustomer;
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <Card style={styles.gap}>
      <Text style={styles.sectionTitle}>{`${title} (${count})`}</Text>
      {count === 0 ? <Text style={styles.muted}>{m.empty}</Text> : children}
    </Card>
  );
}

function Line({ title, lines }: { title: string; lines: string[] }) {
  return (
    <View style={styles.line}>
      <Text style={styles.lotNo}>{title}</Text>
      {lines.filter(Boolean).map((line, i) => (
        <Text key={i} style={styles.muted}>
          {line}
        </Text>
      ))}
    </View>
  );
}

function RecallView({ result }: { result: RecallResult }) {
  const keys = Object.keys(m.summary) as (keyof RecallResult["summary"])[];
  return (
    <View style={styles.gap} testID="recall-result">
      <Card>
        <View style={styles.grid}>
          {keys.map((key) => (
            <View key={key} style={styles.stat}>
              <Text style={styles.label}>{m.summary[key]}</Text>
              <Text style={styles.statValue}>{result.summary[key]}</Text>
            </View>
          ))}
        </View>
      </Card>
      <Section title={m.customersTitle} count={result.customers.length}>
        {result.customers.map((c, i) => (
          <Line
            key={`${c.customer_id}-${c.material_id}-${i}`}
            title={customerLabel(c)}
            lines={[
              `${c.material_code} - ${c.material_name}`,
              qty(c.quantity, c.unit),
              c.lots.join(", "),
              c.documents.join(", "),
            ]}
          />
        ))}
      </Section>
      <Section title={m.stockTitle} count={result.stock.length}>
        {result.stock.map((s) => (
          <Line
            key={`${s.lot_id}-${s.location_id}`}
            title={s.lot_no}
            lines={[
              `${s.material_code} - ${s.material_name}`,
              `${s.warehouse_code} / ${s.location_code}`,
              qty(s.quantity, s.unit),
            ]}
          />
        ))}
      </Section>
      <Section title={m.shipmentsTitle} count={result.shipments.length}>
        {result.shipments.map((s, i) => (
          <Line
            key={`${s.document_number}-${s.lot_id}-${i}`}
            title={s.document_number}
            lines={[
              customerLabel(s),
              `${s.lot_no} · ${s.material_code}`,
              `${formatDate(s.shipped_at)} · ${qty(s.quantity, s.unit)}`,
            ]}
          />
        ))}
      </Section>
      <Section title={m.affectedLots} count={result.lots.length}>
        {result.lots.map((lot) => (
          <Line
            key={lot.id}
            title={lot.lot_no}
            lines={[
              `${lot.material_code} - ${lot.material_name}`,
              lot.status_display,
              [m.onHand(qty(lot.on_hand, lot.unit)), m.shipped(qty(lot.shipped, lot.unit))].join(
                " · ",
              ),
            ]}
          />
        ))}
      </Section>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  label: { color: colors.muted, fontSize: 12, fontWeight: "700", textTransform: "uppercase" },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: "700" },
  selected: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 18,
    backgroundColor: colors.glass,
  },
  option: { padding: 12, borderRadius: 18, backgroundColor: colors.glass, gap: 2 },
  pressed: { opacity: 0.75 },
  node: { gap: 2, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border },
  nodeHead: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  lotNo: { color: colors.text, fontSize: 15, fontWeight: "700" },
  status: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHigh,
  },
  statusText: { color: colors.text, fontSize: 11, fontWeight: "600" },
  line: { gap: 2, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  stat: { width: "47%", gap: 2 },
  statValue: { color: colors.text, fontSize: 20, fontWeight: "700" },
});
