// Panoların telefon görünümü: web'deki modules/reporting/Dashboards.tsx ile aynı veri ve kurallar;
// tablolar telefonda satır kartlarına dönüşür. Kayıt bağlantıları yoktur (salt okunur özet).
import Ionicons from "@expo/vector-icons/Ionicons";
import { useState, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { can } from "../../access";
import type {
  DailyOutput,
  LabDashboard,
  ManagementDashboard,
  ProductionDashboard,
  ProductionPeriod,
  QueueOrder,
  ShippingDashboard,
  StatusCount,
  WarehouseDashboard,
} from "../../api/reporting";
import type { CurrentUser } from "../../api/types";
import { Card, Chip, type IconName } from "../../components/ui";
import {
  formatDate,
  formatDateTime,
  formatFixed,
  formatMinutes,
  formatQuantity,
} from "../../format";
import { t } from "../../strings";
import { colors, radius } from "../../theme";

const m = t.mg;

/** QC'de bu kadar saatten uzun bekleyen numune "Dikkat gerektirenler"e girer (web ile aynı). */
const QC_WAIT_WARNING_HOURS = 24;

const hoursText = (value: string | null) => (value === null ? "—" : m.hours(formatFixed(value, 1)));
const pctText = (value: string | null) => (value === null ? "—" : `%${formatFixed(value, 2)}`);
const number = (value: string | number) => formatQuantity(String(value));

/** Bekleme / gecikme: iki günden kısası saat (10 saatin altında bir ondalık), uzunu gün. */
export function waitText(value: string | null): string {
  if (value === null) return "—";
  const hours = Number(value);
  if (hours >= 48) return m.days(String(Math.round(hours / 24)));
  return m.hours(
    hours < 10 ? formatQuantity(String(Math.round(hours * 10) / 10)) : String(Math.round(hours)),
  );
}

// --- ortak parçalar ---------------------------------------------------------------------------

type Tone = "danger" | "warning" | undefined;

function Stat({
  label,
  value,
  detail,
  tone,
  testID,
}: {
  label: string;
  value: string | number;
  detail?: string;
  tone?: Tone;
  testID?: string;
}) {
  return (
    <View style={styles.stat} testID={testID}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text
        style={[
          styles.statValue,
          tone === "danger" && styles.danger,
          tone === "warning" && styles.warning,
        ]}
      >
        {value}
      </Text>
      {detail ? <Text style={styles.muted}>{detail}</Text> : null}
    </View>
  );
}

function StatGrid({ children }: { children: ReactNode }) {
  return <View style={styles.grid}>{children}</View>;
}

function Section({
  title,
  children,
  testID,
}: {
  title: string;
  children: ReactNode;
  testID?: string;
}) {
  return (
    <Card style={styles.section} testID={testID}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </Card>
  );
}

/** Tablo satırının telefon karşılığı: başlık, alt satırlar, sağda değer ya da rozet. */
function Row({
  title,
  lines = [],
  right,
  badge,
  badgeTone,
}: {
  title: string;
  lines?: (string | null | undefined | false)[];
  right?: string;
  badge?: string;
  badgeTone?: "danger" | "neutral";
}) {
  return (
    <View style={styles.row}>
      <View style={styles.flex}>
        <Text style={styles.rowTitle}>{title}</Text>
        {lines.filter(Boolean).map((line, i) => (
          <Text key={i} style={styles.muted}>
            {line as string}
          </Text>
        ))}
      </View>
      {right ? <Text style={styles.rowRight}>{right}</Text> : null}
      {badge ? (
        <View style={[styles.badge, badgeTone === "danger" && styles.badgeDanger]}>
          <Text style={[styles.badgeText, badgeTone === "danger" && styles.danger]}>{badge}</Text>
        </View>
      ) : null}
    </View>
  );
}

function None() {
  return <Text style={styles.muted}>{m.none}</Text>;
}

function More({ total, shown }: { total: number; shown: number }) {
  return total > shown ? <Text style={styles.muted}>{m.more(total - shown)}</Text> : null;
}

// --- yönetim ----------------------------------------------------------------------------------

function periodText(period: ProductionPeriod) {
  if (period.bulk.length === 0) return "0";
  return period.bulk.map((b) => `${formatFixed(b.quantity, 0)} ${b.unit}`).join(" + ");
}

function batchCount(period: ProductionPeriod) {
  return period.bulk.reduce((sum, b) => sum + b.batches, 0);
}

function ApprovalCard({
  icon,
  title,
  value,
  detail,
  waiting,
  testID,
}: {
  icon: IconName;
  title: string;
  value: string;
  detail?: string;
  waiting: boolean;
  testID: string;
}) {
  return (
    <View style={[styles.approval, waiting && styles.approvalWaiting]} testID={testID}>
      <View style={styles.approvalIcon}>
        <Ionicons name={icon} size={20} color={waiting ? colors.warning : colors.muted} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.statLabel}>{title}</Text>
        <Text style={styles.approvalValue}>{value}</Text>
        {detail ? <Text style={styles.muted}>{detail}</Text> : null}
      </View>
    </View>
  );
}

