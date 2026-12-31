import type { ReactElement, ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { space } from "@/shared/theme";
import { AppText } from "./AppText";
import { IconButton } from "./IconButton";

/** Bar at the top of a screen that was opened from another one. */
export function ScreenHeader({
  title,
  subtitle,
  onBack,
  leading,
  action,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  leading?: ReactNode;
  action?: ReactNode;
}): ReactElement {
  return (
    <View style={styles.bar}>
      <IconButton icon="back" label="Go back" onPress={onBack} />
      {leading}
      <View style={styles.title}>
        <AppText variant="section" numberOfLines={2}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" tone="muted">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {action ? <View>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingLeft: 6,
    paddingRight: space.lg,
    paddingVertical: space.sm,
  },
  title: { flex: 1, paddingLeft: 2 },
});
