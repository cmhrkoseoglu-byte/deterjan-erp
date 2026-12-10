// Malzeme hazırlama: emrin ihtiyaçları; lot okutarak (ya da FEFO önerisinden seçerek) üretim yerine
// hazırlama, "Malzeme hazır". Serbest/SKT, iki kat sınırı ve kaynak lokasyon kuralı sunucuda.
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  getOrder,
  markReady,
  pickLot,
  pickSuggestions,
  type OrderDetail,
  type RequirementRow,
} from "../../api/production";
import { Screen } from "../../components/Screen";
import { Button, Card, Notice, Success } from "../../components/ui";
import { formatDate, formatQuantity } from "../../format";
import { t } from "../../strings";
import { colors, radius } from "../../theme";
import { ConfirmSheet } from "../warehouse/DocActions";
import { PickSheet } from "./PickSheet";

export function PrepOrderScreen({
  id,
  onBack,
  onSessionLost,
}: {
  id: number;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [picking, setPicking] = useState<RequirementRow | null>(null);
  const [confirmReady, setConfirmReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const loadSuggestions = useCallback(
    (requirement: number) => pickSuggestions(id, requirement),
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
    getOrder(id)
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
      const data = await markReady(id);
      setOrder(data);
      setMessage(t.pr.markedReady(data.number));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
      setConfirmReady(false);
    }
  }

  if (!order) {
    return (
      <Screen title={t.pr.prep} onBack={onBack}>
        {error ? (
          <Notice tone="error">{error}</Notice>
        ) : (
          <ActivityIndicator color={colors.accent} />
        )}
      </Screen>
    );
  }

  const canPick = order.status === "APPROVED" || order.status === "MATERIAL_PREP";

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
        <Text style={styles.title}>
          {order.product_code} · {order.product_name}
        </Text>
        <Text style={styles.muted}>
          {t.pr.orderLine(
            formatQuantity(order.planned_quantity),
            order.unit_code,
            formatDate(order.planned_date),
          )}
        </Text>
        {order.production_location_code ? (
          <Text style={styles.muted}>
            {t.pr.productionLocation(order.production_location_code)}
          </Text>
        ) : null}
      </Card>

      <Text style={styles.section}>{t.pr.requirements}</Text>
      {order.requirements.map((row) => {
        const pickable = canPick && !row.is_water && row.lot === null;
        return (
          <Pressable
            key={row.id}
            disabled={!pickable}
            accessibilityRole="button"
            onPress={() => setPicking(row)}
            testID={`req-${row.id}`}
          >
            <Card style={styles.req}>
              <View style={styles.reqTop}>
                <Text style={styles.reqTitle}>
                  {row.material_code} · {row.material_name}
                </Text>
                {!row.is_water && row.lot === null ? (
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
                ) : null}
              </View>
              {row.is_water ? (
                <Text style={styles.muted}>{t.pr.water}</Text>
              ) : row.lot_no ? (
                <Text style={styles.muted}>{t.pr.reworkLot(row.lot_no)}</Text>
              ) : (
                <>
                  <Text style={styles.body}>
                    {t.pr.required(formatQuantity(row.required_quantity), row.unit)}
                  </Text>
                  <Text style={styles.muted}>
                    {t.pr.picked(formatQuantity(row.picked_quantity), row.unit)} ·{" "}
                    {t.pr.toPick(formatQuantity(row.to_pick), row.unit)}
                  </Text>
                </>
              )}
            </Card>
          </Pressable>
        );
      })}

      {order.picks.length ? (
        <>
          <Text style={styles.section}>{t.pr.picks}</Text>
          {order.picks.map((pick) => (
            <Text key={pick.id} style={styles.muted}>
              {pick.material_code} · {pick.lot_no} · {formatQuantity(pick.quantity)} {pick.unit} ·{" "}
              {pick.from_location_code} → {pick.to_location_code}
            </Text>
          ))}
        </>
      ) : null}

      {order.allowed_transitions.includes("MATERIAL_READY") ? (
        <Button
          title={t.pr.markReady}
          icon="checkmark-done"
          onPress={() => setConfirmReady(true)}
          testID="mark-ready"
        />
      ) : null}

      <PickSheet
        key={picking?.id ?? "none"}
        requirement={picking}
        loadSuggestions={loadSuggestions}
        pick={(body) => pickLot(order.id, body)}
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
        title={t.pr.markReadyTitle}
        body={t.pr.markReadyBody}
        confirm={t.pr.markReady}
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
  label: { fontSize: 14, fontWeight: "500", color: colors.muted, marginLeft: 4 },
  section: { color: colors.text, fontSize: 18, fontWeight: "600", marginTop: 4 },
  req: { gap: 4 },
  reqTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  reqTitle: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "600" },
  chip: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill },
  chipText: { fontSize: 12, fontWeight: "700" },
  lot: { color: colors.accent, fontSize: 15, fontWeight: "600" },
});
