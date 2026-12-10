// Ambalaj hazırlama: emrin ambalaj satırları; lot okutarak ya da FEFO önerisinden seçerek dolum
// hattına hazırlama, "Ambalaj hazır". Lot ve miktar kuralları sunucuda.
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  getFillingOrder,
  markPackagingReady,
  packagingSuggestions,
  pickPackaging,
  type FillingOrderDetail,
  type FillingRequirement,
} from "../../api/filling";
import { Screen } from "../../components/Screen";
import { Button, Card, Notice, Success } from "../../components/ui";
import { formatDate, formatQuantity } from "../../format";
import { t } from "../../strings";
import { colors, radius } from "../../theme";
import { PickSheet } from "../production/PickSheet";
import { ConfirmSheet } from "../warehouse/DocActions";
import { fillingCard } from "./orders";

export function FillPrepOrderScreen({
  id,
  onBack,
  onSessionLost,
}: {
  id: number;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [order, setOrder] = useState<FillingOrderDetail | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [picking, setPicking] = useState<FillingRequirement | null>(null);
  const [confirmReady, setConfirmReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const loadSuggestions = useCallback(
    (requirement: number) => packagingSuggestions(id, requirement),
    [id],
  );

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

  async function ready() {
    setBusy(true);
    setError("");
    try {
      const data = await markPackagingReady(id);
      setOrder(data);
      setMessage(t.fl.markedReady(data.number));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
      setConfirmReady(false);
    }
  }

  if (!order) {
    return (
      <Screen title={t.fl.prep} onBack={onBack}>
        {error ? (
          <Notice tone="error">{error}</Notice>
        ) : (
          <ActivityIndicator color={colors.accent} />
        )}
      </Screen>
    );
  }

  const card = fillingCard(order);
  const canPick = ["APPROVED", "MATERIAL_PREP", "MATERIAL_READY"].includes(order.status);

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
        {order.line_location_code ? (
          <Text style={styles.muted}>{t.pr.productionLocation(order.line_location_code)}</Text>
        ) : null}
      </Card>

      <Text style={styles.section}>{t.fl.packagingTitle}</Text>
      {order.requirements.map((row) => (
        <Pressable
          key={row.id}
          disabled={!canPick}
          accessibilityRole="button"
          onPress={() => setPicking(row)}
          testID={`req-${row.id}`}
        >
          <Card style={styles.req}>
            <View style={styles.reqTop}>
              <Text style={styles.reqTitle}>
                {row.material_code} · {row.material_name}
              </Text>
              <View
                style={[
                  styles.chip,
                  { backgroundColor: row.is_ready ? colors.accentSoft : colors.warningBg },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: row.is_ready ? colors.accent : colors.warning },
                  ]}
                >
                  {row.is_ready ? t.pr.ready : t.pr.notReady}
                </Text>
              </View>
            </View>
            <Text style={styles.body}>
              {t.pr.required(formatQuantity(row.required_quantity), row.unit)}
            </Text>
            <Text style={styles.muted}>
              {t.pr.picked(formatQuantity(row.picked_quantity), row.unit)} ·{" "}
              {t.pr.toPick(formatQuantity(row.to_pick), row.unit)}
            </Text>
          </Card>
        </Pressable>
      ))}

      {order.picks.length ? (
        <>
          <Text style={styles.section}>{t.pr.picks}</Text>
          {order.picks.map((pick) => (
            <Text key={pick.id} style={styles.muted}>
              {pick.material_code} · {pick.lot_no} · {formatQuantity(pick.quantity)} {pick.unit} ·{" "}
              {pick.from_location_code} → {pick.to_location_code} · {formatDate(pick.picked_at)}
            </Text>
          ))}
        </>
      ) : null}

      {order.allowed_transitions.includes("MATERIAL_READY") ? (
        <Button
          title={t.fl.markReady}
          icon="checkmark-done"
          onPress={() => setConfirmReady(true)}
          testID="mark-ready"
        />
      ) : null}

      <PickSheet
        key={picking?.id ?? "none"}
        requirement={picking}
        loadSuggestions={loadSuggestions}
        pick={(body) => pickPackaging(order.id, body)}
        onClose={() => setPicking(null)}
        onPicked={(text) => {
          setPicking(null);
          setMessage(text);
          reload();
        }}
        onSessionLost={onSessionLost}
      />
      <ConfirmSheet
        visible={confirmReady}
        title={t.fl.markReadyTitle}
        body={t.fl.markReadyBody}
        confirm={t.fl.markReady}
        busy={busy}
        onConfirm={() => void ready()}
        onClose={() => setConfirmReady(false)}
        testID="mark-ready-confirm"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 4 },
  title: { color: colors.text, fontSize: 18, fontWeight: "600" },
  body: { color: colors.text, fontSize: 15 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  section: { color: colors.text, fontSize: 18, fontWeight: "600", marginTop: 4 },
  req: { gap: 4 },
  reqTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  reqTitle: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "600" },
  chip: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill },
  chipText: { fontSize: 12, fontWeight: "700" },
});
