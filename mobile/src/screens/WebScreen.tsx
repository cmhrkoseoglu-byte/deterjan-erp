// Seyrek kullanılan yönetim ekranları uygulama içinde web görünümüyle açılır (karar 2026-12-10,
// "karma" kapsam). Oturum çerezi Android çerez deposunda ortak olduğundan yeniden giriş gerekmez.
// Yalnız sunucunun kendi sayfaları açılır; başka adresler sistem tarayıcısına gider.
import { useEffect, useRef, useState, type ComponentType, type RefAttributes } from "react";
import { BackHandler, Linking, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView as SharedWebView } from "react-native-webview";
import type {
  AndroidWebViewProps,
  WebViewErrorEvent,
  WebViewNavigation,
} from "react-native-webview/lib/WebViewTypes";
import { IconButton, Notice } from "../components/ui";
import { isServerUrl, SERVER_URL } from "../config";
import { t } from "../strings";
import { colors } from "../theme";

/** Web görünümünün uygulamada kullanılan yöntemleri. */
interface WebViewHandle {
  goBack: () => void;
}

// Paketin ortak tipi iOS/Android/Windows özelliklerinin kesişimi olduğundan TypeScript 6'da
// kullanılamaz hale geliyor; uygulama yalnız Android'de çalışır, Android tipi kullanılır.
const WebView = SharedWebView as unknown as ComponentType<
  AndroidWebViewProps & RefAttributes<WebViewHandle>
>;

export function WebScreen({ path, onClose }: { path: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const webRef = useRef<WebViewHandle>(null);
  const canGoBack = useRef(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (canGoBack.current) webRef.current?.goBack();
      else onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  function allow(request: { url: string }): boolean {
    if (isServerUrl(request.url) || request.url === "about:blank") return true;
    void Linking.openURL(request.url);
    return false;
  }

  return (
    <View style={styles.flex}>
      <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
        <IconButton
          icon="chevron-back"
          label={t.web.back}
          onPress={onClose}
          size={44}
          testID="web-back"
        />
        <Text style={styles.title}>{t.web.title}</Text>
        <View style={styles.spacer} />
      </View>
      {error ? (
        <View style={styles.error}>
          <Notice tone="error">
            {t.web.error} {error}
          </Notice>
        </View>
      ) : null}
      <WebView
        ref={webRef}
        source={{ uri: `${SERVER_URL}${path}` }}
        style={styles.flex}
        onShouldStartLoadWithRequest={allow}
        onNavigationStateChange={(nav: WebViewNavigation) => {
          canGoBack.current = nav.canGoBack;
        }}
        onLoadStart={() => setError("")}
        onError={(e: WebViewErrorEvent) => setError(e.nativeEvent.description)}
        setSupportMultipleWindows={false}
        javaScriptEnabled
        domStorageEnabled
        thirdPartyCookiesEnabled={false}
        allowFileAccess={false}
        mixedContentMode="never"
        renderLoading={() => <Text style={styles.loading}>{t.common.loading}</Text>}
        startInLoadingState
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: { fontSize: 17, fontWeight: "600", color: colors.text },
  spacer: { width: 44 },
  error: { padding: 8 },
  loading: {
    padding: 20,
    fontSize: 16,
    color: colors.muted,
    textAlign: "center",
    backgroundColor: colors.background,
  },
});
