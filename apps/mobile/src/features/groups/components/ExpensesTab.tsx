import type { ReactElement } from "react";
import type { ExpenseItem } from "@/features/groups/types/group-detail.types";
import { groupByMonth } from "@/features/groups/utils/group-detail";
import { balanceTone, formatDate, formatRupees } from "@/shared/format";
import { useShowMore } from "@/shared/hooks/useShowMore";
import { AppText } from "@/shared/ui/AppText";
import { Button } from "@/shared/ui/Button";
import { Ledger, LedgerIcon } from "@/shared/ui/Ledger";
import { Section } from "@/shared/ui/Section";

export function ExpensesTab({
  expenses,
  onExpensePress,
}: {
  expenses: readonly ExpenseItem[];
  onExpensePress: (expenseId: string) => void;
}): ReactElement {
  const { shown, showMore } = useShowMore(expenses);
  if (expenses.length === 0)
    return <AppText tone="muted">No expenses yet.</AppText>;
  return (
    <>
      {groupByMonth(shown).map(({ month, items }) => (
        <Section key={month} title={month}>
          <Ledger
            entries={items.map((expense) => ({
              key: expense.id,
              leading: <LedgerIcon name="activity" />,
              title: expense.description,
              detail: `${expense.detail} · ${formatDate(expense.createdAt)}`,
              amount:
                expense.impactPaise === 0
                  ? undefined
                  : formatRupees(Math.abs(expense.impactPaise)),
              amountTone: balanceTone(expense.impactPaise),
              amountDetail: expense.impactLabel,
              onPress: () => onExpensePress(expense.id),
            }))}
          />
        </Section>
      ))}
      {showMore ? (
        <Button
          variant="secondary"
          label="Show older expenses"
          onPress={showMore}
        />
      ) : null}
    </>
  );
}
