import { useState, type ReactElement } from "react";
import type { GroupMember } from "@/features/groups/types/group-detail.types";
import { balanceTone, formatRupees } from "@/shared/format";
import { Avatar } from "@/shared/ui/Avatar";
import { Ledger } from "@/shared/ui/Ledger";
import { Section } from "@/shared/ui/Section";

const SHOWN_AT_FIRST = 5;

export function GroupMembers({
  members,
  userId,
}: {
  members: readonly GroupMember[];
  userId: string | undefined;
}): ReactElement {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? members : members.slice(0, SHOWN_AT_FIRST);
  return (
    <Section
      title="Members"
      action={
        members.length > SHOWN_AT_FIRST
          ? {
              label: showAll ? "Show fewer" : `Show all ${members.length}`,
              onPress: () => setShowAll(!showAll),
            }
          : undefined
      }
    >
      <Ledger
        entries={visible.map((member) => ({
          key: member.id,
          leading: <Avatar name={member.name} imageUrl={member.avatarUrl} />,
          title: member.id === userId ? `${member.name} (you)` : member.name,
          detail: member.role === "admin" ? "Admin" : undefined,
          amount: formatRupees(Math.abs(member.balance)),
          amountTone: balanceTone(member.balance),
          amountDetail:
            member.balance === 0
              ? "Settled up"
              : member.balance > 0
                ? "Is owed"
                : "Owes",
        }))}
      />
    </Section>
  );
}
