// Belge alt düğmeleri ve onay/iptal pencereleri (mal kabul ve sayımda ortak).
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Sheet } from "../../components/forms";
import { Button, Field } from "../../components/ui";
import { t } from "../../strings";
import { colors } from "../../theme";

/** Kaydetmeden önce onay ("lotlar açılacak" gibi). */
export function ConfirmSheet({
  visible,
  title,
  body,
  confirm,
  busy,
  onConfirm,
  onClose,
  testID,
}: {
  visible: boolean;
  title: string;
  body: string;
  confirm: string;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
  testID: string;
}) {
  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      <Text style={styles.body}>{body}</Text>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button title={t.common.cancel} variant="secondary" onPress={onClose} />
        </View>
        <View style={styles.flex}>
          <Button title={confirm} onPress={onConfirm} loading={busy} testID={testID} />
        </View>
      </View>
    </Sheet>
  );
}

/** Gerekçeli taslak iptali. */
export function CancelSheet({
  visible,
  busy,
  onCancel,
  onClose,
}: {
  visible: boolean;
  busy: boolean;
  onCancel: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <Sheet visible={visible} title={t.wh.cancelTitle} onClose={onClose}>
      <Field
        label={t.wh.cancelReason}
        value={reason}
        onChangeText={setReason}
        testID="cancel-reason"
      />
      <Button
        title={t.wh.cancelConfirm}
        onPress={() => onCancel(reason.trim())}
        disabled={!reason.trim()}
        loading={busy}
        testID="cancel-confirm"
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: "row", gap: 10 },
  body: { color: colors.text, fontSize: 16, lineHeight: 22 },
});
