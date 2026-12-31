import { expenseImpactForUser, paymentImpactForUser } from "@/services/balances/balance.service";
import { fetchExpensePage } from "@/services/expenses/expense.repository";
import { fetchGroupSummaries } from "@/services/groups/group.service";
import { compareNewestFirst } from "@/services/pagination";
import { fetchProfileNames } from "@/services/profiles/profile.service";
import { fetchPaymentPage } from "@/services/settlements/payment.repository";
import type { DashboardActivity, DashboardData } from "@/features/dashboard/types/dashboard.types";
import { calculateDashboardTotals } from "@/features/dashboard/utils/dashboard.calculations";
import { describePayers, describePayment } from "@/shared/utils/transaction-text";

const RECENT_ACTIVITY_LIMIT = 5;

/** Archived groups are left out. They are settled, so the totals are the same either way. */
export async function fetchDashboard(userId: string): Promise<DashboardData> {
  const groups = await fetchGroupSummaries();
  const groupNames = new Map(groups.map(({ group }) => [group.id, group.name]));
  const groupIds = [...groupNames.keys()];
  const [expenses, payments] = await Promise.all([
    fetchExpensePage(groupIds, { limit: RECENT_ACTIVITY_LIMIT }),
    fetchPaymentPage(groupIds, { limit: RECENT_ACTIVITY_LIMIT, status: "confirmed" }),
  ]);

  const names = await fetchProfileNames([
    ...expenses.items.flatMap((expense) => expense.core.payers.map((payer) => payer.userId)),
    ...payments.items.flatMap((payment) => [payment.from_user_id, payment.to_user_id]),
  ]);

  const activities = [
    ...expenses.items.map((expense) => ({
      id: `expense-${expense.id}`,
      groupId: expense.groupId,
      createdAt: expense.createdAt,
      description: expense.description,
      detail: describePayers(expense.core.payers, userId, names),
      amount: expenseImpactForUser(expense, userId),
    })),
    ...payments.items.map((payment) => ({
      id: `payment-${payment.id}`,
      groupId: payment.group_id,
      createdAt: payment.created_at,
      description: payment.note?.trim() || "Settlement",
      detail: describePayment(payment, userId, names),
      amount: paymentImpactForUser(payment, userId),
    })),
  ].sort(compareNewestFirst);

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
