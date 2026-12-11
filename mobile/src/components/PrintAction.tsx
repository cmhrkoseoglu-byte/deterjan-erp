// Etiket yazdırma: düğme + pencere (yazıcı, kopya). ZPL sunucudan alınır, cihazdan yazıcıya gider.
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, Vibration, View } from "react-native";
import { errorMessage, isUnauthenticated } from "../api/client";
import {
  listPrinters,
  printLabel,
  rememberedPrinter,
  rememberPrinter,
  type LabelRequest,
  type Printer,
} from "../printing/printers";
import { t } from "../strings";
import { colors } from "../theme";
import { VIBRATE_ERROR, VIBRATE_OK } from "../vibrate";
import { PickerField, SearchPicker, Sheet } from "./forms";
import { Button, Field, Notice, Success } from "./ui";

/** Kopya sayısı: 1-100 tam sayı, değilse null. */
export function parseCopies(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= 1 && value <= 100 ? value : null;
}

/** Yazıcı seçimi (cihazda hatırlanır). */
export function PrinterField({
  printer,
  onChange,
  testID = "printer",
}: {
  printer: Printer | null;
  onChange: (printer: Printer) => void;
  testID?: string;
}) {
  const [open, setOpen] = useState(false);
  const search = useCallback((query: string) => listPrinters(query), []);
  return (
    <>
      <PickerField
        label={t.print.printer}
        value={printer ? t.print.printerLine(printer.code, printer.name) : ""}
        placeholder={t.print.choose}
        onPress={() => setOpen(true)}
        testID={testID}
      />
      <SearchPicker<Printer>
        visible={open}
        title={t.print.pickTitle}
        search={search}
        toItem={(row) => ({
          id: row.id,
          title: t.print.printerLine(row.code, row.name),
          subtitle: t.print.printerHost(row.host, row.port, row.dpi),
        })}
        onPick={(row) => {
          setOpen(false);
          void rememberPrinter(row);
          onChange(row);
        }}
        onClose={() => setOpen(false)}
        testID={`${testID}-picker`}
      />
    </>
  );
}

/** Cihazda hatırlanan yazıcı (açılışta okunur). */
export function useRememberedPrinter(): [Printer | null, (printer: Printer) => void] {
  const [printer, setPrinter] = useState<Printer | null>(null);
  useEffect(() => {
    let alive = true;
    void rememberedPrinter().then((saved) => {
      if (alive && saved) setPrinter((current) => current ?? saved);
    });
    return () => {
      alive = false;
    };
  }, []);
  return [printer, setPrinter];
}

export function PrintAction({
  title,
  sheetTitle,
  label,
  copiesLabel = t.print.copies,
  variant = "secondary",
  onSessionLost,
  testID,
}: {
  title: string;
  sheetTitle?: string;
  label: LabelRequest;
  copiesLabel?: string;
  variant?: "primary" | "secondary";
  onSessionLost: (error: unknown) => void;
  testID: string;
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  return (
    <View style={styles.wrap}>
      {message ? <Success>{message}</Success> : null}
      <Button
        title={title}
        icon="print-outline"
        variant={variant}
        onPress={() => {
          setMessage("");
          setOpen(true);
        }}
        testID={testID}
      />
      {open ? (
        <PrintSheet
          title={sheetTitle ?? title}
          label={label}
          copiesLabel={copiesLabel}
          onClose={() => setOpen(false)}
          onPrinted={(text) => {
            setOpen(false);
            setMessage(text);
          }}
          onSessionLost={onSessionLost}
          testID={testID}
        />
      ) : null}
    </View>
  );
}

function PrintSheet({
  title,
  label,
  copiesLabel,
  onClose,
  onPrinted,
  onSessionLost,
  testID,
}: {
  title: string;
  label: LabelRequest;
  copiesLabel: string;
  onClose: () => void;
  onPrinted: (message: string) => void;
  onSessionLost: (error: unknown) => void;
  testID: string;
}) {
  const [printer, setPrinter] = useRememberedPrinter();
  const [copies, setCopies] = useState("1");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!printer) return setError(t.print.printerRequired);
    const count = parseCopies(copies);
    if (count === null) return setError(t.print.invalidCopies);
    setBusy(true);
    setError("");
    try {
      const printed = await printLabel(printer, label, count);
      Vibration.vibrate(VIBRATE_OK);
      onPrinted(t.print.sent(printed, printer.code));
    } catch (err) {
      if (isUnauthenticated(err)) return onSessionLost(err);
      setError(errorMessage(err));
      Vibration.vibrate(VIBRATE_ERROR);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible title={title} onClose={onClose} testID={`${testID}-sheet`}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <PrinterField printer={printer} onChange={setPrinter} testID={`${testID}-printer`} />
      <Field
        label={copiesLabel}
        value={copies}
        onChangeText={setCopies}
        keyboardType="number-pad"
        testID={`${testID}-copies`}
      />
      <Text style={styles.muted}>{t.print.help}</Text>
      <Button
        title={t.print.print}
        icon="print-outline"
        onPress={() => void submit()}
        loading={busy}
        testID={`${testID}-submit`}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 18 },
});
