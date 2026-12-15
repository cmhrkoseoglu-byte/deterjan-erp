// Sistem (yalnız admin; web'deki Sistem sayfası): sistem durumu ve yedekler, kullanıcılar
// (çalışanlar ve portal hesapları), rol yetkileri ("kimde var?"), bu cihaz (saha tableti).
// Kişinin yetkileri UserAccessScreen'de, kodlama sistematiği CodingScreens'tedir.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import { fetchMe } from "../../api/auth";
import { errorMessage, isUnauthenticated } from "../../api/client";
import { searchRecords, type MasterRecord } from "../../api/masterdata";
import {
  ROLES,
  accessReportExcel,
  createPortalAccount,
  createUser,
  getAccessHolders,
  getSystemStatus,
  listPortalAccounts,
  listUsers,
  resetPortalPassword,
  resetUserOtp,
  resetUserPassword,
  setFieldDevice,
  setPortalAccountActive,
  setUserActive,
  unlockPortalAccount,
  unlockUser,
  updateUser,
  type AccessLevel,
  type BackupRun,
  type IssuedPassword,
  type PortalAccount,
  type PortalKind,
  type StatusCheck,
  type UserRecord,
} from "../../api/system";
import type { CurrentUser } from "../../api/types";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Empty, Field, Notice, Success } from "../../components/ui";
import { formatDateTime } from "../../format";
import { roleLabel } from "../../strings";
import { colors } from "../../theme";
import { useFileShare } from "../../useFileShare";
import { useLoad } from "../../useLoad";
import { styles } from "../maintenance/shared";
import { useRun } from "../personnel/AttendanceScreens";
import { Badge } from "../quality/badges";
import { HOLDER_LABELS, LEVEL_LABELS, MODULES, PACKAGES, SECTIONS } from "./access.gen";
import { pa, sx, sy } from "./strings";

type Lost = (error: unknown) => void;

// --- biçim (web'deki system/format.ts ve i18n formatNumber) ---------------------------------

export function formatNumber(value: number | string | null | undefined, digits?: number): string {
  if (value === null || value === undefined || value === "") return "";
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  return new Intl.NumberFormat("tr-TR", {
    minimumFractionDigits: digits ?? 0,
    maximumFractionDigits: digits ?? 4,
  }).format(n);
}

export function formatBytes(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let size = Math.max(0, value);
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  const n = unit === 0 ? Math.round(size) : Number(size.toFixed(1));
  return `${formatNumber(n)} ${units[unit]}`;
}

/** Kullanıcı adı kuralı (sunucuyla aynı). */
export const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{1,149}$/;

export function normalizeUsernameInput(value: string): string {
  return value.replace(/[A-Z]/g, (c) => c.toLowerCase());
}

const TR_MAP: Record<string, string> = {
  ç: "c",
  ğ: "g",
  ı: "i",
  ö: "o",
  ş: "s",
  ü: "u",
  Ç: "c",
  Ğ: "g",
  İ: "i",
  Ö: "o",
  Ş: "s",
  Ü: "u",
};

/** Ad soyaddan kullanıcı adı önerisi ("Ahmet Yılmaz" → "ahmet.yilmaz"). */
export function suggestUsername(fullName: string): string {
  return fullName
    .trim()
    .replace(/[çğıöşüÇĞİÖŞÜ]/g, (c) => TR_MAP[c] ?? c)
    .toLowerCase()
    .replace(/\s+/g, ".")
    .replace(/[^a-z0-9._-]/g, "")
    .replace(/\.{2,}/g, ".")
    .replace(/^[._-]+/, "")
    .slice(0, 150);
}

const displayName = (u: { full_name: string; username: string }) =>
  u.full_name.trim() || u.username;

// --- sistem durumu -----------------------------------------------------------------------------

const CHECK_TONE = { ok: "accent", error: "danger", unknown: "neutral" } as const;

function CheckCard({ check }: { check: StatusCheck }) {
  const label = (sy.checkStatus as Record<string, string>)[check.status] ?? check.status;
  return (
    <Card style={styles.gap} testID={`sys-check-${check.check}`}>
      <View style={styles.row}>
        <Text style={[styles.title, styles.flex]}>{check.label}</Text>
        <Badge text={label} tone={CHECK_TONE[check.status] ?? "neutral"} />
      </View>
      <Text style={styles.body}>{check.title}</Text>
      {check.detail ? <Text style={styles.muted}>{check.detail}</Text> : null}
      {check.since ? (
        <Text style={styles.muted}>{sy.since(formatDateTime(check.since))}</Text>
      ) : null}
    </Card>
  );
}

