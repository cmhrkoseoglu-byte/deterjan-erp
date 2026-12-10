import { useState } from "react";
import { Image, KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { login, logout } from "../api/auth";
import { ApiError, errorMessage } from "../api/client";
import type { CurrentUser } from "../api/types";
import { Button, Field, Glow, Notice } from "../components/ui";
import { APP_VERSION } from "../config";
import { t } from "../strings";
import { colors, radius } from "../theme";

export function LoginScreen({
  notice,
  onSignedIn,
}: {
  /** Girişten önce gösterilecek bilgi (ör. oturum hareketsizlikten kapandı). */
  notice?: string;
  onSignedIn: (user: CurrentUser) => void;
}) {
  const insets = useSafeAreaInsets();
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
      <Glow height={420} />
      <ScrollView
        contentContainerStyle={[styles.container, { paddingTop: insets.top + 20 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.content}>
          <View style={styles.hero}>
            <View style={styles.logoTile}>
              <Image
                source={require("../../assets/icon.png")}
                style={styles.logo}
                accessibilityIgnoresInvertColors
              />
            </View>
            <Text style={styles.title}>{t.appName}</Text>
            <Text style={styles.subtitle}>{t.login.subtitle}</Text>
          </View>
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
                keyboardType="number-pad"
                autoFocus
                editable={!busy}
                onSubmitEditing={submit}
                testID="otp"
              />
              <Text style={styles.help}>{t.login.otpHelp}</Text>
            </>
          ) : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          <View style={styles.actions}>
            <Button
              title={busy ? t.login.submitting : t.login.submit}
              onPress={submit}
              loading={busy}
              testID="submit"
            />
          </View>
          <Text style={styles.version}>{t.home.version(APP_VERSION)}</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  container: { flexGrow: 1, justifyContent: "center", padding: 24 },
  content: { width: "100%", maxWidth: 460, alignSelf: "center", gap: 16 },
  hero: { alignItems: "center", gap: 10, marginBottom: 12 },
  logoTile: {
    width: 96,
    height: 96,
    borderRadius: 26,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  logo: { width: 76, height: 76, borderRadius: radius.card },
  title: { fontSize: 34, fontWeight: "600", color: colors.text, textAlign: "center" },
  subtitle: { fontSize: 16, color: "rgba(255,255,255,0.75)", textAlign: "center" },
  help: { fontSize: 14, color: colors.muted, marginHorizontal: 16 },
  actions: { marginTop: 8 },
  version: { fontSize: 13, color: colors.muted, textAlign: "center" },
});
