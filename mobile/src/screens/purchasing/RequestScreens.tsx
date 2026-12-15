// Satın alma talepleri ve öneriler (web'deki Satın alma > Talepler ve Öneriler sekmeleri). Talep
// açma Talepler: Değiştirir; başkasının talebini Satın alma siparişleri: Değiştirir olan düzenler
// (sunucuda `_can_edit_request`).
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  cancelPurchaseRequest,
  listPurchaseRequests,
  listSuggestions,
  savePurchaseRequest,
  searchPurchasableMaterials,
  type PurchasableMaterial,
  type PurchaseRequest,
  type PurchaseRequestStatus,
} from "../../api/purchasing";
import type { CurrentUser } from "../../api/types";
import { PickerField, SearchPicker, Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Empty, Field, Notice, Success } from "../../components/ui";
import {
  editableQuantity,
  formatDate,
  formatQuantity,
  parseDate,
  parseQuantity,
  todayIso,
} from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { listStyles } from "../filling/FillOrdersScreen";
import { Badge } from "../quality/badges";
import { ChipRow } from "../quality/ChipRow";

const p = t.pur;
const STATUSES = Object.keys(p.requestStatus) as PurchaseRequestStatus[];

interface RequestInitial {
  material: { id: number; label: string; unit: string } | null;
  quantity: string;
  needDate: string;
  reason: string;
}

