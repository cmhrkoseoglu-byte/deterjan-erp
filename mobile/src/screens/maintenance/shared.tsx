// Bakım ekranlarının ortak parçaları: yürütme yetkisi, kontrol listesi düzenleyici, ekipman
// seçici, arıza bildirimi ve tank temizliği kaydı (üretimde şarj başlatırken de kullanılır).
import { useState } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  recordCleaning,
  reportBreakdown,
  searchEquipment,
  type EquipmentOption,
  type WorkOrder,
  type WorkOrderStatus,
} from "../../api/maintenance";
import type { CurrentUser } from "../../api/types";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
import { Button, Field, Notice } from "../../components/ui";
import { t } from "../../strings";
import { colors } from "../../theme";
import { Badge } from "../quality/badges";

const m = t.mt;

/**
 * İş emrini yürütür mü: Bakım iş emirleri: Değiştirir ve sorumlu birim ya da "Tüm birimlerin
 * iş emirlerini yürütme" (sunucuda `services._can_work`).
 */
export function canWork(user: CurrentUser, order: Pick<WorkOrder, "responsible_role">): boolean {
  if (!can(user, "maintenance.work_orders", "change")) return false;
  if (can(user, "maintenance.any_unit", "change")) return true;
  return Boolean(order.responsible_role && user.roles.includes(order.responsible_role));
}

export function WorkStatusBadge({ status, label }: { status: WorkOrderStatus; label: string }) {
  const tone =
    status === "CANCELLED"
      ? "danger"
      : status === "IN_PROGRESS"
        ? "warning"
        : status === "COMPLETED"
          ? "neutral"
          : "accent";
  return <Badge text={label} tone={tone} />;
}

/** Boş maddeler atılır. */
export const cleanItems = (items: string[]) => items.map((item) => item.trim()).filter(Boolean);

/** Sayı tam sayı mı (boş geçerlidir). */
export const intOrEmpty = (text: string) => text.trim() === "" || /^\d+$/.test(text.trim());

/** "GG.AA.YYYY SS:DD" → ISO; boşsa undefined, biçim bozuksa null. */
export function parseDateTime(text: string): string | null | undefined {
  const value = text.trim();
  if (!value) return undefined;
  const match = /^(\d{1,2})\.(\d{1,2})\.(\d{4})\s+(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [, d, mo, y, h, mi] = match.map(Number);
  const date = new Date(y, mo - 1, d, h, mi);
  if (date.getMonth() !== mo - 1 || date.getDate() !== d || h > 23 || mi > 59) return null;
  return date.toISOString();
}

export function ChecklistEditor({
  items,
  onChange,
  testID,
}: {
  items: string[];
  onChange: (items: string[]) => void;
  testID: string;
}) {
  return (
    <View style={styles.gap}>
      <Text style={styles.label}>{m.checklist}</Text>
      {items.map((item, index) => (
        <View key={index} style={styles.row}>
          <View style={styles.flex}>
            <Field
              label={m.checklistItem(index + 1)}
              value={item}
              onChangeText={(text) => onChange(items.map((row, i) => (i === index ? text : row)))}
              testID={`${testID}-${index}`}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={m.removeItem}
            onPress={() => onChange(items.filter((_, i) => i !== index))}
            testID={`${testID}-remove-${index}`}
          >
            <Text style={styles.remove}>{m.removeItem}</Text>
          </Pressable>
        </View>
      ))}
      <Button
        title={m.addChecklistItem}
        variant="secondary"
        icon="add"
        onPress={() => onChange([...items, ""])}
        testID={`${testID}-add`}
      />
    </View>
  );
}

export interface Ref {
  id: number;
  label: string;
}

/** Ekipman seçimi: alan + arama penceresi. */
export function EquipmentField({
  value,
  onChange,
  onPicking,
  picking,
  testID,
}: {
  value: Ref | null;
  onChange: (value: Ref) => void;
  picking: boolean;
  onPicking: (open: boolean) => void;
  testID: string;
}) {
  return (
    <>
      <PickerField
        label={m.equipment}
        value={value?.label ?? ""}
        onPress={() => onPicking(true)}
        testID={testID}
      />
      <SearchPicker<EquipmentOption>
        visible={picking}
        title={m.equipment}
        search={searchEquipment}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          onChange({ id: row.id, label: `${row.code} - ${row.name}` });
          onPicking(false);
        }}
        onClose={() => onPicking(false)}
        testID={`${testID}-picker`}
      />
    </>
  );
}

