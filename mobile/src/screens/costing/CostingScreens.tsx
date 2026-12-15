// Maliyet (web'deki Maliyet sayfası ve lot maliyeti): lot maliyetleri, lot maliyeti ayrıntısı
// (sürümler, yeniden hesap), maliyet raporları (Excel paylaşımı), gider oranları, standart
// maliyetler. Personel maliyeti A18 (personel ve bordro) ile gelir.
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, Switch, Text, TextInput, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  activeRateIds,
  costReportExcel,
  createRate,
  getCostReport,
  getLotCostHistory,
  listLotCosts,
  listRates,
  listStandardCosts,
  recalculateLotCost,
  saveStandardCost,
  setStandardCostActive,
  type BatchVarianceRow,
  type CostRate,
  type CostReportName,
  type CostReportParams,
  type CostStage,
  type CostTrendRow,
  type LotCostDetail,
  type RateKind,
  type ScrapCostRow,
  type StandardCost,
  type StockValue,
  type TopMaterialRow,
} from "../../api/costing";
import { searchRecords, type MasterRecord } from "../../api/masterdata";
import type { CurrentUser } from "../../api/types";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Empty, Field, Notice, Success } from "../../components/ui";
import {
  editableQuantity,
  formatDate,
  formatDateTime,
  formatFixed,
  formatQuantity,
  parseDate,
  parseQuantity,
  todayIso,
} from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useFileShare } from "../../useFileShare";
import { useLoad } from "../../useLoad";
import { usePaged } from "../../usePaged";
import { listStyles } from "../filling/FillOrdersScreen";
import { styles, type Ref } from "../maintenance/shared";
import { Badge } from "../quality/badges";

const k = t.cst;
type Lost = (error: unknown) => void;

const money = (value: string | null | undefined) => formatFixed(value ?? null, 2);
/** Birim maliyet ve oranlar: web'deki gibi en çok 4 ondalık. */
const num = (value: string | null | undefined) => formatQuantity(value ?? null);
/** Oran ve birim maliyet girişi: "1.250,5" → "1250.5"; geçersizse null. */
const parseNumber = (text: string) => parseQuantity(text);

function CostFlags({ estimated, missing }: { estimated: boolean; missing?: boolean }) {
  if (missing) return <Badge text={k.missing} tone="danger" />;
  if (estimated) return <Badge text={k.estimated} tone="warning" />;
  return null;
}

function MoreButton({
  visible,
  loading,
  onPress,
}: {
  visible: boolean;
  loading: boolean;
  onPress: () => void;
}) {
  if (!visible) return null;
  return (
    <Button
      title={t.rp.more}
      variant="secondary"
      loading={loading}
      onPress={onPress}
      testID="more"
    />
  );
}

// --- lot maliyetleri ---

const METHODS = ["PURCHASE", "PRODUCTION", "FILLING", "ESTIMATE"] as const;

