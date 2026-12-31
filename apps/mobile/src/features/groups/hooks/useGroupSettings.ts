import { fetchGroupBalances } from "@/services/balances/balance.service";
import { ServiceError } from "@/services/errors";
import { fetchGroup } from "@/services/groups/group.service";
import type { Group, GroupMember } from "@/services/groups/group.types";
import { fetchGroupMembers } from "@/services/groups/membership.service";
import { fetchPaymentPage } from "@/services/settlements/payment.repository";
import {
  useFocusedResource,
  type FocusedResource,
} from "@/shared/hooks/useFocusedResource";

export interface GroupSettingsData {
  group: Group;
  members: (GroupMember & {
    balance: number;
    /** A payment to or from them is not confirmed yet. */
    hasPendingPayment: boolean;
  })[];
}

export function useGroupSettings(
  groupId: string | undefined,
  userId: string | undefined,
): FocusedResource<GroupSettingsData> {
  return useFocusedResource(
    groupId && userId ? `${userId}:${groupId}` : undefined,
    async () => {
      const [group, members, { balances }, pending] = await Promise.all([
        fetchGroup(groupId!),
        fetchGroupMembers(groupId!),
        fetchGroupBalances(groupId!),
        // Only explains things sooner: the server checks every pending payment itself.
        fetchPaymentPage(groupId!, { status: "pending", limit: 100 }),
      ]);
      if (!group)
        throw new ServiceError("not_found", "This group could not be found.");
      return {
        group,
        members: members.map((member) => ({
          ...member,
          balance:
            balances.find((entry) => entry.userId === member.userId)?.balance ??
            0,
          hasPendingPayment: pending.items.some(
            (payment) =>
              payment.from_user_id === member.userId ||
              payment.to_user_id === member.userId,
          ),
        })),
      };
    },
    "Unable to load this group.",
  );
}