function Approvals({ data }: { data: ManagementDashboard }) {
  const { conditional_acceptance: decisions, purchase_orders: orders } = data.approvals;
  const { hse } = data;
  // TL toplamı yalnızca tutar görebilene döner (D-15); diğer rollerde yalnızca sayı.
  const orderDetail = !orders.count
    ? m.nothingWaiting
    : orders.total_try === null
      ? undefined
      : `${formatFixed(orders.total_try, 2)} TL`;
  return (
    <View style={styles.stack}>
      <ApprovalCard
        icon="flask-outline"
        title={m.conditionalAcceptance}
        value={m.decisions(decisions.count)}
        detail={
          decisions.count
            ? m.oldestWaiting(waitText(decisions.oldest_wait_hours))
            : m.nothingWaiting
        }
        waiting={decisions.count > 0}
        testID="approval-conditional"
      />
      <ApprovalCard
        icon="cart-outline"
        title={m.purchaseApproval}
        value={m.orders(orders.count)}
        detail={orderDetail}
        waiting={orders.count > 0}
        testID="approval-purchase"
      />
      <ApprovalCard
        icon="medkit-outline"
        title={m.openIncidents}
        value={m.incidentCount(hse.open_incidents)}
        detail={m.incidentSummary(hse.days, hse.incidents, hse.injuries)}
        waiting={hse.open_incidents > 0}
        testID="approval-hse"
      />
    </View>
  );
}

type Severity = "critical" | "warning";

export function attentionItems(data: ManagementDashboard): { severity: Severity; text: string }[] {
  const { critical_stock: stock, expiring_lots: lots, hse, tasks, maintenance } = data;
  const items: { severity: Severity; text: string }[] = [];
  const add = (condition: unknown, severity: Severity, text: string) => {
    if (condition) items.push({ severity, text });
  };
  add(stock.count, "critical", m.attn.criticalStock(stock.count));
  add(lots.expired_count, "critical", m.attn.expiredLots(lots.expired_count));
  add(hse.injuries, "critical", m.attn.injuries(hse.injuries, hse.days));
  const longest = tasks.by_role
    .filter((r) => r.max_delay_hours !== null)
    .sort((a, b) => Number(b.max_delay_hours) - Number(a.max_delay_hours))[0];
  add(
    tasks.overdue_total,
    "warning",
    m.attn.overdueTasks(
      tasks.overdue_total,
      longest ? `${waitText(longest.max_delay_hours)} (${longest.label})` : "",
    ),
  );
  add(data.shipping.late_orders, "warning", m.attn.lateOrders(data.shipping.late_orders));
  add(maintenance.open_downtimes, "warning", m.attn.downtimes(maintenance.open_downtimes));
  add(maintenance.overdue_plans, "warning", m.attn.overduePlans(maintenance.overdue_plans));
  const qcWait = data.qc_pending.max_wait_hours;
  add(
    qcWait !== null && Number(qcWait) >= QC_WAIT_WARNING_HOURS,
    "warning",
    m.attn.qcWait(waitText(qcWait)),
  );
  return items;
}

