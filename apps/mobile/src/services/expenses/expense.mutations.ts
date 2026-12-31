import { calculateSplit } from "@chillar/core";
import { invalidFields, ServiceError, serviceCall } from "@/services/errors";
import { assertValidUuid } from "@/services/validation";
import { supabase } from "@/utils/supabase";
import { fetchExpense } from "./expense.repository";
import { validateExpenseInput } from "./expense.validation";
import type {
  CreateExpenseInput,
  ExpenseMutationInput,
  ExpenseReadModel,
  UpdateExpenseInput,
} from "./expense.types";

export function createExpense(
  input: CreateExpenseInput,
): Promise<ExpenseReadModel> {
  return serviceCall("expense", async () => {
    assertValidUuid(input.groupId, "group ID");
    assertValidUuid(input.clientRequestId, "client request ID");
    const { data: expenseId, error } = await supabase.rpc(
      "create_expense_multi",
      {
        p_group_id: input.groupId,
        p_client_request_id: input.clientRequestId,
        ...toArguments(input),
      },
    );
    if (error) throw error;
    return readBack(expenseId);
  });
}

/** Safe to retry: saving the same details again changes nothing. */
export function updateExpense(
  input: UpdateExpenseInput,
): Promise<ExpenseReadModel> {
  return serviceCall("expense", async () => {
    assertValidUuid(input.expenseId, "expense ID");
    const { error } = await supabase.rpc("update_expense_multi", {
      p_expense_id: input.expenseId,
      p_expected_updated_at: input.expectedUpdatedAt,
      ...toArguments(input),
    });
    if (error) throw error;
    return readBack(input.expenseId);
  });
}

/** Voiding keeps the expense in the history but removes it from every balance. Safe to retry. */
export function voidExpense(expenseId: string): Promise<void> {
  return serviceCall("expense", async () => {
    assertValidUuid(expenseId, "expense ID");
    const { error } = await supabase.rpc("void_expense", {
      p_expense_id: expenseId,
    });
    // An earlier attempt, or someone else, has already done exactly this.
    if (error && error.details !== "already_voided") throw error;
  });
}

function toArguments(input: ExpenseMutationInput) {
  const errors = validateExpenseInput(input);
  if (Object.keys(errors).length > 0) throw invalidFields(errors);
  return {
    p_description: input.description.trim(),
    p_amount_paise: input.amountPaise,
    p_payers: input.payers.map(({ userId, amount }) => ({
      user_id: userId,
      amount_paid_paise: amount,
    })),
    p_split_type: input.split.type,
    p_splits: calculateSplit(input.amountPaise, input.split).map(
      ({ userId, amountOwed, inputValue }) => ({
        user_id: userId,
        share_amount_paise: amountOwed,
        input_value: inputValue,
      }),
    ),
    p_notes: input.notes?.trim() || undefined,
  };
}

async function readBack(expenseId: string): Promise<ExpenseReadModel> {
  const expense = await fetchExpense(expenseId);
  if (!expense)
    throw new ServiceError(
      "not_found",
      "The expense was saved but could not be loaded.",
    );
  return expense;
}
