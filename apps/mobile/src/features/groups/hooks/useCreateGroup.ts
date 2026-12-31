import { createGroupSubmission } from "@/features/groups/utils/create-group-submission";
import type { GroupDetailsInput } from "@/services/groups/group.types";
import { newRequestId } from "@/services/request-id";
import { useSubmission, type Submission } from "@/shared/hooks/useSubmission";

export function useCreateGroup(): Submission<GroupDetailsInput, { groupId: string }> {
  return useSubmission(() => createGroupSubmission(newRequestId()), "Unable to create the group.");
}
