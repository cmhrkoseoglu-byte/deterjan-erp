// Ortak bileşenler: hap biçimli büyük düğmeler, cam yüzeyler, yuvarlak simge düğmeleri.
// Dokunma alanları saha tabletleri ve eldivenli kullanım için en az 48 dp.
import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import type { ComponentProps, ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { colors, glow, radius } from "../theme";

export type IconName = ComponentProps<typeof Ionicons>["name"];

export function Button({
  title,
  onPress,
  disabled,
  loading,
  variant = "primary",
  icon,
  testID,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: "primary" | "secondary";
  icon?: IconName;
  testID?: string;
}) {
  const primary = variant === "primary";
  const fg = primary ? colors.onLight : colors.text;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled || loading) }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        primary ? styles.primary : styles.secondary,
        (disabled || loading) && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.buttonRow}>
          {icon ? <Ionicons name={icon} size={20} color={fg} /> : null}
          <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** Yuvarlak, cam zeminli simge düğmesi (isteğe bağlı sayı rozetiyle). */
export function IconButton({
  icon,
  label,
  onPress,
  badge,
  active,
  size = 52,
  testID,
}: {
  icon: IconName;
  /** Ekran okuyucu için ad (görünmez). */
  label: string;
  onPress: () => void;
  badge?: number;
  active?: boolean;
  size?: number;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.iconButton,
        { width: size, height: size },
        active && styles.iconButtonActive,
        pressed && styles.pressed,
      ]}
    >
      <Ionicons name={icon} size={22} color={active ? colors.onLight : colors.text} />
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge > 99 ? "99+" : badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        style={styles.input}
        {...props}
      />
    </View>
  );
}

export function Notice({ tone, children }: { tone: "error" | "warning"; children: ReactNode }) {
  const error = tone === "error";
  return (
    <View
      accessibilityRole="alert"
      style={[styles.notice, { backgroundColor: error ? colors.dangerBg : colors.warningBg }]}
    >
      <Ionicons
        name={error ? "alert-circle" : "information-circle"}
        size={20}
        color={error ? colors.danger : colors.warning}
      />
      <Text style={[styles.noticeText, { color: error ? colors.danger : colors.warning }]}>
        {children}
      </Text>
    </View>
  );
}

/** Koyu kart (büyük köşe yuvarlaklığı, ince kenar). */
export function Card({
  children,
  style,
  testID,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <View style={[styles.card, style]} testID={testID}>
      {children}
    </View>
  );
}

/** Bölüm başlığı ve sağda isteğe bağlı "Tümü" bağlantısı. */
export function SectionHeader({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={12}>
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Ekranın üstündeki yeşil ışıma; içerik bunun üstüne çizilir. */
export function Glow({ height = 340 }: { height?: number }) {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={glow}
      locations={[0, 0.35, 0.7, 1]}
      style={[styles.glow, { height }]}
    />
  );
}

/** Süzgeç düğmesi (ör. Tümü / Okunmamış). */
export function Chip({
  label,
  selected,
  onPress,
  testID,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.chipSelected,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

/** Boş liste ya da bilgi kutusu: ortada simge ve metin. */
export function Empty({ icon, text }: { icon: IconName; text: string }) {
  return (
    <Card style={styles.empty}>
      <Ionicons name={icon} size={32} color={colors.muted} />
      <Text style={styles.emptyText}>{text}</Text>
    </Card>
  );
}

/** Başarı bildirimi (yeşil). */
export function Success({ children }: { children: ReactNode }) {
  return (
    <View accessibilityRole="alert" style={[styles.notice, { backgroundColor: colors.accentSoft }]}>
      <Ionicons name="checkmark-circle" size={20} color={colors.accent} />
      <Text style={[styles.noticeText, { color: colors.accent }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 18,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  chipSelected: { backgroundColor: "#ffffff", borderColor: "#ffffff" },
  chipText: { fontSize: 14, fontWeight: "500", color: colors.text },
  chipTextSelected: { color: colors.onLight },
  empty: { alignItems: "center", paddingVertical: 28 },
  emptyText: { fontSize: 15, color: colors.muted, textAlign: "center" },
  button: {
    minHeight: 56,
    borderRadius: radius.pill,
    paddingHorizontal: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  primary: { backgroundColor: "#ffffff" },
  secondary: { backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.border },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
  buttonText: { fontSize: 17, fontWeight: "600" },
  iconButton: {
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconButtonActive: { backgroundColor: "#ffffff", borderColor: "#ffffff" },
  badge: {
    position: "absolute",
    top: -2,
    right: -2,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: colors.onLight, fontSize: 11, fontWeight: "700" },
  field: { gap: 8 },
  label: { fontSize: 14, fontWeight: "500", color: colors.muted, marginLeft: 16 },
  input: {
    minHeight: 56,
    borderRadius: radius.field,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 20,
    fontSize: 17,
    color: colors.text,
    backgroundColor: colors.glass,
  },
  notice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 20,
    padding: 14,
  },
  noticeText: { flex: 1, fontSize: 15, lineHeight: 21 },
  card: {
    gap: 12,
    padding: 18,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  section: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  sectionTitle: { fontSize: 18, fontWeight: "600", color: colors.text },
  sectionAction: { fontSize: 14, color: colors.muted },
  glow: { position: "absolute", top: 0, left: 0, right: 0 },
});
