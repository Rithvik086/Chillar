import type { ReactElement } from "react";
import { StyleSheet, View } from "react-native";
import { ExpenseBills } from "@/features/bills/ExpenseBills";
import type { ExpenseReadModel } from "@/services/expenses/expense.types";
import type { Group, GroupMember } from "@/services/groups/group.types";
import { formatDate, formatRupees } from "@/shared/format";
import { colors, radius, space } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { Avatar } from "@/shared/ui/Avatar";
import { FittedAmount } from "@/shared/ui/FittedAmount";
import { Ledger } from "@/shared/ui/Ledger";
import { Section } from "@/shared/ui/Section";
import { Notice } from "@/shared/ui/States";

export function ExpenseDetail({
  expense,
  group,
  members,
  userId,
}: {
  expense: ExpenseReadModel;
  group: Group;
  /** Including former members, whose names old expenses still need. */
  members: readonly GroupMember[];
  userId: string;
}): ReactElement {
  const byId = new Map(members.map((member) => [member.userId, member]));
  const nameOf = (id: string): string =>
    id === userId ? "You" : (byId.get(id)?.name ?? "A group member");
  const row = (id: string, amount: number) => ({
    key: id,
    leading: (
      <Avatar
        name={byId.get(id)?.name ?? "?"}
        imageUrl={byId.get(id)?.avatarUrl}
        size={36}
      />
    ),
    title: nameOf(id),
    amount: formatRupees(amount),
  });
  const isVoided = expense.voidedAt !== null;
  const canManage =
    expense.createdBy === userId || byId.get(userId)?.role === "admin";
  return (
    <>
      {isVoided ? (
        <Notice tone="warning">
          This expense was voided, so it doesn't count towards any balance.
        </Notice>
      ) : null}
      <View style={styles.panel}>
        <AppText variant="section">{expense.description}</AppText>
        <FittedAmount>{formatRupees(expense.core.totalAmount)}</FittedAmount>
        <AppText variant="caption" tone="muted">
          Added by{" "}
          {expense.createdBy === userId ? "you" : nameOf(expense.createdBy)} ·{" "}
          {formatDate(expense.createdAt)}
        </AppText>
      </View>
      <Section title="Who paid">
        <Ledger
          entries={expense.core.payers.map((payer) =>
            row(payer.userId, payer.amountPaid),
          )}
        />
      </Section>
      <Section title="Everyone's share">
        <Ledger
          entries={expense.core.splits.map((split) =>
            row(split.userId, split.amountOwed),
          )}
        />
      </Section>
      {expense.notes ? (
        <Section title="Notes">
          <AppText selectable>{expense.notes}</AppText>
        </Section>
      ) : null}
      <ExpenseBills
        groupId={group.id}
        expenseId={expense.id}
        canChange={canManage && !isVoided && group.archivedAt === null}
      />
    </>
  );
}

const styles = StyleSheet.create({
  panel: {
    gap: space.xs,
    padding: 18,
    borderWidth: 1,
    borderTopWidth: 4,
    borderColor: colors.line,
    borderTopColor: colors.primary,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
  },
});
