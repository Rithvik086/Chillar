import type { ReactElement, ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { colors, TOUCH_TARGET } from "@/shared/theme";
import { AppText } from "./AppText";

export function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: { label: string; onPress: () => void };
  children: ReactNode;
}): ReactElement {
  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <AppText variant="section" style={styles.title}>
          {title}
        </AppText>
        {action ? <TextButton {...action} /> : null}
      </View>
      {children}
    </View>
  );
}

export function TextButton({
  label,
  accessibilityLabel,
  onPress,
}: {
  label: string;
  /** When the visible label needs its surroundings to make sense. */
  accessibilityLabel?: string;
  onPress: () => void;
}): ReactElement {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={{ left: 8, right: 8 }}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
    >
      <AppText variant="label" tone="primary" style={styles.linkText}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  heading: {
    minHeight: 32,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  title: { flexShrink: 1 },
  link: {
    minHeight: TOUCH_TARGET,
    marginVertical: -8,
    justifyContent: "center",
    alignSelf: "flex-start",
  },
  linkText: {
    textDecorationLine: "underline",
    textDecorationColor: colors.margin,
  },
  pressed: { opacity: 0.6 },
});
