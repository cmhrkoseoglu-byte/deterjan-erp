// Portal talepleri (web'deki Sevkiyat > Portal talepleri): liste (varsayılan karar bekleyenler),
// ayrıntı, siparişe çevirme ve reddetme. Satış siparişleri: Görür ile okunur; çevirme ve ret
// Değiştirir ister (denetim sunucuda).
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  convertRequest,
  getStaffRequest,
  listStaffRequests,
  rejectRequest,
  type RequestStatus,
  type StaffOrderRequest,
} from "../../api/portalRequests";
import type { CurrentUser } from "../../api/types";
import { Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Empty, Field, Notice, Success } from "../../components/ui";
import { formatDate, formatDateTime, formatQuantity } from "../../format";
import { t } from "../../strings";
import { colors } from "../../theme";
import { useLoad } from "../../useLoad";
import { Badge } from "../quality/badges";
import { ConfirmSheet } from "../warehouse/DocActions";

const p = t.ptr;

function tone(status: RequestStatus) {
  if (status === "REJECTED") return "danger" as const;
  if (status === "SUBMITTED") return "warning" as const;
  if (status === "CONVERTED") return "accent" as const;
  return "neutral" as const;
}

const linesText = (row: StaffOrderRequest) =>
  row.lines
    .map((line) => `${line.product_code} × ${formatQuantity(line.quantity)} ${line.unit_code}`)
    .join(", ");

