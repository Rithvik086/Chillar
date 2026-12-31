import type { ReactElement } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { colors, radius } from "@/shared/theme";
import { AppText } from "./AppText";

/** One option in a row of choices. */
export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}): ReactElement {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.chip,
        pressed && styles.pressed,
        selected && styles.selected,
      ]}
    >
      <AppText variant="label" tone={selected ? "inverse" : "ink"}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function ChipGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
}): ReactElement {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={styles.group}
    >
      {options.map((option) => (
        <Chip
          key={option.value}
          label={option.label}
          selected={option.value === value}
          onPress={() => onChange(option.value)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.field,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.tint },
  selected: { borderColor: colors.primary, backgroundColor: colors.primary },
});
