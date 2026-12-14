// Okut: el terminali (klavye modu, Enter ile biten giriş) ya da kamerayla okutulan barkod sunucuda
// çözülür (lot, lokasyon, malzeme, palet). Tek lot bulunursa lot kartı ve lokasyon bakiyeleri açılır.
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  Vibration,
  View,
  type TextInputInstance,
} from "react-native";
import { errorMessage, isUnauthenticated } from "../api/client";
import {
  fetchLot,
  scanCode,
  type LotDetail,
  type LotStatus,
  type ScanLot,
  type ScanResult,
} from "../api/inventory";
import { CameraScanner } from "../components/CameraScanner";
import { Screen } from "../components/Screen";
import { Button, Card, IconButton, Notice, type IconName } from "../components/ui";
import { formatDate, formatQuantity } from "../format";
import { t } from "../strings";
import { colors, radius } from "../theme";
import { VIBRATE_ERROR, VIBRATE_OK } from "../vibrate";
import { PrintAction } from "../components/PrintAction";
import { can } from "../access";
import type { CurrentUser } from "../api/types";
import { lotLabel, type TraceLot, type TraceMode } from "./manage/TraceScreen";
import { LotQuality, showLotQuality } from "./quality/LotQuality";

export { VIBRATE_ERROR, VIBRATE_OK } from "../vibrate";

/** El terminalleri sona Enter (bazen CR/LF) ekler; baştaki ve sondaki boşluklar atılır. GS1'in GS
 * ayırıcısı (\u001d) korunur: sunucu onunla çözer. */
export function cleanScan(raw: string): string {
  return raw.replace(/^[\s]+|[\s]+$/g, "");
}

const KIND_ICON: Record<ScanResult["kind"], IconName> = {
  lot: "pricetag",
  location: "location",
  material: "cube",
  pallet: "albums",
};

