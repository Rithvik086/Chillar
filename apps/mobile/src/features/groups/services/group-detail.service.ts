import { addPaise } from "@chillar/core";
import { computeGroupBalances } from "@/services/balances/balance.service";
import { fetchGroupExpenses } from "@/services/expenses/expense.repository";
import { assertValidUuid } from "@/services/expenses/expense.validation";
import { fetchPaymentsForGroups } from "@/services/settlements/payment.repository";
import { supabase } from "@/utils/supabase";
import type { GroupDetail } from "@/features/groups/types/group-detail.types";

export async function fetchGroupDetail(
  groupId: string,
  userId: string,
): Promise<GroupDetail> {
  assertValidUuid(groupId, "group ID");
  assertValidUuid(userId, "user ID");

  const [groupResult, memberResult, expenses, payments] = await Promise.all([
    supabase.from("groups").select("*").eq("id", groupId).maybeSingle(),
    supabase
      .from("group_members")
      .select("user_id, role, profiles(full_name, avatar_url)")
      .eq("group_id", groupId)
      .eq("status", "active")
      .order("joined_at"),
    fetchGroupExpenses(groupId, { includeVoided: true }),
    fetchPaymentsForGroups([groupId]),
  ]);
  if (groupResult.error) throw groupResult.error;
  if (memberResult.error) throw memberResult.error;
  if (!groupResult.data) throw new Error("This group could not be found or accessed.");

  const { balances } = computeGroupBalances(groupId, expenses, payments);
  const balanceByUserId = new Map(balances.map((entry) => [entry.userId, entry.balance]));

  return {
    group: groupResult.data,
    members: memberResult.data.map((member) => ({
      id: member.user_id,
      name: member.profiles?.full_name.trim() || "Group member",
      avatarUrl: member.profiles?.avatar_url ?? null,
      role: member.role,
      balance: balanceByUserId.get(member.user_id) ?? 0,
    })),
    expenses,
    payments,
    totalExpensesPaise: expenses
      .filter((expense) => expense.core.status === "active")
      .reduce((total, expense) => addPaise(total, expense.core.totalAmount, "group total"), 0),
    userBalancePaise: balanceByUserId.get(userId) ?? 0,
  };
}
