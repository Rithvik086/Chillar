import { createExpense, updateExpense } from "@/services/expenses/expense.mutations";
import type { ExpenseMutationInput, ExpenseReadModel } from "@/services/expenses/expense.types";
import { retryableSubmission } from "@/shared/utils/retryable-submission";

/** Submits one Add Expense form. See retryableSubmission. */
export function createExpenseSubmission(
  groupId: string,
  clientRequestId: string,
): (input: ExpenseMutationInput) => Promise<ExpenseReadModel> {
  return retryableSubmission({
    create: (input: ExpenseMutationInput) => createExpense({ ...input, groupId, clientRequestId }),
    amend: (saved, input) => updateExpense({ ...input, expenseId: saved.id, expectedUpdatedAt: saved.updatedAt }),
  });
}
