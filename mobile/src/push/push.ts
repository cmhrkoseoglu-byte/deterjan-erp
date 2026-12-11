// Anlık bildirim (A8): Firebase Cloud Messaging jetonu sunucuya kaydedilir; sunucu bildirim
// oluşunca yalnız başlığı gönderir. Dokununca görev ya da bildirim listesi açılır.
// Tercih (açık/kapalı) ve son kaydedilen jeton cihazda tutulur.
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { api } from "../api/client";
import { APP_VERSION } from "../config";

const TOKEN_KEY = "bildirim.jeton";
const OFF_KEY = "bildirim.kapali";
export const CHANNEL_ID = "bildirimler";

export type PushState = "on" | "off" | "denied" | "unavailable";

/** Uygulama açıkken gelen bildirim de üstte görünür (ses yok). */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: "Bildirimler",
    // Enum paketin tür dosyasından yeniden dışa aktarılır; import eklentisi onu göremiyor.
    // eslint-disable-next-line import/namespace
    importance: Notifications.AndroidImportance.HIGH,
  });
}

async function register(token: string): Promise<void> {
  await api.post("/workflow/push-devices/", {
    token,
    platform: "android",
    app_version: APP_VERSION,
  });
  await AsyncStorage.setItem(TOKEN_KEY, token);
}

/** Kullanıcı bildirimleri kapatmış mı? (Varsayılan açık.) */
export async function pushTurnedOff(): Promise<boolean> {
  return (await AsyncStorage.getItem(OFF_KEY)) === "1";
}

/**
 * İzin ister, jetonu alır ve sunucuya kaydeder. `ask` yanlışsa izin sorulmaz (yalnız verilmişse
 * kaydeder). Firebase yapılandırması olmayan derlemede jeton alınamaz: "unavailable".
 */
export async function enablePush({ ask = true }: { ask?: boolean } = {}): Promise<PushState> {
  await ensureChannel();
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && ask && permission.canAskAgain) {
    permission = await Notifications.requestPermissionsAsync();
  }
  if (!permission.granted) return "denied";
  let token: string;
  try {
    token = (await Notifications.getDevicePushTokenAsync()).data as string;
  } catch {
    return "unavailable";
  }
  await register(token);
  await AsyncStorage.removeItem(OFF_KEY);
  return "on";
}

/** Hesabım'da gösterilen durum (izin sormaz, sunucuya gitmez). */
export async function pushStatus(): Promise<PushState> {
  if (await pushTurnedOff()) return "off";
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) return permission.canAskAgain ? "off" : "denied";
  return (await AsyncStorage.getItem(TOKEN_KEY)) ? "on" : "off";
}

/** Bildirimleri kapatır: cihaz kaydı sunucudan silinir, tercih cihazda saklanır. */
export async function disablePush(): Promise<void> {
  await unregisterDevice();
  await AsyncStorage.setItem(OFF_KEY, "1");
}

/** Bu cihazın kaydını sunucudan siler (çıkışta; oturum henüz açıkken çağrılır). */
export async function unregisterDevice(): Promise<void> {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (!token) return;
  try {
    await api.post("/workflow/push-devices/unregister/", { token });
  } finally {
    await AsyncStorage.removeItem(TOKEN_KEY);
  }
}

/** Girişten sonra: kullanıcı kapatmadıysa izni sorar ve cihazı kaydeder (hata sessiz). */
export async function registerAfterSignIn(): Promise<PushState> {
  if (await pushTurnedOff()) return "off";
  try {
    return await enablePush();
  } catch {
    return "unavailable";
  }
}

/** Firebase jetonu yenilenirse yeniden kaydeder. */
export function watchTokenChanges(): () => void {
  const sub = Notifications.addPushTokenListener((token) => {
    void pushTurnedOff().then((off) => {
      if (!off) void register(token.data as string).catch(() => undefined);
    });
  });
  return () => sub.remove();
}

export type PushTarget = "tasks" | "notifications";

function targetOf(response: Notifications.NotificationResponse): PushTarget {
  const data = (response.notification.request.content.data ?? {}) as Record<string, unknown>;
  return data.task_id ? "tasks" : "notifications";
}

/** Bildirime dokununca açılacak sekme (uygulama kapalıyken açıldıysa ilk dokunuş da). */
export function watchTaps(onOpen: (target: PushTarget) => void): () => void {
  void Notifications.getLastNotificationResponseAsync().then((response) => {
    if (response) {
      onOpen(targetOf(response));
      void Notifications.clearLastNotificationResponseAsync();
    }
  });
  const sub = Notifications.addNotificationResponseReceivedListener((response) =>
    onOpen(targetOf(response)),
  );
  return () => sub.remove();
}
