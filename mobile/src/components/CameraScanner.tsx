// Kamerayla barkod okutma (expo-camera; Android'de Google ML Kit). İlk okunan kod döner ve pencere
// kapanır; kamera izni yoksa burada istenir.
import { CameraView, useCameraPermissions, type BarcodeType } from "expo-camera";
import { useEffect, useRef } from "react";
import { Modal, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../strings";
import { colors, radius } from "../theme";
import { Button, IconButton, Notice } from "./ui";

/** Fabrika etiketlerindeki türler: GS1-128 (Code 128), QR, DataMatrix, EAN-13 ve ITF-14 (GTIN). */
export const BARCODE_TYPES: BarcodeType[] = ["code128", "qr", "datamatrix", "ean13", "itf14"];

export function CameraScanner({
  visible,
  onClose,
  onScanned,
}: {
  visible: boolean;
  onClose: () => void;
  onScanned: (code: string) => void;
}) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {visible ? <ScannerBody onClose={onClose} onScanned={onScanned} /> : null}
    </Modal>
  );
}

function ScannerBody({
  onClose,
  onScanned,
}: {
  onClose: () => void;
  onScanned: (code: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  // Kamera aynı kodu art arda birkaç kez bildirir: yalnız ilki işlenir.
  const done = useRef(false);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
  }, [permission, requestPermission]);

  const granted = permission?.granted ?? false;

  return (
    <View style={styles.root}>
      {granted ? (
        <CameraView
          testID="camera-view"
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: BARCODE_TYPES }}
          onBarcodeScanned={({ data }) => {
            if (done.current || !data) return;
            done.current = true;
            onScanned(data);
          }}
        />
      ) : (
        <View style={[styles.permission, { paddingTop: insets.top + 80 }]}>
          {permission && !permission.canAskAgain ? (
            <Notice tone="warning">{t.scan.cameraDenied}</Notice>
          ) : (
            <>
              <Text style={styles.permissionText}>{t.scan.cameraAsk}</Text>
              <Button
                title={t.scan.cameraAllow}
                icon="camera"
                onPress={() => void requestPermission()}
                testID="camera-allow"
              />
            </>
          )}
        </View>
      )}
      {granted ? (
        <View style={styles.overlay} pointerEvents="none">
          <View style={styles.frame} />
          <Text style={styles.caption}>{t.scan.cameraTitle}</Text>
        </View>
      ) : null}
      <View style={[styles.close, { top: insets.top + 16 }]}>
        <IconButton
          icon="close"
          label={t.scan.cameraClose}
          onPress={onClose}
          testID="camera-close"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  permission: { flex: 1, paddingHorizontal: 24, gap: 16 },
  permissionText: { color: colors.text, fontSize: 16, lineHeight: 22 },
  overlay: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  frame: {
    width: "78%",
    aspectRatio: 1.6,
    borderRadius: radius.card,
    borderWidth: 3,
    borderColor: colors.accent,
  },
  caption: {
    marginTop: 20,
    color: colors.text,
    fontSize: 16,
    fontWeight: "600",
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  close: { position: "absolute", right: 20 },
});
