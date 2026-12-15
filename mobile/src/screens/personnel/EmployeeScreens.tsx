// Personel kartları (web'deki Personel > Personel kartları ve kart sayfası): liste, kart (görev,
// kimlik, iletişim, mezuniyet), düzenleme, işten ayrılış ve yeniden başlama, özlük belgeleri
// (yükleme, açma, kaldırma), geçmiş. Yazma "Personel kartları: Değiştirir".
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, Switch, Text, TextInput, View } from "react-native";
import { can } from "../../access";
import { ApiError, errorMessage, isUnauthenticated } from "../../api/client";
import {
  employeeHistory,
  getEmployee,
  listDepartments,
  listDocuments,
  listEmployees,
  listLinkableUsers,
  openDocument,
  reinstateEmployee,
  removeDocument,
  saveEmployee,
  terminateEmployee,
  uploadDocument,
  type DocumentKind,
  type Employee,
  type EmployeeDocument,
  type EmployeeInput,
  type LinkedUser,
  type UploadFile,
} from "../../api/personnel";
import type { CurrentUser, Paginated } from "../../api/types";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Empty, Field, Notice, Success } from "../../components/ui";
import { pickFile } from "../../files";
import { formatDate, formatDateTime, parseDate, todayIso } from "../../format";
import { colors } from "../../theme";
import { useFileShare } from "../../useFileShare";
import { useLoad } from "../../useLoad";
import { usePaged } from "../../usePaged";
import { listStyles } from "../filling/FillOrdersScreen";
import { styles } from "../maintenance/shared";
import { Badge } from "../quality/badges";
import { ConfirmSheet } from "../warehouse/DocActions";
import { MONTHS, pe, required } from "./strings";

type Lost = (error: unknown) => void;
const CARDS = "personnel.cards";

/** Yerel listeyi arama penceresinin beklediği sayfa biçimine çevirir. */
export function asPage<T>(results: T[]): Paginated<T> {
  return { count: results.length, next: null, previous: null, results };
}
const MAX_MB = 20;

export function EmployeeStatus({
  employee,
}: {
  employee: Pick<Employee, "is_active" | "termination_date">;
}) {
  if (employee.is_active) return <Badge text={pe.working} tone="accent" />;
  return (
    <Badge
      text={employee.termination_date ? pe.leftOn(formatDate(employee.termination_date)) : pe.left}
      tone="neutral"
    />
  );
}

/** Kayıt sonrası "Bordrosu mali müşavirde" uyarısı (web'deki bildirim). */
export function externalWarning(saved: Employee): string {
  const records = saved.payroll_external_records ?? [];
  if (!records.length) return "";
  const kept = saved.payroll_external_kept ?? [];
  const others = records.some((record) => !kept.some((month) => record.startsWith(`${month} `)));
  return pe.externalSwitched(records.join("; "), kept.join(", "), others);
}

