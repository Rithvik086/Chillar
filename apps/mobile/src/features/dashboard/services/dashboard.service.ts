import {
  computeGroupBalances,
  expenseImpactForUser,
  paymentImpactForUser,
} from "@/services/balances/balance.service";
import { fetchExpensesForGroups } from "@/services/expenses/expense.repository";
import { fetchUserGroups } from "@/services/groups/group.service";
import { compareNewestFirst } from "@/services/pagination";
import { fetchPaymentsForGroups } from "@/services/settlements/payment.repository";
import type { DashboardActivity, DashboardData, DashboardGroup } from "@/features/dashboard/types/dashboard.types";
import { calculateDashboardTotals } from "@/features/dashboard/utils/dashboard.calculations";

const RECENT_ACTIVITY_LIMIT = 5;

export async function fetchDashboard(userId: string): Promise<DashboardData> {
  const userGroups = await fetchUserGroups();
  const groupIds = userGroups.map(({ group }) => group.id);
  const [expenses, allPayments] = await Promise.all([
    fetchExpensesForGroups(groupIds),
    fetchPaymentsForGroups(groupIds),
  ]);
  const payments = allPayments.filter((payment) => payment.status === "confirmed");

  const groupNames = new Map(userGroups.map(({ group }) => [group.id, group.name]));
  const activities = [
    ...expenses.map((expense) => ({
      id: `expense-${expense.id}`,
      groupId: expense.groupId,
      createdAt: expense.createdAt,
      description: expense.description,
      detail: `Paid by ${expense.core.payers.some((payer) => payer.userId === userId) ? "you" : "a group member"}`,
      amount: expenseImpactForUser(expense, userId),
    })),
    ...payments.map((payment) => ({
      id: `payment-${payment.id}`,
      groupId: payment.group_id,
      createdAt: payment.created_at,
      description: payment.note?.trim() || "Settlement",
      detail: `Initiated by ${payment.created_by === userId ? "you" : "a group member"}`,
      amount: paymentImpactForUser(payment, userId),
    })),
  ].sort(compareNewestFirst);

  const lastActivityByGroup = new Map<string, string>();
  for (const { groupId, createdAt } of activities) {
    if (!lastActivityByGroup.has(groupId)) lastActivityByGroup.set(groupId, createdAt);
  }

  const groups: DashboardGroup[] = userGroups.map(({ group, memberCount }) => {
    const { balances } = computeGroupBalances(
      group.id,
      expenses.filter((expense) => expense.groupId === group.id),
      payments,
    );
    return {
      group,
      memberCount,
      balance: balances.find((entry) => entry.userId === userId)?.balance ?? 0,
      lastActivityAt: lastActivityByGroup.get(group.id) ?? null,
    };
  });

  return {
    groups,
    activities: activities.slice(0, RECENT_ACTIVITY_LIMIT).map(
      ({ groupId, createdAt, ...activity }): DashboardActivity => ({
        ...activity,
        date: createdAt,
        groupName: groupNames.get(groupId) ?? "",
      }),
    ),
    ...calculateDashboardTotals(groups.map(({ balance }) => balance)),
  };
}
