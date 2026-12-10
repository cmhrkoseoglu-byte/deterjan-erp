// Ortak, büyük dokunma alanlı bileşenler (saha tabletleri ve eldivenli kullanım için).
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { colors } from "../theme";

export function Button({
  title,
  onPress,
  disabled,
  loading,
  variant = "primary",
  testID,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: "primary" | "secondary";
  testID?: string;
}) {
  const primary = variant === "primary";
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
        <ActivityIndicator color={primary ? "#fff" : colors.brand} />
      ) : (
        <Text style={[styles.buttonText, !primary && styles.secondaryText]}>{title}</Text>
      )}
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
        style={styles.input}
        {...props}
      />
    </View>
  );
}

export function Notice({ tone, children }: { tone: "error" | "warning"; children: ReactNode }) {
  return (
    <View
      accessibilityRole="alert"
      style={[styles.notice, tone === "error" ? styles.noticeError : styles.noticeWarning]}
    >
      <Text style={tone === "error" ? styles.noticeErrorText : styles.noticeWarningText}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: 10,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  primary: { backgroundColor: colors.brand },
  secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  disabled: { opacity: 0.6 },
  pressed: { opacity: 0.8 },
  buttonText: { color: "#fff", fontSize: 17, fontWeight: "600" },
  secondaryText: { color: colors.brand },
  field: { gap: 6 },
  label: { fontSize: 15, fontWeight: "600", color: colors.text },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 18,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  notice: { borderRadius: 10, padding: 14 },
  noticeError: { backgroundColor: colors.dangerBg },
  noticeWarning: { backgroundColor: colors.warningBg },
  noticeErrorText: { color: colors.danger, fontSize: 15 },
  noticeWarningText: { color: colors.warning, fontSize: 15 },
});
