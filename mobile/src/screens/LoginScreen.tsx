import { useState } from "react";
import { Image, KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from "react-native";
import { login, logout } from "../api/auth";
import { ApiError, errorMessage } from "../api/client";
import type { CurrentUser } from "../api/types";
import { Button, Field, Notice } from "../components/ui";
import { APP_VERSION } from "../config";
import { t } from "../strings";
import { colors } from "../theme";

export function LoginScreen({
  notice,
  onSignedIn,
}: {
  /** Girişten önce gösterilecek bilgi (ör. oturum hareketsizlikten kapandı). */
  notice?: string;
  onSignedIn: (user: CurrentUser) => void;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [needsOtp, setNeedsOtp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!username.trim() || !password) {
      setError(t.login.required);
      return;
    }
    if (needsOtp && !otp.trim()) {
      setError(t.login.otpRequired);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const user = await login({
        username: username.trim(),
        password,
        ...(needsOtp ? { otp_code: otp.trim() } : {}),
      });
      if (user.account_type !== "staff") {
        await logout().catch(() => undefined);
        setError(t.login.staffOnly);
        return;
      }
      setPassword("");
      setOtp("");
      onSignedIn(user);
    } catch (err) {
      if (err instanceof ApiError && err.code === "otp_required") {
        setNeedsOtp(true);
        setError("");
      } else {
        if (err instanceof ApiError && err.code === "invalid_otp") setOtp("");
        setError(errorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="height">
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Image
            source={require("../../assets/icon.png")}
            style={styles.logo}
            accessibilityIgnoresInvertColors
          />
          <Text style={styles.title}>{t.appName}</Text>
          {notice ? <Notice tone="warning">{notice}</Notice> : null}
          <Field
            label={t.login.username}
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            editable={!busy}
            testID="username"
          />
          <Field
            label={t.login.password}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="password"
            editable={!busy}
            onSubmitEditing={needsOtp ? undefined : submit}
            testID="password"
          />
          {needsOtp ? (
            <>
              <Field
                label={t.login.otp}
                value={otp}
                onChangeText={setOtp}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="one-time-code"
                autoFocus
                editable={!busy}
                onSubmitEditing={submit}
                testID="otp"
              />
              <Text style={styles.help}>{t.login.otpHelp}</Text>
            </>
          ) : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button
            title={busy ? t.login.submitting : t.login.submit}
            onPress={submit}
            loading={busy}
            testID="submit"
          />
          <Text style={styles.version}>{t.home.version(APP_VERSION)}</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 20,
    backgroundColor: colors.background,
  },
  card: {
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
    gap: 16,
    padding: 24,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  logo: { width: 96, height: 96, alignSelf: "center" },
  title: { fontSize: 24, fontWeight: "700", color: colors.brand, textAlign: "center" },
  help: { fontSize: 14, color: colors.muted },
  version: { fontSize: 13, color: colors.muted, textAlign: "center" },
});
