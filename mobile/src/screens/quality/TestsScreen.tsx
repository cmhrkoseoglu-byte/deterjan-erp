// Test tanımları (web'deki Kalite > Test tanımları): arama, pasifler; Spesifikasyonlar: Değiştirir
// olana yeni / düzenle / pasife al / etkinleştir. Silinmez (CLAUDE.md §4.6). Kod biçimi açıksa yeni
// kaydın kodunu sistem verir; kayıttan sonra kodu yalnız admin değiştirir (web'deki kural).
import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { can, isAdmin } from "../../access";
import { errorMessage, isUnauthenticated } from "../../api/client";
import {
  listTests,
  saveTest,
  setTestActive,
  suggestTestCode,
  type CodeSuggestion,
  type ResultType,
  type TestDefinition,
} from "../../api/quality";
import type { CurrentUser } from "../../api/types";
import { Sheet } from "../../components/forms";
import { Screen } from "../../components/Screen";
import { Button, Card, Chip, Empty, Field, Notice, Success } from "../../components/ui";
import { t } from "../../strings";
import { colors, radius } from "../../theme";
import { useLoad } from "../../useLoad";
import { Badge } from "./badges";

const q = t.qc;
const RESULT_TYPES: ResultType[] = ["NUMERIC", "PASS_FAIL", "TEXT"];

export function TestsScreen({
  user,
  onBack,
  onSessionLost,
}: {
  user: CurrentUser;
  onBack: () => void;
  onSessionLost: (error: unknown) => void;
}) {
  const canWrite = can(user, "quality.specs", "change");
  const [passive, setPassive] = useState(false);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<TestDefinition | "new" | null>(null);
  const [done, setDone] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const load = useMemo(() => () => listTests({ search, active: !passive }), [search, passive]);
  const tests = useLoad(load, onSessionLost);
  const rows = tests.data?.results ?? [];

  return (
    <Screen
      title={q.tests}
      subtitle={q.title}
      onBack={onBack}
      refreshing={tests.loading}
      onRefresh={() => {
        setDone("");
        tests.reload();
      }}
    >
      {done ? <Success>{done}</Success> : null}
      {canWrite ? (
        <Button title={q.newTest} icon="add" onPress={() => setOpen("new")} testID="test-new" />
      ) : null}
      <View style={styles.chips}>
        <Chip
          label={q.showPassive}
          selected={passive}
          onPress={() => setPassive((v) => !v)}
          testID="test-passive"
        />
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={q.searchTests}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        autoCorrect={false}
        style={styles.input}
        accessibilityLabel={q.searchTests}
        testID="test-search"
      />
      {tests.error ? <Notice tone="error">{tests.error}</Notice> : null}
      {tests.data && rows.length === 0 ? <Empty icon="list-outline" text={q.noTests} /> : null}
      {rows.map((row) => (
        <Pressable
          key={row.id}
          accessibilityRole="button"
          onPress={() => setOpen(row)}
          testID={`test-${row.id}`}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <Card style={styles.card}>
            <View style={styles.rowTop}>
              <Text style={styles.title}>{`${row.code} - ${row.name}`}</Text>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </View>
            <Text style={styles.muted}>
              {q.testLine(q.resultType[row.result_type] ?? row.result_type_display, row.unit)}
            </Text>
            {row.method ? <Text style={styles.muted}>{row.method}</Text> : null}
            {row.is_active ? null : <Badge text={q.passive} />}
          </Card>
        </Pressable>
      ))}
      {tests.data && tests.data.count > rows.length ? (
        <Text style={styles.muted}>{t.mg.more(tests.data.count - rows.length)}</Text>
      ) : null}
      {open ? (
        <TestSheet
          record={open === "new" ? null : open}
          canWrite={canWrite}
          admin={isAdmin(user)}
          onClose={() => setOpen(null)}
          onSessionLost={onSessionLost}
          onDone={(message) => {
            setOpen(null);
            setDone(message);
            tests.reload();
          }}
        />
      ) : null}
    </Screen>
  );
}

