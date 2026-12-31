import { useLocalSearchParams, useRouter } from "expo-router";
import { useState, type ReactElement } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { GroupActionButtons } from "@/features/groups/components/GroupActionButtons";
import {
  GroupActivityList,
  type ActivityFilter,
} from "@/features/groups/components/GroupActivityList";
import { GroupBalanceSummary } from "@/features/groups/components/GroupBalanceSummary";
import { GroupMembers } from "@/features/groups/components/GroupMembers";
import { useGroupDetail } from "@/features/groups/hooks/useGroupDetail";
import { buildGroupActivities } from "@/features/groups/utils/group-detail";
import { PendingPaymentList } from "@/features/payments/PendingPaymentList";
import { usePendingPayments } from "@/features/payments/usePendingPayments";
import { goBack } from "@/shared/navigation/goBack";
import { singleParam } from "@/shared/navigation/params";
import { AppText } from "@/shared/ui/AppText";
import { Button } from "@/shared/ui/Button";
import { GroupLabel } from "@/shared/ui/GroupLabel";
import { IconButton } from "@/shared/ui/IconButton";
import { Screen } from "@/shared/ui/Screen";
import { ScreenHeader } from "@/shared/ui/ScreenHeader";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Notice,
} from "@/shared/ui/States";

export default function GroupDetailScreen(): ReactElement {
  const { user } = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams<{
    groupId?: string | string[];
    created?: string | string[];
  }>();
  const groupId = singleParam(params.groupId);
  const { data, error, isLoading, isRefreshing, refresh } = useGroupDetail(
    groupId,
    user?.id,
  );
  const pending = usePendingPayments(user?.id, refresh);
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const back = () => goBack(router);

  if (!data) {
    return (
      <Screen header={<ScreenHeader title="Group" onBack={back} />}>
        {isLoading ? (
          <LoadingState label="Loading this group" />
        ) : (
          <ErrorState
            title="Group unavailable"
            message={error ?? "This group could not be loaded."}
            onRetry={refresh}
          />
        )}
      </Screen>
    );
  }

  const { group, members } = data;
  const isArchived = group.archivedAt !== null;
  const canInvite =
    !isArchived &&
    members.some(({ id, role }) => id === user?.id && role === "admin");
  const isAlone = members.length === 1;
  const isEmpty = data.expenses.length === 0 && data.payments.length === 0;
  const invite = () =>
    router.push({
      pathname: "/(app)/groups/[groupId]/invite",
      params: { groupId: group.id },
    });
  const addExpense = () =>
    router.push({
      pathname: "/(app)/groups/[groupId]/add-expense",
      params: { groupId: group.id },
    });
  const names = new Map(members.map(({ id, name }) => [id, name]));

  return (
    <Screen
      header={
        <ScreenHeader
          title={group.name}
          subtitle={`${members.length} ${members.length === 1 ? "member" : "members"}`}
          onBack={back}
          leading={<GroupLabel type={group.type} size={42} />}
          action={
            canInvite ? (
              <IconButton
                icon="invite"
                label="Invite people"
                onPress={invite}
              />
            ) : undefined
          }
        />
      }
      refreshing={isRefreshing}
      onRefresh={() => {
        refresh();
        pending.refresh();
      }}
    >
      {singleParam(params.created) === "true" && isEmpty ? (
        <Notice tone="success">{`${group.name} is ready.`}</Notice>
      ) : null}
      {isArchived ? (
        <Notice tone="warning">
          This group is archived, so it can't be changed.
        </Notice>
      ) : null}
      {group.description ? (
        <AppText tone="muted">{group.description}</AppText>
      ) : null}
      {isEmpty ? (
        <EmptyState
          picture="expenses"
          title={isAlone ? "Just you so far" : "No expenses yet"}
          message={
            isAlone && canInvite
              ? "Invite the people you share costs with, then add the first expense."
              : "Add the first expense to see who paid and who owes."
          }
        >
          {isAlone && canInvite ? (
            <Button label="Invite people" icon="invite" onPress={invite} />
          ) : null}
          {isArchived ? null : (
            <Button
              variant={isAlone && canInvite ? "secondary" : "primary"}
              label="Add expense"
              icon="plus"
              onPress={addExpense}
            />
          )}
        </EmptyState>
      ) : (
        <>
          <GroupBalanceSummary
            totalExpensesPaise={data.totalExpensesPaise}
            balancePaise={data.userBalancePaise}
          />
          {isArchived ? null : (
            <GroupActionButtons
              onAddExpense={addExpense}
              onSettleUp={
                isAlone
                  ? undefined
                  : () =>
                      router.push({
                        pathname: "/(app)/groups/[groupId]/settle",
                        params: { groupId: group.id },
                      })
              }
            />
          )}
          <PendingPaymentList state={pending} groupId={group.id} />
        </>
      )}
      <GroupMembers members={members} userId={user?.id} />
      {isEmpty ? null : (
        <GroupActivityList
          activities={buildGroupActivities(
            data.expenses,
            data.payments,
            user?.id ?? "",
            names,
          )}
          filter={filter}
          onFilterChange={setFilter}
          onExpensePress={(expenseId) =>
            router.push({
              pathname: "/(app)/groups/[groupId]/expenses/[expenseId]",
              params: { groupId: group.id, expenseId },
            })
          }
        />
      )}
    </Screen>
  );
}
