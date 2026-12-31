import { useEffect, useRef, type ReactElement, type ReactNode } from "react";
import {
  Animated,
  Image,
  Platform,
  StyleSheet,
  View,
  type DimensionValue,
} from "react-native";
import { useReducedMotion } from "@/shared/hooks/useReducedMotion";
import { colors, radius, space } from "@/shared/theme";
import { AppText } from "./AppText";
import { Button } from "./Button";

const pictures = {
  groups: require("../../../assets/art/empty-groups.webp"),
  expenses: require("../../../assets/art/empty-expenses.webp"),
};

/** What to show when there is nothing yet, with the next step. */
export function EmptyState({
  picture,
  title,
  message,
  children,
}: {
  picture?: keyof typeof pictures;
  title: string;
  message: string;
  children?: ReactNode;
}): ReactElement {
  return (
    <View style={styles.empty}>
      {picture ? (
        <Image
          source={pictures[picture]}
          accessible={false}
          aria-hidden
          style={styles.picture}
        />
      ) : null}
      <AppText variant="section" style={styles.centred}>
        {title}
      </AppText>
      <AppText tone="muted" style={styles.centred}>
        {message}
      </AppText>
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

export function ErrorState({
  message,
  onRetry,
  title = "This didn't load",
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}): ReactElement {
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.notice, styles.problem]}
    >
      <AppText variant="strong" tone="negative">
        {title}
      </AppText>
      <AppText>{message}</AppText>
      {onRetry ? (
        <Button
          variant="secondary"
          label="Try again"
          onPress={onRetry}
          style={styles.retry}
        />
      ) : null}
    </View>
  );
}

/** A short message in the page: something succeeded, needs attention or failed. */
export function Notice({
  tone,
  title,
  children,
}: {
  tone: "success" | "warning" | "problem";
  title?: string;
  children: ReactNode;
}): ReactElement {
  const textTone =
    tone === "success"
      ? "positive"
      : tone === "warning"
        ? "warning"
        : "negative";
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.notice, styles[tone]]}
    >
      {title ? (
        <AppText variant="strong" tone={textTone}>
          {title}
        </AppText>
      ) : null}
      <AppText tone={title ? "ink" : textTone}>{children}</AppText>
    </View>
  );
}

/** Placeholder in the shape of a balance and a list. */
export function LoadingState({
  label,
  rows = 4,
  summary = true,
}: {
  label: string;
  rows?: number;
  summary?: boolean;
}): ReactElement {
  const reducedMotion = useReducedMotion();
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reducedMotion !== false) return;
    const useNativeDriver = Platform.OS !== "web";
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.5,
          duration: 800,
          useNativeDriver,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 800,
          useNativeDriver,
        }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [opacity, reducedMotion]);
  const bar = (width: DimensionValue, height: number) => (
    <View style={[styles.bar, { width, height }]} />
  );
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
    >
      <Animated.View style={[styles.loading, { opacity }]}>
        {summary ? (
          <View style={styles.block}>
            {bar("38%", 14)}
            {bar("60%", 40)}
            {bar("100%", 10)}
          </View>
        ) : null}
        <View style={[styles.block, styles.rows]}>
          {Array.from({ length: rows }, (_, index) => (
            <View key={index} style={styles.row}>
              {bar(40, 40)}
              <View style={styles.lines}>
                {bar("70%", 13)}
                {bar("45%", 11)}
              </View>
              {bar(56, 14)}
            </View>
          ))}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: {
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.xl,
    paddingHorizontal: space.sm,
  },
  picture: { width: 240, height: 160, marginBottom: space.sm },
  centred: { textAlign: "center", maxWidth: 400 },
  actions: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 320,
    gap: 10,
    marginTop: space.md,
  },
  notice: { gap: 4, padding: 14, borderWidth: 1, borderRadius: radius.control },
  success: { borderColor: colors.positive, backgroundColor: colors.tint },
  warning: {
    borderColor: colors.warning,
    backgroundColor: colors.warningBackground,
  },
  problem: {
    borderColor: colors.negative,
    backgroundColor: colors.dangerBackground,
  },
  retry: { alignSelf: "flex-start", marginTop: space.sm },
  loading: { gap: space.xl },
  block: {
    gap: 14,
    padding: space.lg,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
  },
  rows: { gap: 20 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  lines: { flex: 1, gap: 8 },
  bar: { borderRadius: 4, backgroundColor: colors.line, opacity: 0.6 },
});