export function LotCostsScreen({
  onOpen,
  onBack,
  onSessionLost,
}: {
  onOpen: (lotId: number) => void;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [method, setMethod] = useState<string | null>(null);
  const [estimated, setEstimated] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const fetchPage = useCallback(
    (page: number) =>
      listLotCosts({
        page,
        search: search || undefined,
        method: method ?? undefined,
        is_estimated: estimated ? "true" : undefined,
      }),
    [search, method, estimated],
  );
  const list = usePaged(fetchPage, onSessionLost);
  return (
    <Screen
      title={k.lots}
      subtitle={k.title}
      onBack={onBack}
      refreshing={list.loading}
      onRefresh={list.reload}
    >
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={k.search}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        autoCorrect={false}
        style={listStyles.input}
        accessibilityLabel={k.search}
        testID="cst-search"
      />
      <View style={styles.chips}>
        <Chip
          label={k.allMethods}
          selected={method === null}
          onPress={() => setMethod(null)}
          testID="cst-method-all"
        />
        {METHODS.map((value) => (
          <Chip
            key={value}
            label={k.method_[value]}
            selected={method === value}
            onPress={() => setMethod(value)}
            testID={`cst-method-${value}`}
          />
        ))}
      </View>
      <View style={styles.switchRow}>
        <Text style={[styles.body, styles.flex]}>{k.estimatedOnly}</Text>
        <Switch
          value={estimated}
          onValueChange={setEstimated}
          trackColor={{ true: colors.accent }}
          testID="cst-estimated"
        />
      </View>
      {list.error ? <Notice tone="error">{list.error}</Notice> : null}
      {list.loaded && list.rows.length === 0 ? <Empty icon="cash-outline" text={k.noRows} /> : null}
      {list.rows.map((row) => (
        <Pressable
          key={row.id}
          accessibilityRole="button"
          onPress={() => onOpen(row.lot)}
          testID={`cst-lot-${row.id}`}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <Card style={styles.card}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <View style={styles.badges}>
                  <Text style={styles.number}>{row.lot_no}</Text>
                  <Badge text={k.method_[row.method]} tone="neutral" />
                  <CostFlags estimated={row.is_estimated} missing={row.has_missing} />
                </View>
                <Text style={styles.body}>{`${row.material_code} - ${row.material_name}`}</Text>
                <Text style={styles.muted}>
                  {`${formatDate(row.cost_date)} · ${formatQuantity(row.quantity)} ${row.unit}`}
                </Text>
                <Text style={styles.body}>
                  {`${k.total(money(row.total_cost))} · ${
                    row.unit_cost ? k.unitCost(num(row.unit_cost), row.unit) : k.noUnitCost
                  }`}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </View>
          </Card>
        </Pressable>
      ))}
      <MoreButton visible={list.hasMore} loading={list.loading} onPress={list.more} />
    </Screen>
  );
}

export function LotCostScreen({
  lotId,
  user,
  onOpenLot,
  onBack,
  onSessionLost,
}: {
  lotId: number;
  user: CurrentUser;
  onOpenLot: (lotId: number) => void;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const load = useCallback(() => getLotCostHistory(lotId), [lotId]);
  const history = useLoad(load, onSessionLost);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [cascade, setCascade] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const doc = history.data;
  const [current, ...older] = doc?.versions ?? [];

  async function recalc() {
    if (!note.trim()) return setError(k.recalcNoteRequired);
    setBusy(true);
    setError("");
    try {
      await recalculateLotCost(lotId, note.trim(), cascade);
      setOpen(false);
      setNote("");
      setCascade(false);
      setDone(k.recalculated);
      history.reload();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      title={doc ? k.lotCostTitle(doc.lot_no) : k.lots}
      subtitle={doc ? `${doc.material_code} - ${doc.material_name}` : k.title}
      onBack={onBack}
      refreshing={history.loading}
      onRefresh={() => {
        setDone("");
        history.reload();
      }}
    >
      {history.error ? <Notice tone="error">{history.error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {doc ? (
        <>
          {doc.is_costable && can(user, "costing.lot_costs", "change") ? (
            <Button
              title={k.recalculate}
              icon="refresh"
              onPress={() => {
                setError("");
                setOpen(true);
              }}
              testID="cst-recalc"
            />
          ) : null}
          {!current ? (
            <Text style={styles.muted}>{doc.is_costable ? k.noCost : k.notCostable}</Text>
          ) : null}
          {current ? <CostVersion cost={current} onOpenLot={onOpenLot} /> : null}
          {older.length ? <Text style={styles.heading}>{k.versions}</Text> : null}
          {older.map((cost) => (
            <CostVersion key={cost.id} cost={cost} compact onOpenLot={onOpenLot} />
          ))}
          <Sheet
            visible={open}
            title={k.recalculate}
            onClose={() => setOpen(false)}
            testID="cst-recalc-sheet"
          >
            <Text style={styles.body}>{k.recalcHint}</Text>
            <Field
              label={k.recalcNote}
              value={note}
              onChangeText={setNote}
              multiline
              testID="cst-recalc-note"
            />
            <View style={styles.switchRow}>
              <Text style={[styles.body, styles.flex]}>{k.cascade}</Text>
              <Switch
                value={cascade}
                onValueChange={setCascade}
                trackColor={{ true: colors.accent }}
                testID="cst-recalc-cascade"
              />
            </View>
            {error ? <Notice tone="error">{error}</Notice> : null}
            <Button
              title={k.recalculate}
              loading={busy}
              onPress={() => void recalc()}
              testID="cst-recalc-confirm"
            />
          </Sheet>
        </>
      ) : null}
    </Screen>
  );
}

function CostVersion({
  cost,
  compact = false,
  onOpenLot,
}: {
  cost: LotCostDetail;
  compact?: boolean;
  onOpenLot: (lotId: number) => void;
}) {
  return (
    <>
      <Card style={styles.card} testID={`cst-version-${cost.id}`}>
        <View style={styles.badges}>
          <Text style={styles.number}>{k.version(cost.version)}</Text>
          {cost.is_current ? <Badge text={k.current} tone="accent" /> : null}
          <Badge text={k.method_[cost.method]} tone="neutral" />
          <CostFlags estimated={cost.is_estimated} missing={cost.has_missing} />
        </View>
        <Text style={styles.title}>{k.total(money(cost.total_cost))}</Text>
        <Text style={styles.body}>
          {cost.unit_cost ? k.unitCost(num(cost.unit_cost), cost.unit) : k.noUnitCost}
        </Text>
        <Text style={styles.muted}>
          {`${formatQuantity(cost.quantity)} ${cost.unit} · ${k.costDate(formatDate(cost.cost_date))}`}
        </Text>
        {Number(cost.finished_scrap_cost) > 0 ? (
          <Text style={styles.muted}>{k.finishedScrap(money(cost.finished_scrap_cost))}</Text>
        ) : null}
        <Text style={styles.muted}>
          {k.calculatedBy(cost.calculated_by_name ?? "", formatDateTime(cost.calculated_at))}
        </Text>
        {cost.note ? <Text style={styles.body}>{`${k.note}: ${cost.note}`}</Text> : null}
      </Card>
      {!compact ? (
        <>
          <Text style={styles.heading}>{k.lines}</Text>
          {cost.lines.map((line) => (
            <Card key={line.line_no} style={styles.card} testID={`cst-line-${line.line_no}`}>
              <View style={styles.badges}>
                <Text style={styles.title}>{k.category_[line.category] ?? line.category}</Text>
                <CostFlags estimated={line.is_estimated} missing={line.is_missing} />
              </View>
              {line.description ? <Text style={styles.body}>{line.description}</Text> : null}
              {line.quantity ? (
                <Text style={styles.muted}>
                  {k.lineQty(formatQuantity(line.quantity), line.unit ?? "kg", num(line.unit_cost))}
                </Text>
              ) : null}
              <Text style={styles.body}>{k.amount(money(line.amount))}</Text>
              {line.source_lot && line.source_lot_no ? (
                <Pressable
                  accessibilityRole="link"
                  onPress={() => onOpenLot(line.source_lot as number)}
                  testID={`cst-source-${line.line_no}`}
                >
                  <Text style={[styles.body, { color: colors.accent }]}>
                    {k.sourceLot(line.source_lot_no)}
                  </Text>
                </Pressable>
              ) : null}
            </Card>
          ))}
        </>
      ) : null}
    </>
  );
}

// --- raporlar ---

const REPORTS: CostReportName[] = [
  "stock-value",
  "cost-trend",
  "batch-variance",
  "scrap-cost",
  "top-materials",
];
const TYPES = ["RAW", "PACKAGING", "BULK", "FINISHED"] as const;

export function CostReportsScreen({
  onOpenLot,
  onBack,
  onSessionLost,
}: {
  onOpenLot: (lotId: number) => void;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const [report, setReport] = useState<CostReportName>("stock-value");
  const [fromText, setFromText] = useState("");
  const [toText, setToText] = useState("");
  const [dates, setDates] = useState<{ from?: string; to?: string }>({});
  const [type, setType] = useState<string | null>(null);
  const [dateError, setDateError] = useState("");
  const dated = report !== "stock-value";
  const typed = report === "stock-value" || report === "top-materials";
  const params = useMemo<CostReportParams>(
    () => ({
      date_from: dated ? dates.from : undefined,
      date_to: dated ? dates.to : undefined,
      material_type: typed ? (type ?? undefined) : undefined,
    }),
    [dated, typed, dates, type],
  );
  // Yanıt hangi rapora ait olduğuyla tutulur: rapor değişirken eski veri başka biçimdedir.
  const load = useCallback(
    () => getCostReport<unknown>(report, params).then((body) => ({ report, body })),
    [report, params],
  );
  const data = useLoad(load, onSessionLost);
  const file = useFileShare(onSessionLost);

  function apply() {
    const from = fromText.trim() ? parseDate(fromText) : undefined;
    const to = toText.trim() ? parseDate(toText) : undefined;
    if (from === null) return setDateError(t.so.invalidDate(k.dateFromLabel));
    if (to === null) return setDateError(t.so.invalidDate(k.dateToLabel));
    setDateError("");
    setDates({ from, to });
  }

  const typeOptions =
    report === "top-materials" ? TYPES.filter((v) => v === "RAW" || v === "PACKAGING") : TYPES;
  return (
    <Screen
      title={k.reports}
      subtitle={k.title}
      onBack={onBack}
      refreshing={data.loading}
      onRefresh={data.reload}
    >
      <View style={styles.chips}>
        {REPORTS.map((name) => (
          <Chip
            key={name}
            label={k.report_[name]}
            selected={report === name}
            onPress={() => {
              setReport(name);
              setType(null);
            }}
            testID={`cst-report-${name}`}
          />
        ))}
      </View>
      {dated ? (
        <>
          <Field label={k.dateFrom} value={fromText} onChangeText={setFromText} testID="cst-from" />
          <Field label={k.dateTo} value={toText} onChangeText={setToText} testID="cst-to" />
          {dateError ? <Notice tone="error">{dateError}</Notice> : null}
          <Button title={k.apply} variant="secondary" onPress={apply} testID="cst-apply" />
        </>
      ) : null}
      {typed ? (
        <View style={styles.chips}>
          <Chip
            label={k.allTypes}
            selected={type === null}
            onPress={() => setType(null)}
            testID="cst-type-all"
          />
          {typeOptions.map((value) => (
            <Chip
              key={value}
              label={k.materialType_[value]}
              selected={type === value}
              onPress={() => setType(value)}
              testID={`cst-type-${value}`}
            />
          ))}
        </View>
      ) : null}
      <Button
        title={t.files.excel}
        icon="share-outline"
        variant="secondary"
        loading={file.busy === "xlsx"}
        onPress={() => void file.share("xlsx", () => costReportExcel(report, params))}
        testID="cst-excel"
      />
      {file.error ? <Notice tone="error">{file.error}</Notice> : null}
      {file.message ? <Success>{file.message}</Success> : null}
      {data.error ? <Notice tone="error">{data.error}</Notice> : null}
      {data.data?.report === report ? (
        <CostReportBody report={report} data={data.data.body} onOpenLot={onOpenLot} />
      ) : null}
    </Screen>
  );
}

function LotLink({
  id,
  lotNo,
  onOpenLot,
}: {
  id: number;
  lotNo: string;
  onOpenLot: (id: number) => void;
}) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => onOpenLot(id)}
      testID={`cst-report-lot-${id}`}
    >
      <Text style={[styles.number, { color: colors.accent }]}>{lotNo}</Text>
    </Pressable>
  );
}

function CostReportBody({
  report,
  data,
  onOpenLot,
}: {
  report: CostReportName;
  data: unknown;
  onOpenLot: (lotId: number) => void;
}) {
  const empty = (rows: unknown[]) =>
    rows.length === 0 ? <Text style={styles.muted}>{k.noRows}</Text> : null;
  switch (report) {
    case "stock-value": {
      const value = data as StockValue;
      return (
        <>
          <Card style={styles.card} testID="cst-stock-total">
            <Text style={styles.muted}>{k.totalValue}</Text>
            <Text style={styles.title}>{`${money(value.total_value)} TL`}</Text>
            {value.by_type.map((row) => (
              <Text key={row.material_type} style={styles.body}>
                {`${k.materialType_[row.material_type]}: ${money(row.value)} TL`}
              </Text>
            ))}
          </Card>
          {empty(value.rows)}
          {value.rows.map((row) => (
            <Card key={row.material_id} style={styles.card}>
              <Text style={styles.title}>{`${row.material_code} - ${row.material_name}`}</Text>
              <Text style={styles.muted}>
                {`${k.materialType_[row.material_type]} · ${formatQuantity(row.quantity)} ${row.unit}`}
              </Text>
              <Text style={styles.body}>
                {[
                  k.valueLine(money(row.value)),
                  row.average_unit_cost ? k.avgUnit(num(row.average_unit_cost)) : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
              {Number(row.uncosted_quantity) > 0 ? (
                <Text style={styles.danger}>
                  {k.uncosted(formatQuantity(row.uncosted_quantity), row.unit)}
                </Text>
              ) : null}
            </Card>
          ))}
        </>
      );
    }
    case "cost-trend": {
      const rows = data as CostTrendRow[];
      return (
        <>
          {empty(rows)}
          {rows.map((row) => (
            <Card key={`${row.material_id}-${row.month}`} style={styles.card}>
              <View style={styles.badges}>
                <Text style={styles.title}>{`${row.material_code} - ${row.material_name}`}</Text>
                <CostFlags estimated={row.has_estimated} />
              </View>
              <Text style={styles.muted}>
                {k.trendLine(
                  formatDate(row.month).slice(3),
                  row.lot_count,
                  formatQuantity(row.quantity),
                  row.unit,
                )}
              </Text>
              <Text style={styles.body}>
                {`${k.total(money(row.total_cost))} · ${
                  row.unit_cost ? k.unitCost(num(row.unit_cost), row.unit) : k.noUnitCost
                }`}
              </Text>
            </Card>
          ))}
        </>
      );
    }
    case "batch-variance": {
      const rows = data as BatchVarianceRow[];
      return (
        <>
          {empty(rows)}
          {rows.map((row) => (
            <Card key={row.lot_cost_id} style={styles.card}>
              <View style={styles.badges}>
                <LotLink id={row.lot_id} lotNo={row.lot_no} onOpenLot={onOpenLot} />
                <Text style={styles.body}>{row.product_code}</Text>
                <CostFlags estimated={row.is_estimated} />
              </View>
              <Text style={styles.muted}>
                {k.varianceLine(
                  formatQuantity(row.actual_quantity),
                  row.unit,
                  formatDate(row.cost_date),
                )}
              </Text>
              <Text style={styles.body}>{k.theoretical(money(row.theoretical_material_cost))}</Text>
              <Text style={styles.body}>{k.actualMaterial(money(row.actual_material_cost))}</Text>
              <Text style={styles.body}>{k.overhead(money(row.overhead_cost))}</Text>
              <Text style={styles.muted}>
                {k.unitPair(num(row.theoretical_unit_cost), num(row.actual_material_unit_cost))}
              </Text>
              {row.variance_pct !== null ? (
                <Text
                  style={
                    Number(row.variance_pct) > 0
                      ? styles.danger
                      : [styles.body, { color: colors.accent }]
                  }
                >
                  {k.variance(formatFixed(row.variance_pct, 2))}
                </Text>
              ) : null}
            </Card>
          ))}
        </>
      );
    }
    case "scrap-cost": {
      const rows = data as ScrapCostRow[];
      return (
        <>
          {empty(rows)}
          {rows.map((row) => (
            <Card key={row.lot_cost_id} style={styles.card}>
              <View style={styles.badges}>
                <LotLink id={row.lot_id} lotNo={row.lot_no} onOpenLot={onOpenLot} />
                <Text style={styles.body}>{row.product_code}</Text>
              </View>
              <Text style={styles.muted}>
                {`${formatDate(row.cost_date)} · ${k.goodUnits(formatQuantity(row.good_units))}`}
              </Text>
              <Text style={styles.body}>{k.materialScrap(money(row.material_scrap_cost))}</Text>
              <Text style={styles.body}>
                {k.finishedScrapShort(money(row.finished_scrap_cost))}
              </Text>
              <Text style={styles.title}>{k.totalScrap(money(row.total_scrap_cost))}</Text>
              {row.scrap_pct !== null ? (
                <Text style={styles.muted}>{k.scrapPct(formatFixed(row.scrap_pct, 2))}</Text>
              ) : null}
            </Card>
          ))}
        </>
      );
    }
    case "top-materials": {
      const rows = data as TopMaterialRow[];
      return (
        <>
          {empty(rows)}
          {rows.map((row) => (
            <Card key={row.material_id} style={styles.card}>
              <View style={styles.badges}>
                <Text style={styles.title}>{`${row.material_code} - ${row.material_name}`}</Text>
                <CostFlags estimated={false} missing={row.has_missing} />
              </View>
              <Text style={styles.muted}>
                {`${k.materialType_[row.material_type]} · ${k.consumption(formatQuantity(row.quantity), row.unit)}`}
              </Text>
              <Text style={styles.body}>
                {[
                  k.amount(money(row.amount)),
                  row.average_unit_cost ? k.avgUnit(num(row.average_unit_cost)) : "",
                  row.share_pct !== null ? k.share(formatFixed(row.share_pct, 2)) : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </Card>
          ))}
        </>
      );
    }
  }
}

// --- gider oranları ---

const STAGES: CostStage[] = ["PRODUCTION", "FILLING"];
const KINDS: RateKind[] = ["ENERGY", "LABOR", "DEPRECIATION"];

export function RatesScreen({
  user,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const rates = useLoad(listRates, onSessionLost);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState("");
  const rows = rates.data?.results ?? [];
  const active = activeRateIds(rows, todayIso());
  return (
    <Screen
      title={k.rates}
      subtitle={k.title}
      onBack={onBack}
      refreshing={rates.loading}
      onRefresh={() => {
        setDone("");
        rates.reload();
      }}
    >
      <Text style={styles.muted}>{k.ratesLead}</Text>
      {can(user, "costing.rates", "change") ? (
        <Button title={k.addRate} icon="add" onPress={() => setOpen(true)} testID="cst-rate-add" />
      ) : null}
      {rates.error ? <Notice tone="error">{rates.error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {rates.data && rows.length === 0 ? <Text style={styles.muted}>{k.noRows}</Text> : null}
      {rows.map((rate) => (
        <Card key={rate.id} style={styles.card} testID={`cst-rate-${rate.id}`}>
          <View style={styles.badges}>
            <Text style={styles.title}>{`${k.stage_[rate.stage]} · ${k.kind_[rate.kind]}`}</Text>
            {active.has(rate.id) ? <Badge text={k.activeNow} tone="accent" /> : null}
          </View>
          <Text style={styles.body}>
            {k.rateLine(num(rate.rate_per_kg), formatDate(rate.valid_from))}
          </Text>
          {rate.note ? <Text style={styles.muted}>{rate.note}</Text> : null}
        </Card>
      ))}
      {open ? (
        <RateSheet
          onSaved={() => {
            setOpen(false);
            setDone(k.rateSaved);
            rates.reload();
          }}
          onClose={() => setOpen(false)}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

function RateSheet({
  onSaved,
  onClose,
  onSessionLost,
}: {
  onSaved: (rate: CostRate) => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [stage, setStage] = useState<CostStage>("PRODUCTION");
  const [kind, setKind] = useState<RateKind>("ENERGY");
  const [rate, setRate] = useState("");
  const [from, setFrom] = useState(formatDate(todayIso()));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    if (!rate.trim() || !from.trim()) return setError(k.rateIncomplete);
    const value = parseNumber(rate);
    if (value === null) return setError(k.invalidNumber(k.ratePerKg));
    const validFrom = parseDate(from);
    if (!validFrom) return setError(t.so.invalidDate(k.validFromLabel));
    setBusy(true);
    setError("");
    try {
      onSaved(
        await createRate({
          stage,
          kind,
          rate_per_kg: value,
          valid_from: validFrom,
          note: note.trim(),
        }),
      );
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet visible title={k.addRate} onClose={onClose} testID="cst-rate-sheet">
      <Text style={styles.label}>{k.stage}</Text>
      <View style={styles.chips}>
        {STAGES.map((value) => (
          <Chip
            key={value}
            label={k.stage_[value]}
            selected={stage === value}
            onPress={() => setStage(value)}
            testID={`cst-rate-stage-${value}`}
          />
        ))}
      </View>
      <Text style={styles.label}>{k.kind}</Text>
      <View style={styles.chips}>
        {KINDS.map((value) => (
          <Chip
            key={value}
            label={k.kind_[value]}
            selected={kind === value}
            onPress={() => setKind(value)}
            testID={`cst-rate-kind-${value}`}
          />
        ))}
      </View>
      <Field
        label={k.ratePerKg}
        value={rate}
        onChangeText={setRate}
        keyboardType="decimal-pad"
        testID="cst-rate-value"
      />
      <Field label={k.validFrom} value={from} onChangeText={setFrom} testID="cst-rate-from" />
      <Field label={k.note} value={note} onChangeText={setNote} testID="cst-rate-note" />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={t.common.save}
        loading={busy}
        onPress={() => void save()}
        testID="cst-rate-save"
      />
    </Sheet>
  );
}

// --- standart maliyetler ---

const searchMaterials = (query: string) => searchRecords("materials", query);

export function StandardCostsScreen({
  user,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const list = usePaged(listStandardCosts, onSessionLost);
  const writer = can(user, "costing.rates", "change");
  const [editing, setEditing] = useState<StandardCost | "new" | null>(null);
  const [done, setDone] = useState("");
  const [error, setError] = useState("");
  const [toggling, setToggling] = useState<number | null>(null);

  async function toggle(row: StandardCost) {
    setToggling(row.id);
    setError("");
    setDone("");
    try {
      await setStandardCostActive(row.id, !row.is_active);
      setDone(k.changed);
      list.reload();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setToggling(null);
    }
  }

  return (
    <Screen
      title={k.standard}
      subtitle={k.title}
      onBack={onBack}
      refreshing={list.loading}
      onRefresh={() => {
        setDone("");
        list.reload();
      }}
    >
      <Text style={styles.muted}>{k.standardLead}</Text>
      {writer ? (
        <Button
          title={k.addStandard}
          icon="add"
          onPress={() => setEditing("new")}
          testID="cst-std-add"
        />
      ) : null}
      {list.error || error ? <Notice tone="error">{list.error || error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {list.loaded && list.rows.length === 0 ? <Text style={styles.muted}>{k.noRows}</Text> : null}
      {list.rows.map((row) => (
        <Card key={row.id} style={styles.card} testID={`cst-std-${row.id}`}>
          <View style={styles.badges}>
            <Text style={styles.title}>{`${row.material_code} - ${row.material_name}`}</Text>
            {!row.is_active ? <Badge text={k.inactive} tone="neutral" /> : null}
          </View>
          <Text style={styles.body}>{k.standardLine(num(row.unit_cost), row.unit)}</Text>
          {row.note ? <Text style={styles.muted}>{row.note}</Text> : null}
          {writer ? (
            <View style={styles.actions}>
              <Button
                title={k.edit}
                variant="secondary"
                onPress={() => setEditing(row)}
                testID={`cst-std-edit-${row.id}`}
              />
              <Button
                title={row.is_active ? k.deactivate : k.activate}
                variant="secondary"
                loading={toggling === row.id}
                onPress={() => void toggle(row)}
                testID={`cst-std-toggle-${row.id}`}
              />
            </View>
          ) : null}
        </Card>
      ))}
      <MoreButton visible={list.hasMore} loading={list.loading} onPress={list.more} />
      {editing ? (
        <StandardSheet
          row={editing === "new" ? null : editing}
          onSaved={() => {
            setEditing(null);
            setDone(k.standardSaved);
            list.reload();
          }}
          onClose={() => setEditing(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

function StandardSheet({
  row,
  onSaved,
  onClose,
  onSessionLost,
}: {
  row: StandardCost | null;
  onSaved: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [material, setMaterial] = useState<Ref | null>(
    row ? { id: row.material, label: `${row.material_code} - ${row.material_name}` } : null,
  );
  const [cost, setCost] = useState(row ? editableQuantity(row.unit_cost) : "");
  const [note, setNote] = useState(row?.note ?? "");
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    if (!material || !cost.trim()) return setError(k.standardIncomplete);
    const value = parseNumber(cost);
    if (value === null) return setError(k.invalidNumber(k.unitCostLabel));
    setBusy(true);
    setError("");
    try {
      await saveStandardCost(row?.id ?? null, {
        ...(row ? {} : { material: material.id }),
        unit_cost: value,
        note: note.trim(),
      });
      onSaved();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Sheet
        visible={!picking}
        title={row ? k.editStandard : k.addStandard}
        onClose={onClose}
        testID="cst-std-sheet"
      >
        <PickerField
          label={k.material}
          value={material?.label ?? ""}
          disabled={Boolean(row)}
          onPress={() => setPicking(true)}
          testID="cst-std-material"
        />
        <Field
          label={k.unitCostLabel}
          value={cost}
          onChangeText={setCost}
          keyboardType="decimal-pad"
          testID="cst-std-cost"
        />
        <Field label={k.note} value={note} onChangeText={setNote} testID="cst-std-note" />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button
          title={t.common.save}
          loading={busy}
          onPress={() => void save()}
          testID="cst-std-save"
        />
      </Sheet>
      <SearchPicker<MasterRecord>
        visible={picking}
        title={k.material}
        search={searchMaterials}
        toItem={(item) => ({
          id: item.id,
          title: String(item.code ?? ""),
          subtitle: String(item.name ?? ""),
        })}
        onPick={(item) => {
          setMaterial({
            id: item.id,
            label: `${String(item.code ?? "")} - ${String(item.name ?? "")}`,
          });
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
        testID="cst-std-picker"
      />
    </>
  );
}
