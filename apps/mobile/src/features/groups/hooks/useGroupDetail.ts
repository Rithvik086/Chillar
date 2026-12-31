import { fetchGroupDetail } from "@/features/groups/services/group-detail.service";
import type { GroupDetail } from "@/features/groups/types/group-detail.types";
import { deleteSettledBills } from "@/services/bills/bill.service";
import {
  useFocusedResource,
  type FocusedResource,
} from "@/shared/hooks/useFocusedResource";

export function useGroupDetail(
  groupId: string | undefined,
  userId: string | undefined,
): FocusedResource<GroupDetail> {
  return useFocusedResource(
    groupId && userId ? `${userId}:${groupId}` : undefined,
    async () => {
      const detail = await fetchGroupDetail(groupId!, userId!);
      const isSettled =
        detail.members.every(({ balance }) => balance === 0) &&
        detail.payments.every(({ status }) => status !== "pending");
      // Tidying up must neither delay nor break the screen. If it fails, the next visit tries again.
      if (isSettled && detail.expenses.length > 0)
        void deleteSettledBills(groupId!).catch(() => {});
      return detail;
    },
    "Unable to load this group.",
  );
}
