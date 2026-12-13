// "Yeni sürüm var" şeridi, Hesabım'daki sürüm bölümü ve "Güncelleme gerekli" ekranı (A9).
import { StyleSheet, Text, View } from "react-native";
import { APP_VERSION } from "../config";
import { t } from "../strings";
import { colors } from "../theme";
import { useUpdate } from "../update";
import { Screen } from "./Screen";
import { Button, Card, Notice, SectionHeader } from "./ui";

/** Ana sayfada, yeni sürüm yayındaysa. */
export function UpdateBanner() {
  const { status, latest, download, downloading, error } = useUpdate();
  if (status !== "available" || !latest) return null;
  return (
    <Card>
      <Text style={styles.title}>{t.update.availableTitle(latest)}</Text>
      <Text style={styles.text}>{t.update.availableText(APP_VERSION)}</Text>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={t.update.download}
        icon="download-outline"
        onPress={() => void download()}
        loading={downloading}
        testID="update-download"
      />
    </Card>
  );
}

/** Hesabım: kurulu ve son sürüm; yeni sürüm varsa indirme düğmesi. */
export function UpdateSection() {
  const { status, latest, download, downloading, error } = useUpdate();
  return (
    <View style={styles.section}>
      <SectionHeader title={t.update.sectionTitle} />
      <Card>
        <Text style={styles.text}>{t.update.installed(APP_VERSION)}</Text>
        <Text style={styles.text}>{latest ? t.update.latest(latest) : t.update.noRelease}</Text>
        {status !== "current" ? (
          <>
            {error ? <Notice tone="error">{error}</Notice> : null}
            <Button
              title={t.update.download}
              icon="download-outline"
              onPress={() => void download()}
              loading={downloading}
            />
          </>
        ) : latest ? (
          <Text style={styles.ok}>{t.update.upToDate}</Text>
        ) : null}
      </Card>
    </View>
  );
}

/** En düşük sürümün altında: yalnız bu ekran (indir; giriş yapılmışsa çıkış). */
export function UpdateRequiredScreen({ onLogout }: { onLogout?: () => void }) {
  const { latest, download, downloading, error } = useUpdate();
  return (
    <Screen title={t.update.requiredTitle} withNav={false}>
      <Notice tone="warning">{t.update.requiredText(APP_VERSION, latest ?? "")}</Notice>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        title={t.update.download}
        icon="download-outline"
        onPress={() => void download()}
        loading={downloading}
        testID="update-required-download"
      />
      <Text style={styles.text}>{t.update.installHint}</Text>
      {onLogout ? (
        <Button
          title={t.account.logout}
          icon="log-out-outline"
          variant="secondary"
          onPress={onLogout}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  title: { fontSize: 17, fontWeight: "700", color: colors.text },
  text: { fontSize: 15, color: colors.muted, lineHeight: 21 },
  ok: { fontSize: 15, color: colors.accent },
});
