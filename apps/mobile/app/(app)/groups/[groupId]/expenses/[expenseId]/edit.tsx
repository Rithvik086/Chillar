import { useLocalSearchParams, useRouter } from "expo-router";
import type { ReactElement } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { ExpenseEditor } from "@/features/expenses/ExpenseEditor";
import { useExpense } from "@/features/expenses/useExpense";
import { goBack } from "@/shared/navigation/goBack";
import { singleParam } from "@/shared/navigation/params";
import { Screen } from "@/shared/ui/Screen";
import { ScreenHeader } from "@/shared/ui/ScreenHeader";
import { ErrorState, LoadingState } from "@/shared/ui/States";

export default function EditExpenseScreen(): ReactElement {
  const { user } = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams<{
    groupId?: string | string[];
    expenseId?: string | string[];
  }>();
  const { data, error, isLoading, refresh } = useExpense(
    singleParam(params.groupId),
    singleParam(params.expenseId),
    user?.id,
  );
  const onExpense = new Set(
    data
      ? [...data.expense.core.payers, ...data.expense.core.splits].map(
          ({ userId }) => userId,
        )
      : [],
  );
  return (
    <Screen
      header={
        <ScreenHeader
          title="Edit expense"
          subtitle={data?.group.name}
          onBack={() => goBack(router)}
        />
      }
    >
      {isLoading ? <LoadingState label="Loading this expense" /> : null}
      {error ? <ErrorState message={error} onRetry={refresh} /> : null}
      {data && user ? (
        data.expense.voidedAt === null ? (
          <ExpenseEditor
            groupId={data.group.id}
            members={data.members.filter(
              ({ status, userId }) =>
                status === "active" || onExpense.has(userId),
            )}
            userId={user.id}
            expense={data.expense}
            onSaved={() => goBack(router)}
          />
        ) : (
          <ErrorState message="This expense was deleted, so it can't be changed." />
        )
      ) : null}
    </Screen>
  );
}
