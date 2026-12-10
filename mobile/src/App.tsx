import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, BackHandler, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { fetchCsrf, fetchMe, logout } from "./api/auth";
import { errorMessage, isSessionExpired, isUnauthenticated } from "./api/client";
import { markActivity } from "./api/idle";
import type { CurrentUser } from "./api/types";
import { fetchUnreadCount } from "./api/workflow";
import { BottomNav, type Tab } from "./components/BottomNav";
import { Button, Glow, Notice } from "./components/ui";
import { AccountScreen } from "./screens/AccountScreen";
import { HomeScreen } from "./screens/HomeScreen";
import { LoginScreen } from "./screens/LoginScreen";
import { NotificationsScreen } from "./screens/NotificationsScreen";
import { ScanScreen } from "./screens/ScanScreen";
import { TasksScreen } from "./screens/TasksScreen";
import { t } from "./strings";
import { colors } from "./theme";

type State =
  | { kind: "loading" }
  | { kind: "offline"; message: string }
  | { kind: "signedOut"; notice?: string }
  | { kind: "signedIn"; user: CurrentUser; tab: Tab };

/** Zorunlu kurulumdaki kullanıcı Hesabım'da başlar; kurulum bitince de orada kalır (onay görünür). */
function signedIn(user: CurrentUser): State {
  const forced = user.password_change_required || user.otp_setup_required;
  return { kind: "signedIn", user, tab: forced ? "account" : "home" };
}

/** Açılışta oturumu sunucudan okur; sonuç ekran durumudur. */
async function resolveSession(): Promise<State> {
  try {
    await fetchCsrf();
    const user = await fetchMe();
    return user.account_type === "staff"
      ? signedIn(user)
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
  const [unread, setUnread] = useState(0);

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

  const setTab = useCallback((tab: Tab) => {
    setState((prev) => (prev.kind === "signedIn" ? { ...prev, tab } : prev));
  }, []);

  /** Şifre/2FA değişti: kullanıcı sunucudan yeniden okunur (zorunlu kurulum biter mi?). */
  const refreshUser = useCallback(() => {
    fetchMe().then(
      (user) => setState((prev) => (prev.kind === "signedIn" ? { ...prev, user } : prev)),
      (err: unknown) => {
        if (isUnauthenticated(err)) onSessionLost(err);
      },
    );
  }, [onSessionLost]);

  const refreshUnread = useCallback(() => {
    fetchUnreadCount().then(setUnread, () => undefined);
  }, []);

  // Donanım geri tuşu: ana sayfa dışındaki sekmeden ana sayfaya döner.
  const signedInTab = state.kind === "signedIn" ? state.tab : null;
  useEffect(() => {
    if (!signedInTab || signedInTab === "home") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setTab("home");
      return true;
    });
    return () => sub.remove();
  }, [signedInTab, setTab]);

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
      body = <LoginScreen notice={state.notice} onSignedIn={(user) => setState(signedIn(user))} />;
      break;
    case "signedIn": {
      const { user } = state;
      // Geçici şifre ya da zorunlu 2FA kurulumu: yalnız Hesabım, menü yok (sunucu da diğer
      // uç noktaları 403 ile kapatır).
      const forced = user.password_change_required || user.otp_setup_required;
      const tab: Tab = forced ? "account" : state.tab;
      body = (
        <View style={styles.flex}>
          {tab === "home" ? (
            <HomeScreen
              user={user}
              onNavigate={setTab}
              onUnread={setUnread}
              onSessionLost={onSessionLost}
            />
          ) : tab === "tasks" ? (
            <TasksScreen onSessionLost={onSessionLost} />
          ) : tab === "scan" ? (
            <ScanScreen onSessionLost={onSessionLost} />
          ) : tab === "notifications" ? (
            <NotificationsScreen onSessionLost={onSessionLost} onUnreadChanged={refreshUnread} />
          ) : (
            <AccountScreen
              user={user}
              forced={forced}
              onUserChanged={refreshUser}
              onLogout={onLogout}
              onSessionLost={onSessionLost}
            />
          )}
          {forced ? null : <BottomNav active={tab} unread={unread} onSelect={setTab} />}
        </View>
      );
      break;
    }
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
  flex: { flex: 1 },
  root: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  padded: { padding: 20 },
  muted: { fontSize: 15, color: colors.muted },
});
