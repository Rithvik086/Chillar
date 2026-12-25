import type { DashboardData } from "@/features/dashboard/types/dashboard.types";

/**
 * Combines the user's net balance in each group. "Owe" adds up the groups where they owe overall
 * and "owed" the groups where they are owed overall, so owed - owe always equals the balance.
 * Within one group, debts in both directions cancel out: that is how the group settles up.
 */
export function calculateDashboardTotals(
  groupBalances: readonly number[],
): Pick<DashboardData, "balance" | "owe" | "owed"> {
  let owe = 0;
  let owed = 0;
  for (const balance of groupBalances) {
    if (balance < 0) owe -= balance;
    else owed += balance;
  }
  return { balance: owed - owe, owe, owed };
}
