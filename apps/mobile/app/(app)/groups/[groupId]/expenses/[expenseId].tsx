import { useLocalSearchParams, useRouter } from "expo-router";
import type { ReactElement } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { ExpenseDetail } from "@/features/expenses/ExpenseDetail";
import { useExpense } from "@/features/expenses/useExpense";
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
  const { data, error, isLoading, refresh } = useExpense(
    groupId,
    expenseId,
    user?.id,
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
      {data && user ? (
        <ExpenseDetail
          {...data}
          userId={user.id}
          onEdit={() =>
            router.push({
              pathname: "/(app)/groups/[groupId]/expenses/[expenseId]/edit",
              params: { groupId: data.group.id, expenseId: data.expense.id },
            })
          }
          onDeleted={() => goBack(router)}
        />
      ) : null}
    </Screen>
  );
}
