import {
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import type { ReactElement } from "react";
import { balanceTone, formatRupees } from "@/shared/format";
import { colors, CONTENT_WIDTH, radius, space } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { FittedAmount } from "@/shared/ui/FittedAmount";

export function BalanceSummary({
  balance,
  owe,
  owed,
}: {
  balance: number;
  owe: number;
  owed: number;
}): ReactElement {
  const { width, fontScale } = useWindowDimensions();
  const [oweText, owedText] = [formatRupees(owe), formatRupees(owed)];
  // Side by side while both amounts fit, otherwise one under the other.
  const isStacked =
    (oweText.length + owedText.length) * 13 * fontScale >
    Math.min(width, CONTENT_WIDTH) - 90;
  return (
    <View style={styles.panel}>
      <View>
        <AppText variant="label" tone="muted">
          {balance === 0
            ? "You're settled up overall"
            : balance > 0
              ? "Overall, you're owed"
              : "Overall, you owe"}
        </AppText>
        <FittedAmount tone={balance === 0 ? "ink" : balanceTone(balance)}>
          {formatRupees(Math.abs(balance))}
        </FittedAmount>
      </View>
      {owe > 0 || owed > 0 ? (
        // The two sides in proportion. The figures below say the same in words.
        <View accessible={false} aria-hidden style={styles.scale}>
          {owe > 0 ? (
            <View
              style={[
                styles.share,
                { flex: owe, backgroundColor: colors.accent },
              ]}
            />
          ) : null}
          {owed > 0 ? (
            <View
              style={[
                styles.share,
                { flex: owed, backgroundColor: colors.primary },
              ]}
            />
          ) : null}
        </View>
      ) : null}
      <View style={isStacked ? styles.stack : styles.sides}>
        <Side
          label="You owe"
          amount={oweText}
          color={colors.accent}
          style={isStacked ? styles.line : undefined}
        />
        <Side
          label="You're owed"
          amount={owedText}
          color={colors.primary}
          style={isStacked ? styles.line : styles.end}
        />
      </View>
    </View>
  );
}

function Side({
  label,
  amount,
  color,
  style,
}: {
  label: string;
  amount: string;
  color: string;
  style?: ViewStyle;
}): ReactElement {
  return (
    <View style={[styles.side, style]}>
      <View style={styles.key}>
        <View style={[styles.swatch, { backgroundColor: color }]} />
        <AppText variant="label" tone="muted">
          {label}
        </AppText>
      </View>
      <AppText variant="amountMedium">{amount}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    gap: space.lg,
    padding: 18,
    borderWidth: 1,
    borderTopWidth: 4,
    borderColor: colors.line,
    borderTopColor: colors.primary,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
  },
  scale: { flexDirection: "row", gap: 3, height: 10 },
  share: { minWidth: 6, borderRadius: 3 },
  sides: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: space.lg,
  },
  stack: { gap: space.sm },
  side: { gap: 2 },
  end: { alignItems: "flex-end" },
  line: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
  },
  key: { flexDirection: "row", alignItems: "center", gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 2 },
});
