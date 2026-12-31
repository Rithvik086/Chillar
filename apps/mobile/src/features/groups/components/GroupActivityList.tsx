import type { ReactElement } from "react";
import type { GroupActivity } from "@/features/groups/types/group-detail.types";
import { formatDate, formatRupees, impactLabel } from "@/shared/format";
import { AppText } from "@/shared/ui/AppText";
import { ChipGroup } from "@/shared/ui/Chip";
import { Ledger, LedgerIcon } from "@/shared/ui/Ledger";
import { Section } from "@/shared/ui/Section";

export type ActivityFilter = "all" | "expense" | "settlement";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "expense", label: "Expenses" },
  { value: "settlement", label: "Payments" },
] as const;

function outcome({
  impactPaise,
  kind,
  statusLabel,
}: Omit<GroupActivity, "expenseId">): string | undefined {
  if (impactPaise === null) return statusLabel ?? undefined;
  const label = impactLabel(
    kind === "expense" ? "expense" : "payment",
    impactPaise,
  );
  // A payment's whole amount is already shown above; for an expense, only the user's part counts.
  return kind === "expense" && impactPaise !== 0
    ? `${label} ${formatRupees(Math.abs(impactPaise))}`
    : label;
}

export function GroupActivityList({
  activities,
  filter,
  onFilterChange,
  onExpensePress,
}: {
  activities: readonly GroupActivity[];
  filter: ActivityFilter;
  onFilterChange: (filter: ActivityFilter) => void;
  onExpensePress: (expenseId: string) => void;
}): ReactElement {
  const visible = activities.filter(
    (activity) => filter === "all" || activity.kind === filter,
  );
  return (
    <Section title="Activity">
      <ChipGroup
        label="Show"
        options={FILTERS}
        value={filter}
        onChange={onFilterChange}
      />
      {visible.length === 0 ? (
        <AppText tone="muted">
          {filter === "settlement"
            ? "No payments recorded yet."
            : "No expenses yet."}
        </AppText>
      ) : (
        <Ledger
          entries={visible.map(({ expenseId, ...activity }) => ({
            key: activity.id,
            leading: (
              <LedgerIcon
                name={
                  activity.voided
                    ? "void"
                    : activity.kind === "expense"
                      ? "activity"
                      : "payment"
                }
              />
            ),
            title: activity.description,
            detail: [activity.detail, formatDate(activity.createdAt)].join(
              " · ",
            ),
            amount: formatRupees(activity.amountPaise),
            amountDetail: outcome(activity),
            faded: activity.voided,
            onPress:
              expenseId === null ? undefined : () => onExpensePress(expenseId),
          }))}
        />
      )}
    </Section>
  );
}
