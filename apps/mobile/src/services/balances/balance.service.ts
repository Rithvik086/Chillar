import {
  applyConfirmedSettlements,
  assertSafePaise,
  calculateBalances,
  simplifyDebts,
  type Balances,
  type ProposedSettlement,
  type SettlementSuggestion,
} from "@chillar/core";
import { fetchGroupExpenses } from "@/services/expenses/expense.repository";
import type { ExpenseReadModel } from "@/services/expenses/expense.types";
import { assertValidUuid } from "@/services/expenses/expense.validation";
import { fetchPaymentsForGroups, type PaymentRow } from "@/services/settlements/payment.repository";

export interface GroupBalanceResult {
  balances: Balances;
  debts: readonly SettlementSuggestion[];
}

export async function calculateGroupBalances(groupId: string): Promise<GroupBalanceResult> {
  const [expenses, payments] = await Promise.all([
    fetchGroupExpenses(groupId),
    fetchPaymentsForGroups([groupId]),
  ]);
  return computeGroupBalances(groupId, expenses, payments);
}

/** Derives balances from records that are already loaded. Only active expenses and confirmed payments count. */
export function computeGroupBalances(
  groupId: string,
  expenses: readonly ExpenseReadModel[],
  payments: readonly PaymentRow[],
): GroupBalanceResult {
  const balances = applyConfirmedSettlements(
    calculateBalances(expenses.map(({ core }) => core), groupId),
    payments
      .filter((payment) => payment.group_id === groupId && payment.status === "confirmed")
      .map(mapConfirmedPayment),
  );
  return { balances, debts: simplifyDebts(balances) };
}

/** How an expense changes the user's balance: positive means they are owed more. */
export function expenseImpactForUser(expense: ExpenseReadModel, userId: string): number {
  const paid = expense.core.payers.find((payer) => payer.userId === userId)?.amountPaid ?? 0;
  const owed = expense.core.splits.find((split) => split.userId === userId)?.amountOwed ?? 0;
  return paid - owed;
}

/**
 * How a payment changes the user's balance. Paying reduces what you owe, so it is positive for the
 * sender and negative for the recipient. Zero unless the payment is confirmed.
 */
export function paymentImpactForUser(payment: PaymentRow, userId: string): number {
  if (payment.status !== "confirmed") return 0;
  if (payment.from_user_id === userId) return payment.amount_paise;
  if (payment.to_user_id === userId) return -payment.amount_paise;
  return 0;
}

function mapConfirmedPayment(payment: PaymentRow): ProposedSettlement {
  assertValidUuid(payment.from_user_id, "payment sender");
  assertValidUuid(payment.to_user_id, "payment recipient");
  if (payment.currency.trim() !== "INR") throw new TypeError("only INR payments are supported");
  assertSafePaise(payment.amount_paise, "payment amount", false);
  return {
    id: payment.id,
    fromUserId: payment.from_user_id,
    toUserId: payment.to_user_id,
    amount: payment.amount_paise,
    status: "confirmed",
  };
}
