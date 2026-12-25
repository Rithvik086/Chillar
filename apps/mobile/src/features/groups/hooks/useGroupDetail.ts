import { fetchGroupDetail } from "@/features/groups/services/group-detail.service";
import type { GroupDetail } from "@/features/groups/types/group-detail.types";
import { useFocusedResource, type FocusedResource } from "@/shared/hooks/useFocusedResource";

export function useGroupDetail(
  groupId: string | undefined,
  userId: string | undefined,
): FocusedResource<GroupDetail> {
  return useFocusedResource(
    groupId && userId ? `${userId}:${groupId}` : undefined,
    () => fetchGroupDetail(groupId!, userId!),
    "Unable to load this group.",
  );
}