export function BreakdownSheet({
  onDone,
  onClose,
  onSessionLost,
}: {
  onDone: (order: WorkOrder) => void;
  onClose: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [equipment, setEquipment] = useState<Ref | null>(null);
  const [description, setDescription] = useState("");
  const [stop, setStop] = useState(true);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function send() {
    if (!equipment || !description.trim()) return setError(m.breakdownIncomplete);
    setBusy(true);
    setError("");
    try {
      onDone(
        await reportBreakdown({
          equipment: equipment.id,
          description: description.trim(),
          stop_equipment: stop,
        }),
      );
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Sheet visible={!picking} title={m.breakdown} onClose={onClose} testID="mt-bd-sheet">
        <PickerField
          label={m.equipment}
          value={equipment?.label ?? ""}
          onPress={() => setPicking(true)}
          testID="mt-bd-equipment"
        />
        <Field
          label={m.breakdownDescription}
          value={description}
          onChangeText={setDescription}
          multiline
          testID="mt-bd-description"
        />
        <View style={styles.switchRow}>
          <Text style={styles.body}>{m.stopEquipment}</Text>
          <Switch
            value={stop}
            onValueChange={setStop}
            trackColor={{ true: colors.accent }}
            testID="mt-bd-stop"
          />
        </View>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button title={m.send} loading={busy} onPress={() => void send()} testID="mt-bd-send" />
      </Sheet>
      <SearchPicker<EquipmentOption>
        visible={picking}
        title={m.equipment}
        search={searchEquipment}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setEquipment({ id: row.id, label: `${row.code} - ${row.name}` });
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
        testID="mt-bd-equipment-picker"
      />
    </>
  );
}

/** Tank temizliği kaydı: tamamlanmış temizlik iş emri olarak açılır (Karar D-14). */
export function CleaningSheet({
  equipmentId,
  equipmentLabel,
  onDone,
  onClose,
  onSessionLost,
}: {
  equipmentId: number;
  equipmentLabel: string;
  onDone: (order: WorkOrder) => void;
  onClose: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [workDone, setWorkDone] = useState("");
  const [items, setItems] = useState<string[]>([]);
  const [duration, setDuration] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    if (!workDone.trim()) return setError(m.cleaningIncomplete);
    if (!intOrEmpty(duration)) return setError(m.durationInvalid);
    setBusy(true);
    setError("");
    try {
      onDone(
        await recordCleaning({
          equipment: equipmentId,
          work_done: workDone.trim(),
          checklist: cleanItems(items),
          duration_minutes: duration.trim() ? Number(duration) : null,
        }),
      );
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet visible title={m.cleaningTitle} onClose={onClose} testID="mt-cl-sheet">
      <Text style={styles.title}>{equipmentLabel}</Text>
      <Field
        label={m.workDone}
        value={workDone}
        onChangeText={setWorkDone}
        multiline
        testID="mt-cl-work"
      />
      <ChecklistEditor items={items} onChange={setItems} testID="mt-cl-item" />
      <Text style={styles.muted}>{m.cleaningChecklistHint}</Text>
      <Field
        label={m.duration}
        value={duration}
        onChangeText={setDuration}
        keyboardType="number-pad"
        testID="mt-cl-duration"
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={t.common.save}
        loading={busy}
        onPress={() => void save()}
        testID="mt-cl-save"
      />
    </Sheet>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  gap: { gap: 6 },
  card: { gap: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    justifyContent: "space-between",
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  badges: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  number: { color: colors.accent, fontSize: 15, fontWeight: "700" },
  title: { color: colors.text, fontSize: 16, fontWeight: "600" },
  heading: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 4 },
  label: { color: colors.muted, fontSize: 13 },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  danger: { color: colors.danger },
  remove: { color: colors.danger, fontSize: 14, fontWeight: "600" },
  pressed: { opacity: 0.75 },
});
