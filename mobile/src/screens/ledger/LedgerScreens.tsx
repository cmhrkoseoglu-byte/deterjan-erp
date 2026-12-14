// Cari hesaplar (web'deki Cari hesaplar sayfası ve cari ekstresi): müşteri / tedarikçi listesi
// (bakiye, vadesi geçen, toplamlar), cari özeti ve yaşlandırma, tarih aralıklı ekstre, elle
// kayıt (tahsilat, ödeme, dekont, açılış), ters kayıtla iptal, fiyatı eksik sevkiyata fiyat.
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { can } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  getPartnerSummary,
  getReturnSuggestion,
  getStatement,
  listMissingPrices,
  listPartners,
  postEntry,
  reverseEntry,
  setShipmentLinePrice,
  type EntryKind,
  type LedgerBalance,
  type LedgerCurrency,
  type LedgerEntry,
  type LedgerSide,
  type MissingPrice,
  type PaymentMethod,
  type ReturnInfo,
} from "../../api/ledger";
import type { CurrentUser } from "../../api/types";
import { Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Empty, Field, Notice, Success } from "../../components/ui";
import {
  formatDate,
  formatFixed,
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

const l = t.led;
const PRICES = "sensitive.prices";
const CURRENCIES: LedgerCurrency[] = ["TRY", "EUR", "USD"];
const METHODS = Object.keys(l.methods) as PaymentMethod[];
const KINDS: Record<LedgerSide, EntryKind[]> = {
  customers: ["COLLECTION", "RETURN_CREDIT", "DEBIT_NOTE", "CREDIT_NOTE", "OPENING"],
  suppliers: ["PAYMENT", "DEBIT_NOTE", "CREDIT_NOTE", "OPENING"],
};
const AUTO_KINDS: EntryKind[] = ["SALE", "PURCHASE", "REVERSAL"];
const BUCKETS = Object.keys(l.aging);

export const ledgerSection = (side: LedgerSide) => `ledger.${side}`;

export function money(value: string | number | null | undefined, currency: string): string {
  return `${formatFixed(value ?? 0, 2)} ${currency}`;
}

/** Artı bakiye cari borçlu (B), eksi cari alacaklı (A). */
export function balanceText(value: string | undefined, currency: string): string {
  if (value === undefined) return "";
  const amount = Number(value);
  if (!amount) return money(0, currency);
  return `${money(Math.abs(amount), currency)} (${amount > 0 ? "B" : "A"})`;
}

export function PartnersScreen({
  side,
  user,
  onOpen,
  onBack,
  onSessionLost,
}: {
  side: LedgerSide;
  user: CurrentUser;
  onOpen: (id: number) => void;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [withBalance, setWithBalance] = useState(true);
  const [overdue, setOverdue] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const load = useMemo(
    () => () => listPartners(side, { search, withBalance, overdue }),
    [side, search, withBalance, overdue],
  );
  const partners = useLoad(load, onSessionLost);
  const rows = partners.data?.results ?? [];
  const amounts = can(user, PRICES);
  const totals = partners.data?.totals ?? [];
  return (
    <Screen
      title={side === "customers" ? l.customers : l.suppliers}
      subtitle={l.title}
      onBack={onBack}
      refreshing={partners.loading}
      onRefresh={partners.reload}
    >
      {side === "suppliers" ? <Text style={styles.muted}>{l.supplierNotice}</Text> : null}
      {!amounts ? <Text style={styles.muted}>{l.noAmounts}</Text> : null}
      {amounts && totals.length ? (
        <Card style={styles.card} testID="led-totals">
          {totals.map((total) => (
            <View key={total.currency} style={styles.gap}>
              <Text style={styles.strong}>
                {`${side === "customers" ? l.totalOpenCustomers : l.totalOpenSuppliers}: ${money(total.open, total.currency)}`}
              </Text>
              <Text style={[styles.muted, Number(total.overdue) > 0 && styles.danger]}>
                {`${l.totalOverdue}: ${money(total.overdue, total.currency)}`}
              </Text>
              <Text
                style={styles.muted}
              >{`${l.totalAdvance}: ${money(total.advance, total.currency)}`}</Text>
            </View>
          ))}
        </Card>
      ) : null}
      <View style={styles.chips}>
        <Chip
          label={l.withBalance}
          selected={withBalance}
          onPress={() => setWithBalance((value) => !value)}
          testID="led-with-balance"
        />
        <Chip
          label={l.overdue}
          selected={overdue}
          onPress={() => setOverdue((value) => !value)}
          testID="led-overdue"
        />
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={l.search}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        autoCorrect={false}
        style={listStyles.input}
        accessibilityLabel={l.search}
        testID="led-search"
      />
      {partners.error ? <Notice tone="error">{partners.error}</Notice> : null}
      {partners.data && rows.length === 0 ? <Empty icon="wallet-outline" text={l.noRows} /> : null}
      {rows.map((row) => (
        <Pressable
          key={row.partner.id}
          accessibilityRole="button"
          onPress={() => onOpen(row.partner.id)}
          testID={`led-${row.partner.id}`}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <Card style={styles.card}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text style={styles.title}>{`${row.partner.code} - ${row.partner.name}`}</Text>
                <Text style={styles.muted}>{l.termDays(row.partner.payment_term_days)}</Text>
                {row.balances.length === 0 ? <Text style={styles.muted}>{l.noEntries}</Text> : null}
                {row.balances.map((balance) => (
                  <View key={balance.currency}>
                    {amounts ? (
                      <Text style={styles.strong}>
                        {balanceText(balance.balance, balance.currency)}
                      </Text>
                    ) : null}
                    {amounts && Number(balance.overdue) > 0 ? (
                      <Text style={[styles.muted, styles.danger]}>
                        {l.overdueAmount(money(balance.overdue, balance.currency))}
                      </Text>
                    ) : null}
                    {balance.last_date ? (
                      <Text style={styles.muted}>{l.lastEntry(formatDate(balance.last_date))}</Text>
                    ) : null}
                  </View>
                ))}
                {row.missing > 0 ? (
                  <Badge text={l.missingCount(row.missing)} tone="warning" />
                ) : null}
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </View>
          </Card>
        </Pressable>
      ))}
      {partners.data && partners.data.count > rows.length ? (
        <Text style={styles.muted}>{t.st.more(partners.data.count - rows.length)}</Text>
      ) : null}
    </Screen>
  );
}

function BalanceCard({ balance }: { balance: LedgerBalance }) {
  return (
    <Card style={styles.card} testID={`led-balance-${balance.currency}`}>
      <Text style={styles.muted}>{`${l.balance} (${balance.currency})`}</Text>
      <Text style={styles.big}>{balanceText(balance.balance, balance.currency)}</Text>
      {balance.aging
        ? BUCKETS.map((bucket) => {
            const value = balance.aging?.[bucket as keyof typeof balance.aging];
            const late = bucket !== "not_due" && Number(value) > 0;
            return (
              <View key={bucket} style={styles.agingRow}>
                <Text style={styles.muted}>{l.aging[bucket]}</Text>
                <Text style={[styles.body, late && styles.danger]}>
                  {formatFixed(value ?? 0, 2)}
                </Text>
              </View>
            );
          })
        : null}
    </Card>
  );
}

function documentText(entry: LedgerEntry): string {
  return (
    entry.shipment_number ??
    entry.goods_receipt_number ??
    entry.customer_return_number ??
    entry.reversal_of_number ??
    entry.reference
  );
}

export function PartnerScreen({
  side,
  id,
  user,
  onBack,
  onSessionLost,
}: {
  side: LedgerSide;
  id: number;
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const amounts = can(user, PRICES);
  const writable = can(user, ledgerSection(side), "change") && amounts;
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [range, setRange] = useState<{ dateFrom?: string; dateTo?: string }>({});
  const [rangeError, setRangeError] = useState("");
  const [entryKind, setEntryKind] = useState<EntryKind | null>(null);
  const [reversing, setReversing] = useState<LedgerEntry | null>(null);
  const [pricing, setPricing] = useState<MissingPrice | null>(null);
  const [done, setDone] = useState("");

  const loadSummary = useCallback(() => getPartnerSummary(side, id), [side, id]);
  const summary = useLoad(loadSummary, onSessionLost);
  const loadStatement = useCallback(() => getStatement(side, id, range), [side, id, range]);
  const statement = useLoad(loadStatement, onSessionLost);
  const loadMissing = useCallback(() => listMissingPrices(side, id), [side, id]);
  const missing = useLoad(loadMissing, onSessionLost);
  const reloadAll = () => {
    summary.reload();
    statement.reload();
    missing.reload();
  };
  const partner = summary.data?.partner;
  const returns = statement.data?.returns ?? [];

  return (
    <Screen
      title={partner ? partner.name : l.title}
      subtitle={partner?.code ?? (side === "customers" ? l.customers : l.suppliers)}
      onBack={onBack}
      refreshing={summary.loading || statement.loading}
      onRefresh={() => {
        setDone("");
        reloadAll();
      }}
    >
      {summary.error || statement.error ? (
        <Notice tone="error">{summary.error || statement.error}</Notice>
      ) : null}
      {done ? <Success>{done}</Success> : null}
      {partner ? (
        <Card style={styles.card} testID="led-partner">
          <Text style={styles.title}>{`${partner.code} - ${partner.name}`}</Text>
          <Text style={styles.muted}>{l.termDays(partner.payment_term_days)}</Text>
          <View style={styles.chips}>
            {partner.vat_exempt ? <Badge text={l.vatExempt} tone="accent" /> : null}
            {!partner.is_active ? <Badge text={l.inactive} tone="neutral" /> : null}
          </View>
        </Card>
      ) : null}
      {side === "suppliers" ? <Text style={styles.muted}>{l.supplierNotice}</Text> : null}
      {!amounts ? <Notice tone="warning">{l.noAmounts}</Notice> : null}
      {partner && writable ? (
        <View style={styles.actions}>
          <Button
            title={side === "customers" ? l.newCollection : l.newPayment}
            icon="add"
            onPress={() => setEntryKind(side === "customers" ? "COLLECTION" : "PAYMENT")}
            testID="led-new-payment"
          />
          <Button
            title={l.newEntry}
            variant="secondary"
            onPress={() => setEntryKind("DEBIT_NOTE")}
            testID="led-new-entry"
          />
        </View>
      ) : null}
      {amounts
        ? (summary.data?.balances ?? []).map((balance) => (
            <BalanceCard key={balance.currency} balance={balance} />
          ))
        : null}

      {missing.data && missing.data.length > 0 ? (
        <>
          <Text style={styles.heading}>{l.missingTitle}</Text>
          <Text style={styles.muted}>
            {side === "customers" ? l.missingHelpCustomer : l.missingHelpSupplier}
          </Text>
          {missing.data.map((line) => (
            <Card
              key={`${line.kind}-${line.line_id}`}
              style={styles.card}
              testID={`led-missing-${line.line_id}`}
            >
              <Text
                style={styles.body}
              >{`${line.document_number} · ${formatDate(line.document_date)}`}</Text>
              <Text style={styles.muted}>
                {`${line.material_code} - ${line.material_name} · ${formatQuantity(line.quantity)} ${line.unit_code}`}
              </Text>
              {writable && line.kind === "shipment" ? (
                <Button
                  title={l.setPrice}
                  variant="secondary"
                  onPress={() => setPricing(line)}
                  testID={`led-price-${line.line_id}`}
                />
              ) : null}
            </Card>
          ))}
        </>
      ) : null}

      <Text style={styles.heading}>{l.statement}</Text>
      <Field
        label={l.dateFrom}
        value={from}
        onChangeText={setFrom}
        keyboardType="numbers-and-punctuation"
        testID="led-from"
      />
      <Field
        label={l.dateTo}
        value={to}
        onChangeText={setTo}
        keyboardType="numbers-and-punctuation"
        testID="led-to"
      />
      {rangeError ? <Notice tone="error">{rangeError}</Notice> : null}
      <Button
        title={l.apply}
        variant="secondary"
        onPress={() => {
          const dateFrom = from.trim() ? parseDate(from) : undefined;
          const dateTo = to.trim() ? parseDate(to) : undefined;
          if (dateFrom === null) return setRangeError(t.so.invalidDate(l.dateFrom));
          if (dateTo === null) return setRangeError(t.so.invalidDate(l.dateTo));
          setRangeError("");
          setRange({ dateFrom, dateTo });
        }}
        testID="led-apply"
      />
      {statement.data && statement.data.currencies.length === 0 ? (
        <Empty icon="document-text-outline" text={l.noEntries} />
      ) : null}
      {(statement.data?.currencies ?? []).map((block) => (
        <View key={block.currency} style={styles.gap}>
          <Text style={styles.strong}>{l.currencyBlock(block.currency)}</Text>
          {amounts ? (
            <Text
              style={styles.muted}
            >{`${l.opening}: ${balanceText(block.opening, block.currency)}`}</Text>
          ) : null}
          {block.rows.map((row) => {
            const entry = row.entry;
            const doc = documentText(entry);
            return (
              <Card
                key={entry.id}
                style={[styles.card, row.is_reversed && styles.dimmed]}
                testID={`led-entry-${entry.id}`}
              >
                <View style={styles.badges}>
                  <Text style={styles.number}>{entry.number}</Text>
                  <Text style={styles.muted}>{formatDate(entry.entry_date)}</Text>
                  {row.is_reversed ? <Badge text={l.reversed} tone="danger" /> : null}
                </View>
                <Text style={styles.body}>
                  {entry.kind_display}
                  {entry.method_display ? ` · ${entry.method_display}` : ""}
                  {doc ? ` · ${doc}` : ""}
                </Text>
                {entry.description ? <Text style={styles.muted}>{entry.description}</Text> : null}
                {row.due_date ? (
                  <Text style={styles.muted}>{l.due(formatDate(row.due_date))}</Text>
                ) : null}
                {amounts ? (
                  <Text style={styles.body}>
                    {[
                      Number(entry.debit) ? l.debit(formatFixed(entry.debit, 2)) : "",
                      Number(entry.credit) ? l.credit(formatFixed(entry.credit, 2)) : "",
                      l.balanceAfter(balanceText(row.balance, block.currency)),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                ) : null}
                {writable && !row.is_reversed && !AUTO_KINDS.includes(entry.kind) ? (
                  <Button
                    title={l.cancel}
                    variant="secondary"
                    onPress={() => setReversing(entry)}
                    testID={`led-reverse-${entry.id}`}
                  />
                ) : null}
              </Card>
            );
          })}
          {amounts ? (
            <Text style={styles.muted}>
              {`${l.totals(formatFixed(block.total_debit ?? 0, 2), formatFixed(block.total_credit ?? 0, 2))} · ${l.closing}: ${balanceText(block.closing, block.currency)}`}
            </Text>
          ) : null}
        </View>
      ))}

      {side === "customers" && returns.length > 0 ? (
        <>
          <Text style={styles.heading}>{l.returnsTitle}</Text>
          {returns.map((item) => (
            <Card key={item.id} style={styles.card} testID={`led-return-${item.id}`}>
              <Text style={styles.body}>{`${item.number} · ${formatDate(item.return_date)}`}</Text>
              <Badge
                text={item.has_credit ? l.returnCredited : l.returnNotCredited}
                tone={item.has_credit ? "accent" : "warning"}
              />
            </Card>
          ))}
        </>
      ) : null}

      {entryKind ? (
        <EntrySheet
          side={side}
          partnerId={id}
          initialKind={entryKind}
          returns={returns}
          onSaved={(number) => {
            setEntryKind(null);
            setDone(l.saved(number));
            reloadAll();
          }}
          onClose={() => setEntryKind(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {reversing ? (
        <ReverseSheet
          side={side}
          partnerId={id}
          entry={reversing}
          onDone={() => {
            setReversing(null);
            setDone(l.cancelled);
            reloadAll();
          }}
          onClose={() => setReversing(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
      {pricing ? (
        <PriceSheet
          line={pricing}
          onDone={() => {
            setPricing(null);
            setDone(l.priceSaved);
            reloadAll();
          }}
          onClose={() => setPricing(null)}
          onSessionLost={onSessionLost}
        />
      ) : null}
    </Screen>
  );
}

function CurrencyChips({
  value,
  onChange,
  testID,
}: {
  value: LedgerCurrency;
  onChange: (value: LedgerCurrency) => void;
  testID: string;
}) {
  return (
    <View style={styles.chips}>
      {CURRENCIES.map((currency) => (
        <Chip
          key={currency}
          label={currency}
          selected={value === currency}
          onPress={() => onChange(currency)}
          testID={`${testID}-${currency}`}
        />
      ))}
    </View>
  );
}

function EntrySheet({
  side,
  partnerId,
  initialKind,
  returns,
  onSaved,
  onClose,
  onSessionLost,
}: {
  side: LedgerSide;
  partnerId: number;
  initialKind: EntryKind;
  returns: ReturnInfo[];
  onSaved: (number: string) => void;
  onClose: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [kind, setKind] = useState<EntryKind>(initialKind);
  const [date, setDate] = useState(formatDate(todayIso()));
  const [currency, setCurrency] = useState<LedgerCurrency>("TRY");
  const [amount, setAmount] = useState("");
  const [direction, setDirection] = useState<"debit" | "credit" | null>(null);
  const [method, setMethod] = useState<PaymentMethod>("TRANSFER");
  const [rate, setRate] = useState("");
  const [reference, setReference] = useState("");
  const [description, setDescription] = useState("");
  const [customerReturn, setCustomerReturn] = useState<number | null>(null);
  const [suggestion, setSuggestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isPayment = kind === "COLLECTION" || kind === "PAYMENT";
  const noteRequired = kind === "DEBIT_NOTE" || kind === "CREDIT_NOTE";
  const openReturns = returns.filter((item) => !item.has_credit);

  async function chooseReturn(value: number) {
    setCustomerReturn(value);
    setSuggestion("");
    try {
      const amounts = await getReturnSuggestion(partnerId, value);
      const first = amounts[0];
      if (first) {
        setAmount(first.amount.replace(".", ","));
        setCurrency(first.currency);
        setSuggestion(amounts.map((item) => money(item.amount, item.currency)).join(", "));
      }
    } catch {
      // Öneri yoksa tutar elle girilir.
    }
  }

  async function save() {
    const iso = parseDate(date);
    const value = parseQuantity(amount);
    if (!iso || !value) return setError(l.entryIncomplete);
    setBusy(true);
    setError("");
    try {
      const entry = await postEntry(side, partnerId, {
        kind,
        entry_date: iso,
        currency,
        amount: value,
        direction: kind === "OPENING" ? direction : null,
        method: isPayment ? method : "",
        reference: reference.trim(),
        description: description.trim(),
        exchange_rate: currency !== "TRY" && rate.trim() ? parseQuantity(rate) : null,
        customer_return: kind === "RETURN_CREDIT" ? customerReturn : null,
      });
      onSaved(entry.number);
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible title={l.entryTitle} onClose={onClose} testID="led-entry-sheet">
      <Text style={styles.label}>{l.kind}</Text>
      <View style={styles.chips}>
        {KINDS[side].map((value) => (
          <Chip
            key={value}
            label={l.kinds[value]}
            selected={kind === value}
            onPress={() => setKind(value)}
            testID={`led-kind-${value}`}
          />
        ))}
      </View>
      {kind === "RETURN_CREDIT" ? (
        <>
          <Text style={styles.label}>{l.customerReturn}</Text>
          {openReturns.length === 0 ? <Text style={styles.muted}>{l.noOpenReturns}</Text> : null}
          <View style={styles.chips}>
            {openReturns.map((item) => (
              <Chip
                key={item.id}
                label={`${item.number} · ${formatDate(item.return_date)}`}
                selected={customerReturn === item.id}
                onPress={() => void chooseReturn(item.id)}
                testID={`led-ret-${item.id}`}
              />
            ))}
          </View>
          {suggestion ? <Text style={styles.muted}>{l.suggestion(suggestion)}</Text> : null}
        </>
      ) : null}
      <Field
        label={l.date}
        value={date}
        onChangeText={setDate}
        keyboardType="numbers-and-punctuation"
        testID="led-date"
      />
      <Text style={styles.label}>{l.currency}</Text>
      <CurrencyChips value={currency} onChange={setCurrency} testID="led-currency" />
      <Field
        label={l.amount}
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        testID="led-amount"
      />
      {kind === "OPENING" ? (
        <>
          <Text style={styles.label}>{l.direction}</Text>
          <View style={styles.chips}>
            <Chip
              label={l.debitSide}
              selected={direction === "debit"}
              onPress={() => setDirection("debit")}
              testID="led-dir-debit"
            />
            <Chip
              label={l.creditSide}
              selected={direction === "credit"}
              onPress={() => setDirection("credit")}
              testID="led-dir-credit"
            />
          </View>
        </>
      ) : null}
      {isPayment ? (
        <>
          <Text style={styles.label}>{l.method}</Text>
          <View style={styles.chips}>
            {METHODS.map((value) => (
              <Chip
                key={value}
                label={l.methods[value]}
                selected={method === value}
                onPress={() => setMethod(value)}
                testID={`led-method-${value}`}
              />
            ))}
          </View>
        </>
      ) : null}
      {currency !== "TRY" ? (
        <Field
          label={l.exchangeRate}
          value={rate}
          onChangeText={setRate}
          keyboardType="decimal-pad"
          testID="led-rate"
        />
      ) : null}
      <Field
        label={l.reference}
        value={reference}
        onChangeText={setReference}
        maxLength={64}
        testID="led-reference"
      />
      <Field
        label={noteRequired ? l.descriptionRequired : l.description}
        value={description}
        onChangeText={setDescription}
        maxLength={255}
        multiline
        testID="led-description"
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button title={t.common.save} loading={busy} onPress={() => void save()} testID="led-save" />
    </Sheet>
  );
}

function ReverseSheet({
  side,
  partnerId,
  entry,
  onDone,
  onClose,
  onSessionLost,
}: {
  side: LedgerSide;
  partnerId: number;
  entry: LedgerEntry;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await reverseEntry(side, partnerId, entry.id, reason.trim());
      onDone();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet visible title={l.cancelTitle(entry.number)} onClose={onClose} testID="led-reverse-sheet">
      <Text style={styles.muted}>{l.cancelHelp}</Text>
      <Field
        label={l.reason}
        value={reason}
        onChangeText={setReason}
        multiline
        testID="led-reason"
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={l.cancel}
        disabled={!reason.trim()}
        loading={busy}
        onPress={() => void confirm()}
        testID="led-reverse-confirm"
      />
    </Sheet>
  );
}

function PriceSheet({
  line,
  onDone,
  onClose,
  onSessionLost,
}: {
  line: MissingPrice;
  onDone: () => void;
  onClose: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState<LedgerCurrency>("TRY");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    const value = parseQuantity(price);
    if (!value) return setError(t.common.invalidQuantity);
    setBusy(true);
    setError("");
    try {
      await setShipmentLinePrice({
        line: line.line_id,
        unit_price: value,
        currency,
        note: note.trim(),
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
    <Sheet
      visible
      title={l.priceTitle(line.document_number)}
      onClose={onClose}
      testID="led-price-sheet"
    >
      <Text style={styles.muted}>
        {`${line.material_code} - ${line.material_name}: ${formatQuantity(line.quantity)} ${line.unit_code}`}
      </Text>
      <Field
        label={l.unitPrice}
        value={price}
        onChangeText={setPrice}
        keyboardType="decimal-pad"
        testID="led-unit-price"
      />
      <CurrencyChips value={currency} onChange={setCurrency} testID="led-price-currency" />
      <Field
        label={l.note}
        value={note}
        onChangeText={setNote}
        maxLength={200}
        testID="led-price-note"
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={t.common.save}
        loading={busy}
        onPress={() => void save()}
        testID="led-price-save"
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  gap: { gap: 6 },
  card: { gap: 4 },
  dimmed: { opacity: 0.55 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  badges: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  agingRow: { flexDirection: "row", justifyContent: "space-between" },
  number: { color: colors.accent, fontSize: 15, fontWeight: "700" },
  title: { color: colors.text, fontSize: 16, fontWeight: "600" },
  heading: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 4 },
  label: { color: colors.muted, fontSize: 13 },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  strong: { color: colors.text, fontSize: 15, fontWeight: "700" },
  big: { color: colors.text, fontSize: 20, fontWeight: "700" },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  danger: { color: colors.danger },
  pressed: { opacity: 0.75 },
});
