// Şarj için emir: şarj listesi, kalan üretim ve "Şarjı başlat" (tank emrinki ya da seçilen,
// miktar önerilen). Ürün değişimi temizliği gerekiyorsa temizlik kaydı buradan girilir (A15).
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  getOrder,
  searchTanks,
  startBatch,
  tankCheck,
  type OrderDetail,
  type TankCheck,
  type TankOption,
} from "../../api/production";
import type { CurrentUser } from "../../api/types";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Empty, Field, Notice } from "../../components/ui";
import { editableQuantity, formatDate, formatQuantity, parseQuantity } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { CleaningSheet } from "../maintenance/shared";
import { orderStyles } from "./OrderList";

export function ProductionOrderScreen({
  id,
  user,
  onBack,
  onOpenBatch,
  onSessionLost,
}: {
  id: number;
  /** Temizlik kaydı düğmesi için (Bakım: Temizlik kaydı: Değiştirir). */
  user?: CurrentUser;
  onBack: () => void;
  onOpenBatch: (batchId: number) => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  const [quantity, setQuantity] = useState("");
  const [busy, setBusy] = useState(false);
  // Faz 4: ürün değişimi temizliği (Karar D-14) ve tank duruşu; sunucu da denetler.
  const [check, setCheck] = useState<TankCheck | null>(null);
  const [tank, setTank] = useState<{ id: number; code: string } | null>(null);
  const [pickingTank, setPickingTank] = useState(false);
  const [cleaning, setCleaning] = useState(false);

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

  async function start() {
    if (!order) return;
    const qty = parseQuantity(quantity);
    if (!qty || Number(qty) <= 0) return setError(t.common.invalidQuantity);
    setBusy(true);
    setError("");
    try {
      const changed = tank && tank.id !== order.equipment;
      const batch = await startBatch({
        order: order.id,
        ...(changed ? { equipment: tank.id } : {}),
        planned_quantity: qty,
      });
      setStarting(false);
      onOpenBatch(batch.id);
    } catch (err) {
      setStarting(false);
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  function checkTank(next: { id: number; code: string } | null) {
    setTank(next);
    setCheck(null);
    if (next && order?.product) {
      tankCheck(next.id, order.product)
        .then(setCheck)
        .catch(() => setCheck(null));
    }
  }

  if (!order) {
    return (
      <Screen title={t.pr.batches} onBack={onBack}>
        {error ? (
          <Notice tone="error">{error}</Notice>
        ) : (
          <ActivityIndicator color={colors.accent} />
        )}
      </Screen>
    );
  }

  const canStart = order.status === "MATERIAL_READY" || order.status === "IN_PRODUCTION";

  return (
    <Screen
      title={order.number}
      subtitle={order.status_display}
      onBack={onBack}
      refreshing={false}
      onRefresh={reload}
    >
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
        {order.equipment_code ? (
          <Text style={styles.muted}>{t.pr.tank(order.equipment_code)}</Text>
        ) : null}
        <Text style={styles.body}>
          {t.pr.remaining(formatQuantity(order.remaining_quantity), order.base_unit)}
        </Text>
      </Card>

      {canStart ? (
        <Button
          title={t.pr.startBatch}
          icon="play"
          onPress={() => {
            setQuantity(editableQuantity(order.suggested_batch_quantity));
            setStarting(true);
            checkTank(
              order.equipment ? { id: order.equipment, code: order.equipment_code ?? "" } : null,
            );
          }}
          testID="start-batch"
        />
      ) : null}

      <Text style={styles.section}>{t.pr.batchList}</Text>
      {order.batches.length === 0 ? <Empty icon="flask-outline" text={t.pr.noBatches} /> : null}
      {order.batches.map((batch) => (
        <Pressable
          key={batch.id}
          accessibilityRole="button"
          onPress={() => onOpenBatch(batch.id)}
          testID={`batch-${batch.id}`}
        >
          <Card style={styles.row}>
            <View style={styles.flex}>
              <View style={styles.top}>
                <Text style={styles.number}>{batch.batch_no}</Text>
                <View style={orderStyles.chip}>
                  <Text style={orderStyles.chipText}>{batch.status_display}</Text>
                </View>
              </View>
              <Text style={styles.muted}>
                {formatQuantity(batch.actual_output_quantity ?? batch.planned_quantity)}{" "}
                {batch.unit}
                {batch.equipment_code ? ` · ${batch.equipment_code}` : ""}
              </Text>
              {batch.output_lot_no ? (
                <Text style={styles.muted}>
                  {t.pr.outputLot(batch.output_lot_no, batch.output_lot_status_display ?? "")}
                </Text>
              ) : null}
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.muted} />
          </Card>
        </Pressable>
      ))}

      <Sheet
        visible={starting && !pickingTank && !cleaning}
        title={t.pr.startTitle}
        onClose={() => setStarting(false)}
      >
        <PickerField
          label={t.mt.tank}
          value={tank?.code ?? ""}
          onPress={() => setPickingTank(true)}
          testID="batch-tank"
        />
        <Field
          label={t.pr.plannedQty(order.base_unit)}
          value={quantity}
          onChangeText={setQuantity}
          keyboardType="decimal-pad"
          testID="batch-quantity"
        />
        {check?.is_down ? (
          <Notice tone="error">
            {t.po.tankDown(tank?.code ?? "", check.downtime_reason ?? "")}
          </Notice>
        ) : null}
        {check?.required ? (
          <Notice tone="warning">
            {t.po.cleaningRequired(tank?.code ?? "", check.previous_product_code ?? "")}
          </Notice>
        ) : null}
        {check?.required && tank && user && can(user, "maintenance.cleanings", "change") ? (
          <Button
            title={t.mt.cleaningRecord}
            variant="secondary"
            icon="water-outline"
            onPress={() => setCleaning(true)}
            testID="batch-cleaning"
          />
        ) : null}
        <Button
          title={t.pr.startBatch}
          icon="play"
          onPress={() => void start()}
          loading={busy}
          disabled={Boolean(check?.required || check?.is_down)}
          testID="start-batch-confirm"
        />
      </Sheet>
      <SearchPicker<TankOption>
        visible={pickingTank}
        title={t.mt.tank}
        search={searchTanks}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setPickingTank(false);
          checkTank({ id: row.id, code: row.code });
        }}
        onClose={() => setPickingTank(false)}
        testID="batch-tank-picker"
      />
      {cleaning && tank ? (
        <CleaningSheet
          equipmentId={tank.id}
          equipmentLabel={tank.code}
          onDone={() => {
            setCleaning(false);
            checkTank(tank);
          }}
          onClose={() => setCleaning(false)}
          onSessionLost={onSessionLost}
        />
      ) : null}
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
  body: { color: colors.text, fontSize: 15 },
  muted: { color: colors.muted, fontSize: 14 },
  section: { color: colors.text, fontSize: 18, fontWeight: "600", marginTop: 4 },
});
