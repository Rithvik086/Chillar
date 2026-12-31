import type { ReactElement } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { colors, fonts, TOUCH_TARGET } from "@/shared/theme";
import { AppText } from "./AppText";

/** Switches between parts of one screen. The bottom bar switches between screens. */
export function Tabs<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}): ReactElement {
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={styles.tabs}
    >
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            aria-selected={isActive}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.tab,
              isActive && styles.active,
              pressed && styles.pressed,
            ]}
          >
            <AppText
              variant="label"
              maxFontSizeMultiplier={1.4}
              numberOfLines={1}
              tone={isActive ? "primary" : "muted"}
              style={isActive && styles.activeLabel}
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  tab: {
    flex: 1,
    minHeight: TOUCH_TARGET,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: -1,
    borderBottomWidth: 3,
    borderBottomColor: "transparent",
  },
  active: { borderBottomColor: colors.primary },
  activeLabel: { fontFamily: fonts.bold },
  pressed: { backgroundColor: colors.tint },
});
