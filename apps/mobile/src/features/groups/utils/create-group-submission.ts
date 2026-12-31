import { createGroup, updateGroup } from "@/services/groups/group.mutations";
import type { GroupDetailsInput } from "@/services/groups/group.types";
import { retryableSubmission } from "@/shared/utils/retryable-submission";

/** Submits one Create Group form. See retryableSubmission. */
export function createGroupSubmission(
  clientRequestId: string,
): (input: GroupDetailsInput) => Promise<{ groupId: string }> {
  return retryableSubmission({
    create: (input: GroupDetailsInput) => createGroup({ ...input, clientRequestId }),
    amend: async ({ groupId }, input) => {
      await updateGroup({ ...input, groupId });
      return { groupId };
    },
  });
}
