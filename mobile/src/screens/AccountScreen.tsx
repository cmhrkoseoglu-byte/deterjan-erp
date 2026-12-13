// Hesabım: kullanıcı bilgisi, şifre değiştirme, iki aşamalı doğrulama, çıkış.
// Geçici şifreyle girişte ya da rol 2FA isterken uygulama yalnız bu ekranı gösterir (zorunlu kurulum).
import { useCallback, useEffect, useState } from "react";
import { Linking, StyleSheet, Text, Vibration, View } from "react-native";
import { SvgXml } from "react-native-svg";
import {
  changePassword,
  confirmOtpSetup,
  disableOtp,
  fetchSecurity,
  startOtpSetup,
} from "../api/auth";
import { ApiError, errorMessage, isUnauthenticated } from "../api/client";
import type { CurrentUser, OtpSetup, SecurityStatus } from "../api/types";
import { PrinterField, useRememberedPrinter } from "../components/PrintAction";
import { Screen } from "../components/Screen";
import { Button, Card, Field, Notice, SectionHeader, Success } from "../components/ui";
import { UpdateSection } from "../components/UpdateViews";
import { APP_VERSION } from "../config";
import { printTest } from "../printing/printers";
import { disablePush, enablePush, pushStatus, type PushState } from "../push/push";
import { roleLabel, t } from "../strings";
import { colors, radius } from "../theme";
import { VIBRATE_ERROR, VIBRATE_OK } from "../vibrate";

/** Gizli anahtarı elle yazmayı kolaylaştırmak için 4'lü gruplar. */
export function groupSecret(secret: string): string {
  return secret.replace(/(.{4})(?=.)/g, "$1 ");
}

