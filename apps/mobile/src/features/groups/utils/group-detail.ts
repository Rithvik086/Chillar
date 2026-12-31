import {
  expenseImpactForUser,
  type GroupBalanceResult,
} from "@/services/balances/balance.service";
import type { ExpenseReadModel } from "@/services/expenses/expense.types";
import type { PaymentRow } from "@/services/settlements/payment.repository";
import type {
  ExpenseItem,
  PaymentItem,
  People,
  PersonalDebt,
} from "@/features/groups/types/group-detail.types";
import { formatMonth, formatRupees, impactLabel } from "@/shared/format";

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: "Waiting",
  rejected: "Not received",
  cancelled: "Cancelled",
};

export function personName(
  people: People,
  id: string | undefined,
  userId: string,
): string {
  return id === userId
    ? "you"
    : (people.get(id ?? "")?.name ?? "a group member");
}

/** The expenses that count, newest first, each with what it means for the user. */
export function buildExpenseItems(
  expenses: readonly ExpenseReadModel[],
  userId: string,
  people: People,
): ExpenseItem[] {
  return expenses
    .filter(({ core }) => core.status === "active")
    .map((expense) => {
      const { payers, splits, totalAmount } = expense.core;
      const impactPaise = expenseImpactForUser(expense, userId);
      const isInvolved =
        payers.some((payer) => payer.userId === userId) ||
        splits.some((split) => split.userId === userId);
      const payer =
        payers.length > 1
          ? `${payers.length} people`
          : personName(people, payers[0]?.userId, userId);
      return {
        id: expense.id,
        description: expense.description,
        detail: sentence(`${payer} paid ${formatRupees(totalAmount)}`),
        createdAt: expense.createdAt,
        impactPaise,
        impactLabel: isInvolved
          ? impactLabel("expense", impactPaise)
          : "Not involved",
      };
    });
}

/** Every payment, newest first, whatever became of it. */
export function buildPaymentItems(
  payments: readonly PaymentRow[],
  userId: string,
  people: People,
): PaymentItem[] {
  return payments.map((payment) => ({
    id: payment.id,
    title: sentence(
      `${personName(people, payment.from_user_id, userId)} paid ${personName(people, payment.to_user_id, userId)}`,
    ),
    note: payment.note?.trim() || null,
    method: payment.method,
    createdAt: payment.created_at,
    amountPaise: payment.amount_paise,
    direction:
      payment.from_user_id === userId
        ? "out"
        : payment.to_user_id === userId
          ? "in"
          : null,
    statusLabel: PAYMENT_STATUS_LABELS[payment.status] ?? null,
    isDropped: payment.status === "rejected" || payment.status === "cancelled",
  }));
}

/** Splits up who owes whom into what the user owes, what they are owed, and the rest. */
export function sortDebts(
  debts: GroupBalanceResult["debts"],
  userId: string,
): {
  youOwe: PersonalDebt[];
  owedToYou: PersonalDebt[];
  betweenOthers: GroupBalanceResult["debts"];
} {
  return {
    youOwe: debts
      .filter(({ fromUserId }) => fromUserId === userId)
      .map(({ toUserId, amount }) => ({ userId: toUserId, amount })),
    owedToYou: debts
      .filter(({ toUserId }) => toUserId === userId)
      .map(({ fromUserId, amount }) => ({ userId: fromUserId, amount })),
    betweenOthers: debts.filter(
      ({ fromUserId, toUserId }) =>
        fromUserId !== userId && toUserId !== userId,
    ),
  };
}

/** Puts items that are already in order of date under a heading for each month. */
export function groupByMonth<T extends { createdAt: string }>(
  items: readonly T[],
): { month: string; items: T[] }[] {
  const months: { month: string; items: T[] }[] = [];
  for (const item of items) {
    const month = formatMonth(item.createdAt);
    const latest = months[months.length - 1];
    if (latest?.month === month) latest.items.push(item);
    else months.push({ month, items: [item] });
  }
  return months;
}

export function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
