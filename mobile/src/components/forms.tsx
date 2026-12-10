// Form parçaları: arama listeli seçim, okutma kutusu (el terminali + kamera), alt sayfa (sheet).
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorMessage } from "../api/client";
import type { Paginated } from "../api/types";
import { t } from "../strings";
import { colors, radius } from "../theme";
import { CameraScanner } from "./CameraScanner";
import { IconButton, Notice } from "./ui";

/** Alttan açılan pencere: başlık, içerik, kapatma. */
export function Sheet({
  visible,
  title,
  onClose,
  children,
  testID,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]} testID={testID}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <IconButton icon="close" label={t.common.cancel} onPress={onClose} size={44} />
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

export interface PickItem {
  id: number;
  title: string;
  subtitle?: string;
}

/** Sunucuda arayarak seçim (tedarikçi, malzeme, birim, lokasyon). Pencere her açılışta boş
 * aramayla başlar. */
export function SearchPicker<T>({
  visible,
  title,
  onClose,
  testID,
  ...body
}: {
  visible: boolean;
  title: string;
  search: (query: string) => Promise<Paginated<T>>;
  toItem: (row: T) => PickItem;
  onPick: (row: T) => void;
  onClose: () => void;
  testID?: string;
}) {
  return (
    <Sheet visible={visible} title={title} onClose={onClose} testID={testID}>
      {visible ? <PickerBody<T> {...body} testID={testID} /> : null}
    </Sheet>
  );
}

function PickerBody<T>({
  search,
  toItem,
  onPick,
  testID,
}: {
  search: (query: string) => Promise<Paginated<T>>;
  toItem: (row: T) => PickItem;
  onPick: (row: T) => void;
  testID?: string;
}) {
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const seq = useRef(0);

  useEffect(() => {
    const mine = ++seq.current;
    const timer = setTimeout(
      () => {
        search(query.trim())
          .then((data) => {
            if (seq.current !== mine) return;
            setRows(data.results);
            setError("");
          })
          .catch((err: unknown) => {
            if (seq.current === mine) setError(errorMessage(err));
          })
          .finally(() => {
            if (seq.current === mine) setLoading(false);
          });
      },
      query ? 300 : 0,
    );
    return () => clearTimeout(timer);
  }, [query, search]);

  return (
    <>
      <TextInput
        testID={testID ? `${testID}-search` : undefined}
        accessibilityLabel={t.common.search}
        value={query}
        onChangeText={(text) => {
          setLoading(true);
          setQuery(text);
        }}
        placeholder={t.common.search}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        autoCorrect={false}
        style={styles.input}
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      {loading ? <ActivityIndicator color={colors.accent} /> : null}
      <FlatList
        data={rows}
        style={styles.list}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(row) => String(toItem(row).id)}
        ListEmptyComponent={
          loading ? undefined : <Text style={styles.muted}>{t.common.noResults}</Text>
        }
        renderItem={({ item: row }) => {
          const item = toItem(row);
          return (
            <Pressable
              testID={testID ? `${testID}-item-${item.id}` : undefined}
              accessibilityRole="button"
              onPress={() => onPick(row)}
              style={({ pressed }) => [styles.option, pressed && styles.pressed]}
            >
              <Text style={styles.optionTitle}>{item.title}</Text>
              {item.subtitle ? <Text style={styles.muted}>{item.subtitle}</Text> : null}
            </Pressable>
          );
        }}
      />
    </>
  );
}

/** Seçili değeri gösteren, dokununca seçim penceresi açan alan. */
export function PickerField({
  label,
  value,
  placeholder,
  onPress,
  disabled,
  testID,
}: {
  label: string;
  value: string;
  placeholder?: string;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          styles.input,
          styles.picker,
          disabled && styles.disabled,
          pressed && styles.pressed,
        ]}
      >
        <Text style={[styles.pickerText, !value && { color: colors.muted }]} numberOfLines={1}>
          {value || placeholder || t.common.select}
        </Text>
        {disabled ? null : <Ionicons name="chevron-down" size={18} color={colors.muted} />}
      </Pressable>
    </View>
  );
}

/** Okutma kutusu: el terminali (klavye modu, Enter) ya da kamera; okunan kod `onCode`'a gider. */
export function ScanBox({
  label,
  onCode,
  busy,
  autoFocus,
  testID,
}: {
  label: string;
  onCode: (code: string) => void;
  busy?: boolean;
  autoFocus?: boolean;
  testID: string;
}) {
  const input = useRef<TextInputInstance>(null);
  const [code, setCode] = useState("");
  const [keyboard, setKeyboard] = useState(false);
  const [camera, setCamera] = useState(false);

  const focus = useCallback(() => {
    setTimeout(() => input.current?.focus(), 50);
  }, []);

  useEffect(() => {
    if (autoFocus) focus();
  }, [autoFocus, focus]);

  function submit(value: string) {
    const clean = value.trim();
    setCode("");
    if (clean) onCode(clean);
    focus();
  }

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.scanRow}>
        <TextInput
          ref={input}
          testID={testID}
          accessibilityLabel={label}
          value={code}
          onChangeText={setCode}
          onSubmitEditing={() => submit(code)}
          submitBehavior="submit"
          showSoftInputOnFocus={keyboard}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          returnKeyType="search"
          placeholder={t.scan.placeholder}
          placeholderTextColor={colors.muted}
          selectionColor={colors.accent}
          editable={!busy}
          style={[styles.input, styles.flex]}
        />
        <IconButton
          icon={keyboard ? "keypad" : "keypad-outline"}
          label={t.scan.keyboard}
          active={keyboard}
          size={48}
          onPress={() => {
            setKeyboard((on) => !on);
            input.current?.blur();
            focus();
          }}
          testID={`${testID}-keyboard`}
        />
        <IconButton
          icon="camera"
          label={t.scan.camera}
          size={48}
          onPress={() => setCamera(true)}
          testID={`${testID}-camera`}
        />
      </View>
      <CameraScanner
        visible={camera}
        onClose={() => {
          setCamera(false);
          focus();
        }}
        onScanned={(value) => {
          setCamera(false);
          submit(value);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.6)" },
  sheet: {
    maxHeight: "88%",
    gap: 14,
    padding: 20,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sheetHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sheetTitle: { flex: 1, fontSize: 20, fontWeight: "600", color: colors.text },
  field: { gap: 8 },
  label: { fontSize: 14, fontWeight: "500", color: colors.muted, marginLeft: 16 },
  input: {
    minHeight: 52,
    borderRadius: radius.field,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 20,
    fontSize: 17,
    color: colors.text,
    backgroundColor: colors.glass,
  },
  picker: { flexDirection: "row", alignItems: "center", gap: 8 },
  pickerText: { flex: 1, fontSize: 17, color: colors.text },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.75 },
  scanRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  list: { flexGrow: 0 },
  option: {
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 2,
  },
  optionTitle: { fontSize: 16, color: colors.text, fontWeight: "500" },
  muted: { fontSize: 14, color: colors.muted, paddingVertical: 8 },
});
