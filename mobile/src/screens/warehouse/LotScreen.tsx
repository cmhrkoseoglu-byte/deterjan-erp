// Lot ayrıntısı (web'deki lot sayfası): durum, bilgiler, lokasyon bakiyeleri, kalite bölümü,
// etiket, izleme, transfer, elle serbest bırakma / bloke ve hareketler (gerekçeli ters kayıt).
// Lot maliyeti, palet ve ekler web'dedir (A17 / dolum).
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  blockLot,
  fetchLot,
  listLotMovements,
  releaseLot,
  reverseMovement,
  type LotDetail,
  type StockMovement,
} from "../../api/inventory";
import type { CurrentUser } from "../../api/types";
import { searchLocations, type LocationOption } from "../../api/warehouse";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
import { PrintAction } from "../../components/PrintAction";
import { Screen } from "../../components/Screen";
import { Button, Card, Field, Notice, Success } from "../../components/ui";
import { formatDate, formatDateTime, formatQuantity } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { lotLabel, type TraceLot, type TraceMode } from "../manage/TraceScreen";
import { Badge } from "../quality/badges";
import { LotQuality, showLotQuality } from "../quality/LotQuality";
import { LotStatusBadge } from "./StockScreens";

const s = t.st;
const TARGET_TYPES: LocationOption["location_type"][] = [
  "STORAGE",
  "PRODUCTION",
  "SHIPPING",
  "TANK",
];

type Decision = "release" | "block";

