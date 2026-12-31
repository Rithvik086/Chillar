import { Pressable, StyleSheet } from "react-native";
import type { ReactElement } from "react";
import { colors, radius, TOUCH_TARGET } from "@/shared/theme";
import { Icon, type IconName } from "./Icon";

export function IconButton({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}): ReactElement {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Icon name={icon} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.control,
  },
  pressed: { backgroundColor: colors.tint },
});