function TestSheet({
  record,
  canWrite,
  admin,
  onClose,
  onDone,
  onSessionLost,
}: {
  record: TestDefinition | null;
  canWrite: boolean;
  admin: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
  onSessionLost: (error: unknown) => void;
}) {
  const [code, setCode] = useState(record?.code ?? "");
  const [name, setName] = useState(record?.name ?? "");
  const [resultType, setResultType] = useState<ResultType>(record?.result_type ?? "NUMERIC");
  const [unit, setUnit] = useState(record?.unit ?? "");
  const [places, setPlaces] = useState(String(record?.decimal_places ?? 2));
  const [method, setMethod] = useState(record?.method ?? "");
  const [suggestion, setSuggestion] = useState<CodeSuggestion | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isNew = record === null;
  const autoCode = isNew && Boolean(suggestion?.active);
  const codeLocked = !canWrite || autoCode || (!isNew && !admin);
  const placesValid = /^\d+$/.test(places.trim()) && Number(places) <= 4;
  const valid = name.trim() !== "" && placesValid && (autoCode || code.trim() !== "" || !isNew);

  useEffect(() => {
    if (!isNew || !canWrite) return;
    let live = true;
    suggestTestCode().then(
      (row) => {
        if (!live) return;
        setSuggestion(row);
        if (row.active && row.code) setCode(row.code);
      },
      // Öneri alınamazsa kod elle yazılır; sunucu kaydederken yine denetler.
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [isNew, canWrite]);

  async function guard(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      if (isUnauthenticated(err)) onSessionLost(err);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function submit() {
    void guard(async () => {
      const payload = {
        name: name.trim(),
        result_type: resultType,
        unit: unit.trim(),
        method: method.trim(),
        decimal_places: Number(places),
        ...(codeLocked ? {} : { code: code.trim() }),
      };
      const saved = await saveTest(record?.id ?? null, payload);
      onDone(autoCode ? q.savedWithCode(saved.code) : q.testSaved);
    });
  }

  function toggleActive() {
    if (!record) return;
    void guard(async () => {
      await setTestActive(record.id, !record.is_active);
      onDone(record.is_active ? q.deactivated : q.activated);
    });
  }

  return (
    <Sheet
      visible
      title={record ? q.testTitle(record.code) : q.newTest}
      onClose={onClose}
      testID="test-sheet"
    >
      {confirming && record ? (
        <>
          <Text style={styles.body}>{q.deactivateConfirm(`${record.code} - ${record.name}`)}</Text>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button
                title={t.common.cancel}
                variant="secondary"
                onPress={() => setConfirming(false)}
              />
            </View>
            <View style={styles.flex}>
              <Button
                title={q.deactivate}
                onPress={toggleActive}
                loading={busy}
                testID="test-deactivate-confirm"
              />
            </View>
          </View>
        </>
      ) : (
        <>
          <Field
            label={q.code}
            value={code}
            onChangeText={setCode}
            editable={!codeLocked}
            autoCapitalize="characters"
            testID="test-code"
          />
          {autoCode && suggestion?.code ? (
            <Text style={styles.muted}>{q.codeAuto(suggestion.code)}</Text>
          ) : null}
          {!isNew && !admin && canWrite ? <Text style={styles.muted}>{q.codeLocked}</Text> : null}
          <Field
            label={q.name}
            value={name}
            onChangeText={setName}
            editable={canWrite}
            testID="test-name"
          />
          <Text style={styles.label}>{q.resultTypeLabel}</Text>
          <View style={styles.chips}>
            {RESULT_TYPES.map((value) => (
              <Chip
                key={value}
                label={q.resultType[value] ?? value}
                selected={resultType === value}
                onPress={() => canWrite && setResultType(value)}
                testID={`test-type-${value}`}
              />
            ))}
          </View>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Field
                label={q.unit}
                value={unit}
                onChangeText={setUnit}
                editable={canWrite}
                testID="test-unit"
              />
            </View>
            <View style={styles.flex}>
              <Field
                label={q.decimalPlaces}
                value={places}
                onChangeText={setPlaces}
                editable={canWrite}
                keyboardType="number-pad"
                testID="test-places"
              />
            </View>
          </View>
          <Field
            label={q.method}
            value={method}
            onChangeText={setMethod}
            editable={canWrite}
            multiline
            testID="test-method"
          />
          {error ? <Notice tone="error">{error}</Notice> : null}
          {canWrite ? (
            <>
              <Button
                title={t.common.save}
                onPress={submit}
                disabled={!valid}
                loading={busy}
                testID="test-save"
              />
              {record ? (
                <Button
                  title={record.is_active ? q.deactivate : q.activate}
                  variant="secondary"
                  onPress={() => (record.is_active ? setConfirming(true) : toggleActive())}
                  testID="test-toggle"
                />
              ) : null}
            </>
          ) : null}
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  row: { flexDirection: "row", gap: 10 },
  rowTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  card: { gap: 4 },
  title: { flex: 1, color: colors.text, fontSize: 17, fontWeight: "700" },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  label: { color: colors.muted, fontSize: 14, fontWeight: "600" },
  input: {
    height: 52,
    borderRadius: radius.field,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: 20,
  },
  pressed: { opacity: 0.75 },
});
