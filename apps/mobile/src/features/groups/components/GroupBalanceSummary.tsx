import { StyleSheet, View } from "react-native";
import type { ReactElement } from "react";
import { balanceLabel, balanceTone, formatRupees } from "@/shared/format";
import { colors, radius, space } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { FittedAmount } from "@/shared/ui/FittedAmount";

export function GroupBalanceSummary({
  totalExpensesPaise,
  balancePaise,
}: {
  totalExpensesPaise: number;
  balancePaise: number;
}): ReactElement {
  return (
    <View style={styles.panel}>
      <View>
        <AppText variant="label" tone="muted">
          {balanceLabel(balancePaise)}
        </AppText>
        <FittedAmount
          tone={balancePaise === 0 ? "ink" : balanceTone(balancePaise)}
        >
          {formatRupees(Math.abs(balancePaise))}
        </FittedAmount>
      </View>
      <View style={styles.total}>
        <AppText variant="label" tone="muted">
          Group spending so far
        </AppText>
        <AppText variant="amount">{formatRupees(totalExpensesPaise)}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    gap: space.md,
    padding: 18,
    paddingBottom: 14,
    borderWidth: 1,
    borderTopWidth: 4,
    borderColor: colors.line,
    borderTopColor: colors.primary,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
  },
  total: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: space.sm,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.margin,
  },
});
