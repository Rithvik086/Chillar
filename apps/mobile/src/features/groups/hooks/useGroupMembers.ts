import { fetchGroupBalances } from "@/services/balances/balance.service";
import type { GroupMember } from "@/services/groups/group.types";
import { fetchGroupMembers } from "@/services/groups/membership.service";
import type { GroupBalanceResult } from "@/services/balances/balance.service";
import { fetchPendingPayments } from "@/services/settlements/payment.repository";
import {
  useFocusedResource,
  type FocusedResource,
} from "@/shared/hooks/useFocusedResource";

export function useGroupMembers(
  groupId: string | undefined,
  userId: string | undefined,
): FocusedResource<GroupMember[]> {
  return useFocusedResource(
    groupId && userId ? `${userId}:${groupId}` : undefined,
    () => fetchGroupMembers(groupId!),
    "Unable to load this group.",
  );
}

export interface GroupDebts {
  members: GroupMember[];
  balances: GroupBalanceResult["balances"];
  /** Payments the user recorded in this group that are not confirmed yet. */
  waiting: { toUserId: string; amount: number }[];
}

/** Who is in the group, what everyone's balance is, and what the user has already paid. */
export function useGroupDebts(
  groupId: string | undefined,
  userId: string | undefined,
): FocusedResource<GroupDebts> {
  return useFocusedResource(
    groupId && userId ? `${userId}:${groupId}` : undefined,
    async () => {
      const [members, { balances }, { waiting }] = await Promise.all([
        fetchGroupMembers(groupId!),
        fetchGroupBalances(groupId!),
        fetchPendingPayments(),
      ]);
      return {
        members,
        balances,
        waiting: waiting
          .filter((payment) => payment.group_id === groupId)
          .map((payment) => ({
            toUserId: payment.to_user_id,
            amount: payment.amount_paise,
          })),
      };
    },
    "Unable to load this group.",
  );
}
