import type { ReactElement } from "react";
import { StyleSheet, View } from "react-native";
import type {
  People,
  PersonalDebt,
} from "@/features/groups/types/group-detail.types";
import { personName } from "@/features/groups/utils/group-detail";
import { balanceLabel, balanceTone, formatRupees } from "@/shared/format";
import { colors, radius, space } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { FittedAmount } from "@/shared/ui/FittedAmount";
import { TextButton } from "@/shared/ui/Section";

const SHOWN = 3;

/** The answer to "where do I stand?": what the user owes or is owed, and with whom. */
export function GroupBalanceSummary({
  balancePaise,
  debts,
  people,
  userId,
  onSeeAll,
}: {
  balancePaise: number;
  /** The user's own debts. They all point the same way, because a group settles as a whole. */
  debts: readonly PersonalDebt[];
  people: People;
  userId: string;
  onSeeAll: () => void;
}): ReactElement {
  if (balancePaise === 0)
    return (
      <View style={styles.panel}>
        <AppText variant="section" tone="positive">
          You're settled up
        </AppText>
        <AppText tone="muted">
          You don't owe anyone here, and nobody owes you.
        </AppText>
      </View>
    );
  const tone = balanceTone(balancePaise);
  return (
    <View style={styles.panel}>
      <View>
        <AppText variant="label" tone="muted">
          {balanceLabel(balancePaise)}
        </AppText>
        <FittedAmount tone={tone}>
          {formatRupees(Math.abs(balancePaise))}
        </FittedAmount>
      </View>
      <View style={styles.debts}>
        {debts.slice(0, SHOWN).map((debt) => {
          const name = personName(people, debt.userId, userId);
          return (
            <View key={debt.userId} accessible style={styles.debt}>
              <AppText style={styles.name}>
                {balancePaise < 0 ? `To ${name}` : `From ${name}`}
              </AppText>
              <AppText variant="amount" tone={tone}>
                {formatRupees(debt.amount)}
              </AppText>
            </View>
          );
        })}
        {debts.length > SHOWN ? (
          <TextButton
            label={`And ${debts.length - SHOWN} more`}
            onPress={onSeeAll}
          />
        ) : null}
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
  debts: {
    gap: 6,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.margin,
  },
  debt: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: space.md,
  },
  name: { flexShrink: 1 },
});
