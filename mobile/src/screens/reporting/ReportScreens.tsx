// Raporlar (web'deki Panolar ve raporlar > Raporlar ve İndirmeler): rapor seç, süz, ekranda gör;
// Excel ya da PDF al (paylaşım penceresi). Büyük rapor arka planda hazırlanır, İndirmeler'den
// alınır. Panolar A10'da (DashboardsScreen).
import { useCallback, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { searchRecords, type MasterEndpoint, type MasterRecord } from "../../api/masterdata";
import {
  downloadJob,
  exportReport,
  getReport,
  listJobs,
  listReports,
  type ColumnKind,
  type JobStatus,
  type ReportInfo,
  type ReportParams,
  type ReportValue,
} from "../../api/reporting";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Field, Notice, Success } from "../../components/ui";
import {
  formatDate,
  formatDateTime,
  formatFixed,
  formatQuantity,
  parseDate,
  todayIso,
} from "../../format";
import { t } from "../../strings";
import { useFileShare } from "../../useFileShare";
import { useLoad } from "../../useLoad";
import { usePaged } from "../../usePaged";
import { styles } from "../maintenance/shared";
import { Badge } from "../quality/badges";

const r = t.rp;
type Lost = (error: unknown) => void;

const CHOICES: Record<string, { value: string; label: string }[]> = {
  material_type: [
    { value: "RAW", label: "Hammadde" },
    { value: "PACKAGING", label: "Ambalaj" },
    { value: "BULK", label: "Dökme" },
    { value: "FINISHED", label: "Mamul" },
  ],
  lot_status: [
    { value: "QUARANTINE", label: "Karantina" },
    { value: "RELEASED", label: "Serbest" },
    { value: "REJECTED", label: "Reddedildi" },
    { value: "BLOCKED", label: "Bloke" },
  ],
  movement_type: [
    { value: "OPENING", label: "Açılış" },
    { value: "RECEIPT", label: "Mal kabul" },
    { value: "ISSUE_PRODUCTION", label: "Üretime çıkış" },
    { value: "PRODUCTION_OUTPUT", label: "Üretimden giriş" },
    { value: "TRANSFER_OUT", label: "Transfer çıkışı" },
    { value: "TRANSFER_IN", label: "Transfer girişi" },
    { value: "ADJUSTMENT", label: "Sayım düzeltme" },
    { value: "SCRAP", label: "Fire / imha" },
    { value: "SHIPMENT", label: "Sevkiyat" },
    { value: "RETURN", label: "İade" },
    { value: "REVERSAL", label: "Ters kayıt" },
  ],
  stage: [
    { value: "INCOMING", label: "Giriş" },
    { value: "IN_PROCESS", label: "Şarj sırasında" },
    { value: "FINAL", label: "Son kontrol" },
    { value: "RETURN", label: "İade" },
  ],
  decision: [
    { value: "RELEASE", label: "Serbest" },
    { value: "REJECT", label: "Ret" },
    { value: "REWORK", label: "Yeniden işleme" },
    { value: "CONDITIONAL_RELEASE", label: "Şartlı kabul" },
  ],
  role: [
    { value: "yonetim", label: "Yönetim" },
    { value: "planlama", label: "Planlama" },
    { value: "depo", label: "Depo" },
    { value: "uretim", label: "Üretim" },
    { value: "laboratuvar", label: "Laboratuvar" },
    { value: "dolum", label: "Dolum" },
    { value: "sevkiyat", label: "Sevkiyat" },
    { value: "satin_alma", label: "Satın Alma" },
  ],
};

const RELATIONS: Record<string, MasterEndpoint> = {
  material: "materials",
  warehouse: "warehouses",
  location: "locations",
  customer: "customers",
  equipment: "equipment",
};

const DATES = new Set(["date_from", "date_to"]);

/** Web'deki biçimle hücre metni. */
export function formatValue(value: ReportValue, kind: ColumnKind): string {
  if (value === null || value === "") return "";
  switch (kind) {
    case "number":
      return formatQuantity(String(value));
    case "money":
      return formatFixed(value as string | number, 2);
    case "percent":
    case "duration":
      return formatFixed(value as string | number, 2);
    case "date":
      return formatDate(String(value));
    case "datetime":
      return formatDateTime(String(value));
    case "boolean":
      return value ? r.yes : r.no;
    default:
      return String(value);
  }
}

