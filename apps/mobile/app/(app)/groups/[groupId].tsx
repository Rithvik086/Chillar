import { useLocalSearchParams, useRouter } from "expo-router";
import { useState, type ReactElement } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { BalancesTab } from "@/features/groups/components/BalancesTab";
import { ExpensesTab } from "@/features/groups/components/ExpensesTab";
import { GroupActionButtons } from "@/features/groups/components/GroupActionButtons";
import { GroupBalanceSummary } from "@/features/groups/components/GroupBalanceSummary";
import { PaymentsTab } from "@/features/groups/components/PaymentsTab";
import { useGroupDetail } from "@/features/groups/hooks/useGroupDetail";
import {
  buildExpenseItems,
  buildPaymentItems,
  sortDebts,
} from "@/features/groups/utils/group-detail";
import { PendingPaymentList } from "@/features/payments/PendingPaymentList";
import type { PaymentDirection } from "@/features/payments/settle-up";
import { usePendingPayments } from "@/features/payments/usePendingPayments";
import { useUpiId } from "@/features/payments/useUpiId";
import { goBack } from "@/shared/navigation/goBack";
import { singleParam } from "@/shared/navigation/params";
import { Button } from "@/shared/ui/Button";
import { GroupLabel } from "@/shared/ui/GroupLabel";
import { Screen } from "@/shared/ui/Screen";
import { ScreenHeader } from "@/shared/ui/ScreenHeader";
import { TextButton } from "@/shared/ui/Section";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Notice,
} from "@/shared/ui/States";
import { Tabs } from "@/shared/ui/Tabs";

const TABS = [
  { value: "expenses", label: "Expenses" },
  { value: "balances", label: "Balances" },
  { value: "payments", label: "Payments" },
] as const;
type GroupTab = (typeof TABS)[number]["value"];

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
  const ownUpiId = useUpiId(user?.id);
  const [tab, setTab] = useState<GroupTab>("expenses");
  const back = () => goBack(router);

  if (!data || !user) {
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

  const { group, members, people } = data;
  const isArchived = group.archivedAt !== null;
  const isAlone = members.length === 1;
  const canInvite =
    !isArchived &&
    members.some(({ id, role }) => id === user.id && role === "admin");
  const expenses = buildExpenseItems(data.expenses, user.id, people);
  const isEmpty = expenses.length === 0 && data.payments.length === 0;
  const { youOwe, owedToYou } = sortDebts(data.debts, user.id);
  const addExpense = () =>
    router.push({
      pathname: "/(app)/groups/[groupId]/add-expense",
      params: { groupId: group.id },
    });
  const settleUp = (direction?: PaymentDirection, personId?: string) =>
    router.push({
      pathname: "/(app)/groups/[groupId]/settle",
      params: {
        groupId: group.id,
        ...(direction && { direction }),
        ...(personId && { personId }),
      },
    });

  return (
    <Screen
      header={
        <ScreenHeader
          title={group.name}
          subtitle={`${members.length} ${members.length === 1 ? "member" : "members"}`}
          onBack={back}
          leading={<GroupLabel type={group.type} size={42} />}
          action={
            <TextButton
              label="Settings"
              onPress={() =>
                router.push({
                  pathname: "/(app)/groups/[groupId]/settings",
                  params: { groupId: group.id },
                })
              }
            />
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
            <Button
              label="Invite people"
              icon="invite"
              onPress={() =>
                router.push({
                  pathname: "/(app)/groups/[groupId]/invite",
                  params: { groupId: group.id },
                })
              }
            />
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
            balancePaise={data.userBalancePaise}
            debts={data.userBalancePaise < 0 ? youOwe : owedToYou}
            people={people}
            userId={user.id}
            onSeeAll={() => setTab("balances")}
          />
          {isArchived ? null : (
            <GroupActionButtons
              onAddExpense={addExpense}
              onSettleUp={isAlone ? undefined : () => settleUp()}
            />
          )}
          <PendingPaymentList
            state={pending}
            groupId={group.id}
            show="toConfirm"
          />
          <Tabs
            label="Group details"
            options={TABS}
            value={tab}
            onChange={setTab}
          />
          {tab === "expenses" ? (
            <ExpensesTab
              expenses={expenses}
              onExpensePress={(expenseId) =>
                router.push({
                  pathname: "/(app)/groups/[groupId]/expenses/[expenseId]",
                  params: { groupId: group.id, expenseId },
                })
              }
            />
          ) : tab === "balances" ? (
            <BalancesTab
              detail={data}
              userId={user.id}
              waiting={(pending.data?.waiting ?? []).filter(
                (payment) => payment.group_id === group.id,
              )}
              onSettle={isArchived ? undefined : settleUp}
              onAddUpiId={
                ownUpiId === null && !isArchived
                  ? () => router.push("/(app)/profile")
                  : undefined
              }
            />
          ) : (
            <PaymentsTab
              payments={buildPaymentItems(data.payments, user.id, people)}
              pending={pending}
              groupId={group.id}
            />
          )}
        </>
      )}
    </Screen>
  );
}
