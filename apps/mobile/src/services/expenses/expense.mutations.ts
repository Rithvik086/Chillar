import { MAX_TRANSACTION_PAISE } from "@chillar/core";
import { supabase } from "@/utils/supabase";
import { fetchExpense } from "./expense.repository";
import {
  assertValidSplitType,
  assertValidUuid,
  validateExpenseAllocations,
} from "./expense.validation";
import { mapExpenseError } from "./expense.errors";
import type {
  CreateExpenseInput,
  ExpenseReadModel,
  ExpenseMutationInput,
  UpdateExpenseInput,
  VoidExpenseResult,
} from "./expense.types";

const DESCRIPTION_MAX_LENGTH = 140;
const NOTES_MAX_LENGTH = 2000;

export async function createExpense(input: CreateExpenseInput): Promise<ExpenseReadModel> {
  try {
    assertValidUuid(input.groupId, "group ID");
    assertValidUuid(input.clientRequestId, "client request ID");
    validateMutationInput(input);
    const { data: expenseId, error } = await supabase.rpc("create_expense_multi", {
      p_group_id: input.groupId,
      p_description: input.description.trim(),
      p_amount_paise: input.amountPaise,
      p_payers: input.payers.map(({ userId, amount }) => ({
        user_id: userId,
        amount_paid_paise: amount,
      })),
      p_split_type: input.splitType,
      p_splits: input.splits.map(({ userId, amount }) => ({
        user_id: userId,
        share_amount_paise: amount,
      })),
      p_notes: input.notes ?? undefined,
      p_client_request_id: input.clientRequestId,
    });
    if (error) throw error;
    return await readBack(expenseId);
  } catch (error) {
    throw mapExpenseError(error);
  }
}

export async function updateExpense(input: UpdateExpenseInput): Promise<ExpenseReadModel> {
  try {
    assertValidUuid(input.expenseId, "expense ID");
    validateMutationInput(input);
    const { error } = await supabase.rpc("update_expense_multi", {
      p_expense_id: input.expenseId,
      p_description: input.description.trim(),
      p_amount_paise: input.amountPaise,
      p_payers: input.payers.map(({ userId, amount }) => ({
        user_id: userId,
        amount_paid_paise: amount,
      })),
      p_split_type: input.splitType,
      p_splits: input.splits.map(({ userId, amount }) => ({
        user_id: userId,
        share_amount_paise: amount,
      })),
      p_notes: input.notes ?? undefined,
    });
    if (error) throw error;
    return await readBack(input.expenseId);
  } catch (error) {
    throw mapExpenseError(error);
  }
}

export async function voidExpense(expenseId: string): Promise<VoidExpenseResult> {
  try {
    assertValidUuid(expenseId, "expense ID");
    const { error } = await supabase.rpc("void_expense", {
      p_expense_id: expenseId,
    });
    if (error) throw error;
    return { success: true, expenseId };
  } catch (error) {
    throw mapExpenseError(error);
  }
}

function validateMutationInput(input: ExpenseMutationInput): void {
  const description = input.description.trim();
  if (description.length === 0 || description.length > DESCRIPTION_MAX_LENGTH) {
    throw new TypeError(`description must contain 1-${DESCRIPTION_MAX_LENGTH} characters`);
  }
  if (input.notes && input.notes.length > NOTES_MAX_LENGTH) {
    throw new TypeError(`notes cannot exceed ${NOTES_MAX_LENGTH} characters`);
  }
  if (input.amountPaise > MAX_TRANSACTION_PAISE) throw new RangeError("expense amount is too large");
  assertValidSplitType(input.splitType);
  validateExpenseAllocations(input.amountPaise, input.payers, input.splits);
}

async function readBack(expenseId: string): Promise<ExpenseReadModel> {
  const expense = await fetchExpense(expenseId);
  if (!expense) throw new Error("Expense not found after saving");
  return expense;
}