function daysAgo(days: number, today: string): string {
  const date = new Date(`${today}T12:00:00`);
  date.setDate(date.getDate() - (days - 1));
  const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function defaultParams(report: ReportInfo, today = todayIso()): ReportParams {
  if (!report.default_days || !report.filters.includes("date_from")) return {};
  return { date_from: daysAgo(report.default_days, today), date_to: today };
}

export function ReportsScreen({
  onBack,
  onSessionLost,
}: {
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const list = useLoad(listReports, onSessionLost);
  const [code, setCode] = useState<string | null>(null);
  const reports = list.data ?? [];
  const report = reports.find((item) => item.code === code) ?? reports[0];
  return (
    <Screen
      title={r.title}
      subtitle={report?.title ?? r.title}
      onBack={onBack}
      refreshing={list.loading}
      onRefresh={list.reload}
    >
      {list.error ? <Notice tone="error">{list.error}</Notice> : null}
      {list.data && reports.length === 0 ? <Text style={styles.muted}>{r.noReport}</Text> : null}
      <View style={styles.chips}>
        {reports.map((item) => (
          <Chip
            key={item.code}
            label={item.title}
            selected={report?.code === item.code}
            onPress={() => setCode(item.code)}
            testID={`rp-report-${item.code}`}
          />
        ))}
      </View>
      {report ? (
        <>
          {report.description ? <Text style={styles.muted}>{report.description}</Text> : null}
          <ReportView key={report.code} report={report} onSessionLost={onSessionLost} />
        </>
      ) : null}
    </Screen>
  );
}

function ReportView({ report, onSessionLost }: { report: ReportInfo; onSessionLost: Lost }) {
  const [params, setParams] = useState<ReportParams>(() => defaultParams(report));
  const [editing, setEditing] = useState(false);
  // Her sayfa bir yanıttır; satırlar birleştirilir.
  const fetchPage = useCallback(
    async (page: number) => {
      const data = await getReport(report.code, params, page);
      return {
        count: data.count,
        next: page * 50 < data.count ? "next" : null,
        previous: null,
        results: [data],
      };
    },
    [report.code, params],
  );
  const pages = usePaged(fetchPage, onSessionLost);
  const file = useFileShare(onSessionLost, r.jobStarted);
  const first = pages.rows[0];
  const rows = pages.rows.flatMap((page) => page.results);
  const active = report.filters.filter((name) => params[name]);
  return (
    <>
      <Button
        title={r.filters}
        icon="filter"
        variant="secondary"
        onPress={() => setEditing(true)}
        testID="rp-filters"
      />
      {active.length ? (
        <Text style={styles.muted}>
          {active
            .map((name) => `${r.filter_[name] ?? name}: ${filterText(name, params)}`)
            .join(" · ")}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <Button
          title={t.files.excel}
          icon="share-outline"
          variant="secondary"
          loading={file.busy === "xlsx"}
          onPress={() => void file.share("xlsx", () => exportReport(report.code, "xlsx", params))}
          testID="rp-xlsx"
        />
        <Button
          title={t.files.pdf}
          icon="share-outline"
          variant="secondary"
          loading={file.busy === "pdf"}
          onPress={() => void file.share("pdf", () => exportReport(report.code, "pdf", params))}
          testID="rp-pdf"
        />
      </View>
      {file.error ? <Notice tone="error">{file.error}</Notice> : null}
      {file.message ? <Success>{file.message}</Success> : null}
      {pages.error ? <Notice tone="error">{pages.error}</Notice> : null}
      {first ? (
        <>
          <Text style={styles.muted}>
            {[
              r.rows(first.count),
              first.count > first.sync_limit ? r.backgroundHint(first.sync_limit) : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
          {first.summary.length ? (
            <Card style={styles.card} testID="rp-summary">
              {first.summary.map((item) => (
                <Text key={item.key} style={styles.body}>
                  {`${item.label}: ${formatValue(item.value, item.kind) || "—"}`}
                </Text>
              ))}
            </Card>
          ) : null}
          {first.count === 0 ? <Text style={styles.muted}>{r.none}</Text> : null}
          {rows.map((row, index) => {
            const [head, ...rest] = first.columns;
            return (
              <Card key={index} style={styles.card} testID={`rp-row-${index}`}>
                {head ? (
                  <Text style={styles.title}>{formatValue(row[head.key] ?? null, head.kind)}</Text>
                ) : null}
                {rest.map((column) => {
                  const text = formatValue(row[column.key] ?? null, column.kind);
                  return text ? (
                    <Text key={column.key} style={styles.body}>
                      <Text style={styles.muted}>{`${column.label}: `}</Text>
                      {text}
                    </Text>
                  ) : null;
                })}
              </Card>
            );
          })}
          {pages.hasMore ? (
            <Button
              title={r.more}
              variant="secondary"
              loading={pages.loading}
              onPress={pages.more}
              testID="rp-more"
            />
          ) : null}
        </>
      ) : null}
      {editing ? (
        <FilterSheet
          report={report}
          params={params}
          onApply={(next) => {
            setParams(next);
            setEditing(false);
          }}
          onClose={() => setEditing(false)}
        />
      ) : null}
    </>
  );
}

/** Süzgeç özeti: ilişki alanında seçilen kaydın adı (`<ad>__label`), tarih GG.AA.YYYY. */
function filterText(name: string, params: ReportParams): string {
  const value = params[name] ?? "";
  if (DATES.has(name)) return formatDate(value);
  if (CHOICES[name]) return CHOICES[name].find((choice) => choice.value === value)?.label ?? value;
  return params[`${name}__label`] ?? value;
}

function FilterSheet({
  report,
  params,
  onApply,
  onClose,
}: {
  report: ReportInfo;
  params: ReportParams;
  onApply: (params: ReportParams) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<ReportParams>(() => {
    const next = { ...params };
    for (const name of DATES) if (next[name]) next[name] = formatDate(next[name]);
    return next;
  });
  const [picking, setPicking] = useState<string | null>(null);
  const [error, setError] = useState("");
  const set = (name: string, value: string | undefined) =>
    setDraft((current) => ({ ...current, [name]: value }));
  const search = useMemo(
    () => (picking ? (query: string) => searchRecords(RELATIONS[picking], query) : null),
    [picking],
  );

  function apply() {
    const next: ReportParams = {};
    for (const name of report.filters) {
      const value = draft[name]?.trim();
      if (!value) continue;
      if (DATES.has(name)) {
        const iso = parseDate(value);
        if (!iso) return setError(t.so.invalidDate(r.filter_[name]));
        next[name] = iso;
      } else if (name === "expiring_days") {
        if (!/^\d+$/.test(value)) return setError(t.cst.invalidNumber(r.filter_[name]));
        next[name] = value;
      } else {
        next[name] = value;
        if (RELATIONS[name] && draft[`${name}__label`])
          next[`${name}__label`] = draft[`${name}__label`];
      }
    }
    onApply(next);
  }

  return (
    <>
      <Sheet
        visible={picking === null}
        title={r.filters}
        onClose={onClose}
        testID="rp-filter-sheet"
      >
        {report.filters.map((name) => {
          const label = r.filter_[name] ?? name;
          if (RELATIONS[name])
            return (
              <View key={name} style={styles.gap}>
                <PickerField
                  label={label}
                  value={draft[`${name}__label`] ?? (draft[name] ? draft[name] : r.all)}
                  onPress={() => setPicking(name)}
                  testID={`rp-f-${name}`}
                />
                {draft[name] ? (
                  <Button
                    title={r.clear}
                    variant="secondary"
                    onPress={() => {
                      set(name, undefined);
                      set(`${name}__label`, undefined);
                    }}
                    testID={`rp-f-${name}-clear`}
                  />
                ) : null}
              </View>
            );
          if (CHOICES[name])
            return (
              <View key={name} style={styles.gap}>
                <Text style={styles.label}>{label}</Text>
                <View style={styles.chips}>
                  <Chip
                    label={r.all}
                    selected={!draft[name]}
                    onPress={() => set(name, undefined)}
                    testID={`rp-f-${name}-all`}
                  />
                  {CHOICES[name].map((choice) => (
                    <Chip
                      key={choice.value}
                      label={choice.label}
                      selected={draft[name] === choice.value}
                      onPress={() => set(name, choice.value)}
                      testID={`rp-f-${name}-${choice.value}`}
                    />
                  ))}
                </View>
              </View>
            );
          return (
            <Field
              key={name}
              label={DATES.has(name) ? `${label} (GG.AA.YYYY)` : label}
              value={draft[name] ?? ""}
              onChangeText={(value) => set(name, value)}
              keyboardType={name === "expiring_days" ? "number-pad" : "default"}
              testID={`rp-f-${name}`}
            />
          );
        })}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button title={r.apply} onPress={apply} testID="rp-apply" />
      </Sheet>
      {search ? (
        <SearchPicker<MasterRecord>
          visible
          title={r.filter_[picking as string]}
          search={search}
          toItem={(item) => ({
            id: item.id,
            title: String(item.code ?? ""),
            subtitle: String(item.name ?? ""),
          })}
          onPick={(item) => {
            const name = picking as string;
            set(name, String(item.id));
            set(`${name}__label`, `${String(item.code ?? "")} - ${String(item.name ?? "")}`);
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
          testID="rp-picker"
        />
      ) : null}
    </>
  );
}

// --- indirmeler ---

const STATUS_TONE: Record<JobStatus, "neutral" | "accent" | "warning" | "danger"> = {
  QUEUED: "neutral",
  RUNNING: "warning",
  DONE: "accent",
  FAILED: "danger",
  EXPIRED: "neutral",
};

export function JobsScreen({ onBack, onSessionLost }: { onBack: () => void; onSessionLost: Lost }) {
  const [page, setPage] = useState(1);
  const load = useCallback(() => listJobs(page), [page]);
  const [running, setRunning] = useState(false);
  // Hazırlanan iş varken liste 5 sn'de bir yenilenir.
  const first = useLoad(load, onSessionLost, running ? 5000 : undefined);
  const data = first.data;
  const nowRunning = (data?.results ?? []).some(
    (job) => job.status === "QUEUED" || job.status === "RUNNING",
  );
  if (data && nowRunning !== running) setRunning(nowRunning);
  const file = useFileShare(onSessionLost);
  const jobs = data?.results ?? [];
  return (
    <Screen
      title={r.jobs}
      subtitle={r.title}
      onBack={onBack}
      refreshing={first.loading}
      onRefresh={first.reload}
    >
      <Text style={styles.muted}>{r.jobsLead}</Text>
      {first.error ? <Notice tone="error">{first.error}</Notice> : null}
      {file.error ? <Notice tone="error">{file.error}</Notice> : null}
      {file.message ? <Success>{file.message}</Success> : null}
      {data && jobs.length === 0 ? <Text style={styles.muted}>{r.noJobs}</Text> : null}
      {jobs.map((job) => (
        <Card key={job.id} style={styles.card} testID={`rp-job-${job.id}`}>
          <View style={styles.badges}>
            <Text style={styles.title}>{job.title}</Text>
            <Badge text={job.file_format_display} tone="neutral" />
            <Badge text={job.status_display} tone={STATUS_TONE[job.status]} />
          </View>
          <Text style={styles.muted}>
            {[
              r.requested(formatDateTime(job.created_at)),
              job.row_count !== null ? r.rowCount(formatQuantity(String(job.row_count))) : "",
              job.expires_at ? r.expires(formatDateTime(job.expires_at)) : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
          {job.error ? <Text style={styles.danger}>{job.error}</Text> : null}
          {/* Yetkisi sonradan kaldırılan kişiye düğme çıkmaz (web'deki gibi). */}
          {job.can_download && !job.download_required?.length ? (
            <Button
              title={r.download}
              icon="share-outline"
              variant="secondary"
              loading={file.busy === String(job.id)}
              onPress={() => void file.share(String(job.id), () => downloadJob(job))}
              testID={`rp-job-download-${job.id}`}
            />
          ) : null}
        </Card>
      ))}
      <View style={styles.actions}>
        {page > 1 ? (
          <Button
            title={r.prev}
            variant="secondary"
            onPress={() => setPage(page - 1)}
            testID="rp-jobs-prev"
          />
        ) : null}
        {data?.next ? (
          <Button
            title={r.next}
            variant="secondary"
            onPress={() => setPage(page + 1)}
            testID="rp-jobs-next"
          />
        ) : null}
      </View>
    </Screen>
  );
}
