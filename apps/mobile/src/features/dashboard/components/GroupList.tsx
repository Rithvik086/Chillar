import type { ReactElement } from "react";
import type { DashboardGroup } from "@/features/dashboard/types/dashboard.types";
import {
  balanceLabel,
  balanceTone,
  formatDate,
  formatRupees,
} from "@/shared/format";
import { GroupLabel } from "@/shared/ui/GroupLabel";
import { Ledger } from "@/shared/ui/Ledger";

export function GroupList({
  groups,
  onGroupPress,
}: {
  groups: readonly DashboardGroup[];
  onGroupPress: (groupId: string) => void;
}): ReactElement {
  return (
    <Ledger
      entries={groups.map(
        ({ group, memberCount, balance, lastActivityAt }) => ({
          key: group.id,
          leading: <GroupLabel type={group.type} />,
          title: group.name,
          detail: `${memberCount} ${memberCount === 1 ? "member" : "members"} · ${lastActivityAt ? formatDate(lastActivityAt) : "No activity yet"}`,
          amount: formatRupees(Math.abs(balance)),
          amountTone: balanceTone(balance),
          amountDetail: balanceLabel(balance),
          onPress: () => onGroupPress(group.id),
        }),
      )}
    />
  );
}
