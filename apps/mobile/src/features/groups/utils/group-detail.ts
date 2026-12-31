import {
  expenseImpactForUser,
  paymentImpactForUser,
} from "@/services/balances/balance.service";
import type { ExpenseReadModel } from "@/services/expenses/expense.types";
import { compareNewestFirst } from "@/services/pagination";
import type { PaymentRow } from "@/services/settlements/payment.repository";
import type { GroupActivity } from "@/features/groups/types/group-detail.types";

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

export function buildGroupActivities(
  expenses: readonly ExpenseReadModel[],
  payments: readonly PaymentRow[],
  userId: string,
  /** Names by user ID. Anyone missing is called "a group member". */
  names: ReadonlyMap<string, string> = new Map(),
): GroupActivity[] {
  const nameOf = (id: string | undefined): string =>
    id === userId ? "you" : (names.get(id ?? "") ?? "a group member");
  return [
    ...expenses.map((expense) => {
      const voided = expense.core.status !== "active";
      return {
        id: `expense-${expense.id}`,
        kind: "expense" as const,
        expenseId: expense.id,
        description: expense.description,
        detail: `Paid by ${expense.core.payers.length > 1 ? "multiple people" : nameOf(expense.core.payers[0]?.userId)}`,
        createdAt: expense.createdAt,
        amountPaise: expense.core.totalAmount,
        impactPaise: voided ? null : expenseImpactForUser(expense, userId),
        voided,
        statusLabel: voided ? "Voided" : null,
      };
    }),
    ...payments.map((payment) => ({
      id: `payment-${payment.id}`,
      kind: "settlement" as const,
      expenseId: null,
      description: payment.note?.trim() || "Payment",
      detail: sentence(
        `${nameOf(payment.from_user_id)} paid ${nameOf(payment.to_user_id)}`,
      ),
      createdAt: payment.created_at,
      amountPaise: payment.amount_paise,
      impactPaise:
        payment.status === "confirmed"
          ? paymentImpactForUser(payment, userId)
          : null,
      voided: false,
      statusLabel: PAYMENT_STATUS_LABELS[payment.status] ?? null,
    })),
  ].sort(compareNewestFirst);
}

function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