function useRun(onSessionLost: Lost) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run<T>(
    call: () => Promise<T>,
    onError?: (err: unknown) => void,
  ): Promise<T | undefined> {
    setBusy(true);
    setError("");
    try {
      return await call();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else {
        setError(errorMessage(err));
        onError?.(err);
      }
      return undefined;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}

// --- liste ---

type Status = "active" | "left" | "all";
const STATUS_FILTER: Record<Status, boolean | undefined> = {
  active: true,
  left: false,
  all: undefined,
};

export function EmployeesScreen({
  user,
  onOpen,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onOpen: (id: number) => void;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("active");
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const departments = useLoad(listDepartments, onSessionLost);
  const fetchPage = useCallback(
    (page: number) =>
      listEmployees({
        page,
        search: search || undefined,
        department: department ?? undefined,
        is_active: STATUS_FILTER[status],
      }),
    [search, department, status],
  );
  const list = usePaged(fetchPage, onSessionLost);
  return (
    <Screen
      title={pe.cards}
      subtitle={pe.title}
      onBack={onBack}
      refreshing={list.loading}
      onRefresh={list.reload}
    >
      {can(user, CARDS, "change") ? (
        <Button
          title={pe.newEmployee}
          icon="person-add-outline"
          onPress={() => setCreating(true)}
          testID="pe-new"
        />
      ) : null}
      <Text style={styles.muted}>{pe.intro}</Text>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={pe.search}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        autoCorrect={false}
        style={listStyles.input}
        accessibilityLabel={pe.search}
        testID="pe-search"
      />
      <View style={styles.chips}>
        {(["active", "left", "all"] as Status[]).map((value) => (
          <Chip
            key={value}
            label={
              value === "active" ? pe.statusActive : value === "left" ? pe.statusLeft : pe.statusAll
            }
            selected={status === value}
            onPress={() => setStatus(value)}
            testID={`pe-status-${value}`}
          />
        ))}
      </View>
      {departments.data?.length ? (
        <View style={styles.chips}>
          <Chip
            label={pe.allDepartments}
            selected={department === null}
            onPress={() => setDepartment(null)}
            testID="pe-dept-all"
          />
          {departments.data.map((name) => (
            <Chip
              key={name}
              label={name}
              selected={department === name}
              onPress={() => setDepartment(name)}
              testID={`pe-dept-${name}`}
            />
          ))}
        </View>
      ) : null}
      {list.error ? <Notice tone="error">{list.error}</Notice> : null}
      {list.loaded && list.rows.length === 0 ? (
        <Empty icon="people-outline" text={pe.empty} />
      ) : null}
      {list.loaded && list.rows.length ? (
        <Text style={styles.muted}>{pe.count(list.count)}</Text>
      ) : null}
      {list.rows.map((employee) => (
        <Pressable
          key={employee.id}
          accessibilityRole="button"
          onPress={() => onOpen(employee.id)}
          testID={`pe-row-${employee.id}`}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <Card style={styles.card}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <View style={styles.badges}>
                  <Text style={styles.title}>{employee.full_name}</Text>
                  <EmployeeStatus employee={employee} />
                </View>
                <Text style={styles.muted}>
                  {[employee.employee_no, employee.department, employee.title]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
                {employee.phone || employee.hire_date ? (
                  <Text style={styles.muted}>
                    {[
                      employee.phone,
                      employee.hire_date ? `${pe.hireDate}: ${formatDate(employee.hire_date)}` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                ) : null}
                {employee.user_info ? (
                  <Text style={styles.muted}>{employee.user_info.username}</Text>
                ) : null}
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </View>
          </Card>
        </Pressable>
      ))}
      {list.hasMore ? (
        <Button
          title="Daha fazla"
          variant="secondary"
          loading={list.loading}
          onPress={list.more}
          testID="more"
        />
      ) : null}
      {creating ? (
        <EmployeeForm
          employee={null}
          onSaved={(saved) => {
            setCreating(false);
            onOpen(saved.id);
          }}
          onClose={() => setCreating(false)}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

// --- kart ---

function Info({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <Text style={styles.body}>
      <Text style={styles.muted}>{`${label}: `}</Text>
      {value}
    </Text>
  );
}

export function EmployeeScreen({
  id,
  user,
  onOpenAttendance,
  onBack,
  onSessionLost,
}: {
  id: number;
  user: CurrentUser;
  onOpenAttendance?: (month: string) => void;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const load = useCallback(() => getEmployee(id), [id]);
  const employee = useLoad(load, onSessionLost);
  const loadHistory = useCallback(() => employeeHistory(id), [id]);
  const history = useLoad(loadHistory, onSessionLost);
  const loadDocuments = useCallback(() => listDocuments(id), [id]);
  const documents = useLoad(loadDocuments, onSessionLost);
  const [open, setOpen] = useState<"edit" | "terminate" | "reinstate" | "upload" | null>(null);
  const [removing, setRemoving] = useState<EmployeeDocument | null>(null);
  const [done, setDone] = useState("");
  const [warning, setWarning] = useState("");
  const { busy, error, run } = useRun(onSessionLost);
  const file = useFileShare(onSessionLost);
  const writer = can(user, CARDS, "change");
  const doc = employee.data;
  const reload = () => {
    employee.reload();
    history.reload();
    documents.reload();
  };
  const finish = (message: string) => {
    setOpen(null);
    setRemoving(null);
    setDone(message);
    reload();
  };

  async function reinstate() {
    if (!doc) return;
    const saved = await run(() => reinstateEmployee(doc.id));
    if (saved) finish(pe.reinstated(doc.full_name));
  }

  return (
    <Screen
      title={doc?.full_name ?? pe.cards}
      subtitle={pe.title}
      onBack={onBack}
      refreshing={employee.loading}
      onRefresh={() => {
        setDone("");
        setWarning("");
        reload();
      }}
    >
      {employee.error ? <Notice tone="error">{employee.error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {warning ? <Notice tone="warning">{`${pe.externalTitle}. ${warning}`}</Notice> : null}
      {doc ? (
        <>
          <View style={styles.badges}>
            <EmployeeStatus employee={doc} />
          </View>
          {!doc.is_active && doc.user_info?.is_active ? (
            <Notice tone="warning">{pe.accountStillActive(doc.user_info.username)}</Notice>
          ) : null}
          {writer ? (
            <View style={styles.actions}>
              <Button
                title={pe.edit}
                variant="secondary"
                onPress={() => setOpen("edit")}
                testID="pe-edit"
              />
              {doc.is_active ? (
                <Button
                  title={pe.terminate}
                  variant="secondary"
                  onPress={() => setOpen("terminate")}
                  testID="pe-terminate"
                />
              ) : (
                <Button
                  title={pe.reinstate}
                  variant="secondary"
                  onPress={() => setOpen("reinstate")}
                  testID="pe-reinstate"
                />
              )}
            </View>
          ) : null}
          <Card style={styles.card} testID="pe-job">
            <Text style={styles.heading}>{pe.sectionJob}</Text>
            <Info label={pe.employeeNo} value={doc.employee_no} />
            <Info label={pe.department} value={doc.department} />
            <Info label={pe.titleField} value={doc.title} />
            <Info label={pe.hireDate} value={formatDate(doc.hire_date)} />
            <Info label={pe.terminationDate} value={formatDate(doc.termination_date)} />
            <Text style={styles.body}>
              <Text style={styles.muted}>{`${pe.systemUser}: `}</Text>
              {doc.user_info
                ? `${doc.user_info.full_name || doc.user_info.username} (${doc.user_info.username})${
                    doc.user_info.is_active ? "" : ` · ${pe.accountInactive}`
                  }`
                : pe.noSystemUser}
            </Text>
          </Card>
          <Card style={styles.card}>
            <Text style={styles.heading}>{pe.sectionIdentity}</Text>
            <Info label={pe.nationalId} value={doc.national_id} />
            <Info label={pe.birthDate} value={formatDate(doc.birth_date)} />
            <Info label={pe.birthPlace} value={doc.birth_place} />
          </Card>
          <Card style={styles.card}>
            <Text style={styles.heading}>{pe.sectionContact}</Text>
            <Info label={pe.phone} value={doc.phone} />
            <Info label={pe.emergencyName} value={doc.emergency_contact_name} />
            <Info label={pe.emergencyPhone} value={doc.emergency_contact_phone} />
          </Card>
          <Card style={styles.card}>
            <Text style={styles.heading}>{pe.sectionEducation}</Text>
            <Info label={pe.educationLevel} value={doc.education_level_display} />
            <Info label={pe.school} value={doc.school} />
            <Info label={pe.fieldOfStudy} value={doc.field_of_study} />
            <Info
              label={pe.graduationYear}
              value={doc.graduation_year ? String(doc.graduation_year) : ""}
            />
          </Card>

          <Text style={styles.heading}>{pe.documents}</Text>
          <Text style={styles.muted}>{pe.documentsIntro}</Text>
          {writer ? (
            <Button
              title={pe.addDocument}
              icon="cloud-upload-outline"
              variant="secondary"
              onPress={() => setOpen("upload")}
              testID="pe-doc-add"
            />
          ) : null}
          {documents.error ? <Notice tone="error">{documents.error}</Notice> : null}
          {file.error ? <Notice tone="error">{file.error}</Notice> : null}
          {documents.data && documents.data.length === 0 ? (
            <Text style={styles.muted}>{pe.noDocuments}</Text>
          ) : null}
          {(["ID_COPY", "CONTRACT", "PAYROLL", "DIPLOMA"] as DocumentKind[]).map((kind) => {
            const rows = (documents.data ?? []).filter((item) => item.kind === kind);
            if (!rows.length) return null;
            return (
              <View key={kind} style={styles.gap}>
                <Text style={styles.label}>{`${pe.kinds[kind]} (${rows.length})`}</Text>
                {rows.map((item) => (
                  <DocumentRow
                    key={item.id}
                    item={item}
                    writer={writer}
                    busy={file.busy === String(item.id)}
                    onOpen={() => void file.share(String(item.id), () => openDocument(item))}
                    onRemove={() => setRemoving(item)}
                  />
                ))}
              </View>
            );
          })}

          <Text style={styles.heading}>{pe.history}</Text>
          {history.error ? <Notice tone="error">{history.error}</Notice> : null}
          {history.data && history.data.length === 0 ? (
            <Text style={styles.muted}>{pe.noHistory}</Text>
          ) : null}
          {(history.data ?? []).map((entry) => (
            <Card key={entry.id} style={styles.card} testID={`pe-history-${entry.id}`}>
              <Text style={styles.title}>{entry.note || entry.action_label}</Text>
              <Text
                style={styles.muted}
              >{`${entry.actor_name || pe.system} · ${formatDateTime(entry.timestamp)}`}</Text>
              {Object.entries(entry.changes ?? {}).map(([field, [before, after]]) => (
                <Text key={field} style={styles.body}>
                  {`${pe.fields[field] ?? field}: ${historyValue(field, before, doc)} → ${historyValue(field, after, doc)}`}
                </Text>
              ))}
            </Card>
          ))}

          {open === "edit" ? (
            <EmployeeForm
              employee={doc}
              onSaved={(saved) => {
                setWarning(externalWarning(saved));
                finish(pe.saved(saved.full_name));
              }}
              onClose={() => setOpen(null)}
              onSessionLost={onSessionLost}
            />
          ) : null}
          {open === "terminate" ? (
            <TerminateSheet
              employee={doc}
              user={user}
              onDone={(removed) => finish(pe.terminated(doc.full_name, removed))}
              onOpenAttendance={onOpenAttendance}
              onClose={() => setOpen(null)}
              onSessionLost={onSessionLost}
            />
          ) : null}
          {open === "upload" ? (
            <UploadSheet
              employee={doc}
              onDone={() => finish(pe.uploaded)}
              onClose={() => setOpen(null)}
              onSessionLost={onSessionLost}
            />
          ) : null}
          {removing ? (
            <RemoveDocumentSheet
              item={removing}
              onDone={() => finish(pe.removed)}
              onClose={() => setRemoving(null)}
              onSessionLost={onSessionLost}
            />
          ) : null}
          <ConfirmSheet
            visible={open === "reinstate"}
            title={pe.confirmTitle}
            body={
              error
                ? `${pe.reinstateConfirm(doc.full_name)}\n\n${error}`
                : pe.reinstateConfirm(doc.full_name)
            }
            confirm={pe.reinstate}
            busy={busy}
            onConfirm={() => void reinstate()}
            onClose={() => setOpen(null)}
            testID="pe-reinstate-confirm"
          />
        </>
      ) : null}
    </Screen>
  );
}

function historyValue(field: string, value: unknown, employee: Employee): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? pe.yes : pe.no;
  if (field === "user")
    return employee.user_info && employee.user_info.id === value
      ? employee.user_info.username
      : `#${String(value)}`;
  if (field === "education_level") return pe.educationLevels[String(value)] ?? String(value);
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDate(value);
  return String(value);
}

function formatSize(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

function DocumentRow({
  item,
  writer,
  busy,
  onOpen,
  onRemove,
}: {
  item: EmployeeDocument;
  writer: boolean;
  busy: boolean;
  onOpen: () => void;
  onRemove: () => void;
}) {
  const detail = item.period
    ? `${MONTHS[Number(item.period.slice(5, 7)) - 1]} ${item.period.slice(0, 4)}`
    : item.valid_from
      ? `${formatDate(item.valid_from)} – ${item.valid_until ? formatDate(item.valid_until) : pe.openEnded}`
      : "";
  const expired = Boolean(item.valid_until && item.valid_until < todayIso());
  return (
    <Card style={styles.card} testID={`pe-doc-${item.id}`}>
      <View style={styles.badges}>
        <Ionicons
          name={item.mime_type.startsWith("image/") ? "image-outline" : "document-outline"}
          size={18}
          color={colors.muted}
        />
        {detail ? <Text style={styles.title}>{detail}</Text> : null}
        {expired ? <Badge text={pe.expired} tone="neutral" /> : null}
      </View>
      <Text style={styles.body}>{item.original_name}</Text>
      <Text style={styles.muted}>
        {[formatSize(item.size), item.uploaded_by_name ?? "", formatDateTime(item.created_at)]
          .filter(Boolean)
          .join(" · ")}
      </Text>
      {item.note ? <Text style={styles.body}>{item.note}</Text> : null}
      <View style={styles.actions}>
        <Button
          title={pe.open}
          icon="share-outline"
          variant="secondary"
          loading={busy}
          onPress={onOpen}
          testID={`pe-doc-open-${item.id}`}
        />
        {writer ? (
          <Button
            title={pe.remove}
            variant="secondary"
            onPress={onRemove}
            testID={`pe-doc-remove-${item.id}`}
          />
        ) : null}
      </View>
    </Card>
  );
}

// --- form ---

const EDUCATION = [
  "PRIMARY",
  "MIDDLE",
  "HIGH_SCHOOL",
  "ASSOCIATE",
  "BACHELOR",
  "MASTER",
  "DOCTORATE",
] as const;

export function EmployeeForm({
  employee,
  onSaved,
  onClose,
  onSessionLost,
}: {
  employee: Employee | null;
  onSaved: (employee: Employee) => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [values, setValues] = useState({
    full_name: employee?.full_name ?? "",
    employee_no: employee?.employee_no ?? "",
    department: employee?.department ?? "",
    title: employee?.title ?? "",
    hire_date: formatDate(employee?.hire_date),
    national_id: employee?.national_id ?? "",
    birth_date: formatDate(employee?.birth_date),
    birth_place: employee?.birth_place ?? "",
    phone: employee?.phone ?? "",
    emergency_contact_name: employee?.emergency_contact_name ?? "",
    emergency_contact_phone: employee?.emergency_contact_phone ?? "",
    education_level: employee?.education_level ?? "",
    graduation_year: employee?.graduation_year ? String(employee.graduation_year) : "",
    school: employee?.school ?? "",
    field_of_study: employee?.field_of_study ?? "",
  });
  const [external, setExternal] = useState(employee?.payroll_external ?? false);
  const [bes, setBes] = useState(employee?.bes_enrolled ?? false);
  const [linked, setLinked] = useState<LinkedUser | null>(employee?.user_info ?? null);
  const [picking, setPicking] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { busy, error, run } = useRun(onSessionLost);
  const set = (name: keyof typeof values) => (value: string) =>
    setValues((current) => ({ ...current, [name]: value }));
  const loadUsers = useCallback(() => listLinkableUsers(employee?.id), [employee?.id]);
  const users = useLoad(picking ? loadUsers : null, onSessionLost);
  const departments = useLoad(listDepartments, onSessionLost);
  const searchUsers = useMemo(() => {
    const rows = users.data ?? [];
    return async (query: string) => {
      const q = query.trim().toLocaleLowerCase("tr");
      return asPage(
        rows.filter((row) =>
          `${row.full_name} ${row.username}`.toLocaleLowerCase("tr").includes(q),
        ),
      );
    };
  }, [users.data]);
  const departmentHits = (departments.data ?? []).filter(
    (name) =>
      name !== values.department.trim() &&
      name.toLocaleLowerCase("tr").includes(values.department.trim().toLocaleLowerCase("tr")),
  );

  async function save() {
    const next: Record<string, string> = {};
    if (!values.full_name.trim()) next.full_name = required;
    if (!values.department.trim()) next.department = required;
    const nationalId = values.national_id.replace(/\s/g, "");
    if (nationalId && !/^\d{11}$/.test(nationalId)) next.national_id = pe.nationalIdInvalid;
    const year = values.graduation_year.trim();
    if (year && !/^\d{4}$/.test(year)) next.graduation_year = pe.graduationYearInvalid;
    const dates: Record<string, string | null> = {};
    for (const [name, label] of [
      ["hire_date", pe.hireDate],
      ["birth_date", pe.birthDate],
    ] as const) {
      const text = values[name].trim();
      if (!text) dates[name] = null;
      else {
        const iso = parseDate(text);
        if (!iso) next[name] = pe.invalidDate(label);
        dates[name] = iso;
      }
    }
    setErrors(next);
    if (Object.keys(next).length) return;
    const input: EmployeeInput = {
      full_name: values.full_name.trim(),
      employee_no: values.employee_no.trim(),
      department: values.department.trim(),
      title: values.title.trim(),
      hire_date: dates.hire_date,
      phone: values.phone.trim(),
      emergency_contact_name: values.emergency_contact_name.trim(),
      emergency_contact_phone: values.emergency_contact_phone.trim(),
      national_id: nationalId,
      birth_date: dates.birth_date,
      birth_place: values.birth_place.trim(),
      education_level: values.education_level as EmployeeInput["education_level"],
      school: values.school.trim(),
      field_of_study: values.field_of_study.trim(),
      graduation_year: year ? Number(year) : null,
      payroll_external: external,
      bes_enrolled: bes,
      user: linked?.id ?? null,
    };
    const saved = await run(() => saveEmployee(employee?.id ?? null, input));
    if (saved) onSaved(saved);
  }

  const field = (name: keyof typeof values, label: string, extra: object = {}) => (
    <>
      <Field
        label={label}
        value={values[name]}
        onChangeText={set(name)}
        testID={`pef-${name}`}
        {...extra}
      />
      {errors[name] ? <Text style={styles.danger}>{errors[name]}</Text> : null}
    </>
  );

  return (
    <>
      <Sheet
        visible={!picking}
        title={employee ? pe.formEdit(employee.full_name) : pe.formNew}
        onClose={onClose}
        testID="pe-form"
      >
        {field("full_name", pe.fullName)}
        {field("employee_no", pe.employeeNo)}
        <Text style={styles.heading}>{pe.sectionJob}</Text>
        {field("department", pe.department, { placeholder: pe.departmentHint })}
        {departmentHits.length ? (
          <View style={styles.chips}>
            {departmentHits.slice(0, 8).map((name) => (
              <Chip
                key={name}
                label={name}
                selected={false}
                onPress={() => set("department")(name)}
                testID={`pef-dept-${name}`}
              />
            ))}
          </View>
        ) : null}
        {field("title", pe.titleField)}
        {field("hire_date", `${pe.hireDate} (${pe.dateHint})`)}
        <Text style={styles.heading}>{pe.sectionIdentity}</Text>
        {field("national_id", pe.nationalId, { keyboardType: "number-pad", maxLength: 14 })}
        {field("birth_date", `${pe.birthDate} (${pe.dateHint})`)}
        {field("birth_place", pe.birthPlace, { maxLength: 100 })}
        <Text style={styles.heading}>{pe.sectionContact}</Text>
        {field("phone", pe.phone, { keyboardType: "phone-pad" })}
        {field("emergency_contact_name", pe.emergencyName)}
        {field("emergency_contact_phone", pe.emergencyPhone, { keyboardType: "phone-pad" })}
        <Text style={styles.heading}>{pe.sectionEducation}</Text>
        <Text style={styles.label}>{pe.educationLevel}</Text>
        <View style={styles.chips}>
          {EDUCATION.map((level) => (
            <Chip
              key={level}
              label={pe.educationLevels[level]}
              selected={values.education_level === level}
              onPress={() => set("education_level")(values.education_level === level ? "" : level)}
              testID={`pef-education-${level}`}
            />
          ))}
        </View>
        {field("graduation_year", pe.graduationYear, { keyboardType: "number-pad", maxLength: 4 })}
        {field("school", pe.school, { maxLength: 200 })}
        {field("field_of_study", pe.fieldOfStudy, { maxLength: 200 })}
        <Text style={styles.heading}>{pe.sectionPayroll}</Text>
        <View style={styles.switchRow}>
          <Text style={[styles.body, styles.flex]}>{pe.payrollExternal}</Text>
          <Switch
            value={external}
            onValueChange={setExternal}
            trackColor={{ true: colors.accent }}
            testID="pef-external"
          />
        </View>
        <Text style={styles.muted}>{pe.payrollExternalHelp}</Text>
        <View style={styles.switchRow}>
          <Text style={[styles.body, styles.flex]}>{pe.besEnrolled}</Text>
          <Switch
            value={bes}
            onValueChange={setBes}
            trackColor={{ true: colors.accent }}
            testID="pef-bes"
          />
        </View>
        <Text style={styles.muted}>{pe.besHelp}</Text>
        <PickerField
          label={pe.systemUser}
          value={
            linked
              ? linked.full_name
                ? `${linked.full_name} (${linked.username})`
                : linked.username
              : pe.noSystemUser
          }
          onPress={() => setPicking(true)}
          testID="pef-user"
        />
        {linked ? (
          <Button
            title={pe.noSystemUser}
            variant="secondary"
            onPress={() => setLinked(null)}
            testID="pef-user-clear"
          />
        ) : null}
        <Text style={styles.muted}>{pe.userHelp}</Text>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button
          title={employee ? pe.save : pe.create}
          loading={busy}
          onPress={() => void save()}
          testID="pef-save"
        />
      </Sheet>
      {picking && users.data ? (
        <SearchPicker<LinkedUser>
          visible
          title={pe.systemUser}
          search={searchUsers}
          toItem={(row) => ({
            id: row.id,
            title: row.full_name || row.username,
            subtitle: row.username,
          })}
          onPick={(row) => {
            setLinked(row);
            if (!values.full_name.trim() && row.full_name) set("full_name")(row.full_name);
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
          testID="pef-user-picker"
        />
      ) : null}
    </>
  );
}

// --- işten ayrılış ---

function TerminateSheet({
  employee,
  user,
  onDone,
  onOpenAttendance,
  onClose,
  onSessionLost,
}: {
  employee: Employee;
  user: CurrentUser;
  onDone: (removed: boolean) => void;
  onOpenAttendance?: (month: string) => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [date, setDate] = useState(formatDate(todayIso()));
  const [note, setNote] = useState("");
  const [removal, setRemoval] = useState<{ date: string; detail: string } | null>(null);
  const [lockedMonth, setLockedMonth] = useState<string | null>(null);
  const { busy, error, setError, run } = useRun(onSessionLost);
  const confirming = removal !== null && removal.date === date;

  async function save() {
    setLockedMonth(null);
    const iso = date.trim() ? parseDate(date) : null;
    if (!date.trim()) return setError(required);
    if (!iso) return setError(pe.invalidDate(pe.terminationDate));
    const remove = confirming;
    const saved = await run(
      () => terminateEmployee(employee.id, iso, note.trim(), remove),
      (err) => {
        if (!(err instanceof ApiError)) return;
        if (err.code === "attendance_after_exit") {
          setRemoval({ date, detail: err.message });
          setError("");
        } else {
          if (remove && err.status) setRemoval(null);
          if (err.code === "approved_attendance_after_exit") {
            const months = (err.data as { months?: string[] } | null)?.months;
            const next = new Date(`${iso}T12:00:00`);
            next.setDate(next.getDate() + 1);
            const fallback = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
            setLockedMonth(months?.[0] ?? fallback);
          }
        }
      },
    );
    if (saved) onDone(remove);
  }

  return (
    <Sheet
      visible
      title={pe.terminateTitle(employee.full_name)}
      onClose={onClose}
      testID="pe-terminate-sheet"
    >
      <Text style={styles.body}>{pe.terminateIntro}</Text>
      <Field
        label={`${pe.terminationDate} (${pe.dateHint})`}
        value={date}
        onChangeText={(value) => {
          setDate(value);
          setRemoval(null);
          setError("");
        }}
        editable={!busy}
        testID="pe-terminate-date"
      />
      <Text style={styles.muted}>{pe.terminateDateHelp}</Text>
      <Field
        label={pe.noteOptional}
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={500}
        testID="pe-terminate-note"
      />
      {employee.user_info?.is_active ? (
        <Notice tone="warning">{pe.accountStillActive(employee.user_info.username)}</Notice>
      ) : null}
      {confirming ? <Notice tone="warning">{removal.detail}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {lockedMonth && onOpenAttendance && can(user, "personnel.attendance") ? (
        <Button
          title={pe.openAttendance}
          variant="secondary"
          onPress={() => onOpenAttendance(lockedMonth)}
          testID="pe-terminate-attendance"
        />
      ) : null}
      <Button
        title={confirming ? pe.terminateRemove : pe.terminate}
        loading={busy}
        onPress={() => void save()}
        testID="pe-terminate-save"
      />
    </Sheet>
  );
}

// --- belgeler ---

const KINDS: DocumentKind[] = ["ID_COPY", "CONTRACT", "PAYROLL", "DIPLOMA"];

function UploadSheet({
  employee,
  onDone,
  onClose,
  onSessionLost,
}: {
  employee: Employee;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [kind, setKind] = useState<DocumentKind>("ID_COPY");
  const [file, setFile] = useState<UploadFile | null>(null);
  const [period, setPeriod] = useState("");
  const [from, setFrom] = useState("");
  const [until, setUntil] = useState("");
  const [note, setNote] = useState("");
  const { busy, error, setError, run } = useRun(onSessionLost);

  async function choose() {
    try {
      const picked = await pickFile(["application/pdf", "image/jpeg", "image/png"]);
      if (picked) setFile(picked);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function upload() {
    if (!file) return setError(`${pe.file}: ${required}`);
    if (file.size > MAX_MB * 1024 * 1024) return setError(pe.fileTooLarge(MAX_MB));
    const input: Parameters<typeof uploadDocument>[1] = { kind, file };
    if (kind === "PAYROLL") {
      if (!period.trim()) return setError(`${pe.period}: ${required}`);
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period.trim())) return setError(pe.periodInvalid);
      input.period = period.trim();
    }
    if (kind === "CONTRACT") {
      if (!from.trim()) return setError(`${pe.validFrom}: ${required}`);
      const start = parseDate(from);
      if (!start) return setError(pe.invalidDate(pe.validFrom));
      input.valid_from = start;
      if (until.trim()) {
        const end = parseDate(until);
        if (!end) return setError(pe.invalidDate(pe.validUntil));
        if (end < start) return setError(pe.contractDates);
        input.valid_until = end;
      }
    }
    if (note.trim()) input.note = note.trim();
    const saved = await run(() => uploadDocument(employee.id, input));
    if (saved) onDone();
  }

  return (
    <Sheet
      visible
      title={pe.uploadTitle(employee.full_name)}
      onClose={onClose}
      testID="pe-upload-sheet"
    >
      <Text style={styles.label}>{pe.kind}</Text>
      <View style={styles.chips}>
        {KINDS.map((value) => (
          <Chip
            key={value}
            label={pe.kinds[value]}
            selected={kind === value}
            onPress={() => setKind(value)}
            testID={`pe-upload-kind-${value}`}
          />
        ))}
      </View>
      <PickerField
        label={pe.file}
        value={file?.name ?? pe.pickFile}
        onPress={() => void choose()}
        testID="pe-upload-file"
      />
      <Text style={styles.muted}>{pe.fileHelp(MAX_MB)}</Text>
      {kind === "PAYROLL" ? (
        <Field
          label={pe.period}
          value={period}
          onChangeText={setPeriod}
          placeholder="2026-09"
          testID="pe-upload-period"
        />
      ) : null}
      {kind === "CONTRACT" ? (
        <>
          <Field
            label={`${pe.validFrom} (${pe.dateHint})`}
            value={from}
            onChangeText={setFrom}
            testID="pe-upload-from"
          />
          <Field
            label={`${pe.validUntil} (${pe.dateHint})`}
            value={until}
            onChangeText={setUntil}
            testID="pe-upload-until"
          />
          <Text style={styles.muted}>{pe.validUntilHelp}</Text>
        </>
      ) : null}
      <Field
        label={pe.noteOptional}
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={500}
        testID="pe-upload-note"
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={pe.upload}
        icon="cloud-upload-outline"
        loading={busy}
        onPress={() => void upload()}
        testID="pe-upload-save"
      />
    </Sheet>
  );
}

function RemoveDocumentSheet({
  item,
  onDone,
  onClose,
  onSessionLost,
}: {
  item: EmployeeDocument;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: Lost;
}) {
  const [reason, setReason] = useState("");
  const { busy, error, setError, run } = useRun(onSessionLost);
  async function remove() {
    if (!reason.trim()) return setError(required);
    const saved = await run(() => removeDocument(item.id, reason.trim()));
    if (saved) onDone();
  }
  return (
    <Sheet visible title={pe.removeTitle} onClose={onClose} testID="pe-remove-sheet">
      <Text style={styles.body}>{pe.removeIntro}</Text>
      <Text style={styles.title}>{`${item.kind_display} · ${item.original_name}`}</Text>
      <Field
        label={pe.removeReason}
        value={reason}
        onChangeText={setReason}
        maxLength={500}
        testID="pe-remove-reason"
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={pe.remove}
        loading={busy}
        onPress={() => void remove()}
        testID="pe-remove-confirm"
      />
    </Sheet>
  );
}