export function AccountScreen({
  user,
  forced,
  onUserChanged,
  onLogout,
  onSessionLost,
}: {
  user: CurrentUser;
  /** Şifre ya da 2FA kurulumu zorunlu: menü yok, yalnız bu ekran. */
  forced: boolean;
  /** Şifre/2FA değişti: kullanıcı sunucudan yeniden okunur. */
  onUserChanged: () => void;
  onLogout: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [security, setSecurity] = useState<SecurityStatus | null>(null);
  const [error, setError] = useState("");

  const fail = useCallback(
    (err: unknown) => {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    },
    [onSessionLost],
  );

  const loadSecurity = useCallback(() => {
    void fetchSecurity().then(
      (data) => {
        setSecurity(data);
        setError("");
      },
      (err: unknown) => fail(err),
    );
  }, [fail]);

  useEffect(() => {
    loadSecurity();
  }, [loadSecurity]);

  const name = user.full_name.trim() || user.username;

  return (
    <Screen title={t.account.title} withNav={!forced}>
      <Card>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.muted}>
          {t.account.username}: {user.username}
        </Text>
        <Text style={styles.muted}>
          {user.roles.length ? user.roles.map(roleLabel).join(", ") : t.home.noRole}
        </Text>
      </Card>

      {user.password_change_required ? (
        <Notice tone="warning">{t.account.forcedPassword}</Notice>
      ) : user.otp_setup_required ? (
        <Notice tone="warning">{t.account.forcedOtp}</Notice>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      <PasswordSection
        help={security?.password_help ?? []}
        onChanged={() => {
          loadSecurity();
          onUserChanged();
        }}
        onSessionLost={onSessionLost}
      />

      {security && !user.password_change_required ? (
        <OtpSection
          security={security}
          onChanged={() => {
            loadSecurity();
            onUserChanged();
          }}
          onSessionLost={onSessionLost}
        />
      ) : null}

      {!forced ? <PushSection /> : null}
      {!forced ? <PrinterSection /> : null}
      {!forced ? <UpdateSection /> : null}

      <Button
        title={t.account.logout}
        icon="log-out-outline"
        variant="secondary"
        onPress={onLogout}
        testID="logout"
      />
      <Text style={[styles.muted, styles.center]}>{t.home.version(APP_VERSION)}</Text>
    </Screen>
  );
}

function PasswordSection({
  help,
  onChanged,
  onSessionLost,
}: {
  help: string[];
  onChanged: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPassword2, setNewPassword2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit() {
    setDone(false);
    if (!oldPassword || !newPassword) return setError(t.account.passwordRequired);
    if (newPassword !== newPassword2) return setError(t.account.passwordMismatch);
    setBusy(true);
    setError("");
    try {
      await changePassword({ old_password: oldPassword, new_password: newPassword });
      setOldPassword("");
      setNewPassword("");
      setNewPassword2("");
      setDone(true);
      onChanged();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SectionHeader title={t.account.passwordTitle} />
      <Card>
        <Field
          label={t.account.oldPassword}
          value={oldPassword}
          onChangeText={setOldPassword}
          secureTextEntry
          autoComplete="current-password"
          editable={!busy}
          testID="old-password"
        />
        <Field
          label={t.account.newPassword}
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
          autoComplete="new-password"
          editable={!busy}
          testID="new-password"
        />
        <Field
          label={t.account.newPassword2}
          value={newPassword2}
          onChangeText={setNewPassword2}
          secureTextEntry
          autoComplete="new-password"
          editable={!busy}
          testID="new-password2"
        />
        {help.length ? (
          <View style={styles.help}>
            {help.map((line) => (
              <Text key={line} style={styles.muted}>
                • {line}
              </Text>
            ))}
          </View>
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        {done ? <Success>{t.account.passwordChanged}</Success> : null}
        <Button
          title={t.account.changePassword}
          onPress={() => void submit()}
          loading={busy}
          testID="change-password"
        />
      </Card>
    </>
  );
}

function OtpSection({
  security,
  onChanged,
  onSessionLost,
}: {
  security: SecurityStatus;
  onChanged: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [setup, setSetup] = useState<OtpSetup | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setInfo("");
    try {
      await action();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else {
        if (err instanceof ApiError && err.code === "invalid_otp") setCode("");
        setError(errorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  }

  const start = () =>
    run(async () => {
      setSetup(await startOtpSetup());
      setCode("");
    });

  const confirm = () => {
    if (!code.trim()) return setError(t.account.otpCodeRequired);
    return run(async () => {
      setCodes(await confirmOtpSetup(code.trim()));
      setSetup(null);
      setCode("");
    });
  };

  const disable = () =>
    run(async () => {
      await disableOtp(password);
      setPassword("");
      setInfo(t.account.otpDisabled);
      onChanged();
    });

  async function openAuthenticator(uri: string) {
    try {
      await Linking.openURL(uri);
    } catch {
      setError(t.account.otpNoApp);
    }
  }

  return (
    <>
      <SectionHeader title={t.account.otpTitle} />
      <Card>
        <Text style={styles.status} testID="otp-status">
          {security.otp_enabled
            ? t.account.otpOn(security.recovery_codes_remaining)
            : t.account.otpOff}
        </Text>

        {codes ? (
          <>
            <Text style={styles.subTitle}>{t.account.recoveryTitle}</Text>
            <Notice tone="warning">{t.account.recoveryHelp}</Notice>
            <View style={styles.codes} testID="recovery-codes">
              {codes.map((c) => (
                <Text key={c} style={styles.code} selectable>
                  {c}
                </Text>
              ))}
            </View>
            <Button
              title={t.account.recoveryDone}
              onPress={() => {
                setCodes(null);
                onChanged();
              }}
              testID="recovery-done"
            />
          </>
        ) : setup ? (
          <>
            <Text style={styles.muted}>{t.account.otpScan}</Text>
            <View style={styles.qr}>
              <SvgXml xml={setup.qr_svg} width={220} height={220} />
            </View>
            <Text style={styles.muted}>{t.account.otpSecret}</Text>
            <Text style={styles.secret} selectable testID="otp-secret">
              {groupSecret(setup.secret)}
            </Text>
            <Button
              title={t.account.otpOpenApp}
              icon="open-outline"
              variant="secondary"
              onPress={() => void openAuthenticator(setup.uri)}
            />
            <Field
              label={t.account.otpCode}
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              editable={!busy}
              onSubmitEditing={() => void confirm()}
              testID="otp-code"
            />
            {error ? <Notice tone="error">{error}</Notice> : null}
            <Button
              title={t.account.otpConfirm}
              onPress={() => void confirm()}
              loading={busy}
              testID="otp-confirm"
            />
          </>
        ) : security.otp_enabled ? (
          security.otp_required ? (
            <Text style={styles.muted}>{t.account.otpRequiredNote}</Text>
          ) : (
            <>
              <Text style={styles.subTitle}>{t.account.otpDisableTitle}</Text>
              <Field
                label={t.account.password}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                editable={!busy}
                testID="otp-disable-password"
              />
              {error ? <Notice tone="error">{error}</Notice> : null}
              <Button
                title={t.account.otpDisable}
                variant="secondary"
                onPress={() => void disable()}
                loading={busy}
                disabled={!password}
              />
            </>
          )
        ) : (
          <>
            {error ? <Notice tone="error">{error}</Notice> : null}
            {info ? <Success>{info}</Success> : null}
            <Button
              title={t.account.otpStart}
              icon="shield-checkmark-outline"
              onPress={() => void start()}
              loading={busy}
              testID="otp-start"
            />
          </>
        )}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  name: { fontSize: 20, fontWeight: "600", color: colors.text },
  muted: { fontSize: 14, color: colors.muted, lineHeight: 20 },
  center: { textAlign: "center" },
  help: { gap: 2 },
  status: { fontSize: 16, fontWeight: "600", color: colors.text },
  subTitle: { fontSize: 16, fontWeight: "600", color: colors.text, marginTop: 4 },
  qr: {
    alignSelf: "center",
    padding: 12,
    borderRadius: 20,
    backgroundColor: "#ffffff",
  },
  secret: {
    fontSize: 18,
    fontFamily: "monospace",
    color: colors.text,
    letterSpacing: 1,
  },
  codes: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    padding: 14,
    borderRadius: radius.card / 2,
    backgroundColor: colors.surfaceHigh,
  },
  code: { width: "45%", fontSize: 16, fontFamily: "monospace", color: colors.text },
});

/** Anlık bildirimleri bu cihazda açma ve kapama. */
function PushSection() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void pushStatus().then(setState, () => setState("unavailable"));
  }, []);

  async function toggle() {
    setBusy(true);
    setError("");
    try {
      if (state === "on") {
        await disablePush();
        setState("off");
      } else {
        setState(await enablePush());
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!state) return null;
  const text =
    state === "on"
      ? t.push.on
      : state === "denied"
        ? t.push.denied
        : state === "unavailable"
          ? t.push.unavailable
          : t.push.off;
  return (
    <View style={printerStyles.wrap}>
      <SectionHeader title={t.push.title} />
      <Card style={printerStyles.card}>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Text style={styles.muted} testID="push-state">
          {text}
        </Text>
        {state === "on" || state === "off" ? (
          <Button
            title={state === "on" ? t.push.turnOff : t.push.turnOn}
            icon={state === "on" ? "notifications-off-outline" : "notifications-outline"}
            variant="secondary"
            onPress={() => void toggle()}
            loading={busy}
            testID="push-toggle"
          />
        ) : null}
        {state === "denied" ? (
          <Button
            title={t.push.openSettings}
            icon="settings-outline"
            variant="secondary"
            onPress={() => void Linking.openSettings()}
            testID="push-settings"
          />
        ) : null}
      </Card>
    </View>
  );
}

/** Bu cihazın etiket yazıcısı ve deneme etiketi (cihazdan, sunucuya gitmez). */
function PrinterSection() {
  const [printer, setPrinter] = useRememberedPrinter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function test() {
    if (!printer) return setError(t.print.printerRequired);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await printTest(printer);
      Vibration.vibrate(VIBRATE_OK);
      setMessage(t.print.testSent(printer.code));
    } catch (err) {
      setError(errorMessage(err));
      Vibration.vibrate(VIBRATE_ERROR);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={printerStyles.wrap}>
      <SectionHeader title={t.print.printer} />
      <Card style={printerStyles.card}>
        {message ? <Success>{message}</Success> : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <PrinterField
          printer={printer}
          onChange={(row) => {
            setError("");
            setPrinter(row);
          }}
          testID="account-printer"
        />
        {printer ? (
          <Text style={styles.muted}>
            {t.print.printerHost(printer.host, printer.port, printer.dpi)}
          </Text>
        ) : null}
        <Text style={styles.muted}>{t.print.help}</Text>
        <Button
          title={t.print.test}
          icon="print-outline"
          variant="secondary"
          onPress={() => void test()}
          loading={busy}
          testID="printer-test"
        />
      </Card>
    </View>
  );
}

const printerStyles = StyleSheet.create({
  wrap: { gap: 12 },
  card: { gap: 12 },
});
