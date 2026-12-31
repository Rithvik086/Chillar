import { useLocalSearchParams, useRouter } from "expo-router";
import type { ReactElement } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { ExpenseDetail } from "@/features/expenses/ExpenseDetail";
import { ServiceError } from "@/services/errors";
import { fetchExpense } from "@/services/expenses/expense.repository";
import { fetchGroup } from "@/services/groups/group.service";
import { fetchGroupMembers } from "@/services/groups/membership.service";
import { useFocusedResource } from "@/shared/hooks/useFocusedResource";
import { goBack } from "@/shared/navigation/goBack";
import { singleParam } from "@/shared/navigation/params";
import { Screen } from "@/shared/ui/Screen";
import { ScreenHeader } from "@/shared/ui/ScreenHeader";
import { ErrorState, LoadingState, Notice } from "@/shared/ui/States";

export default function ExpenseDetailScreen(): ReactElement {
  const { user } = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams<{
    groupId?: string | string[];
    expenseId?: string | string[];
    billsFailed?: string | string[];
  }>();
  const [groupId, expenseId] = [
    singleParam(params.groupId),
    singleParam(params.expenseId),
  ];
  const { data, error, isLoading, refresh } = useFocusedResource(
    groupId && expenseId && user ? `${user.id}:${expenseId}` : undefined,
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
  return (
    <Screen
      header={
        <ScreenHeader
          title="Expense"
          subtitle={data?.group.name}
          onBack={() => goBack(router)}
        />
      }
    >
      {singleParam(params.billsFailed) === "true" ? (
        <Notice tone="warning" title="The expense is saved">
          Not every bill photo could be uploaded. You can add the missing ones
          below.
        </Notice>
      ) : null}
      {isLoading ? <LoadingState label="Loading this expense" /> : null}
      {error ? <ErrorState message={error} onRetry={refresh} /> : null}
      {data && user ? <ExpenseDetail {...data} userId={user.id} /> : null}
    </Screen>
  );
}
