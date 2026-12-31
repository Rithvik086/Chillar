import { addPaise } from "@chillar/core";
import { computeGroupBalances } from "@/services/balances/balance.service";
import { fetchGroupExpenses } from "@/services/expenses/expense.repository";
import { fetchGroup } from "@/services/groups/group.service";
import { fetchGroupMembers } from "@/services/groups/membership.service";
import { ServiceError } from "@/services/errors";
import { fetchGroupPayments } from "@/services/settlements/payment.repository";
import type { GroupDetail } from "@/features/groups/types/group-detail.types";

export async function fetchGroupDetail(
  groupId: string,
  userId: string,
): Promise<GroupDetail> {
  const [group, everyone, expenses, payments] = await Promise.all([
    fetchGroup(groupId),
    fetchGroupMembers(groupId, { includeFormer: true }),
    fetchGroupExpenses(groupId, { includeVoided: true }),
    fetchGroupPayments(groupId),
  ]);
  if (!group)
    throw new ServiceError(
      "not_found",
      "This group could not be found or accessed.",
    );

  const { balances, debts } = computeGroupBalances(groupId, expenses, payments);
  const balanceByUserId = new Map(
    balances.map((entry) => [entry.userId, entry.balance]),
  );

  return {
    group,
    members: everyone
      .filter(({ status }) => status === "active")
      .map(({ userId: id, name, avatarUrl, role }) => ({
        id,
        name,
        avatarUrl,
        role,
        balance: balanceByUserId.get(id) ?? 0,
      })),
    people: new Map(
      everyone.map(({ userId: id, name, avatarUrl }) => [
        id,
        { name, avatarUrl },
      ]),
    ),
    debts,
    expenses,
    payments,
    totalExpensesPaise: expenses
      .filter((expense) => expense.core.status === "active")
      .reduce(
        (total, expense) =>
          addPaise(total, expense.core.totalAmount, "group total"),
        0,
      ),
    userBalancePaise: balanceByUserId.get(userId) ?? 0,
  };
}