export function RequestSheet({
  request,
  initial,
  onSaved,
  onClose,
  onSessionLost,
}: {
  request: PurchaseRequest | null;
  initial?: RequestInitial;
  onSaved: () => void;
  onClose: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [material, setMaterial] = useState(
    request
      ? {
          id: request.material,
          label: `${request.material_code} - ${request.material_name}`,
          unit: request.unit_code,
        }
      : (initial?.material ?? null),
  );
  const [quantity, setQuantity] = useState(
    request ? editableQuantity(request.quantity) : (initial?.quantity ?? ""),
  );
  const [needDate, setNeedDate] = useState(
    formatDate(request?.need_date ?? initial?.needDate ?? todayIso()),
  );
  const [reason, setReason] = useState(request?.reason ?? initial?.reason ?? "");
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    const qty = parseQuantity(quantity);
    const date = parseDate(needDate);
    if (!material || !qty || !date) return setError(p.requestIncomplete);
    setBusy(true);
    setError("");
    try {
      await savePurchaseRequest(request?.id ?? null, {
        material: material.id,
        quantity: qty,
        need_date: date,
        reason: reason.trim(),
      });
      onSaved();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Sheet
        visible={!picking}
        title={request ? p.editRequest : p.requestTitle}
        onClose={onClose}
        testID="pq-sheet"
      >
        <PickerField
          label={p.material}
          value={material?.label ?? ""}
          onPress={() => setPicking(true)}
          testID="pq-material"
        />
        <Field
          label={p.quantityIn(material?.unit ?? "")}
          value={quantity}
          onChangeText={setQuantity}
          keyboardType="decimal-pad"
          testID="pq-quantity"
        />
        <Field
          label={p.needDate}
          value={needDate}
          onChangeText={setNeedDate}
          keyboardType="numbers-and-punctuation"
          testID="pq-date"
        />
        <Field
          label={p.reason}
          value={reason}
          onChangeText={setReason}
          multiline
          testID="pq-reason"
        />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button title={t.common.save} loading={busy} onPress={() => void save()} testID="pq-save" />
      </Sheet>
      <SearchPicker<PurchasableMaterial>
        visible={picking}
        title={p.material}
        search={searchPurchasableMaterials}
        toItem={(row) => ({ id: row.id, title: row.code, subtitle: row.name })}
        onPick={(row) => {
          setMaterial({
            id: row.id,
            label: `${row.code} - ${row.name}`,
            unit: row.base_unit_code ?? "",
          });
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
        testID="pq-material-picker"
      />
    </>
  );
}

function ReasonSheet({
  title,
  busy,
  onConfirm,
  onClose,
}: {
  title: string;
  busy: boolean;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <Sheet visible title={title} onClose={onClose} testID="pq-cancel-sheet">
      <Field
        label={p.noteLabel}
        value={reason}
        onChangeText={setReason}
        multiline
        testID="pq-cancel-reason"
      />
      <Button
        title={title}
        disabled={!reason.trim()}
        loading={busy}
        onPress={() => onConfirm(reason.trim())}
        testID="pq-cancel-confirm"
      />
    </Sheet>
  );
}

export function PurchaseRequestsScreen({
  user,
  onOpenOrder,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onOpenOrder?: (id: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [status, setStatus] = useState<PurchaseRequestStatus | null>(null);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<PurchaseRequest | "new" | null>(null);
  const [cancelling, setCancelling] = useState<PurchaseRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const load = useMemo(() => () => listPurchaseRequests({ status, search }), [status, search]);
  const requests = useLoad(load, onSessionLost);
  const rows = requests.data?.results ?? [];
  const requester = can(user, "purchasing.requests", "change");
  const buyer = can(user, "purchasing.orders", "change");
  const canEdit = (row: PurchaseRequest) =>
    requester && row.status === "OPEN" && (buyer || row.created_by === user.id);

  async function cancel(row: PurchaseRequest, reason: string) {
    setBusy(true);
    setError("");
    try {
      await cancelPurchaseRequest(row.id, reason);
      setCancelling(null);
      setDone(p.requestCancelled);
      requests.reload();
    } catch (err) {
      setCancelling(null);
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      title={p.requests}
      subtitle={p.title}
      onBack={onBack}
      refreshing={requests.loading}
      onRefresh={requests.reload}
    >
      {done ? <Success>{done}</Success> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {requester ? (
        <Button title={p.newRequest} icon="add" onPress={() => setEditing("new")} testID="pq-new" />
      ) : null}
      <ChipRow
        all={p.allStatuses}
        values={STATUSES}
        labels={p.requestStatus}
        value={status}
        onChange={setStatus}
        testID="pq-status"
      />
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={p.searchRequests}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        autoCorrect={false}
        style={listStyles.input}
        accessibilityLabel={p.searchRequests}
        testID="pq-search"
      />
      {requests.error ? <Notice tone="error">{requests.error}</Notice> : null}
      {requests.data && rows.length === 0 ? <Empty icon="cart-outline" text={p.noRows} /> : null}
      {rows.map((row) => (
        <Card key={row.id} style={styles.card} testID={`pq-${row.id}`}>
          <View style={styles.badges}>
            <Text style={styles.number}>{row.number}</Text>
            <Badge
              text={row.status_display}
              tone={
                row.status === "CANCELLED" ? "danger" : row.status === "OPEN" ? "warning" : "accent"
              }
            />
          </View>
          <Text style={styles.title}>{`${row.material_code} - ${row.material_name}`}</Text>
          <Text style={styles.muted}>
            {p.requestLine(
              `${formatQuantity(row.quantity)} ${row.unit_code}`,
              formatDate(row.need_date),
            )}
          </Text>
          <Text style={styles.muted}>
            {p.requestBy(row.source_display, row.created_by_name ?? "")}
          </Text>
          {row.reason ? <Text style={styles.body}>{row.reason}</Text> : null}
          {row.cancel_reason ? (
            <Text style={[styles.muted, styles.danger]}>{p.cancelInfo(row.cancel_reason)}</Text>
          ) : null}
          {row.order_id && row.order_number && onOpenOrder && can(user, "purchasing.orders") ? (
            <Button
              title={p.linkedOrder(row.order_number)}
              variant="secondary"
              onPress={() => onOpenOrder(row.order_id!)}
              testID={`pq-order-${row.id}`}
            />
          ) : null}
          {canEdit(row) ? (
            <View style={styles.actions}>
              <Button
                title={p.editRequest}
                variant="secondary"
                onPress={() => setEditing(row)}
                testID={`pq-edit-${row.id}`}
              />
              <Button
                title={p.cancelRequest}
                variant="secondary"
                onPress={() => setCancelling(row)}
                testID={`pq-cancel-${row.id}`}
              />
            </View>
          ) : null}
        </Card>
      ))}
      {editing ? (
        <RequestSheet
          request={editing === "new" ? null : editing}
          onSaved={() => {
            setEditing(null);
            setDone(p.requestSaved);
            requests.reload();
          }}
          onClose={() => setEditing(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {cancelling ? (
        <ReasonSheet
          title={p.cancelRequest}
          busy={busy}
          onConfirm={(reason) => void cancel(cancelling, reason)}
          onClose={() => setCancelling(null)}
        />
      ) : null}
    </Screen>
  );
}

export function SuggestionsScreen({
  user,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const suggestions = useLoad(listSuggestions, onSessionLost);
  const [creating, setCreating] = useState<RequestInitial | null>(null);
  const [done, setDone] = useState("");
  const rows = suggestions.data ?? [];
  const requester = can(user, "purchasing.requests", "change");
  return (
    <Screen
      title={p.suggestions}
      subtitle={p.title}
      onBack={onBack}
      refreshing={suggestions.loading}
      onRefresh={suggestions.reload}
    >
      {done ? <Success>{done}</Success> : null}
      <Text style={styles.muted}>{p.suggestionsIntro}</Text>
      {suggestions.error ? <Notice tone="error">{suggestions.error}</Notice> : null}
      {suggestions.data && rows.length === 0 ? (
        <Empty icon="bulb-outline" text={p.noSuggestions} />
      ) : null}
      {rows.map((row) => {
        const unit = row.unit_code;
        const q = (value: string) => `${formatQuantity(value) || "0"} ${unit}`;
        return (
          <Card key={row.material} style={styles.card} testID={`ps-${row.material}`}>
            <Text style={styles.title}>{`${row.material_code} - ${row.material_name}`}</Text>
            <Text style={styles.muted}>
              {p.suggestionLine(q(row.demand), q(row.min_stock), q(row.free_stock))}
            </Text>
            <Text style={styles.muted}>
              {p.suggestionOpen(q(row.open_orders), q(row.open_requests))}
            </Text>
            {row.sources.length ? (
              <Text style={styles.muted}>{row.sources.map((s) => s.order_number).join(", ")}</Text>
            ) : null}
            <Text style={styles.strong}>
              {p.suggested(q(row.suggested), formatDate(row.need_date))}
            </Text>
            {requester ? (
              <Button
                title={p.createRequest}
                variant="secondary"
                icon="add"
                onPress={() =>
                  setCreating({
                    material: {
                      id: row.material,
                      label: `${row.material_code} - ${row.material_name}`,
                      unit,
                    },
                    quantity: editableQuantity(row.suggested),
                    needDate: row.need_date,
                    reason: "",
                  })
                }
                testID={`ps-create-${row.material}`}
              />
            ) : null}
          </Card>
        );
      })}
      {creating ? (
        <RequestSheet
          request={null}
          initial={creating}
          onSaved={() => {
            setCreating(null);
            setDone(p.requestSaved);
            suggestions.reload();
          }}
          onClose={() => setCreating(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 4 },
  badges: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  number: { color: colors.accent, fontSize: 15, fontWeight: "700" },
  title: { color: colors.text, fontSize: 16, fontWeight: "600" },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  strong: { color: colors.text, fontSize: 15, fontWeight: "700" },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  danger: { color: colors.danger },
});
