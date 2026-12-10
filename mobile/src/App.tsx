import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { fetchCsrf, fetchMe, logout } from "./api/auth";
import { errorMessage, isSessionExpired, isUnauthenticated } from "./api/client";
import { markActivity } from "./api/idle";
import type { CurrentUser } from "./api/types";
import { Button, Glow, Notice } from "./components/ui";
import { HomeScreen } from "./screens/HomeScreen";
import { LoginScreen } from "./screens/LoginScreen";
import { WebScreen } from "./screens/WebScreen";
import { t } from "./strings";
import { colors } from "./theme";

type State =
  | { kind: "loading" }
  | { kind: "offline"; message: string }
  | { kind: "signedOut"; notice?: string }
  | { kind: "signedIn"; user: CurrentUser; webPath: string | null };

/** Açılışta oturumu sunucudan okur; sonuç ekran durumudur. */
async function resolveSession(): Promise<State> {
  try {
    await fetchCsrf();
    const user = await fetchMe();
    return user.account_type === "staff"
      ? { kind: "signedIn", user, webPath: null }
      : { kind: "signedOut", notice: t.login.staffOnly };
  } catch (err) {
    if (isUnauthenticated(err)) {
      return {
        kind: "signedOut",
        notice: isSessionExpired(err) ? t.login.sessionExpired : undefined,
      };
    }
    return { kind: "offline", message: errorMessage(err) };
  }
}

export default function App() {
  const [state, setState] = useState<State>({ kind: "loading" });

  // Oturum var mı? (Açılışta ve web ekranından dönüşte.)
  const boot = useCallback(() => {
    void resolveSession().then(setState);
  }, []);

  useEffect(() => {
    boot();
  }, [boot]);

  const start = useCallback(() => {
    setState({ kind: "loading" });
    boot();
  }, [boot]);

  const onSessionLost = useCallback((err: unknown) => {
    setState({
      kind: "signedOut",
      notice: isSessionExpired(err) ? t.login.sessionExpired : undefined,
    });
  }, []);

  const onLogout = useCallback(async () => {
    await logout().catch(() => undefined);
    setState({ kind: "signedOut" });
  }, []);

  const closeWeb = useCallback(() => {
    // Web ekranında oturum kapanmış ya da şifre/2FA değişmiş olabilir: kullanıcı yeniden okunur.
    start();
  }, [start]);

  let body;
  switch (state.kind) {
    case "loading":
      body = (
        <View style={styles.center}>
          <Glow />
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={styles.muted}>{t.common.loading}</Text>
        </View>
      );
      break;
    case "offline":
      body = (
        <View style={[styles.center, styles.padded]}>
          <Glow />
          <Notice tone="error">{state.message}</Notice>
          <Button title={t.common.retry} onPress={start} />
        </View>
      );
      break;
    case "signedOut":
      body = (
        <LoginScreen
          notice={state.notice}
          onSignedIn={(user) => setState({ kind: "signedIn", user, webPath: null })}
        />
      );
      break;
    case "signedIn":
      body = state.webPath ? (
        <WebScreen path={state.webPath} onClose={closeWeb} />
      ) : (
        <HomeScreen
          user={state.user}
          onOpenWeb={(path) => setState({ ...state, webPath: path })}
          onLogout={onLogout}
          onSessionLost={onSessionLost}
        />
      );
      break;
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView
        // Üst boşluğu ekranlar kendisi bırakır: yeşil ışıma durum çubuğunun altına da uzanır.
        edges={["left", "right", "bottom"]}
        style={styles.root}
        onTouchStart={() => markActivity()}
      >
        <StatusBar style="light" />
        {body}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  padded: { padding: 20 },
  muted: { fontSize: 15, color: colors.muted },
});
