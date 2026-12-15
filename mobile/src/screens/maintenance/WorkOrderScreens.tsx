// Bakım iş emirleri (web'deki Bakım > İş emirleri ve iş emri sayfası): liste, yeni iş emri,
// arıza bildirimi, işe başlama, kontrol listesiyle tamamlama (kalibrasyon sonucu), yedek parça
// (stoktan ya da serbest metin), gerekçeli iptal.
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, Switch, Text, TextInput, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  addWorkOrderPart,
  cancelWorkOrder,
  completeWorkOrder,
  createWorkOrder,
  getWorkOrder,
  listPartBalances,
  listWorkOrders,
  MAINTENANCE_ROLES,
  OPEN_WORK_STATUSES,
  searchStockMaterials,
  startWorkOrder,
  WORK_KINDS,
  type CalibrationResult,
  type MaintenanceKind,
  type PartBalance,
  type WorkOrder,
} from "../../api/maintenance";
import type { CurrentUser } from "../../api/types";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Empty, Field, Notice, Success } from "../../components/ui";
import {
  formatDate,
  formatDateTime,
  formatMinutes,
  formatQuantity,
  parseDate,
  parseQuantity,
} from "../../format";
import { roleLabel, t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { listStyles } from "../filling/FillOrdersScreen";
import { Badge } from "../quality/badges";
import {
  BreakdownSheet,
  canWork,
  ChecklistEditor,
  cleanItems,
  EquipmentField,
  intOrEmpty,
  styles,
  WorkStatusBadge,
  type Ref,
} from "./shared";

const m = t.mt;

export function WorkOrdersScreen({
  user,
  onOpen,
  onNew,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onOpen: (id: number) => void;
  onNew: () => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [openOnly, setOpenOnly] = useState(true);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [reporting, setReporting] = useState(false);
  const [done, setDone] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const load = useMemo(
    () => () => listWorkOrders({ search, statuses: openOnly ? OPEN_WORK_STATUSES : [] }),
    [search, openOnly],
  );
  const orders = useLoad(load, onSessionLost);
  const rows = orders.data?.results ?? [];
  return (
    <Screen
      title={m.workOrders}
      subtitle={m.title}
      onBack={onBack}
      refreshing={orders.loading}
      onRefresh={orders.reload}
    >
      {done ? <Success>{done}</Success> : null}
      <View style={styles.actions}>
        {can(user, "maintenance.plans", "change") ? (
          <Button title={m.newWorkOrder} icon="add" onPress={onNew} testID="mwo-new" />
        ) : null}
        {can(user, "maintenance.breakdowns", "change") ? (
          <Button
            title={m.breakdown}
            variant="secondary"
            icon="warning-outline"
            onPress={() => setReporting(true)}
            testID="mwo-breakdown"
          />
        ) : null}
      </View>
      <View style={styles.chips}>
        <Chip
          label={m.openStatuses}
          selected={openOnly}
          onPress={() => setOpenOnly(true)}
          testID="mwo-open"
        />
        <Chip
          label={m.allStatuses}
          selected={!openOnly}
          onPress={() => setOpenOnly(false)}
          testID="mwo-all"
        />
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={m.searchWorkOrders}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        autoCorrect={false}
        style={listStyles.input}
        accessibilityLabel={m.searchWorkOrders}
        testID="mwo-search"
      />
      {orders.error ? <Notice tone="error">{orders.error}</Notice> : null}
      {orders.data && rows.length === 0 ? <Empty icon="construct-outline" text={m.noRows} /> : null}
      {rows.map((row) => (
        <Pressable
          key={row.id}
          accessibilityRole="button"
          onPress={() => onOpen(row.id)}
          testID={`mwo-${row.id}`}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <Card style={styles.card}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <View style={styles.badges}>
                  <Text style={styles.number}>{row.number}</Text>
                  <WorkStatusBadge status={row.status} label={row.status_display} />
                </View>
                <Text style={styles.title}>{row.title}</Text>
                <Text style={styles.muted}>
                  {m.orderLine(row.equipment_code, row.kind_display)}
                </Text>
                {row.due_date ? (
                  <Text style={styles.muted}>{m.due(formatDate(row.due_date))}</Text>
                ) : null}
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </View>
          </Card>
        </Pressable>
      ))}
      {reporting ? (
        <BreakdownSheet
          onDone={(order) => {
            setReporting(false);
            setDone(m.breakdownReported(order.number));
            orders.reload();
          }}
          onClose={() => setReporting(false)}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

export function WorkOrderFormScreen({
  onSaved,
  onBack,
  onSessionLost,
}: {
  onSaved: (id: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [equipment, setEquipment] = useState<Ref | null>(null);
  const [picking, setPicking] = useState(false);
  const [kind, setKind] = useState<MaintenanceKind>("PERIODIC");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [role, setRole] = useState("");
  const [due, setDue] = useState("");
  const [items, setItems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    if (!equipment || !title.trim()) return setError(m.woIncomplete);
    const dueDate = due.trim() ? parseDate(due) : null;
    if (due.trim() && !dueDate) return setError(t.so.invalidDate(m.dueDate));
    setBusy(true);
    setError("");
    try {
      const order = await createWorkOrder({
        equipment: equipment.id,
        kind,
        title: title.trim(),
        description: description.trim(),
        responsible_role: role,
        due_date: dueDate,
        checklist: cleanItems(items),
      });
      onSaved(order.id);
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title={m.newWorkOrder} subtitle={m.workOrders} onBack={onBack}>
      <EquipmentField
        value={equipment}
        onChange={setEquipment}
        picking={picking}
        onPicking={setPicking}
        testID="mwf-equipment"
      />
      <Text style={styles.label}>{m.kindLabel}</Text>
      <View style={styles.chips}>
        {WORK_KINDS.map((value) => (
          <Chip
            key={value}
            label={m.kind[value]}
            selected={kind === value}
            onPress={() => setKind(value)}
            testID={`mwf-kind-${value}`}
          />
        ))}
      </View>
      <Field label={m.titleLabel} value={title} onChangeText={setTitle} testID="mwf-title" />
      <Field
        label={m.description}
        value={description}
        onChangeText={setDescription}
        multiline
        testID="mwf-description"
      />
      <Text style={styles.label}>{m.responsibleRole}</Text>
      <View style={styles.chips}>
        <Chip
          label={m.autoRole}
          selected={role === ""}
          onPress={() => setRole("")}
          testID="mwf-role-auto"
        />
        {MAINTENANCE_ROLES.map((value) => (
          <Chip
            key={value}
            label={roleLabel(value)}
            selected={role === value}
            onPress={() => setRole(value)}
            testID={`mwf-role-${value}`}
          />
        ))}
      </View>
      <Text style={styles.muted}>{m.responsibleRoleHint}</Text>
      <Field
        label={m.dueDate}
        value={due}
        onChangeText={setDue}
        keyboardType="numbers-and-punctuation"
        testID="mwf-due"
      />
      <ChecklistEditor items={items} onChange={setItems} testID="mwf-item" />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button title={t.common.save} loading={busy} onPress={() => void save()} testID="mwf-save" />
    </Screen>
  );
}

type Open = "complete" | "part" | "cancel";

export function WorkOrderScreen({
  id,
  user,
  onBack,
  onSessionLost,
}: {
  id: number;
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const load = useCallback(() => getWorkOrder(id), [id]);
  const order = useLoad(load, onSessionLost);
  const [open, setOpen] = useState<Open | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const doc = order.data;

  async function run(call: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError("");
    try {
      await call();
      setOpen(null);
      setDone(message);
      order.reload();
    } catch (err) {
      setOpen(null);
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!doc) {
    return (
      <Screen title={m.workOrders} subtitle={m.title} onBack={onBack} refreshing={order.loading}>
        {order.error ? <Notice tone="error">{order.error}</Notice> : null}
      </Screen>
    );
  }

  const isOpen = OPEN_WORK_STATUSES.includes(doc.status);
  const worker = canWork(user, doc);
  const finished = (message: string) => {
    setOpen(null);
    setDone(message);
    order.reload();
  };

  return (
    <Screen
      title={doc.number}
      subtitle={doc.status_display}
      onBack={onBack}
      refreshing={order.loading}
      onRefresh={() => {
        setDone("");
        order.reload();
      }}
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      <Card style={styles.card} testID="mwo-header">
        <View style={styles.badges}>
          <WorkStatusBadge status={doc.status} label={doc.status_display} />
          <Badge text={doc.kind_display} tone="neutral" />
        </View>
        <Text style={styles.title}>{doc.title}</Text>
        <Text style={styles.muted}>{`${doc.equipment_code} - ${doc.equipment_name}`}</Text>
        <Text style={styles.muted}>
          {m.source(doc.source_display, doc.responsible_role_display)}
        </Text>
        {doc.plan_title ? <Text style={styles.muted}>{m.plan(doc.plan_title)}</Text> : null}
        {doc.due_date ? <Text style={styles.muted}>{m.due(formatDate(doc.due_date))}</Text> : null}
        {doc.previous_product_code ? (
          <Text style={styles.muted}>{m.previousProduct(doc.previous_product_code)}</Text>
        ) : null}
        {doc.description ? <Text style={styles.body}>{doc.description}</Text> : null}
        {doc.started_at ? (
          <Text style={styles.muted}>
            {m.startedBy(doc.started_by_name ?? "", formatDateTime(doc.started_at))}
          </Text>
        ) : null}
        {doc.completed_at ? (
          <Text style={styles.muted}>
            {m.completedBy(doc.completed_by_name ?? "", formatDateTime(doc.completed_at))}
          </Text>
        ) : null}
        {doc.work_done ? (
          <Text style={styles.body}>{`${m.workDone}: ${doc.work_done}`}</Text>
        ) : null}
        {doc.duration_minutes !== null ? (
          <Text style={styles.muted}>{m.durationText(formatMinutes(doc.duration_minutes))}</Text>
        ) : null}
        {doc.downtime_minutes ? (
          <Text style={styles.muted}>{m.downtimeText(formatMinutes(doc.downtime_minutes))}</Text>
        ) : null}
        {doc.calibration_result ? (
          <Text style={styles.muted}>
            {m.calibrationText(doc.calibration_result_display, doc.certificate_no)}
          </Text>
        ) : null}
        {doc.cancel_reason ? (
          <Text style={[styles.muted, styles.danger]}>{m.cancelInfo(doc.cancel_reason)}</Text>
        ) : null}
      </Card>

      {isOpen && !worker && can(user, "maintenance.work_orders", "change") ? (
        <Notice tone="warning">{m.notResponsible}</Notice>
      ) : null}
      {isOpen && worker ? (
        <View style={styles.actions}>
          {doc.status === "OPEN" ? (
            <Button
              title={m.start}
              icon="play"
              loading={busy && open === null}
              onPress={() => void run(() => startWorkOrder(doc.id), m.started)}
              testID="mwo-start"
            />
          ) : null}
          <Button
            title={m.complete}
            icon="checkmark"
            onPress={() => setOpen("complete")}
            testID="mwo-complete"
          />
          <Button
            title={m.cancelOrder}
            variant="secondary"
            icon="close"
            onPress={() => setOpen("cancel")}
            testID="mwo-cancel"
          />
        </View>
      ) : null}

      {doc.checklist_rows.length ? (
        <>
          <Text style={styles.heading}>{m.checklist}</Text>
          {doc.checklist_rows.map((row, index) => (
            <View key={index} style={styles.row}>
              <Ionicons
                name={row.done ? "checkbox" : "square-outline"}
                size={20}
                color={row.done ? colors.accent : colors.muted}
              />
              <View style={styles.flex}>
                <Text style={styles.body}>{row.item}</Text>
                {row.note ? <Text style={styles.muted}>{row.note}</Text> : null}
              </View>
            </View>
          ))}
        </>
      ) : null}

      <Text style={styles.heading}>{m.parts}</Text>
      {doc.parts.length === 0 ? <Text style={styles.muted}>{m.noParts}</Text> : null}
      {doc.parts.map((part) => (
        <Card key={part.id} style={styles.card} testID={`mwo-part-${part.id}`}>
          <Text style={styles.body}>{part.material_code ?? part.description}</Text>
          <Text style={styles.muted}>
            {m.partLine(formatQuantity(part.quantity), part.unit_text)}
            {part.lot_no ? ` · ${part.lot_no}` : ""}
            {part.location_code ? ` · ${part.location_code}` : ""}
            {part.movement ? ` · ${m.stockMovement}` : ""}
          </Text>
        </Card>
      ))}
      {isOpen && worker ? (
        <Button
          title={m.addPart}
          variant="secondary"
          icon="add"
          onPress={() => setOpen("part")}
          testID="mwo-add-part"
        />
      ) : null}

      {open === "complete" ? (
        <CompleteSheet
          order={doc}
          onDone={() => finished(m.completed)}
          onClose={() => setOpen(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {open === "part" ? (
        <PartSheet
          order={doc}
          onDone={() => finished(m.partAdded)}
          onClose={() => setOpen(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {open === "cancel" ? (
        <CancelSheet
          busy={busy}
          onConfirm={(reason) => void run(() => cancelWorkOrder(doc.id, reason), m.cancelled)}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </Screen>
  );
}

function CancelSheet({
  busy,
  onConfirm,
  onClose,
}: {
  busy: boolean;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <Sheet visible title={m.cancelOrder} onClose={onClose} testID="mwo-cancel-sheet">
      <Field
        label={m.reasonRequired}
        value={reason}
        onChangeText={setReason}
        multiline
        testID="mwo-reason"
      />
      <Button
        title={m.cancelOrder}
        disabled={!reason.trim()}
        loading={busy}
        onPress={() => onConfirm(reason.trim())}
        testID="mwo-cancel-confirm"
      />
    </Sheet>
  );
}

function CompleteSheet({
  order,
  onDone,
  onClose,
  onSessionLost,
}: {
  order: WorkOrder;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [rows, setRows] = useState(() =>
    order.checklist_rows.map((row) => ({ item: row.item, done: row.done, note: row.note ?? "" })),
  );
  const [workDone, setWorkDone] = useState("");
  const [duration, setDuration] = useState("");
  const [result, setResult] = useState<CalibrationResult | null>(null);
  const [certificate, setCertificate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const calibration = order.kind === "CALIBRATION";
  const setRow = (index: number, patch: Partial<(typeof rows)[number]>) =>
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  async function complete() {
    if (!workDone.trim() || !rows.every((row) => row.done)) return setError(m.completeIncomplete);
    if (!intOrEmpty(duration)) return setError(m.durationInvalid);
    if (calibration && !result) return setError(m.calibrationRequired);
    setBusy(true);
    setError("");
    try {
      await completeWorkOrder(order.id, {
        work_done: workDone.trim(),
        duration_minutes: duration.trim() ? Number(duration) : null,
        checklist: rows.map((row) => ({ done: row.done, note: row.note.trim() })),
        calibration_result: calibration ? (result ?? "") : "",
        certificate_no: calibration ? certificate.trim() : "",
      });
      onDone();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible title={m.completeTitle} onClose={onClose} testID="mwo-complete-sheet">
      {rows.length ? <Text style={styles.muted}>{m.checklistHint}</Text> : null}
      {rows.map((row, index) => (
        <Card key={index} style={styles.card}>
          <View style={styles.switchRow}>
            <Text style={[styles.body, styles.flex]}>{row.item}</Text>
            <Switch
              value={row.done}
              onValueChange={(value) => setRow(index, { done: value })}
              trackColor={{ true: colors.accent }}
              accessibilityLabel={`${m.done}: ${row.item}`}
              testID={`mwo-check-${index}`}
            />
          </View>
          <Field
            label={m.note}
            value={row.note}
            onChangeText={(text) => setRow(index, { note: text })}
            testID={`mwo-check-note-${index}`}
          />
        </Card>
      ))}
      <Field
        label={m.workDone}
        value={workDone}
        onChangeText={setWorkDone}
        multiline
        testID="mwo-work"
      />
      <Field
        label={m.duration}
        value={duration}
        onChangeText={setDuration}
        keyboardType="number-pad"
        testID="mwo-duration"
      />
      {calibration ? (
        <>
          <View style={styles.chips}>
            {(["PASSED", "FAILED"] as CalibrationResult[]).map((value) => (
              <Chip
                key={value}
                label={m.calibrationResult[value]}
                selected={result === value}
                onPress={() => setResult(value)}
                testID={`mwo-result-${value}`}
              />
            ))}
          </View>
          <Field
            label={m.certificateNo}
            value={certificate}
            onChangeText={setCertificate}
            testID="mwo-certificate"
          />
        </>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={m.complete}
        icon="checkmark"
        loading={busy}
        onPress={() => void complete()}
        testID="mwo-complete-confirm"
      />
    </Sheet>
  );
}

function PartSheet({
  order,
  onDone,
  onClose,
  onSessionLost,
}: {
  order: WorkOrder;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [mode, setMode] = useState<"stocked" | "free">("stocked");
  const [material, setMaterial] = useState<(Ref & { unit: string }) | null>(null);
  const [balances, setBalances] = useState<PartBalance[] | null>(null);
  const [balance, setBalance] = useState<PartBalance | null>(null);
  const [quantity, setQuantity] = useState("");
  const [description, setDescription] = useState("");
  const [unitText, setUnitText] = useState("");
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function pickMaterial(value: Ref & { unit: string }) {
    setMaterial(value);
    setBalance(null);
    setBalances(null);
    try {
      setBalances((await listPartBalances(value.id)).results);
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    }
  }

  async function save() {
    const qty = parseQuantity(quantity);
    const stocked = mode === "stocked";
    if (!qty || (stocked ? !material || !balance : !description.trim())) {
      return setError(m.partIncomplete);
    }
    setBusy(true);
    setError("");
    try {
      await addWorkOrderPart(
        order.id,
        stocked
          ? {
              material: material!.id,
              lot: balance!.lot,
              location: balance!.location,
              description: "",
              quantity: qty,
              unit_text: "",
            }
          : {
              material: null,
              lot: null,
              location: null,
              description: description.trim(),
              quantity: qty,
              unit_text: unitText.trim(),
            },
      );
      onDone();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Sheet visible={!picking} title={m.addPart} onClose={onClose} testID="mwo-part-sheet">
        <View style={styles.chips}>
          <Chip
            label={m.stocked}
            selected={mode === "stocked"}
            onPress={() => setMode("stocked")}
            testID="mwo-part-stocked"
          />
          <Chip
            label={m.freeText}
            selected={mode === "free"}
            onPress={() => setMode("free")}
            testID="mwo-part-free"
          />
        </View>
        {mode === "stocked" ? (
          <>
            <PickerField
              label={m.material}
              value={material?.label ?? ""}
              onPress={() => setPicking(true)}
              testID="mwo-part-material"
            />
            {balances && balances.length === 0 ? (
              <Text style={styles.muted}>{m.noStock}</Text>
            ) : null}
            {balances && balances.length ? (
              <>
                <Text style={styles.label}>{m.lotAndLocation}</Text>
                <View style={styles.chips}>
                  {balances.map((row) => (
                    <Chip
                      key={row.id}
                      label={`${row.lot_no} · ${row.location_code} · ${formatQuantity(row.quantity)} ${row.unit}`}
                      selected={balance?.id === row.id}
                      onPress={() => setBalance(row)}
                      testID={`mwo-part-balance-${row.id}`}
                    />
                  ))}
                </View>
              </>
            ) : null}
            <Field
              label={material?.unit ? `${m.quantity} (${material.unit})` : m.quantity}
              value={quantity}
              onChangeText={setQuantity}
              keyboardType="decimal-pad"
              testID="mwo-part-quantity"
            />
          </>
        ) : (
          <>
            <Field
              label={m.partDescription}
              value={description}
              onChangeText={setDescription}
              testID="mwo-part-description"
            />
            <Field
              label={m.quantity}
              value={quantity}
              onChangeText={setQuantity}
              keyboardType="decimal-pad"
              testID="mwo-part-quantity"
            />
            <Field
              label={m.unit}
              value={unitText}
              onChangeText={setUnitText}
              testID="mwo-part-unit"
            />
          </>
        )}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button
          title={m.addPart}
          loading={busy}
          onPress={() => void save()}
          testID="mwo-part-save"
        />
      </Sheet>
      <SearchPicker<{ id: number; code: string; name: string; base_unit_code: string }>
        visible={picking}
        title={m.material}
        search={searchStockMaterials}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setPicking(false);
          void pickMaterial({
            id: row.id,
            label: `${row.code} - ${row.name}`,
            unit: row.base_unit_code,
          });
        }}
        onClose={() => setPicking(false)}
        testID="mwo-part-material-picker"
      />
    </>
  );
}

/** Arıza bildirimi (yalnız Arıza bildirme yetkisi olan için ayrı kutucuk). */
export function BreakdownScreen({
  onBack,
  onSessionLost,
}: {
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [open, setOpen] = useState(true);
  const [done, setDone] = useState("");
  return (
    <Screen title={m.breakdown} subtitle={m.title} onBack={onBack}>
      {done ? <Success>{done}</Success> : null}
      <Text style={styles.muted}>{m.breakdownHint}</Text>
      <Button
        title={m.breakdown}
        icon="warning-outline"
        onPress={() => {
          setDone("");
          setOpen(true);
        }}
        testID="mbd-open"
      />
      {open ? (
        <BreakdownSheet
          onDone={(order) => {
            setOpen(false);
            setDone(m.breakdownReported(order.number));
          }}
          onClose={() => setOpen(false)}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}
