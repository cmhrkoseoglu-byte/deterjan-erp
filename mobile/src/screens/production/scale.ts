// Bu cihazda son seçilen terazi (cihaz başına hatırlanır; web'deki gibi).
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "uretim.terazi";

export async function rememberedScale(): Promise<number | null> {
  try {
    const value = await AsyncStorage.getItem(KEY);
    return value ? Number(value) : null;
  } catch {
    return null;
  }
}

export async function rememberScale(id: number | null): Promise<void> {
  try {
    if (id === null) await AsyncStorage.removeItem(KEY);
    else await AsyncStorage.setItem(KEY, String(id));
  } catch {
    // Depolama yoksa seçim yalnız bu oturumda kalır.
  }
}
