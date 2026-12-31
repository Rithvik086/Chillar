import { useLocalSearchParams, useRouter } from "expo-router";
import type { ReactElement } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { AddExpenseForm } from "@/features/expenses/AddExpenseForm";
import { useGroupMembers } from "@/features/groups/hooks/useGroupMembers";
import { goBack } from "@/shared/navigation/goBack";
import { singleParam } from "@/shared/navigation/params";
import { Screen } from "@/shared/ui/Screen";
import { ScreenHeader } from "@/shared/ui/ScreenHeader";
import { ErrorState, LoadingState } from "@/shared/ui/States";

export default function AddExpenseScreen(): ReactElement {
  const { user } = useAuth();
  const router = useRouter();
  const groupId = singleParam(
    useLocalSearchParams<{ groupId?: string | string[] }>().groupId,
  );
  const {
    data: members,
    error,
    isLoading,
    refresh,
  } = useGroupMembers(groupId, user?.id);
  return (
    <Screen
      header={
        <ScreenHeader title="Add an expense" onBack={() => goBack(router)} />
      }
    >
      {isLoading ? <LoadingState label="Loading members" /> : null}
      {error ? <ErrorState message={error} onRetry={refresh} /> : null}
      {members && groupId && user ? (
        <AddExpenseForm
          groupId={groupId}
          members={members}
          userId={user.id}
          onSaved={(expenseId, billsFailed) => {
            // The expense page is where a photo can be added again.
            if (billsFailed)
              router.replace({
                pathname: "/(app)/groups/[groupId]/expenses/[expenseId]",
                params: { groupId, expenseId, billsFailed: "true" },
              });
            else goBack(router);
          }}
        />
      ) : null}
    </Screen>
  );
}
