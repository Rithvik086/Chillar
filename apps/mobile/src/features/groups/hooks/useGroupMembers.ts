import { fetchGroupBalances } from "@/services/balances/balance.service";
import type { GroupMember } from "@/services/groups/group.types";
import { fetchGroupMembers } from "@/services/groups/membership.service";
import type { GroupBalanceResult } from "@/services/balances/balance.service";
import { useFocusedResource, type FocusedResource } from "@/shared/hooks/useFocusedResource";

export function useGroupMembers(groupId: string | undefined, userId: string | undefined): FocusedResource<GroupMember[]> {
  return useFocusedResource(
    groupId && userId ? `${userId}:${groupId}` : undefined,
    () => fetchGroupMembers(groupId!),
    "Unable to load this group.",
  );
}

export interface GroupDebts {
  members: GroupMember[];
  debts: GroupBalanceResult["debts"];
}

/** Who is in the group and who should pay whom. */
export function useGroupDebts(groupId: string | undefined, userId: string | undefined): FocusedResource<GroupDebts> {
  return useFocusedResource(
    groupId && userId ? `${userId}:${groupId}` : undefined,
    async () => {
      const [members, { debts }] = await Promise.all([fetchGroupMembers(groupId!), fetchGroupBalances(groupId!)]);
      return { members, debts };
    },
    "Unable to load this group.",
  );
}
