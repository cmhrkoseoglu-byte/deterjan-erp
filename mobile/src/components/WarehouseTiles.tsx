// Ana sayfadaki "Depo işlemleri" kutucukları; yalnız yetkisi olana görünür (denetim sunucuda).
import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { can } from "../access";
import type { CurrentUser } from "../api/types";
import { t } from "../strings";
import { colors, radius } from "../theme";
import { SectionHeader, type IconName } from "./ui";

export type WarehousePage = "receipts" | "transfer" | "counts" | "lookup";

interface Tile {
  page: WarehousePage;
  icon: IconName;
  title: string;
  hint: string;
}

export function warehouseTiles(user: CurrentUser): Tile[] {
  const tiles: Tile[] = [];
  if (can(user, "inventory.receipts")) {
    tiles.push({
      page: "receipts",
      icon: "download-outline",
      title: t.wh.receipts,
      hint: t.wh.receiptsHint,
    });
  }
  if (can(user, "inventory.stock", "change")) {
    tiles.push({
      page: "transfer",
      icon: "swap-horizontal",
      title: t.wh.transfer,
      hint: t.wh.transferHint,
    });
  }
  if (can(user, "inventory.adjustments")) {
    tiles.push({
      page: "counts",
      icon: "calculator-outline",
      title: t.wh.counts,
      hint: t.wh.countsHint,
    });
  }
  if (tiles.length) {
    tiles.push({
      page: "lookup",
      icon: "barcode-outline",
      title: t.wh.lookup,
      hint: t.wh.lookupHint,
    });
  }
  return tiles;
}

export function WarehouseTiles({
  user,
  onOpen,
}: {
  user: CurrentUser;
  onOpen: (page: WarehousePage) => void;
}) {
  const tiles = warehouseTiles(user);
  if (!tiles.length) return null;
  return (
    <View style={styles.wrap}>
      <SectionHeader title={t.wh.title} />
      <View style={styles.grid}>
        {tiles.map((tile) => (
          <Pressable
            key={tile.page}
            accessibilityRole="button"
            accessibilityLabel={tile.title}
            onPress={() => onOpen(tile.page)}
            testID={`tile-${tile.page}`}
            style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
          >
            <View style={styles.icon}>
              <Ionicons name={tile.icon} size={22} color={colors.accent} />
            </View>
            <Text style={styles.title}>{tile.title}</Text>
            <Text style={styles.hint} numberOfLines={2}>
              {tile.hint}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile: {
    flexGrow: 1,
    flexBasis: "45%",
    minHeight: 120,
    gap: 6,
    padding: 16,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.accentSoft,
  },
  title: { color: colors.text, fontSize: 16, fontWeight: "600" },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  pressed: { opacity: 0.75 },
});
