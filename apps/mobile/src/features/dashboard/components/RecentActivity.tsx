import type { ReactElement } from "react";
import type { DashboardActivity } from "@/features/dashboard/types/dashboard.types";
import {
  balanceTone,
  formatDate,
  formatRupees,
  impactLabel,
} from "@/shared/format";
import { AppText } from "@/shared/ui/AppText";
import { Ledger, LedgerIcon } from "@/shared/ui/Ledger";

export function RecentActivity({
  activities,
}: {
  activities: readonly DashboardActivity[];
}): ReactElement {
  if (activities.length === 0) {
    return (
      <AppText tone="muted">
        Expenses and confirmed payments will appear here.
      </AppText>
    );
  }
  return (
    <Ledger
      entries={activities.map((item) => ({
        key: item.id,
        leading: (
          <LedgerIcon name={item.kind === "expense" ? "activity" : "payment"} />
        ),
        title: item.description,
        detail: `${item.detail} · ${item.groupName} · ${formatDate(item.date)}`,
        amount: formatRupees(Math.abs(item.amount)),
        amountTone: balanceTone(item.amount),
        amountDetail: impactLabel(item.kind, item.amount),
      }))}
    />
  );
}