export function PortalRequestsScreen({
  onOpen,
  onBack,
  onSessionLost,
}: {
  onOpen: (id: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [onlyOpen, setOnlyOpen] = useState(true);
  const load = useMemo(() => () => listStaffRequests(onlyOpen), [onlyOpen]);
  const requests = useLoad(load, onSessionLost);
  const rows = requests.data?.results ?? [];
  return (
    <Screen
      title={p.title}
      subtitle={t.sh.title}
      onBack={onBack}
      refreshing={requests.loading}
      onRefresh={requests.reload}
    >
      <Text style={styles.muted}>{p.intro}</Text>
      <View style={styles.chips}>
        <Chip
          label={p.open}
          selected={onlyOpen}
          onPress={() => setOnlyOpen(true)}
          testID="pr-open"
        />
        <Chip
          label={p.all}
          selected={!onlyOpen}
          onPress={() => setOnlyOpen(false)}
          testID="pr-all"
        />
      </View>
      {requests.error ? <Notice tone="error">{requests.error}</Notice> : null}
      {requests.data && rows.length === 0 ? <Empty icon="mail-outline" text={p.none} /> : null}
      {rows.map((row) => (
        <Pressable
          key={row.id}
          accessibilityRole="button"
          onPress={() => onOpen(row.id)}
          testID={`pr-${row.id}`}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <Card style={styles.card}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <View style={styles.badges}>
                  <Text style={styles.number}>{row.number}</Text>
                  <Badge text={row.status_display} tone={tone(row.status)} />
                </View>
                <Text style={styles.title}>{`${row.customer_code} - ${row.customer_name}`}</Text>
                <Text style={styles.muted}>
                  {formatDateTime(row.created_at)}
                  {row.requested_delivery_date
                    ? ` · ${p.requested(formatDate(row.requested_delivery_date))}`
                    : ""}
                </Text>
                <Text style={styles.muted}>{linesText(row)}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </View>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

export function PortalRequestScreen({
  id,
  user,
  onOpenOrder,
  onBack,
  onSessionLost,
}: {
  id: number;
  user: CurrentUser;
  onOpenOrder: (orderId: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const load = useCallback(() => getStaffRequest(id), [id]);
  const request = useLoad(load, onSessionLost);
  const [open, setOpen] = useState<"convert" | "reject" | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const row = request.data;
  const writer = can(user, "sales.orders", "change");

  async function run(
    call: () => Promise<StaffOrderRequest>,
    message: (r: StaffOrderRequest) => string,
  ) {
    setBusy(true);
    setError("");
    try {
      const saved = await call();
      setOpen(null);
      setDone(message(saved));
      request.reload();
      return saved;
    } catch (err) {
      setOpen(null);
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
      return null;
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      title={row?.number ?? p.title}
      subtitle={row ? row.status_display : p.title}
      onBack={onBack}
      refreshing={request.loading}
      onRefresh={request.reload}
    >
      {request.error ? <Notice tone="error">{request.error}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {done ? <Success>{done}</Success> : null}
      {row ? (
        <>
          <Card style={styles.card} testID="pr-header">
            <View style={styles.badges}>
              <Text style={styles.title}>{`${row.customer_code} - ${row.customer_name}`}</Text>
              <Badge text={row.status_display} tone={tone(row.status)} />
            </View>
            <Text style={styles.muted}>
              {p.sent(row.created_by_name, formatDateTime(row.created_at))}
            </Text>
            {row.requested_delivery_date ? (
              <Text style={styles.muted}>
                {p.requested(formatDate(row.requested_delivery_date))}
              </Text>
            ) : null}
            {row.customer_po_no ? (
              <Text style={styles.muted}>{p.poNo(row.customer_po_no)}</Text>
            ) : null}
            {row.delivery_address ? (
              <Text style={styles.muted}>{p.address(row.delivery_address)}</Text>
            ) : null}
            {row.note ? <Text style={styles.muted}>{p.note(row.note)}</Text> : null}
            {row.decided_by_name && row.decided_at ? (
              <Text style={styles.muted}>
                {p.decided(row.decided_by_name, formatDateTime(row.decided_at))}
              </Text>
            ) : null}
            {row.reject_reason ? (
              <Text style={[styles.muted, styles.danger]}>{p.rejectReason(row.reject_reason)}</Text>
            ) : null}
          </Card>
          {row.sales_order ? (
            <Button
              title={p.openOrder(row.order_number ?? "")}
              variant="secondary"
              icon="document-text-outline"
              onPress={() => onOpenOrder(row.sales_order!)}
              testID="pr-order"
            />
          ) : null}
          {writer && row.status === "SUBMITTED" ? (
            <>
              <Button
                title={p.convert}
                icon="swap-horizontal"
                onPress={() => setOpen("convert")}
                testID="pr-convert"
              />
              <Button
                title={p.reject}
                variant="secondary"
                icon="close"
                onPress={() => setOpen("reject")}
                testID="pr-reject"
              />
            </>
          ) : null}
          <Text style={styles.heading}>{p.lines}</Text>
          {row.lines.map((line) => (
            <Card key={line.line_no} style={styles.card}>
              <Text
                style={styles.body}
              >{`${line.line_no}. ${line.product_code} - ${line.product_name}`}</Text>
              <Text
                style={styles.muted}
              >{`${formatQuantity(line.quantity)} ${line.unit_code}`}</Text>
            </Card>
          ))}
          <ConfirmSheet
            visible={open === "convert"}
            title={p.convert}
            body={p.convertBody}
            confirm={p.convert}
            busy={busy}
            onConfirm={() =>
              void run(
                () => convertRequest(row.id),
                (saved) => p.converted(saved.order_number ?? ""),
              ).then((saved) => {
                if (saved?.sales_order) onOpenOrder(saved.sales_order);
              })
            }
            onClose={() => setOpen(null)}
            testID="pr-convert-confirm"
          />
          <Sheet
            visible={open === "reject"}
            title={p.reject}
            onClose={() => setOpen(null)}
            testID="pr-reject-sheet"
          >
            <Text style={styles.body}>{p.rejectHint}</Text>
            <Field
              label={p.reason}
              value={reason}
              onChangeText={setReason}
              multiline
              testID="pr-reason"
            />
            <Button
              title={p.reject}
              disabled={!reason.trim()}
              loading={busy}
              onPress={() =>
                void run(
                  () => rejectRequest(row.id, reason.trim()),
                  () => p.rejected,
                )
              }
              testID="pr-reject-confirm"
            />
          </Sheet>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  flex: { flex: 1, gap: 4 },
  card: { gap: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  badges: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  number: { color: colors.accent, fontSize: 15, fontWeight: "700" },
  title: { color: colors.text, fontSize: 16, fontWeight: "600" },
  heading: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 4 },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  danger: { color: colors.danger },
  pressed: { opacity: 0.75 },
});
