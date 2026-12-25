import { expenseImpactForUser, paymentImpactForUser } from "@/services/balances/balance.service";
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
): GroupActivity[] {
  return [
    ...expenses.map((expense) => {
      const voided = expense.core.status !== "active";
      return {
        id: `expense-${expense.id}`,
        kind: "expense" as const,
        description: expense.description,
        detail: `Paid by ${expense.core.payers.length > 1 ? "multiple people" : expense.core.payers[0]?.userId === userId ? "you" : "a group member"}`,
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
      description: payment.note?.trim() || "Settlement",
      detail: `Initiated by ${payment.created_by === userId ? "you" : "a group member"}`,
      createdAt: payment.created_at,
      amountPaise: payment.amount_paise,
      impactPaise: payment.status === "confirmed" ? paymentImpactForUser(payment, userId) : null,
      voided: false,
      statusLabel: PAYMENT_STATUS_LABELS[payment.status] ?? null,
    })),
  ].sort(compareNewestFirst);
}