function AttentionList({ data }: { data: ManagementDashboard }) {
  const items = attentionItems(data);
  if (items.length === 0) {
    return (
      <View style={styles.attention} testID="attention-ok">
        <Ionicons name="checkmark-circle" size={20} color={colors.accent} />
        <Text style={styles.body}>{m.allClear}</Text>
      </View>
    );
  }
  return (
    <View style={styles.stack}>
      {items.map((item) => (
        <View key={item.text} style={styles.attention} testID={`attention-${item.severity}`}>
          <Ionicons
            name={item.severity === "critical" ? "alert-circle" : "warning"}
            size={20}
            color={item.severity === "critical" ? colors.danger : colors.warning}
          />
          <View style={styles.flex}>
            <Text
              style={[
                styles.statLabel,
                item.severity === "critical" ? styles.danger : styles.warning,
              ]}
            >
              {m.severity[item.severity]}
            </Text>
            <Text style={styles.body}>{item.text}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Seçilebilir seriler: her dökme birimi ve mamul adedi; birimler karışmaz (web ile aynı). */
function seriesOptions(daily: DailyOutput[]) {
  const totals = new Map<string, number>();
  daily.forEach((d) =>
    d.bulk.forEach((b) => totals.set(b.unit, (totals.get(b.unit) ?? 0) + Number(b.quantity))),
  );
  const bulk = [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([unit]) => unit);
  return [
    ...bulk.map((unit) => ({ key: unit, label: m.bulkSeries(unit) })),
    { key: "", label: m.unitsSeries },
  ];
}

function seriesValue(day: DailyOutput, key: string): number {
  if (!key) return day.units;
  return Number(day.bulk.find((b) => b.unit === key)?.quantity ?? 0);
}

function DailyChart({ daily }: { daily: DailyOutput[] }) {
  const options = seriesOptions(daily);
  const [series, setSeries] = useState(options[0].key);
  const key = options.some((o) => o.key === series) ? series : options[0].key;
  const values = daily.map((d) => seriesValue(d, key));
  const max = Math.max(0, ...values);
  const total = values.reduce((a, b) => a + b, 0);
  return (
    <Section title={m.daily(daily.length)} testID="daily-chart">
      {options.length > 1 ? (
        <View style={styles.chips}>
          {options.map((o) => (
            <Chip
              key={o.key || "units"}
              label={o.label}
              selected={o.key === key}
              onPress={() => setSeries(o.key)}
            />
          ))}
        </View>
      ) : null}
      {total === 0 ? (
        <Text style={styles.muted}>{m.noOutput}</Text>
      ) : (
        <>
          <View style={styles.chart}>
            {values.map((value, i) => (
              <View key={daily[i].date} style={styles.barSlot}>
                <View
                  style={[styles.bar, { height: `${max ? Math.max((value / max) * 100, 2) : 0}%` }]}
                />
              </View>
            ))}
          </View>
          <View style={styles.chartAxis}>
            <Text style={styles.muted}>{formatDate(daily[0]?.date)}</Text>
            <Text style={styles.muted}>{formatDate(daily[daily.length - 1]?.date)}</Text>
          </View>
          <Text style={styles.body}>{m.periodTotal(formatFixed(total, 0))}</Text>
        </>
      )}
    </Section>
  );
}

function Pipeline({ label, counts }: { label: string; counts: StatusCount[] }) {
  const open = counts.filter((c) => c.count > 0);
  return (
    <View style={styles.pipeline}>
      <Text style={styles.rowTitle}>{label}</Text>
      {open.length === 0 ? (
        <Text style={styles.muted}>{m.noOpenOrders}</Text>
      ) : (
        <View style={styles.chips}>
          {open.map((c) => (
            <View key={c.status} style={styles.badge}>
              <Text style={styles.badgeText}>{`${c.label} ${c.count}`}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

export function ManagementView({ data, user }: { data: ManagementDashboard; user: CurrentUser }) {
  const { production: output, qc_pending: qc, shipping, scrap, maintenance } = data;
  const { critical_stock: critical, expiring_lots: expiring, open_orders: orders } = data;
  const pieces = (units: number) => m.pieces(number(units));
  const mine =
    can(user, "quality.conditional", "approve") || can(user, "purchasing.over_limit", "approve");
  return (
    <View style={styles.stack}>
      <Section title={mine ? m.approvalsMine : m.approvalsOthers}>
        <Approvals data={data} />
      </Section>
      <Section title={m.attention}>
        <AttentionList data={data} />
      </Section>
      <Section title={m.today}>
        <StatGrid>
          <Stat
            label={m.bulkProduction}
            value={periodText(output.today)}
            detail={m.weekTotal(periodText(output.week))}
          />
          <Stat
            label={m.finished}
            value={pieces(output.today.units)}
            detail={m.weekTotal(pieces(output.week.units))}
          />
          <Stat
            label={m.dispatched}
            value={m.shipments(shipping.dispatched_today)}
            detail={m.lateOrderCount(shipping.late_orders)}
          />
          <Stat
            label={m.qcPending}
            value={m.lots(qc.lot_count)}
            detail={
              qc.lot_count
                ? m.waitSummary(waitText(qc.avg_wait_hours), waitText(qc.max_wait_hours))
                : m.noSamples
            }
          />
        </StatGrid>
      </Section>
      {data.daily.length ? <DailyChart daily={data.daily} /> : null}
      {data.stock_value ? (
        <Section title={m.stockValue} testID="stock-value">
          <Text style={styles.big}>{`${formatFixed(data.stock_value.total, 2)} TL`}</Text>
          {[...data.stock_value.by_type]
            .sort((a, b) => Number(b.value) - Number(a.value))
            .map((row) => (
              <Row
                key={row.material_type}
                title={m.materialType[row.material_type] ?? row.material_type}
                right={`${formatFixed(row.value, 2)} TL`}
              />
            ))}
          {data.stock_value.has_uncosted ? <Text style={styles.muted}>{m.uncosted}</Text> : null}
        </Section>
      ) : null}
      <Section title={m.lossTitle(scrap.days)}>
        <StatGrid>
          <Stat
            label={m.scrap}
            value={pctText(scrap.rate)}
            detail={m.scrapDetail(number(scrap.scrap_units), number(scrap.good_units))}
          />
          <Stat
            label={m.downtime}
            value={formatMinutes(maintenance.downtime_minutes)}
            detail={`${m.openWorkOrders(maintenance.open_work_orders)} · ${m.overduePlans(maintenance.overdue_plans)}`}
          />
        </StatGrid>
      </Section>
      <Section title={m.workload}>
        {data.tasks.by_role.length === 0 ? <None /> : null}
        {data.tasks.by_role.map((r) => (
          <Row
            key={r.role}
            title={r.label}
            lines={[
              `${m.openTasks}: ${r.open} · ${m.overdue}: ${r.overdue}`,
              r.max_delay_hours !== null && `${m.maxDelay}: ${waitText(r.max_delay_hours)}`,
            ]}
            badge={r.overdue ? String(r.overdue) : undefined}
            badgeTone="danger"
          />
        ))}
      </Section>
      <Section title={m.openOrders}>
        <Pipeline label={m.productionOrders} counts={orders.production} />
        <Pipeline label={m.fillingOrders} counts={orders.filling} />
        <Pipeline label={m.salesOrders} counts={orders.sales} />
      </Section>
      <Section title={m.criticalStock}>
        {critical.items.length === 0 ? <None /> : null}
        {critical.items.map((item) => (
          <Row
            key={item.material_id}
            title={item.material}
            lines={[
              m.stockLine(
                `${number(item.stock)} ${item.unit}`,
                `${number(item.min_stock)} ${item.unit}`,
              ),
            ]}
          />
        ))}
        <More total={critical.count} shown={critical.items.length} />
      </Section>
      <Section title={m.expiringLots(expiring.days)}>
        {expiring.expired_count > 0 ? (
          <Text style={[styles.body, styles.danger]}>{m.expiredCount(expiring.expired_count)}</Text>
        ) : null}
        {expiring.items.length === 0 ? <None /> : null}
        {expiring.items.map((lot) => (
          <Row
            key={lot.lot_id}
            title={lot.lot_no}
            lines={[
              lot.material,
              m.expiryLine(formatDate(lot.expiry_date), lot.days_left),
              lot.status,
            ]}
            right={`${number(lot.quantity)} ${lot.unit}`}
          />
        ))}
        <More total={expiring.count} shown={expiring.items.length} />
      </Section>
    </View>
  );
}

// --- depo -------------------------------------------------------------------------------------

function QueueSection({ title, orders }: { title: string; orders: QueueOrder[] }) {
  return (
    <Section title={title}>
      {orders.length === 0 ? <None /> : null}
      {orders.map((o) => (
        <Row
          key={o.id}
          title={o.number}
          lines={[o.product ?? o.customer, m.planned(formatDate(o.planned_date)), o.status_display]}
          badge={o.late ? m.late : undefined}
          badgeTone="danger"
        />
      ))}
    </Section>
  );
}

export function WarehouseView({ data }: { data: WarehouseDashboard }) {
  return (
    <View style={styles.stack}>
      <Card>
        <StatGrid>
          <Stat
            label={m.depoTasks}
            value={data.tasks.open}
            detail={m.overdueCount(data.tasks.overdue)}
            tone={data.tasks.overdue ? "danger" : undefined}
          />
          <Stat label={m.draftReceipts} value={data.draft_receipts} />
          <Stat label={m.expiringLots(30)} value={data.expiring_lot_count} />
          <Stat label={m.criticalStock} value={data.critical_stock_count} />
        </StatGrid>
      </Card>
      <QueueSection title={m.productionPrep} orders={data.production_prep} />
      <QueueSection title={m.fillingPrep} orders={data.filling_prep} />
      <QueueSection title={m.shipmentPicking} orders={data.shipment_picking} />
    </View>
  );
}

// --- laboratuvar ------------------------------------------------------------------------------

export function LabView({ data }: { data: LabDashboard }) {
  const month = data.last_30_days;
  return (
    <View style={styles.stack}>
      <Card>
        <StatGrid>
          <Stat
            label={m.qcPending}
            value={m.samples(data.summary.sample_count)}
            detail={m.lots(data.summary.lot_count)}
          />
          <Stat
            label={m.avgWait}
            value={hoursText(data.summary.avg_wait_hours)}
            detail={m.maxWaitLine(hoursText(data.summary.max_wait_hours))}
          />
          <Stat label={m.decidedToday} value={data.decided_today} />
          <Stat
            label={m.rejection30}
            value={pctText(month.rejection_rate)}
            detail={m.rejectionDetail(month.rejected, month.decided)}
          />
        </StatGrid>
        {data.by_stage.length > 0 ? (
          <View style={styles.chips}>
            <Text style={styles.statLabel}>{`${m.byStage}:`}</Text>
            {data.by_stage.map((s) => (
              <View key={s.stage} style={styles.badge}>
                <Text style={styles.badgeText}>{`${s.label}: ${s.count}`}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </Card>
      <Section title={m.sampleQueue}>
        {data.queue.length === 0 ? <None /> : null}
        {data.queue.map((s) => (
          <Row
            key={s.id}
            title={s.number}
            lines={[`${s.lot_no} · ${s.material}`, `${s.stage} · ${s.status_display}`]}
            right={hoursText(s.wait_hours)}
          />
        ))}
        {data.queue_truncated ? <Text style={styles.muted}>{m.queueTruncated}</Text> : null}
      </Section>
    </View>
  );
}

// --- üretim -----------------------------------------------------------------------------------

export function ProductionView({ data }: { data: ProductionDashboard }) {
  const { output } = data;
  return (
    <View style={styles.stack}>
      <Card>
        <StatGrid>
          <Stat
            label={`${m.bulkOutput} — ${m.today}`}
            value={periodText(output.today)}
            detail={m.batches(batchCount(output.today))}
          />
          <Stat
            label={`${m.bulkOutput} — ${m.thisWeek}`}
            value={periodText(output.week)}
            detail={m.batches(batchCount(output.week))}
          />
          <Stat
            label={`${m.units} — ${m.today}`}
            value={number(output.today.units)}
            detail={m.runs(output.today.runs ?? 0)}
          />
          <Stat
            label={`${m.units} — ${m.thisWeek}`}
            value={number(output.week.units)}
            detail={m.runs(output.week.runs ?? 0)}
          />
        </StatGrid>
      </Card>
      <Text style={styles.heading}>{m.tanks}</Text>
      {data.tanks.map((tank) => {
        const fill = tank.fill_pct === null ? null : Math.min(Number(tank.fill_pct), 100);
        return (
          <Card key={tank.id} style={styles.section} testID={`tank-${tank.id}`}>
            <View style={styles.rowTop}>
              <Text style={styles.rowTitle}>{tank.code}</Text>
              <View style={[styles.badge, tank.state === "IN_BATCH" && styles.badgeAccent]}>
                <Text style={styles.badgeText}>{tank.state_display}</Text>
              </View>
            </View>
            <Text style={styles.muted}>{tank.name}</Text>
            {fill !== null ? (
              <>
                <Text style={styles.muted}>
                  {m.fill(
                    formatFixed(tank.fill_pct, 0),
                    number(tank.capacity ?? "0"),
                    tank.capacity_unit,
                  )}
                </Text>
                <View style={styles.track}>
                  <View style={[styles.progress, { width: `${fill}%` }]} />
                </View>
              </>
            ) : null}
            {tank.downtime ? (
              <Text style={[styles.body, styles.danger]}>
                {m.tankDown(tank.downtime.reason_display, formatDateTime(tank.downtime.started_at))}
              </Text>
            ) : null}
            {tank.batch ? (
              <Text style={styles.body}>
                {`${tank.batch.batch_no} · ${tank.batch.product} · ${m.running(formatFixed(tank.batch.running_hours, 1))}`}
              </Text>
            ) : null}
            {tank.contents.map((c) => (
              <Text key={c.lot_no} style={styles.body}>
                {`${c.lot_no}: ${number(c.quantity)} ${c.unit} (${c.lot_status})`}
              </Text>
            ))}
          </Card>
        );
      })}
      <Section title={m.activeOrders}>
        {data.orders.length === 0 ? <None /> : null}
        {data.orders.map((o) => (
          <Row
            key={o.id}
            title={o.number}
            lines={[o.product, `${o.equipment} · ${m.planned(formatDate(o.planned_date))}`]}
            badge={o.status_display}
          />
        ))}
      </Section>
    </View>
  );
}

// --- sevkiyat ---------------------------------------------------------------------------------

export function ShippingView({ data }: { data: ShippingDashboard }) {
  return (
    <View style={styles.stack}>
      <Card>
        <StatGrid>
          {data.status_counts.map((c) => (
            <Stat key={c.status} label={c.label} value={c.count} />
          ))}
          <Stat label={m.dispatchedToday} value={data.dispatched_today} />
          <Stat label={m.waitingOrders} value={data.waiting_orders} />
          <Stat
            label={m.shortageOrders}
            value={data.shortage_orders}
            tone={data.shortage_orders ? "warning" : undefined}
          />
          <Stat
            label={m.lateOrders}
            value={data.late_orders.length}
            tone={data.late_orders.length ? "danger" : undefined}
          />
        </StatGrid>
      </Card>
      <Section title={m.todaysShipments}>
        {data.today.length === 0 ? <None /> : null}
        {data.today.map((s) => (
          <Row
            key={s.id}
            title={s.number}
            lines={[
              s.customer,
              `${s.order_number}${s.vehicle_plate ? ` · ${s.vehicle_plate}` : ""}`,
            ]}
            badge={s.status_display}
          />
        ))}
      </Section>
      <Section title={m.lateOrders}>
        {data.late_orders.length === 0 ? <None /> : null}
        {data.late_orders.map((o) => (
          <Row
            key={o.id}
            title={o.number}
            lines={[
              o.customer,
              m.requested(formatDate(o.requested_delivery_date)),
              o.status_display,
            ]}
            badge={m.daysLate(o.days_late) || undefined}
            badgeTone="danger"
          />
        ))}
      </Section>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stack: { gap: 12 },
  section: { gap: 10 },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: "700" },
  heading: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  stat: { width: "47%", gap: 2 },
  statLabel: { color: colors.muted, fontSize: 12, fontWeight: "700", textTransform: "uppercase" },
  statValue: { color: colors.text, fontSize: 20, fontWeight: "700" },
  big: { color: colors.text, fontSize: 26, fontWeight: "700" },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  danger: { color: colors.danger },
  warning: { color: colors.warning },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rowTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  rowTitle: { color: colors.text, fontSize: 15, fontWeight: "700" },
  rowRight: { color: colors.text, fontSize: 15, fontWeight: "700" },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHigh,
  },
  badgeAccent: { backgroundColor: colors.accentSoft },
  badgeDanger: { backgroundColor: colors.dangerBg },
  badgeText: { color: colors.text, fontSize: 12, fontWeight: "600" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  approval: {
    flexDirection: "row",
    gap: 12,
    padding: 12,
    borderRadius: 20,
    backgroundColor: colors.glass,
  },
  approvalWaiting: { backgroundColor: colors.warningBg },
  approvalIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  approvalValue: { color: colors.text, fontSize: 18, fontWeight: "700" },
  attention: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  pipeline: { gap: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border },
  chart: { flexDirection: "row", alignItems: "flex-end", height: 120, gap: 3 },
  barSlot: { flex: 1, height: "100%", justifyContent: "flex-end" },
  bar: { backgroundColor: colors.accent, borderRadius: 3 },
  chartAxis: { flexDirection: "row", justifyContent: "space-between" },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceHigh },
  progress: { height: 8, borderRadius: 4, backgroundColor: colors.accent },
});