function RunCard({ run }: { run: BackupRun }) {
  const offsiteTone =
    run.offsite === "ok" ? "accent" : run.offsite === "failed" ? "danger" : "neutral";
  return (
    <Card style={styles.gap} testID={`sys-run-${run.id}`}>
      <View style={styles.row}>
        <Text style={[styles.title, styles.flex]}>{run.kind_display}</Text>
        <Badge text={run.status_display} tone={run.status === "ok" ? "accent" : "danger"} />
      </View>
      <Text style={styles.muted}>
        {sy.runDate}: {formatDateTime(run.started_at)} · {sy.runRows}: {formatNumber(run.rows)}
      </Text>
      <Text style={styles.body}>
        {sy.runSizeDetail(
          formatBytes(run.database_bytes),
          formatBytes(run.media_bytes),
          formatNumber(run.media_files),
        )}
      </Text>
      <View style={styles.row}>
        <Text style={styles.label}>{sy.runOffsite}</Text>
        <Badge text={run.offsite_display} tone={offsiteTone} />
      </View>
      {run.offsite_message ? <Text style={styles.muted}>{run.offsite_message}</Text> : null}
      {run.message ? <Text style={styles.body}>{run.message}</Text> : null}
      {run.mismatches.length ? (
        <View>
          <Text style={styles.danger}>{sy.mismatches(run.mismatches.length)}</Text>
          {run.mismatches.slice(0, 5).map((m) => (
            <Text key={m.table} style={styles.danger}>
              {sy.mismatch(m.table, formatNumber(m.expected), formatNumber(m.actual))}
            </Text>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

export function SystemStatusScreen({
  onBack,
  onSessionLost,
}: {
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const status = useLoad(getSystemStatus, onSessionLost, 60_000);
  const data = status.data;
  return (
    <Screen
      title={sy.tabs.status}
      subtitle={sy.title}
      onBack={onBack}
      withNav={false}
      refreshing={status.loading}
      onRefresh={status.reload}
    >
      <View style={styles.gap}>
        <Text style={styles.muted}>{sy.statusHelp}</Text>
        {status.loadedAt ? (
          <Text style={styles.muted}>{sy.asOf(formatDateTime(status.loadedAt.toISOString()))}</Text>
        ) : null}
        {status.error ? <Notice tone="error">{status.error}</Notice> : null}
        {data ? (
          <>
            {data.checks.map((check) => (
              <CheckCard key={check.check} check={check} />
            ))}
            <Card style={styles.gap} testID="sys-disks">
              <Text style={styles.title}>{sy.disks}</Text>
              {data.disks.length === 0 ? <Text style={styles.muted}>{sy.unknown}</Text> : null}
              {data.disks.map((disk) => {
                const pct = Math.round(disk.used_pct);
                const color =
                  disk.used_pct >= 90
                    ? colors.danger
                    : disk.used_pct >= 80
                      ? colors.warning
                      : colors.accent;
                return (
                  <View key={disk.path} style={{ gap: 4 }}>
                    <View style={styles.row}>
                      <Text style={[styles.body, styles.flex, { fontFamily: "monospace" }]}>
                        {disk.path}
                      </Text>
                      <Text style={styles.body}>%{pct}</Text>
                    </View>
                    <View
                      style={{ height: 6, borderRadius: 3, backgroundColor: colors.surfaceHigh }}
                    >
                      <View
                        style={{
                          height: 6,
                          borderRadius: 3,
                          width: `${Math.min(100, Math.max(0, disk.used_pct))}%`,
                          backgroundColor: color,
                        }}
                      />
                    </View>
                    <Text style={styles.muted}>
                      {sy.diskDetail(formatBytes(disk.free_bytes), formatBytes(disk.total_bytes))}
                    </Text>
                  </View>
                );
              })}
            </Card>
            <Card style={styles.gap} testID="sys-load">
              <Text style={styles.title}>{sy.load}</Text>
              <Text style={styles.heading}>
                {data.load_15 === null ? sy.unknown : formatNumber(data.load_15, 2)}
              </Text>
              {data.cpu_count !== null ? (
                <Text style={styles.muted}>{sy.loadDetail(data.cpu_count)}</Text>
              ) : null}
            </Card>
            <Card style={styles.gap} testID="sys-queue">
              <Text style={styles.title}>{sy.queue}</Text>
              <Text style={styles.heading}>
                {data.queue_length === null ? sy.unknown : formatNumber(data.queue_length)}
              </Text>
            </Card>
            <Text style={styles.heading}>{sy.runs}</Text>
            {data.runs.length === 0 ? <Empty icon="server-outline" text={sy.noRuns} /> : null}
            {data.runs.map((run) => (
              <RunCard key={run.id} run={run} />
            ))}
          </>
        ) : null}
      </View>
    </Screen>
  );
}

// --- geçici şifre ------------------------------------------------------------------------------

export function TemporaryPasswordSheet({
  issued,
  onClose,
}: {
  issued: IssuedPassword | null;
  onClose: () => void;
}) {
  return (
    <Sheet visible={issued !== null} title={sy.tempTitle} onClose={onClose} testID="sys-temp">
      {issued ? (
        <View style={styles.gap}>
          <Text style={styles.body}>
            {sy.tempIntro(displayName(issued.user), issued.user.username)}
          </Text>
          <Text
            selectable
            testID="sys-temp-password"
            style={{
              fontSize: 28,
              fontWeight: "700",
              fontFamily: "monospace",
              textAlign: "center",
              color: colors.text,
            }}
          >
            {issued.temporary_password}
          </Text>
          <Text style={styles.muted}>{sx.copyHint}</Text>
          <Notice tone="warning">{sy.tempWarning}</Notice>
          <Button title={sy.tempDone} onPress={onClose} testID="sys-temp-done" />
        </View>
      ) : null}
    </Sheet>
  );
}

// --- kullanıcılar ------------------------------------------------------------------------------

type UserAction = "unlock" | "resetOtp" | "resetPassword" | "deactivate" | "activate";

const ACTION_LABEL: Record<UserAction, string> = {
  unlock: sy.unlock,
  resetOtp: sy.resetOtp,
  resetPassword: sy.resetPassword,
  deactivate: sy.deactivate,
  activate: sy.activate,
};

const ACTION_CONFIRM: Record<UserAction, (name: string) => string> = {
  unlock: sy.confirmUnlock,
  resetOtp: sy.confirmResetOtp,
  resetPassword: sy.confirmResetPassword,
  deactivate: sy.confirmDeactivate,
  activate: sy.confirmActivate,
};

const ACTION_DONE: Record<Exclude<UserAction, "resetPassword">, (name: string) => string> = {
  unlock: sy.unlocked,
  resetOtp: sy.otpReset,
  deactivate: sy.deactivated,
  activate: sy.activated,
};

function UserFormSheet({
  target,
  onClose,
  onCreated,
  onSaved,
  onOpenAccess,
  onSessionLost,
}: {
  /** null: kapalı; "new": yeni kullanıcı; kayıt: düzenleme. */
  target: UserRecord | "new" | null;
  onClose: () => void;
  onCreated: (issued: IssuedPassword) => void;
  onSaved: (user: UserRecord) => void;
  onOpenAccess: (id: number) => void;
  onSessionLost: Lost;
}) {
  const editing = target !== null && target !== "new" ? target : null;
  // Pencere her açılışta yeniden kurulur (çağıran `key` verir); alanlar kayıttan başlar.
  const [fullName, setFullName] = useState(editing?.full_name ?? "");
  const [username, setUsername] = useState(editing?.username ?? "");
  const [touched, setTouched] = useState(false);
  const [phone, setPhone] = useState(editing?.phone ?? "");
  const [email, setEmail] = useState(editing?.email ?? "");
  const [roles, setRoles] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { busy, error, run } = useRun(onSessionLost);

  async function submit() {
    const next: Record<string, string> = {};
    if (!fullName.trim()) next.fullName = sy.required;
    if (!editing && !USERNAME_RE.test(username)) next.username = sy.usernameInvalid;
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      next.email = sy.emailInvalid;
    setErrors(next);
    if (Object.keys(next).length) return;
    if (editing) {
      const saved = await run(() =>
        updateUser(editing.id, {
          full_name: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
        }),
      );
      if (saved) onSaved(saved);
    } else {
      const issued = await run(() =>
        createUser({
          username,
          full_name: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          roles: ROLES.filter((role) => roles.includes(role)),
        }),
      );
      if (issued) onCreated(issued);
    }
  }

  const fieldError = (key: string) =>
    errors[key] ? <Text style={styles.danger}>{errors[key]}</Text> : null;

  return (
    <Sheet
      visible={target !== null}
      title={editing ? sy.formEditTitle(displayName(editing)) : sy.formNewTitle}
      onClose={onClose}
      testID="sys-user-form"
    >
      <View style={styles.gap}>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Field
          label={sy.fullName}
          value={fullName}
          testID="sys-user-full-name"
          onChangeText={(value) => {
            setFullName(value);
            if (!editing && !touched) setUsername(suggestUsername(value));
          }}
        />
        {fieldError("fullName")}
        {editing ? (
          <View>
            <Text style={styles.label}>{sy.username}</Text>
            <Text style={[styles.body, { fontFamily: "monospace" }]}>{editing.username}</Text>
          </View>
        ) : (
          <>
            <Field
              label={sy.username}
              value={username}
              autoCapitalize="none"
              autoCorrect={false}
              testID="sys-user-username"
              onChangeText={(value) => {
                setTouched(true);
                setUsername(normalizeUsernameInput(value));
              }}
            />
            <Text style={styles.muted}>{sy.usernameHelp}</Text>
            {fieldError("username")}
          </>
        )}
        <Field
          label={sy.phone}
          value={phone}
          keyboardType="phone-pad"
          onChangeText={setPhone}
          testID="sys-user-phone"
        />
        <Field
          label={sy.email}
          value={email}
          keyboardType="email-address"
          autoCapitalize="none"
          onChangeText={setEmail}
          testID="sys-user-email"
        />
        {fieldError("email")}
        <Text style={styles.label}>{sy.roleField}</Text>
        {editing ? (
          <View style={styles.badges}>
            {editing.is_superuser ? <Badge text={sy.superuser} tone="warning" /> : null}
            {editing.roles.map((role) => (
              <Badge key={role} text={roleLabel(role)} />
            ))}
            {!editing.roles.length && !editing.is_superuser ? (
              <Text style={styles.muted}>{sy.noRoles}</Text>
            ) : null}
          </View>
        ) : (
          <>
            <Text style={styles.muted}>{sy.rolesHelp}</Text>
            <View style={styles.chips}>
              {ROLES.map((role) => (
                <Chip
                  key={role}
                  label={roleLabel(role)}
                  selected={roles.includes(role)}
                  testID={`sys-user-role-${role}`}
                  onPress={() =>
                    setRoles((prev) =>
                      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role],
                    )
                  }
                />
              ))}
            </View>
            {!roles.length ? (
              <Text style={{ color: colors.warning }}>{sy.noRoleWarning}</Text>
            ) : null}
          </>
        )}
        {editing ? (
          <Button
            title={sy.changeRolesLink}
            variant="secondary"
            icon="key-outline"
            onPress={() => onOpenAccess(editing.id)}
            testID="sys-user-access-link"
          />
        ) : null}
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button title={sy.cancel} variant="secondary" onPress={onClose} disabled={busy} />
          </View>
          <View style={styles.flex}>
            <Button
              title={editing ? sy.save : sy.createAccount}
              onPress={() => void submit()}
              loading={busy}
              testID="sys-user-save"
            />
          </View>
        </View>
      </View>
    </Sheet>
  );
}

function UserCard({
  row,
  me,
  onAction,
  onEdit,
  onOpenAccess,
}: {
  row: UserRecord;
  me: CurrentUser;
  onAction: (action: UserAction) => void;
  onEdit: () => void;
  onOpenAccess: () => void;
}) {
  const self = row.id === me.id;
  const personal = row.personal_counts.granted + row.personal_counts.revoked;
  return (
    <Card style={styles.gap} testID={`sys-user-${row.id}`}>
      <View style={styles.row}>
        <Pressable
          style={styles.flex}
          accessibilityRole="link"
          onPress={onOpenAccess}
          testID={`sys-user-open-${row.id}`}
        >
          <Text style={[styles.title, { color: colors.accent }]}>{displayName(row)}</Text>
        </Pressable>
        {self ? <Badge text={sy.you} /> : null}
      </View>
      <Text style={styles.muted}>
        {row.username}
        {row.email ? ` · ${row.email}` : ""}
      </Text>
      <View style={styles.badges}>
        {row.is_superuser ? <Badge text={sy.superuser} tone="warning" /> : null}
        {row.roles.map((role) => (
          <Badge key={role} text={roleLabel(role)} />
        ))}
        {personal > 0 ? <Badge text={sy.personalBadge(personal)} tone="accent" /> : null}
      </View>
      {personal > 0 ? (
        <Text style={styles.muted}>
          {sy.personalTooltip(row.personal_counts.granted, row.personal_counts.revoked)}
        </Text>
      ) : null}
      <View style={styles.badges}>
        {!row.is_active ? <Badge text={sy.inactive} /> : null}
        {row.is_locked ? <Badge text={sy.locked} tone="danger" /> : null}
        {row.must_change_password && row.is_active ? (
          <Badge text={sy.tempPassword} tone="warning" />
        ) : null}
        <Badge
          text={row.otp_enabled ? sy.otpOn : sy.otpOff}
          tone={row.otp_enabled ? "accent" : "neutral"}
        />
      </View>
      <Text style={styles.muted}>
        {sy.lastLogin}: {row.last_login ? formatDateTime(row.last_login) : sy.never}
      </Text>
      <View style={styles.actions}>
        {row.is_locked ? (
          <Button
            title={sy.unlock}
            variant="secondary"
            onPress={() => onAction("unlock")}
            testID={`sys-user-unlock-${row.id}`}
          />
        ) : null}
        {row.otp_enabled ? (
          <Button
            title={sy.resetOtp}
            variant="secondary"
            onPress={() => onAction("resetOtp")}
            testID={`sys-user-otp-${row.id}`}
          />
        ) : null}
        <Button
          title={sy.accessButton}
          variant="secondary"
          icon="key-outline"
          onPress={onOpenAccess}
          testID={`sys-user-access-${row.id}`}
        />
        <Button
          title={sy.edit}
          variant="secondary"
          onPress={onEdit}
          testID={`sys-user-edit-${row.id}`}
        />
        {!self && row.is_active ? (
          <Button
            title={sy.resetPassword}
            variant="secondary"
            onPress={() => onAction("resetPassword")}
            testID={`sys-user-reset-${row.id}`}
          />
        ) : null}
        {!self ? (
          <Button
            title={row.is_active ? sy.deactivate : sy.activate}
            variant="secondary"
            onPress={() => onAction(row.is_active ? "deactivate" : "activate")}
            testID={`sys-user-active-${row.id}`}
          />
        ) : null}
      </View>
    </Card>
  );
}

function StaffUsers({
  user,
  onOpenAccess,
  onSessionLost,
}: {
  user: CurrentUser;
  onOpenAccess: (id: number) => void;
  onSessionLost: Lost;
}) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [state, setState] = useState<"" | "true" | "false">("");
  const [personal, setPersonal] = useState(false);
  const [form, setForm] = useState<UserRecord | "new" | null>(null);
  const [issued, setIssued] = useState<IssuedPassword | null>(null);
  const [pending, setPending] = useState<{ action: UserAction; row: UserRecord } | null>(null);
  const [message, setMessage] = useState("");
  const { busy, error, setError, run } = useRun(onSessionLost);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(
    () => listUsers({ search: query, role, active: state, personal }),
    [query, role, state, personal],
  );
  const users = useLoad(load, onSessionLost);
  const rows = users.data?.results ?? [];

  async function confirm() {
    if (!pending) return;
    const { action, row } = pending;
    const name = displayName(row);
    const result = await run(async () => {
      switch (action) {
        case "unlock":
          return unlockUser(row.id);
        case "resetOtp":
          return resetUserOtp(row.id);
        case "resetPassword":
          return resetUserPassword(row.id);
        case "deactivate":
          return setUserActive(row.id, false);
        case "activate":
          return setUserActive(row.id, true);
      }
    });
    if (!result) return;
    setPending(null);
    if (action === "resetPassword") {
      setIssued(result as IssuedPassword);
      setMessage("");
    } else setMessage(ACTION_DONE[action](name));
    users.reload();
  }

  return (
    <View style={styles.gap}>
      <Text style={styles.muted}>{sy.usersNote}</Text>
      <Field label={sy.search} value={search} onChangeText={setSearch} testID="sys-users-search" />
      <Button
        title={sy.newUser}
        icon="person-add-outline"
        onPress={() => {
          setMessage("");
          setForm("new");
        }}
        testID="sys-users-new"
      />
      <Text style={styles.label}>{sy.filterRole}</Text>
      <View style={styles.chips}>
        <Chip label={sy.stateAll} selected={!role} onPress={() => setRole("")} />
        {ROLES.map((r) => (
          <Chip
            key={r}
            label={roleLabel(r)}
            selected={role === r}
            onPress={() => setRole(role === r ? "" : r)}
            testID={`sys-users-role-${r}`}
          />
        ))}
      </View>
      <Text style={styles.label}>{sy.filterState}</Text>
      <View style={styles.chips}>
        <Chip label={sy.stateAll} selected={state === ""} onPress={() => setState("")} />
        <Chip
          label={sy.stateActive}
          selected={state === "true"}
          onPress={() => setState("true")}
          testID="sys-users-active"
        />
        <Chip
          label={sy.stateInactive}
          selected={state === "false"}
          onPress={() => setState("false")}
          testID="sys-users-inactive"
        />
      </View>
      <View style={styles.switchRow}>
        <Text style={[styles.body, styles.flex]}>{sy.filterPersonal}</Text>
        <Switch value={personal} onValueChange={setPersonal} testID="sys-users-personal" />
      </View>
      {message ? <Success>{message}</Success> : null}
      {users.error ? <Notice tone="error">{users.error}</Notice> : null}
      {users.data && rows.length === 0 ? <Empty icon="people-outline" text={sy.noUsers} /> : null}
      {rows.map((row) => (
        <UserCard
          key={row.id}
          row={row}
          me={user}
          onAction={(action) => {
            setError("");
            setMessage("");
            setPending({ action, row });
          }}
          onEdit={() => {
            setMessage("");
            setForm(row);
          }}
          onOpenAccess={() => onOpenAccess(row.id)}
        />
      ))}
      {form !== null ? (
        <UserFormSheet
          key={form === "new" ? "new" : form.id}
          target={form}
          onClose={() => setForm(null)}
          onCreated={(result) => {
            setForm(null);
            setIssued(result);
            users.reload();
          }}
          onSaved={(saved) => {
            setForm(null);
            setMessage(sy.saved(displayName(saved)));
            users.reload();
          }}
          onOpenAccess={(id) => {
            setForm(null);
            onOpenAccess(id);
          }}
          onSessionLost={onSessionLost}
        />
      ) : null}
      <Sheet
        visible={pending !== null}
        title={sx.confirmTitle}
        onClose={() => setPending(null)}
        testID="sys-user-confirm-sheet"
      >
        {pending ? (
          <View style={styles.gap}>
            <Text style={styles.body}>
              {ACTION_CONFIRM[pending.action](displayName(pending.row))}
            </Text>
            {error ? <Notice tone="error">{error}</Notice> : null}
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button title={sy.cancel} variant="secondary" onPress={() => setPending(null)} />
              </View>
              <View style={styles.flex}>
                <Button
                  title={ACTION_LABEL[pending.action]}
                  onPress={() => void confirm()}
                  loading={busy}
                  testID="sys-user-confirm"
                />
              </View>
            </View>
          </View>
        ) : null}
      </Sheet>
      <TemporaryPasswordSheet issued={issued} onClose={() => setIssued(null)} />
    </View>
  );
}

// --- portal hesapları --------------------------------------------------------------------------

const PORTAL_PAGE_SIZE = 50;

function NewPortalAccountSheet({
  visible,
  onClose,
  onCreated,
  onSessionLost,
}: {
  visible: boolean;
  onClose: () => void;
  onCreated: (issued: IssuedPassword) => void;
  onSessionLost: Lost;
}) {
  const [kind, setKind] = useState<PortalKind>("customer");
  const [firm, setFirm] = useState<MasterRecord | null>(null);
  const [picking, setPicking] = useState(false);
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const { busy, error, setError, run } = useRun(onSessionLost);

  useEffect(() => {
    if (visible) setError("");
  }, [visible, setError]);

  async function submit() {
    if (!firm) return;
    const result = await run(() =>
      createPortalAccount({
        username: username.trim(),
        full_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        customer: kind === "customer" ? firm.id : null,
        supplier: kind === "supplier" ? firm.id : null,
      }),
    );
    if (!result) return;
    setFirm(null);
    setUsername("");
    setFullName("");
    setEmail("");
    setPhone("");
    onCreated({ user: result.account, temporary_password: result.temporary_password });
  }

  const firmLabel = kind === "customer" ? pa.customer : pa.supplier;
  return (
    <Sheet visible={visible} title={pa.newAccount} onClose={onClose} testID="sys-portal-new-sheet">
      <View style={styles.gap}>
        <View style={styles.chips}>
          {(["customer", "supplier"] as const).map((value) => (
            <Chip
              key={value}
              label={value === "customer" ? pa.customer : pa.supplier}
              selected={kind === value}
              onPress={() => {
                setKind(value);
                setFirm(null);
              }}
              testID={`sys-portal-kind-${value}`}
            />
          ))}
        </View>
        <PickerField
          label={firmLabel}
          value={firm ? `${firm.code} — ${firm.name ?? ""}` : ""}
          onPress={() => setPicking(true)}
          testID="sys-portal-firm"
        />
        <Field
          label={pa.username}
          value={username}
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={setUsername}
          testID="sys-portal-username"
        />
        <Text style={styles.muted}>{pa.usernameHint}</Text>
        <Field
          label={pa.fullName}
          value={fullName}
          onChangeText={setFullName}
          testID="sys-portal-name"
        />
        <Field
          label={pa.email}
          value={email}
          keyboardType="email-address"
          autoCapitalize="none"
          onChangeText={setEmail}
        />
        <Field label={pa.phone} value={phone} keyboardType="phone-pad" onChangeText={setPhone} />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button title={pa.cancel} variant="secondary" onPress={onClose} />
          </View>
          <View style={styles.flex}>
            <Button
              title={pa.create}
              onPress={() => void submit()}
              loading={busy}
              disabled={!firm}
              testID="sys-portal-create"
            />
          </View>
        </View>
      </View>
      <SearchPicker<MasterRecord>
        visible={picking}
        title={firmLabel}
        search={(text) => searchRecords(kind === "customer" ? "customers" : "suppliers", text)}
        toItem={(row) => ({ id: row.id, title: row.name ?? row.code ?? "", subtitle: row.code })}
        onPick={(row) => {
          setFirm(row);
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
        testID="sys-portal-firm-picker"
      />
    </Sheet>
  );
}

function PortalAccounts({ onSessionLost }: { onSessionLost: Lost }) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<PortalKind | "">("");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [issued, setIssued] = useState<IssuedPassword | null>(null);
  const [pending, setPending] = useState<{
    kind: "reset" | "deactivate";
    account: PortalAccount;
  } | null>(null);
  const [message, setMessage] = useState("");
  const { busy, error, setError, run } = useRun(onSessionLost);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(
    () => listPortalAccounts({ page, search: query, kind }),
    [page, query, kind],
  );
  const accounts = useLoad(load, onSessionLost);
  const rows = accounts.data?.results ?? [];
  const pages = Math.max(1, Math.ceil((accounts.data?.count ?? 0) / PORTAL_PAGE_SIZE));
  const name = (a: PortalAccount) => a.full_name || a.username;

  async function quick(account: PortalAccount, op: "unlock" | "activate") {
    setMessage("");
    const done = await run(() =>
      op === "unlock" ? unlockPortalAccount(account.id) : setPortalAccountActive(account.id, true),
    );
    if (done) {
      setMessage(pa.done);
      accounts.reload();
    }
  }

  async function confirm() {
    if (!pending) return;
    const result = await run(async () =>
      pending.kind === "reset"
        ? resetPortalPassword(pending.account.id)
        : (await setPortalAccountActive(pending.account.id, false), null),
    );
    if (result === undefined) return;
    setPending(null);
    if (result) setIssued({ user: result.account, temporary_password: result.temporary_password });
    else setMessage(pa.done);
    accounts.reload();
  }

  return (
    <View style={styles.gap}>
      <Text style={styles.muted}>{pa.note}</Text>
      <Field
        label={pa.search}
        value={search}
        onChangeText={(value) => {
          setSearch(value);
          setPage(1);
        }}
        testID="sys-portal-search"
      />
      <View style={styles.chips}>
        {(["", "customer", "supplier"] as const).map((value) => (
          <Chip
            key={value || "all"}
            label={value === "" ? pa.all : value === "customer" ? pa.customer : pa.supplier}
            selected={kind === value}
            onPress={() => {
              setKind(value);
              setPage(1);
            }}
            testID={`sys-portal-filter-${value || "all"}`}
          />
        ))}
      </View>
      <Button
        title={pa.newAccount}
        icon="person-add-outline"
        onPress={() => {
          setMessage("");
          setCreating(true);
        }}
        testID="sys-portal-new"
      />
      {message ? <Success>{message}</Success> : null}
      {error && !pending ? <Notice tone="error">{error}</Notice> : null}
      {accounts.error ? <Notice tone="error">{accounts.error}</Notice> : null}
      {accounts.data && rows.length === 0 ? <Empty icon="people-outline" text={pa.none} /> : null}
      {rows.map((account) => (
        <Card key={account.id} style={styles.gap} testID={`sys-portal-${account.id}`}>
          <Text style={styles.title}>{name(account)}</Text>
          <Text style={styles.muted}>
            {account.username}
            {account.email ? ` · ${account.email}` : ""}
          </Text>
          <Text style={styles.body}>
            {account.kind === "customer" ? pa.customer : pa.supplier} · {account.firm_code} —{" "}
            {account.firm_name}
          </Text>
          <View style={styles.badges}>
            <Badge
              text={account.is_active ? pa.active : pa.inactive}
              tone={account.is_active ? "accent" : "neutral"}
            />
            {!account.firm_is_active ? <Badge text={pa.firmInactive} tone="danger" /> : null}
            {account.password_change_required ? (
              <Badge text={pa.mustChange} tone="warning" />
            ) : null}
          </View>
          <Text style={styles.muted}>
            {pa.lastLogin}: {account.last_login ? formatDateTime(account.last_login) : pa.never}
          </Text>
          <View style={styles.actions}>
            {account.is_active ? (
              <Button
                title={pa.resetPassword}
                variant="secondary"
                onPress={() => {
                  setError("");
                  setPending({ kind: "reset", account });
                }}
                testID={`sys-portal-reset-${account.id}`}
              />
            ) : null}
            <Button
              title={pa.unlock}
              variant="secondary"
              onPress={() => void quick(account, "unlock")}
              testID={`sys-portal-unlock-${account.id}`}
            />
            {account.is_active ? (
              <Button
                title={pa.deactivate}
                variant="secondary"
                onPress={() => {
                  setError("");
                  setPending({ kind: "deactivate", account });
                }}
                testID={`sys-portal-deactivate-${account.id}`}
              />
            ) : (
              <Button
                title={pa.activate}
                variant="secondary"
                onPress={() => void quick(account, "activate")}
                testID={`sys-portal-activate-${account.id}`}
              />
            )}
          </View>
        </Card>
      ))}
      {pages > 1 ? (
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button
              title="‹"
              variant="secondary"
              disabled={page <= 1}
              onPress={() => setPage(page - 1)}
              testID="sys-portal-prev"
            />
          </View>
          <Text style={styles.body}>
            {page} / {pages}
          </Text>
          <View style={styles.flex}>
            <Button
              title="›"
              variant="secondary"
              disabled={page >= pages}
              onPress={() => setPage(page + 1)}
              testID="sys-portal-next"
            />
          </View>
        </View>
      ) : null}
      <NewPortalAccountSheet
        visible={creating}
        onClose={() => setCreating(false)}
        onCreated={(result) => {
          setCreating(false);
          setIssued(result);
          accounts.reload();
        }}
        onSessionLost={onSessionLost}
      />
      <Sheet
        visible={pending !== null}
        title={sx.confirmTitle}
        onClose={() => setPending(null)}
        testID="sys-portal-confirm-sheet"
      >
        {pending ? (
          <View style={styles.gap}>
            <Text style={styles.body}>
              {pending.kind === "reset"
                ? pa.confirmReset(name(pending.account))
                : pa.confirmDeactivate(name(pending.account))}
            </Text>
            {error ? <Notice tone="error">{error}</Notice> : null}
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button title={pa.cancel} variant="secondary" onPress={() => setPending(null)} />
              </View>
              <View style={styles.flex}>
                <Button
                  title={pending.kind === "reset" ? pa.resetPassword : pa.deactivate}
                  onPress={() => void confirm()}
                  loading={busy}
                  testID="sys-portal-confirm"
                />
              </View>
            </View>
          </View>
        ) : null}
      </Sheet>
      <TemporaryPasswordSheet issued={issued} onClose={() => setIssued(null)} />
    </View>
  );
}

export function UsersScreen({
  user,
  initialPortal = false,
  onOpenAccess,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  initialPortal?: boolean;
  onOpenAccess: (id: number) => void;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const [portal, setPortal] = useState(initialPortal);
  return (
    <Screen title={sy.tabs.users} subtitle={sy.title} onBack={onBack} withNav={false}>
      <View style={styles.gap}>
        <View style={styles.chips}>
          <Chip
            label={sx.staff}
            selected={!portal}
            onPress={() => setPortal(false)}
            testID="sys-tab-staff"
          />
          <Chip
            label={sx.portal}
            selected={portal}
            onPress={() => setPortal(true)}
            testID="sys-tab-portal"
          />
        </View>
        {portal ? (
          <PortalAccounts onSessionLost={onSessionLost} />
        ) : (
          <StaffUsers user={user} onOpenAccess={onOpenAccess} onSessionLost={onSessionLost} />
        )}
      </View>
    </Screen>
  );
}

// --- rol yetkileri -----------------------------------------------------------------------------

const HOLDERS = ["*", ...ROLES.filter((role) => role !== "admin")];
const LETTER_LEVELS: { letter: string; level: AccessLevel }[] = [
  { letter: "r", level: "read" },
  { letter: "v", level: "view" },
  { letter: "c", level: "change" },
  { letter: "a", level: "approve" },
];

/** "Modül › Bölüm (Düzey)" (web'deki describeAccess). */
export function describeAccess(key: string, level: AccessLevel): string | null {
  const levelLabel = LEVEL_LABELS[level];
  const meta = (SECTIONS as Record<string, { module: string; label: string }>)[key];
  if (meta) {
    const module = MODULES.find((m) => m.key === meta.module);
    return `${module?.label ?? meta.module} › ${meta.label} (${levelLabel})`;
  }
  const module = MODULES.find((m) => m.key === key);
  return module ? `${module.label} › bölümlerinden biri (${levelLabel})` : null;
}

/** Hücredeki harfler: kendi paketi ve "+" (rolü olan herkes) paketi. */
export function lettersFor(
  holder: string,
  key: string,
): { level: AccessLevel; anyRole: boolean }[] {
  const own = PACKAGES[holder]?.[key] ?? "";
  const plus = holder === "*" ? "" : (PACKAGES["+"]?.[key] ?? "");
  return LETTER_LEVELS.filter(({ letter }) => own.includes(letter) || plus.includes(letter)).map(
    ({ letter, level }) => ({ level, anyRole: !own.includes(letter) }),
  );
}

function WhoHasSheet({
  target,
  onClose,
  onOpenAccess,
  onSessionLost,
}: {
  target: { key: string; level: AccessLevel; holder: string } | null;
  onClose: () => void;
  onOpenAccess: (id: number) => void;
  onSessionLost: Lost;
}) {
  const [role, setRole] = useState(target && target.holder !== "*" ? target.holder : "");
  const load = useMemo(
    () => (target ? () => getAccessHolders(target.key, target.level) : null),
    [target],
  );
  const holders = useLoad(load, onSessionLost);
  const rows = (holders.data?.holders ?? []).filter((h) => !role || h.user.roles.includes(role));
  return (
    <Sheet
      visible={target !== null}
      title={target ? sy.whoHasTitle(describeAccess(target.key, target.level) ?? target.key) : ""}
      onClose={onClose}
      testID="sys-whohas"
    >
      <View style={styles.gap}>
        <View style={styles.chips}>
          <Chip label={sy.allRoles} selected={!role} onPress={() => setRole("")} />
          {ROLES.filter((r) => r !== "admin").map((r) => (
            <Chip
              key={r}
              label={roleLabel(r)}
              selected={role === r}
              onPress={() => setRole(r)}
              testID={`sys-whohas-role-${r}`}
            />
          ))}
        </View>
        {holders.error ? <Notice tone="error">{holders.error}</Notice> : null}
        {holders.data && rows.length === 0 ? (
          <Text style={styles.muted}>{sy.whoHasEmpty}</Text>
        ) : null}
        {rows.map((h) => (
          <Pressable
            key={`${h.user.id}-${h.source}`}
            accessibilityRole="link"
            onPress={() => onOpenAccess(h.user.id)}
            style={[styles.card, h.source === "revoked" && { opacity: 0.6 }]}
            testID={`sys-whohas-${h.user.id}`}
          >
            <Text
              style={[
                styles.title,
                h.source === "revoked" && { textDecorationLine: "line-through" },
              ]}
            >
              {displayName(h.user)}
            </Text>
            <Text style={styles.muted}>{h.user.username}</Text>
            <Text style={styles.body}>
              {h.source === "role"
                ? sy.fromRoleSource(h.roles.map(roleLabel).join(", "))
                : (sy.sources[h.source] ?? h.source)}
            </Text>
            {h.segregation.length ? (
              <View style={{ gap: 2 }}>
                <Badge text={sy.segregation} tone="warning" />
                {h.segregation.map((text) => (
                  <Text key={text} style={{ color: colors.warning }}>
                    {text}
                  </Text>
                ))}
              </View>
            ) : null}
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}

export function RoleAccessScreen({
  onOpenAccess,
  onBack,
  onSessionLost,
}: {
  onOpenAccess: (id: number) => void;
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const [holder, setHolder] = useState<string>("");
  const [target, setTarget] = useState<{ key: string; level: AccessLevel; holder: string } | null>(
    null,
  );
  const files = useFileShare(onSessionLost);
  const columns = holder ? [holder] : HOLDERS;
  const LETTERS = sy.levelLetters;
  return (
    <Screen title={sy.tabs.roles} subtitle={sy.title} onBack={onBack} withNav={false}>
      <View style={styles.gap}>
        <Text style={styles.muted}>{sy.roleAccessIntro}</Text>
        <Text style={styles.label}>{sy.roleSelect}</Text>
        <View style={styles.chips}>
          <Chip label={sy.roleSelectAll} selected={!holder} onPress={() => setHolder("")} />
          {HOLDERS.map((h) => (
            <Chip
              key={h}
              label={HOLDER_LABELS[h] ?? h}
              selected={holder === h}
              onPress={() => setHolder(h)}
              testID={`sys-roles-holder-${h === "*" ? "all" : h}`}
            />
          ))}
        </View>
        <Button
          title={sy.exportExcel}
          variant="secondary"
          icon="download-outline"
          loading={files.busy === "excel"}
          onPress={() => files.share("excel", accessReportExcel)}
          testID="sys-roles-excel"
        />
        {files.error ? <Notice tone="error">{files.error}</Notice> : null}
        {files.message ? <Success>{files.message}</Success> : null}
        <Text style={styles.muted}>{sy.legend}</Text>
        {MODULES.map((module) => (
          <Card key={module.key} style={styles.gap} testID={`sys-roles-module-${module.key}`}>
            <Text style={styles.heading}>{module.label}</Text>
            {module.sections.map((key) => (
              <View key={key} style={{ gap: 4 }}>
                <Text style={styles.title}>
                  {(SECTIONS as Record<string, { label: string }>)[key]?.label ?? key}
                </Text>
                {columns.map((h) => {
                  const letters = lettersFor(h, key);
                  if (!letters.length) return null;
                  return (
                    <View key={h} style={styles.row}>
                      <Text style={[styles.muted, { minWidth: 110 }]}>{HOLDER_LABELS[h] ?? h}</Text>
                      <View style={[styles.chips, styles.flex]}>
                        {letters.map(({ level, anyRole }) => (
                          <Pressable
                            key={level}
                            accessibilityRole="button"
                            accessibilityLabel={sy.whoHasCell(
                              HOLDER_LABELS[h] ?? h,
                              describeAccess(key, level) ?? key,
                            )}
                            onPress={() => setTarget({ key, level, holder: h })}
                            testID={`sys-roles-cell-${h === "*" ? "all" : h}-${key}-${level}`}
                            style={({ pressed }) => [
                              {
                                paddingHorizontal: 10,
                                paddingVertical: 4,
                                borderRadius: 8,
                                borderWidth: 1,
                                borderColor: colors.border,
                                opacity: anyRole ? 0.5 : 1,
                              },
                              pressed && styles.pressed,
                            ]}
                          >
                            <Text style={[styles.body, { color: colors.accent }]}>
                              {LETTERS[level]}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  );
                })}
              </View>
            ))}
          </Card>
        ))}
      </View>
      <WhoHasSheet
        key={target ? `${target.key}-${target.level}-${target.holder}` : "none"}
        target={target}
        onClose={() => setTarget(null)}
        onOpenAccess={(id) => {
          setTarget(null);
          onOpenAccess(id);
        }}
        onSessionLost={onSessionLost}
      />
    </Screen>
  );
}

// --- bu cihaz ----------------------------------------------------------------------------------

const idleMinutes = (seconds: number | undefined) => Math.max(1, Math.round((seconds ?? 0) / 60));

export function DeviceScreen({
  onBack,
  onSessionLost,
}: {
  onBack: () => void;
  onSessionLost: Lost;
}) {
  const me = useLoad(fetchMe, onSessionLost);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const user = me.data;
  const isField = Boolean(user?.field_device);

  async function toggle(enabled: boolean) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await setFieldDevice(enabled);
      setMessage(result.enabled ? sy.deviceMarked : sy.deviceUnmarked);
      me.reload();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title={sy.tabs.device} subtitle={sy.title} onBack={onBack} withNav={false}>
      <Card style={styles.gap}>
        <Text style={styles.heading}>{sy.deviceTitle}</Text>
        {me.error ? <Notice tone="error">{me.error}</Notice> : null}
        {user ? (
          <>
            <Text style={styles.title} testID="sys-device-state">
              {isField ? sy.deviceIsField : sy.deviceNotField}
            </Text>
            <Text style={styles.body}>
              {sy.deviceHelp(isField ? idleMinutes(user.idle_timeout_seconds) : 10)}
            </Text>
            {error ? <Notice tone="error">{error}</Notice> : null}
            {message ? <Success>{message}</Success> : null}
            <View style={styles.switchRow}>
              <Text style={[styles.body, styles.flex]}>{sy.deviceSwitch}</Text>
              <Switch
                value={isField}
                disabled={busy}
                onValueChange={(value) => void toggle(value)}
                testID="sys-device-switch"
              />
            </View>
            <Text style={styles.muted}>
              {sy.deviceCurrentIdle(idleMinutes(user.idle_timeout_seconds))}
            </Text>
          </>
        ) : null}
      </Card>
    </Screen>
  );
}