export function ScanScreen({
  user,
  onTrace,
  onOpenSample,
  onOpenLot,
  onSessionLost,
}: {
  user: CurrentUser;
  /** Lot kartından izlenebilirliğe (yalnız İzlenebilirlik: Görür olana). */
  onTrace: (mode: TraceMode, lot: TraceLot) => void;
  /** Lot kartının kalite bölümünden numuneye. */
  onOpenSample: (id: number) => void;
  /** Lot ayrıntısına (hareketler, lot işlemleri); yalnız Lotlar: Görür olana. */
  onOpenLot: (id: number) => void;
  onSessionLost: (error: unknown) => void;
}) {
  const input = useRef<TextInputInstance>(null);
  // Art arda okutmada yalnız son okutmanın yanıtı gösterilir.
  const seq = useRef(0);
  const [code, setCode] = useState("");
  const [keyboard, setKeyboard] = useState(false);
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [scanned, setScanned] = useState("");
  const [result, setResult] = useState<ScanResult | null>(null);
  const [lot, setLot] = useState<LotDetail | null>(null);
  const [lotLoading, setLotLoading] = useState(false);

  const focus = useCallback(() => {
    // Odak bir sonraki çizimde verilir (pencere kapanışı, klavye kipi değişimi).
    setTimeout(() => input.current?.focus(), 50);
  }, []);

  useEffect(() => {
    focus();
  }, [focus]);

  const fail = useCallback(
    (err: unknown) => {
      if (isUnauthenticated(err)) {
        onSessionLost(err);
        return;
      }
      setError(errorMessage(err));
      Vibration.vibrate(VIBRATE_ERROR);
    },
    [onSessionLost],
  );

  const openLot = useCallback(
    async (id: number, mySeq: number) => {
      setLotLoading(true);
      try {
        const detail = await fetchLot(id);
        if (seq.current === mySeq) setLot(detail);
      } catch (err) {
        if (seq.current === mySeq) fail(err);
      } finally {
        if (seq.current === mySeq) setLotLoading(false);
      }
    },
    [fail],
  );

  const submit = useCallback(
    async (raw: string) => {
      const value = cleanScan(raw);
      setCode("");
      if (!value) {
        setError(t.scan.empty);
        Vibration.vibrate(VIBRATE_ERROR);
        focus();
        return;
      }
      const mySeq = ++seq.current;
      setBusy(true);
      setError("");
      setResult(null);
      setLot(null);
      setLotLoading(false);
      setScanned(value);
      try {
        const found = await scanCode(value);
        if (seq.current !== mySeq) return;
        setResult(found);
        Vibration.vibrate(VIBRATE_OK);
        if (found.kind === "lot" && found.lots.length === 1) void openLot(found.lots[0].id, mySeq);
      } catch (err) {
        if (seq.current === mySeq) fail(err);
      } finally {
        if (seq.current === mySeq) setBusy(false);
        focus();
      }
    },
    [fail, focus, openLot],
  );

  function toggleKeyboard() {
    setKeyboard((on) => !on);
    input.current?.blur();
    focus();
  }

  return (
    <Screen title={t.scan.title} subtitle={t.scan.subtitle}>
      <Card style={styles.inputCard}>
        <Text style={styles.label}>{t.scan.field}</Text>
        <View style={styles.inputRow}>
          <TextInput
            ref={input}
            testID="scan-input"
            accessibilityLabel={t.scan.field}
            value={code}
            onChangeText={setCode}
            onSubmitEditing={() => void submit(code)}
            submitBehavior="submit"
            // El terminalinde ekran klavyesi açılmaz; okuyucu tuş olarak yazar.
            showSoftInputOnFocus={keyboard}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            returnKeyType="search"
            placeholder={t.scan.placeholder}
            placeholderTextColor={colors.muted}
            selectionColor={colors.accent}
            style={styles.input}
          />
          <IconButton
            icon={keyboard ? "keypad" : "keypad-outline"}
            label={t.scan.keyboard}
            active={keyboard}
            onPress={toggleKeyboard}
            size={48}
            testID="scan-keyboard"
          />
        </View>
        <View style={styles.actions}>
          <View style={styles.flex}>
            <Button
              title={t.scan.submit}
              icon="search"
              onPress={() => void submit(code)}
              loading={busy}
              testID="scan-submit"
            />
          </View>
          <View style={styles.flex}>
            <Button
              title={t.scan.camera}
              icon="camera"
              variant="secondary"
              onPress={() => setCamera(true)}
              testID="scan-camera"
            />
          </View>
        </View>
        <Text style={styles.hint}>{t.scan.hint}</Text>
      </Card>

      {scanned ? <Text style={styles.scanned}>{t.scan.scanned(scanned)}</Text> : null}
      {busy ? (
        <ActivityIndicator color={colors.accent} accessibilityLabel={t.scan.searching} />
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {result ? (
        <ResultView
          result={result}
          lot={lot}
          lotLoading={lotLoading}
          onOpenLot={(id) => void openLot(id, seq.current)}
          onTrace={can(user, "traceability.trace") ? onTrace : undefined}
          onLotDetail={can(user, "inventory.lots") ? onOpenLot : undefined}
          quality={
            showLotQuality(user)
              ? (shown) => (
                  <LotQuality
                    lot={shown}
                    user={user}
                    onOpenSample={onOpenSample}
                    onSessionLost={onSessionLost}
                  />
                )
              : undefined
          }
          onSessionLost={onSessionLost}
        />
      ) : null}

      <CameraScanner
        visible={camera}
        onClose={() => {
          setCamera(false);
          focus();
        }}
        onScanned={(value) => {
          setCamera(false);
          void submit(value);
        }}
      />
    </Screen>
  );
}

function ResultView({
  result,
  lot,
  lotLoading,
  onOpenLot,
  onTrace,
  quality,
  onLotDetail,
  onSessionLost,
}: {
  result: ScanResult;
  lot: LotDetail | null;
  lotLoading: boolean;
  onOpenLot: (id: number) => void;
  onTrace?: (mode: TraceMode, lot: TraceLot) => void;
  /** Lot kartının altındaki kalite bölümü (yetkisi olana). */
  quality?: (lot: LotDetail) => ReactNode;
  onLotDetail?: (id: number) => void;
  onSessionLost: (error: unknown) => void;
}) {
  return (
    <View style={styles.result} testID={`scan-result-${result.kind}`}>
      {result.former_code ? (
        <Notice tone="warning">{t.scan.formerCode(result.former_code)}</Notice>
      ) : null}
      {(result.warnings ?? []).map((warning) => (
        <Notice key={warning} tone="warning">
          {warning}
        </Notice>
      ))}
      {result.kind === "lot" ? (
        lot ? (
          <>
            <LotCard lot={lot} />
            {onLotDetail ? (
              <Button
                title={t.st.detail}
                variant="secondary"
                icon="list-outline"
                onPress={() => onLotDetail(lot.id)}
                testID="lot-detail"
              />
            ) : null}
            {quality ? quality(lot) : null}
            {onTrace ? (
              <View style={styles.actions}>
                {(["backward", "forward"] as const).map((mode) => (
                  <View key={mode} style={styles.flex}>
                    <Button
                      title={mode === "backward" ? t.mg.traceBack : t.mg.traceForward}
                      variant="secondary"
                      icon={
                        mode === "backward"
                          ? "arrow-back-circle-outline"
                          : "arrow-forward-circle-outline"
                      }
                      onPress={() => onTrace(mode, { id: lot.id, label: lotLabel(lot) })}
                      testID={`trace-${mode}`}
                    />
                  </View>
                ))}
              </View>
            ) : null}
            <PrintAction
              title={t.print.lotLabel}
              label={{ path: `/inventory/lots/${lot.id}/label/` }}
              onSessionLost={onSessionLost}
              testID="print-lot"
            />
            {lot.material_type === "FINISHED" ? (
              <PrintAction
                title={t.print.caseLabel}
                label={{ path: `/inventory/lots/${lot.id}/case-label/` }}
                onSessionLost={onSessionLost}
                testID="print-case"
              />
            ) : null}
          </>
        ) : result.lots.length > 1 ? (
          <>
            <Text style={styles.muted}>{t.scan.manyLots(result.lots.length)}</Text>
            {result.lots.map((item) => (
              <LotSummary key={item.id} lot={item} onOpen={() => onOpenLot(item.id)} />
            ))}
          </>
        ) : lotLoading ? (
          <ActivityIndicator color={colors.accent} />
        ) : result.lots[0] ? (
          <LotSummary lot={result.lots[0]} onOpen={() => onOpenLot(result.lots[0].id)} />
        ) : null
      ) : result.kind === "location" && result.location ? (
        <InfoCard
          kind="location"
          title={result.location.code}
          lines={[result.location.name, t.scan.warehouse(result.location.warehouse_code)]}
        />
      ) : result.kind === "material" && result.material ? (
        <InfoCard
          kind="material"
          title={result.material.code}
          lines={[
            result.material.name,
            t.scan.materialType[result.material.material_type],
            ...(result.unit === "KOLI" && result.units_per_case
              ? [
                  t.scan.perCase(
                    formatQuantity(result.units_per_case),
                    result.material.base_unit_code ?? "",
                  ),
                ]
              : []),
          ]}
        />
      ) : result.kind === "pallet" && result.pallet ? (
        <>
          <InfoCard
            kind="pallet"
            title={result.pallet.sscc}
            lines={[t.scan.cases(result.pallet.case_count)]}
          />
          {result.lots.map((item) => (
            <LotSummary key={item.id} lot={item} onOpen={() => onOpenLot(item.id)} />
          ))}
        </>
      ) : null}
    </View>
  );
}

function StatusChip({ status, label }: { status: LotStatus; label: string }) {
  const tone =
    status === "RELEASED"
      ? { bg: colors.accentSoft, fg: colors.accent }
      : status === "QUARANTINE"
        ? { bg: colors.warningBg, fg: colors.warning }
        : { bg: colors.dangerBg, fg: colors.danger };
  return (
    <View style={[styles.chip, { backgroundColor: tone.bg }]} testID={`lot-status-${status}`}>
      <Text style={[styles.chipText, { color: tone.fg }]}>{label}</Text>
    </View>
  );
}

function LotHeader({ lot }: { lot: ScanLot }) {
  return (
    <>
      <View style={styles.row}>
        <Ionicons name={KIND_ICON.lot} size={18} color={colors.accent} />
        <Text style={styles.kind}>{t.scan.kind.lot}</Text>
        <StatusChip status={lot.status} label={lot.status_display} />
      </View>
      <Text style={styles.title}>{lot.lot_no}</Text>
      <Text style={styles.body}>
        {lot.material_code} · {lot.material_name}
      </Text>
      <Text style={styles.muted}>
        {t.scan.materialType[lot.material_type]} ·{" "}
        {lot.expiry_date ? t.scan.expiry(formatDate(lot.expiry_date)) : t.scan.noExpiry}
      </Text>
      {lot.is_hazardous ? (
        <View style={styles.row}>
          <Ionicons name="warning" size={16} color={colors.warning} />
          <Text style={[styles.muted, { color: colors.warning }]}>{t.scan.hazardous}</Text>
        </View>
      ) : null}
      {lot.is_expired ? <Notice tone="error">{t.scan.expired}</Notice> : null}
    </>
  );
}

function LotSummary({ lot, onOpen }: { lot: ScanLot; onOpen: () => void }) {
  return (
    <Card style={styles.card}>
      <LotHeader lot={lot} />
      <Button
        title={t.scan.showLot}
        variant="secondary"
        icon="open-outline"
        onPress={onOpen}
        testID={`open-lot-${lot.id}`}
      />
    </Card>
  );
}

function LotCard({ lot }: { lot: LotDetail }) {
  return (
    <Card style={styles.card}>
      <View testID={`lot-card-${lot.id}`}>
        <LotHeader lot={lot} />
      </View>
      <Text style={styles.muted}>{t.scan.source(lot.source_display)}</Text>
      {lot.supplier_name ? (
        <Text style={styles.muted}>{t.scan.supplier(lot.supplier_name)}</Text>
      ) : null}
      {lot.supplier_lot_no ? (
        <Text style={styles.muted}>{t.scan.supplierLot(lot.supplier_lot_no)}</Text>
      ) : null}
      <Text style={styles.section}>{t.scan.balances}</Text>
      {lot.balances.length === 0 ? (
        <Text style={styles.muted}>{t.scan.noBalance}</Text>
      ) : (
        lot.balances.map((balance) => (
          <View key={balance.location} style={styles.balance}>
            <View style={styles.flex}>
              <Text style={styles.body}>{balance.location_code}</Text>
              <Text style={styles.muted}>{balance.location_name}</Text>
            </View>
            <Text style={styles.quantity}>
              {formatQuantity(balance.quantity)} {lot.unit}
            </Text>
          </View>
        ))
      )}
      {lot.total_quantity ? (
        <Text style={styles.total}>
          {t.scan.total(formatQuantity(lot.total_quantity), lot.unit)}
        </Text>
      ) : null}
    </Card>
  );
}

function InfoCard({
  kind,
  title,
  lines,
}: {
  kind: ScanResult["kind"];
  title: string;
  lines: string[];
}) {
  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <Ionicons name={KIND_ICON[kind]} size={18} color={colors.accent} />
        <Text style={styles.kind}>{t.scan.kind[kind]}</Text>
      </View>
      <Text style={styles.title}>{title}</Text>
      {lines.filter(Boolean).map((line) => (
        <Text key={line} style={styles.muted}>
          {line}
        </Text>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  inputCard: { gap: 12 },
  label: { color: colors.muted, fontSize: 13, fontWeight: "600" },
  inputRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  input: {
    flex: 1,
    height: 52,
    borderRadius: radius.field,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 17,
    paddingHorizontal: 20,
  },
  actions: { flexDirection: "row", gap: 10 },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  scanned: { color: colors.muted, fontSize: 13 },
  result: { gap: 12 },
  card: { gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  kind: { color: colors.accent, fontSize: 13, fontWeight: "700", flex: 1 },
  title: { color: colors.text, fontSize: 22, fontWeight: "700" },
  body: { color: colors.text, fontSize: 15 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  section: { color: colors.text, fontSize: 16, fontWeight: "700", marginTop: 8 },
  balance: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  quantity: { color: colors.text, fontSize: 16, fontWeight: "700" },
  total: { color: colors.accent, fontSize: 15, fontWeight: "700", textAlign: "right" },
  chip: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: radius.pill },
  chipText: { fontSize: 12, fontWeight: "700" },
});
