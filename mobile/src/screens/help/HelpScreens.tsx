// Yardım (web'deki Yardım sayfası): rol bazında kısa kullanım kılavuzları. Kılavuz metni web'le
// aynıdır; ekran görüntüleri sunucudan (/kilavuz/...) yüklenir, bağlantılar web'de açılır.
import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Image, Linking, Pressable, Text, View } from "react-native";
import type { CurrentUser } from "../../api/types";
import { Screen } from "../../components/Screen";
import { Card } from "../../components/ui";
import { SERVER_URL } from "../../config";
import { t } from "../../strings";
import { colors, radius } from "../../theme";
import { styles } from "../maintenance/shared";
import { Badge } from "../quality/badges";
import { GUIDES, splitGuides, type Guide } from "./guides";
import { parseInline, parseMarkdown, type Block } from "./markdown";

const h = t.help;

/** Kılavuzdaki yol sunucu adresine çevrilir (/kilavuz/x.jpg → https://sunucu/kilavuz/x.jpg). */
export function serverUrl(path: string): string {
  return /^https?:\/\//.test(path)
    ? path
    : `${SERVER_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

function GuideRow({ guide, onOpen }: { guide: Guide; onOpen: (slug: string) => void }) {
  return (
    <Pressable
      testID={`help-guide-${guide.slug}`}
      accessibilityRole="button"
      onPress={() => onOpen(guide.slug)}
      style={({ pressed }) => [styles.card, styles.row, pressed && styles.pressed]}
    >
      <Ionicons name="book-outline" size={20} color={colors.accent} />
      <Text style={[styles.title, styles.flex]}>{guide.title}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  );
}

export function HelpScreen({
  user,
  onOpen,
  onBack,
}: {
  user: CurrentUser;
  onOpen: (slug: string) => void;
  onBack: () => void;
}) {
  const { mine, others } = splitGuides(user.roles);
  return (
    <Screen title={h.title} onBack={onBack} withNav={false}>
      <View style={styles.gap}>
        {mine.length > 0 ? (
          <>
            <Text style={styles.heading}>{h.mine}</Text>
            {mine.map((guide) => (
              <GuideRow key={guide.slug} guide={guide} onOpen={onOpen} />
            ))}
            <Text style={styles.heading}>{h.others}</Text>
          </>
        ) : null}
        {others.map((guide) => (
          <GuideRow key={guide.slug} guide={guide} onOpen={onOpen} />
        ))}
      </View>
    </Screen>
  );
}

function InlineText({ text, style }: { text: string; style?: object }) {
  return (
    <Text style={[styles.body, style]}>
      {parseInline(text).map((part, index) => {
        switch (part.kind) {
          case "bold":
            return (
              <Text key={index} style={{ fontWeight: "700", color: colors.text }}>
                {part.text}
              </Text>
            );
          case "code":
            return (
              <Text key={index} style={{ fontFamily: "monospace", color: colors.text }}>
                {part.text}
              </Text>
            );
          case "link":
            return (
              <Text
                key={index}
                accessibilityRole="link"
                style={{ color: colors.accent, textDecorationLine: "underline" }}
                onPress={() => void Linking.openURL(serverUrl(part.href))}
              >
                {part.text}
              </Text>
            );
          default:
            return part.text;
        }
      })}
    </Text>
  );
}

function GuideImage({ src, alt }: { src: string; alt: string }) {
  const [ratio, setRatio] = useState(16 / 10);
  const [failed, setFailed] = useState(false);
  return (
    <View style={{ gap: 4 }}>
      {failed ? null : (
        <Image
          source={{ uri: serverUrl(src) }}
          accessibilityLabel={alt}
          resizeMode="contain"
          onLoad={(event) => {
            const { width, height } = event.nativeEvent.source;
            if (width > 0 && height > 0) setRatio(width / height);
          }}
          onError={() => setFailed(true)}
          style={{
            width: "100%",
            aspectRatio: ratio,
            borderRadius: radius.field,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        />
      )}
      {alt ? <Text style={styles.muted}>{alt}</Text> : null}
    </View>
  );
}

const HEADING_SIZE = { 1: 22, 2: 18, 3: 16 } as const;

function BlockView({ block }: { block: Block }) {
  switch (block.kind) {
    case "h":
      return (
        <InlineText
          text={block.text}
          style={{
            fontSize: HEADING_SIZE[block.level],
            fontWeight: "700",
            color: colors.text,
            marginTop: block.level === 1 ? 0 : 8,
          }}
        />
      );
    case "p":
      return <InlineText text={block.text} />;
    case "ul":
    case "ol":
      return (
        <View style={{ gap: 4 }}>
          {block.items.map((item, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 8 }}>
              <Text style={[styles.body, { minWidth: 18 }]}>
                {block.kind === "ol" ? `${i + 1}.` : "•"}
              </Text>
              <View style={styles.flex}>
                <InlineText text={item} />
              </View>
            </View>
          ))}
        </View>
      );
    case "note":
      return (
        <View
          style={{
            backgroundColor: colors.surfaceHigh,
            borderLeftWidth: 3,
            borderLeftColor: colors.accent,
            borderRadius: radius.field,
            padding: 12,
          }}
        >
          <InlineText text={block.text} />
        </View>
      );
    case "img":
      return <GuideImage src={block.src} alt={block.alt} />;
  }
}

export function GuideScreen({
  user,
  slug,
  onBack,
}: {
  user: CurrentUser;
  slug: string;
  onBack: () => void;
}) {
  const guide = GUIDES.find((g) => g.slug === slug) ?? GUIDES[0];
  const mine = splitGuides(user.roles).mine.includes(guide);
  return (
    <Screen title={guide.title} subtitle={h.title} onBack={onBack} withNav={false}>
      <Card style={styles.gap}>
        {mine ? (
          <View style={styles.badges}>
            <Badge tone="accent" text={h.yourRole} />
          </View>
        ) : null}
        {parseMarkdown(guide.content).map((block, index) => (
          <BlockView key={index} block={block} />
        ))}
      </Card>
    </Screen>
  );
}
