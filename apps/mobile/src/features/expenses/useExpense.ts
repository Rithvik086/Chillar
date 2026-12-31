import { ServiceError } from "@/services/errors";
import { fetchExpense } from "@/services/expenses/expense.repository";
import type { ExpenseReadModel } from "@/services/expenses/expense.types";
import { fetchGroup } from "@/services/groups/group.service";
import type { Group, GroupMember } from "@/services/groups/group.types";
import { fetchGroupMembers } from "@/services/groups/membership.service";
import {
  useFocusedResource,
  type FocusedResource,
} from "@/shared/hooks/useFocusedResource";

/** An expense, its group, and everyone who was ever in the group. */
export function useExpense(
  groupId: string | undefined,
  expenseId: string | undefined,
  userId: string | undefined,
): FocusedResource<{
  group: Group;
  expense: ExpenseReadModel;
  members: GroupMember[];
}> {
  return useFocusedResource(
    groupId && expenseId && userId ? `${userId}:${expenseId}` : undefined,
    async () => {
      const [group, expense, members] = await Promise.all([
        fetchGroup(groupId!),
        fetchExpense(expenseId!),
        fetchGroupMembers(groupId!, { includeFormer: true }),
      ]);
      if (!group || !expense || expense.groupId !== group.id)
        throw new ServiceError("not_found", "This expense could not be found.");
      return { group, expense, members };
    },
    "Unable to load this expense.",
  );
}
