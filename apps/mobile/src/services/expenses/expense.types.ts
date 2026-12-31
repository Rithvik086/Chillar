import type { Expense, SplitInput } from "@chillar/core";
import type { Database } from "@/types/database.types";

export type ExpenseRow = Database["public"]["Tables"]["expenses"]["Row"];
export type ExpensePayerRow =
  Database["public"]["Tables"]["expense_payers"]["Row"];
export type ExpenseSplitRow =
  Database["public"]["Tables"]["expense_splits"]["Row"];

export type ExpenseSplitType = SplitInput["type"];

export interface ExpenseReadModel {
  id: string;
  groupId: string;
  description: string;
  notes: string | null;
  receiptPath: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  voidedAt: string | null;
  voidedBy: string | null;
  /** How the expense was divided, as it was entered. Pre-fills an edit form. */
  split: SplitInput;
  core: Expense;
}

export interface ExpenseReadOptions {
  includeVoided?: boolean;
}

export interface ExpenseAllocationInput {
  userId: string;
  amount: number;
}

export interface ExpenseMutationInput {
  description: string;
  amountPaise: number;
  /** Who paid, and how much. Must add up to the amount. */
  payers: readonly ExpenseAllocationInput[];
  /** How the amount is divided. The exact shares are calculated from this when saving. */
  split: SplitInput;
  notes?: string | null;
}

export type ExpenseField =
  "description" | "amount" | "payers" | "split" | "notes";

export interface CreateExpenseInput extends ExpenseMutationInput {
  groupId: string;
  /** From newRequestId(), made once when the form opens and reused for every retry. */
  clientRequestId: string;
}

export interface UpdateExpenseInput extends ExpenseMutationInput {
  expenseId: string;
  /** `updatedAt` of the expense the form was filled from. A newer version is never overwritten. */
  expectedUpdatedAt: string;
}
