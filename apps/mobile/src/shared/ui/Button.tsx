import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import type { ReactElement } from "react";
import { colors, radius } from "@/shared/theme";
import { AppText } from "./AppText";
import { Icon, type IconName } from "./Icon";

export type ButtonVariant = "primary" | "secondary" | "danger";

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  /** Shows that work is in progress and blocks another press. */
  busy?: boolean;
  disabled?: boolean;
  /** Offset ink shadow, like a block print. For the welcome screen's main action only. */
  printed?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function Button({
  label,
  onPress,
  variant = "primary",
  icon,
  busy = false,
  disabled = false,
  printed = false,
  accessibilityLabel,
  style,
}: ButtonProps): ReactElement {
  const color =
    variant === "primary"
      ? colors.surface
      : variant === "danger"
        ? colors.negative
        : colors.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles[variant],
        printed && styles.printed,
        pressed &&
          (variant === "primary" ? styles.primaryPressed : styles.pressed),
        pressed && printed && styles.printedPressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={color} />
      ) : icon ? (
        <Icon name={icon} size={20} color={color} />
      ) : null}
      <View style={styles.label}>
        <AppText variant="strong" style={{ color, textAlign: "center" }}>
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderWidth: 1,
    borderRadius: radius.control,
  },
  label: { flexShrink: 1 },
  primary: { borderColor: colors.primary, backgroundColor: colors.primary },
  primaryPressed: {
    borderColor: colors.primaryPressed,
    backgroundColor: colors.primaryPressed,
  },
  secondary: { borderColor: colors.field, backgroundColor: colors.surface },
  danger: { borderColor: colors.negative, backgroundColor: colors.surface },
  pressed: { backgroundColor: colors.tint },
  printed: {
    minHeight: 54,
    borderWidth: 2,
    borderColor: colors.ink,
    boxShadow: `4px 4px 0 ${colors.ink}`,
  },
  printedPressed: {
    borderColor: colors.ink,
    transform: [{ translateX: 3 }, { translateY: 3 }],
    boxShadow: `1px 1px 0 ${colors.ink}`,
  },
  disabled: { opacity: 0.5 },
});
