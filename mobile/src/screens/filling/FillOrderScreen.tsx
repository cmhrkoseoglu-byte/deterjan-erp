// Dolum hattı: emrin partileri, "Partiyi başlat" ve "Dolumu bitir".
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  finishFilling,
  getFillingOrder,
  startRun,
  type FillingOrderDetail,
} from "../../api/filling";
import { Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Empty, Field, Notice, Success } from "../../components/ui";
import { t } from "../../strings";
import { colors } from "../../theme";
import { orderStyles } from "../production/OrderList";
import { ConfirmSheet } from "../warehouse/DocActions";
import { fillingCard } from "./orders";

export function FillOrderScreen({
  id,
  onBack,
  onOpenRun,
  onSessionLost,
}: {
  id: number;
  onBack: () => void;
  onOpenRun: (runId: number) => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [order, setOrder] = useState<FillingOrderDetail | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [starting, setStarting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const fail = useCallback(
    (err: unknown) => {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    },
    [onSessionLost],
  );

  const reload = useCallback(() => {
    getFillingOrder(id)
      .then((data) => {
        setOrder(data);
        setError("");
      })
      .catch(fail);
  }, [id, fail]);

  useEffect(() => {
    reload();
  }, [reload]);

  async function start() {
    setBusy(true);
    setError("");
    try {
      const run = await startRun(id);
      setStarting(false);
      onOpenRun(run.id);
    } catch (err) {
      setStarting(false);
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    setBusy(true);
    setError("");
    try {
      const data = await finishFilling(id, note.trim());
      setOrder(data);
      setMessage(t.fl.fillingFinished(data.number));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
      setFinishing(false);
    }
  }

  if (!order) {
    return (
      <Screen title={t.fl.runs} onBack={onBack}>
        {error ? (
          <Notice tone="error">{error}</Notice>
        ) : (
          <ActivityIndicator color={colors.accent} />
        )}
      </Screen>
    );
  }

  const card = fillingCard(order);
  const open = order.runs.some((run) => run.status === "IN_PROGRESS");
  const runnable = order.status === "MATERIAL_READY" || order.status === "IN_PROGRESS";
  const canFinish =
    order.allowed_transitions.includes("QC_PENDING") &&
    !open &&
    order.runs.some((run) => run.status === "COMPLETED");

  return (
    <Screen
      title={order.number}
      subtitle={order.status_display}
      onBack={onBack}
      refreshing={false}
      onRefresh={reload}
    >
      {message ? <Success>{message}</Success> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Card style={styles.head}>
        <Text style={styles.title}>{card.title}</Text>
        {card.lines.map((line) => (
          <Text key={line} style={styles.muted}>
            {line}
          </Text>
        ))}
      </Card>

      {runnable && !open ? (
        <Button
          title={t.fl.startRun}
          icon="play"
          onPress={() => setStarting(true)}
          testID="start-run"
        />
      ) : null}

      <Text style={styles.section}>{t.fl.runList}</Text>
      {order.runs.length === 0 ? <Empty icon="water-outline" text={t.fl.noRuns} /> : null}
      {order.runs.map((run) => (
        <Pressable
          key={run.id}
          accessibilityRole="button"
          onPress={() => onOpenRun(run.id)}
          testID={`run-${run.id}`}
        >
          <Card style={styles.row}>
            <View style={styles.flex}>
              <View style={styles.top}>
                <Text style={styles.number}>{t.fl.runTitle(run.sequence)}</Text>
                <View style={orderStyles.chip}>
                  <Text style={orderStyles.chipText}>{run.status_display}</Text>
                </View>
              </View>
              {run.output_lot_no ? (
                <Text style={styles.muted}>
                  {t.fl.outputLot(run.output_lot_no, run.output_lot_status_display ?? "")}
                </Text>
              ) : null}
              {run.good_units !== null ? (
                <Text style={styles.muted}>{t.fl.goodUnits(run.good_units)}</Text>
              ) : null}
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.muted} />
          </Card>
        </Pressable>
      ))}

      {canFinish ? (
        <Button
          title={t.fl.finishFilling}
          variant="secondary"
          icon="flag"
          onPress={() => setFinishing(true)}
          testID="finish-filling"
        />
      ) : null}

      <ConfirmSheet
        visible={starting}
        title={t.fl.startTitle}
        body={t.fl.startBody}
        confirm={t.fl.startRun}
        busy={busy}
        onConfirm={() => void start()}
        onClose={() => setStarting(false)}
        testID="start-run-confirm"
      />
      <Sheet
        visible={finishing}
        title={t.fl.finishFillingTitle}
        onClose={() => setFinishing(false)}
      >
        <Text style={styles.muted}>{t.fl.finishFillingBody}</Text>
        <Field label={t.wh.note} value={note} onChangeText={setNote} testID="finish-filling-note" />
        <Button
          title={t.fl.finishFilling}
          icon="flag"
          onPress={() => void finish()}
          loading={busy}
          testID="finish-filling-confirm"
        />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 4 },
  flex: { flex: 1, gap: 4 },
  row: { flexDirection: "row", alignItems: "center" },
  top: { flexDirection: "row", alignItems: "center", gap: 8 },
  number: { color: colors.accent, fontSize: 15, fontWeight: "700" },
  title: { color: colors.text, fontSize: 18, fontWeight: "600" },
  muted: { color: colors.muted, fontSize: 14 },
  section: { color: colors.text, fontSize: 18, fontWeight: "600", marginTop: 4 },
});