export function LotScreen({
  id,
  user,
  onTrace,
  onTransfer,
  onOpenSample,
  onRework,
  onBack,
  onSessionLost,
}: {
  id: number;
  user: CurrentUser;
  onTrace: (mode: TraceMode, lot: TraceLot) => void;
  onTransfer: (lotId: number) => void;
  onOpenSample: (id: number) => void;
  /** Bloke bulk lot için yeniden işleme emri formu. */
  onRework: (lotId: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const loadLot = useCallback(() => fetchLot(id), [id]);
  const loadMoves = useCallback(() => listLotMovements(id), [id]);
  const lot = useLoad(loadLot, onSessionLost);
  const moves = useLoad(loadMoves, onSessionLost);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [reversing, setReversing] = useState<StockMovement | null>(null);
  const [done, setDone] = useState("");

  const doc = lot.data;
  const allowed = new Set(doc?.allowed_transitions ?? []);
  const canMove = can(user, "inventory.stock", "change");
  const reload = () => {
    lot.reload();
    moves.reload();
  };

  return (
    <Screen
      title={doc ? s.lotTitle(doc.lot_no) : s.lots}
      subtitle={t.wh.title}
      onBack={onBack}
      refreshing={lot.loading || moves.loading}
      onRefresh={() => {
        setDone("");
        reload();
      }}
    >
      {lot.error ? <Notice tone="error">{lot.error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {doc ? (
        <>
          <Card style={styles.card} testID="lot-header">
            <View style={styles.badges}>
              <LotStatusBadge status={doc.status} label={doc.status_display} />
              {doc.is_expired ? <Badge text={s.expired} tone="danger" /> : null}
              {doc.is_hazardous ? <Badge text={t.scan.hazardous} tone="warning" /> : null}
            </View>
            <Text style={styles.title}>{`${doc.material_code} - ${doc.material_name}`}</Text>
            <Text style={styles.muted}>
              {s.lotTotal(
                doc.source_display,
                doc.total_quantity ? `${formatQuantity(doc.total_quantity)} ${doc.unit}` : "—",
              )}
            </Text>
            {doc.receipt ? (
              <Text style={styles.muted}>{s.receiptLine(doc.receipt.number)}</Text>
            ) : null}
            <Text style={styles.muted}>
              {doc.expiry_date ? s.expiry(formatDate(doc.expiry_date)) : t.scan.noExpiry}
            </Text>
            {doc.manufactured_at ? (
              <Text style={styles.muted}>{s.manufactured(formatDate(doc.manufactured_at))}</Text>
            ) : null}
            {doc.supplier_name || doc.supplier_lot_no ? (
              <Text style={styles.muted}>
                {t.scan.supplier(
                  [doc.supplier_name, doc.supplier_lot_no].filter(Boolean).join(" · "),
                )}
              </Text>
            ) : null}
            {doc.released_by_name ? (
              <Text style={styles.muted}>
                {s.releasedBy(doc.released_by_name, formatDateTime(doc.released_at))}
              </Text>
            ) : null}
            {doc.status_note ? (
              <Text style={styles.muted}>{s.statusNote(doc.status_note)}</Text>
            ) : null}
            <Text style={styles.section}>{t.scan.balances}</Text>
            {doc.balances.length === 0 ? (
              <Text style={styles.muted}>{t.scan.noBalance}</Text>
            ) : (
              doc.balances.map((row) => (
                <View key={row.location} style={styles.balance}>
                  <View style={styles.flex}>
                    <Text style={styles.body}>{row.location_code}</Text>
                    <Text style={styles.muted}>{row.location_name}</Text>
                  </View>
                  <Text
                    style={styles.quantity}
                  >{`${formatQuantity(row.quantity)} ${doc.unit}`}</Text>
                </View>
              ))
            )}
          </Card>

          {can(user, "inventory.manual_release", "approve") && allowed.has("RELEASED") ? (
            <Button
              title={s.manualRelease}
              variant="secondary"
              icon="checkmark-circle-outline"
              onPress={() => setDecision("release")}
              testID="lot-release"
            />
          ) : null}
          {can(user, "inventory.lot_block", "approve") && allowed.has("BLOCKED") ? (
            <Button
              title={s.block}
              variant="secondary"
              icon="lock-closed-outline"
              onPress={() => setDecision("block")}
              testID="lot-block"
            />
          ) : null}
          {can(user, "production.orders", "change") &&
          doc.status === "BLOCKED" &&
          doc.material_type === "BULK" ? (
            <Button
              title={t.po.reworkOrder}
              variant="secondary"
              icon="refresh"
              onPress={() => onRework(doc.id)}
              testID="lot-rework"
            />
          ) : null}
          {canMove && doc.balances.length > 0 ? (
            <Button
              title={s.transfer}
              variant="secondary"
              icon="swap-horizontal"
              onPress={() => onTransfer(doc.id)}
              testID="lot-transfer"
            />
          ) : null}
          {can(user, "traceability.trace") ? (
            <View style={styles.row}>
              {(["backward", "forward"] as const).map((mode) => (
                <View key={mode} style={styles.flex}>
                  <Button
                    title={mode === "backward" ? t.mg.traceBack : t.mg.traceForward}
                    variant="secondary"
                    onPress={() => onTrace(mode, { id: doc.id, label: lotLabel(doc) })}
                    testID={`lot-trace-${mode}`}
                  />
                </View>
              ))}
            </View>
          ) : null}
          <PrintAction
            title={t.print.lotLabel}
            label={{ path: `/inventory/lots/${doc.id}/label/` }}
            onSessionLost={onSessionLost}
            testID="lot-print"
          />
          {showLotQuality(user) ? (
            <LotQuality
              lot={doc}
              user={user}
              onOpenSample={onOpenSample}
              onSessionLost={onSessionLost}
            />
          ) : null}

          <Text style={styles.heading}>{s.movements}</Text>
          {moves.error ? <Notice tone="error">{moves.error}</Notice> : null}
          {moves.data && moves.data.results.length === 0 ? (
            <Text style={styles.muted}>{s.noMovements}</Text>
          ) : null}
          {moves.data?.results.map((row) => {
            const negative = Number(row.quantity) < 0;
            return (
              <Card key={row.id} style={styles.card} testID={`move-${row.id}`}>
                <View style={styles.balance}>
                  <View style={styles.flex}>
                    <Text style={styles.body}>{row.movement_type_display}</Text>
                    <Text style={styles.muted}>{formatDateTime(row.created_at)}</Text>
                  </View>
                  <Text
                    style={[styles.quantity, { color: negative ? colors.danger : colors.accent }]}
                  >
                    {`${negative ? "" : "+"}${formatQuantity(row.quantity)} ${row.unit}`}
                  </Text>
                </View>
                <Text style={styles.muted}>
                  {s.movementLine(
                    row.location_code,
                    row.document_number,
                    row.created_by_name ?? "",
                  )}
                </Text>
                {row.note ? <Text style={styles.muted}>{row.note}</Text> : null}
                {row.is_reversed ? <Badge text={s.reversedBadge} /> : null}
                {canMove && !row.is_reversed && row.movement_type !== "REVERSAL" ? (
                  <Button
                    title={s.reverse}
                    variant="secondary"
                    icon="arrow-undo-outline"
                    onPress={() => setReversing(row)}
                    testID={`move-reverse-${row.id}`}
                  />
                ) : null}
              </Card>
            );
          })}

          {decision ? (
            <DecisionSheet
              lot={doc}
              decision={decision}
              onClose={() => setDecision(null)}
              onSessionLost={onSessionLost}
              onDone={() => {
                setDecision(null);
                setDone(s.decided);
                reload();
              }}
            />
          ) : null}
          {reversing ? (
            <ReverseSheet
              movement={reversing}
              onClose={() => setReversing(null)}
              onSessionLost={onSessionLost}
              onDone={() => {
                setReversing(null);
                setDone(s.reversed);
                reload();
              }}
            />
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

/** Elle serbest bırakma (karantinada stok varsa hedef lokasyon zorunlu) ya da bloke; gerekçe
 * zorunlu (web'deki LotDecisionModal). */
function DecisionSheet({
  lot,
  decision,
  onClose,
  onDone,
  onSessionLost,
}: {
  lot: LotDetail;
  decision: Decision;
  onClose: () => void;
  onDone: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [note, setNote] = useState("");
  const [target, setTarget] = useState<LocationOption | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const release = decision === "release";
  const needsTarget = release && lot.balances.some((row) => row.location_type === "QUARANTINE");
  const canSubmit = note.trim() !== "" && (!needsTarget || target !== null);
  const search = useCallback((text: string) => searchLocations(text, TARGET_TYPES), []);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      if (release) await releaseLot(lot.id, note.trim(), target?.id ?? null);
      else await blockLot(lot.id, note.trim());
      onDone();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      visible
      title={release ? s.releaseTitle(lot.lot_no) : s.blockTitle(lot.lot_no)}
      onClose={onClose}
      testID="lot-decision"
    >
      <Text style={styles.body}>{`${lot.material_code} - ${lot.material_name}`}</Text>
      {release ? <Notice tone="warning">{s.manualReleaseHint}</Notice> : null}
      {needsTarget ? (
        <>
          <PickerField
            label={s.releaseTarget}
            value={target ? `${target.code} · ${target.name}` : ""}
            onPress={() => setPicking(true)}
            testID="lot-target"
          />
          <Text style={styles.muted}>{s.releaseTargetHint}</Text>
        </>
      ) : null}
      <Field
        label={s.reasonRequired}
        value={note}
        onChangeText={setNote}
        multiline
        testID="lot-decision-note"
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={release ? s.manualRelease : s.block}
        onPress={() => void submit()}
        disabled={!canSubmit}
        loading={busy}
        testID="lot-decision-confirm"
      />
      <SearchPicker<LocationOption>
        visible={picking}
        title={s.releaseTarget}
        search={search}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setTarget(row);
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
        testID="lot-target-picker"
      />
    </Sheet>
  );
}

function ReverseSheet({
  movement,
  onClose,
  onDone,
  onSessionLost,
}: {
  movement: StockMovement;
  onClose: () => void;
  onDone: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await reverseMovement(movement.id, reason.trim());
      onDone();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible title={s.reverseTitle} onClose={onClose} testID="reverse-sheet">
      <Text style={styles.body}>
        {`${movement.movement_type_display} · ${movement.location_code} · ${formatQuantity(movement.quantity)} ${movement.unit}`}
      </Text>
      <Field
        label={s.reverseReason}
        value={reason}
        onChangeText={setReason}
        multiline
        testID="reverse-reason"
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={s.reverse}
        onPress={() => void submit()}
        disabled={!reason.trim()}
        loading={busy}
        testID="reverse-confirm"
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: 6 },
  row: { flexDirection: "row", gap: 10 },
  badges: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  balance: { flexDirection: "row", alignItems: "center", gap: 10 },
  heading: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 4 },
  section: { color: colors.text, fontSize: 15, fontWeight: "700", marginTop: 6 },
  title: { color: colors.text, fontSize: 17, fontWeight: "700" },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  quantity: { color: colors.text, fontSize: 15, fontWeight: "700" },
});
