// Yatay kayan süzgeç satırı: "Tümü" ve değerler (kalite listelerinde ortak).
import { ScrollView, StyleSheet } from "react-native";
import { Chip } from "../../components/ui";

export function ChipRow<T extends string>({
  all,
  values,
  labels,
  value,
  onChange,
  testID,
}: {
  all: string;
  values: T[];
  labels: Record<string, string>;
  value: T | null;
  onChange: (value: T | null) => void;
  testID: string;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      <Chip label={all} selected={value === null} onPress={() => onChange(null)} testID={testID} />
      {values.map((item) => (
        <Chip
          key={item}
          label={labels[item] ?? item}
          selected={value === item}
          onPress={() => onChange(item)}
          testID={`${testID}-${item}`}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
});
