import {
  assertSafePaise,
  assertUniqueUserIds,
  calculateSplit,
  DuplicateUserIdError,
  EmptyParticipantsError,
  InvalidShareWeightsError,
  MAX_TRANSACTION_PAISE,
  PercentageTotalMismatchError,
  SplitTotalMismatchError,
  type SplitInput,
} from "@chillar/core";
import type { FieldErrors } from "@/services/errors";
import type {
  ExpenseAllocationInput,
  ExpenseField,
  ExpenseMutationInput,
  ExpenseSplitType,
} from "@/services/expenses/expense.types";
import { assertValidUuid } from "@/services/validation";

export const MAX_EXPENSE_ALLOCATIONS = 20;
export const DESCRIPTION_MAX_LENGTH = 140;
export const NOTES_MAX_LENGTH = 2000;
export const MAX_SHARES = 1_000_000;
const SPLIT_TYPES: readonly ExpenseSplitType[] = [
  "equal",
  "exact",
  "percentage",
  "shares",
];

export function assertValidSplitType(
  value: string,
): asserts value is ExpenseSplitType {
  if (!SPLIT_TYPES.includes(value as ExpenseSplitType)) {
    throw new TypeError(`split type must be one of: ${SPLIT_TYPES.join(", ")}`);
  }
}

/** Checks a form before saving. Returns a message for each field that needs attention. */
export function validateExpenseInput(
  input: ExpenseMutationInput,
): FieldErrors<ExpenseField> {
  const errors: FieldErrors<ExpenseField> = {};
  const description = input.description.trim();
  if (description.length === 0) errors.description = "Enter a description.";
  else if (description.length > DESCRIPTION_MAX_LENGTH) {
    errors.description = `Descriptions can be up to ${DESCRIPTION_MAX_LENGTH} characters.`;
  }
  if ((input.notes?.length ?? 0) > NOTES_MAX_LENGTH)
    errors.notes = `Notes can be up to ${NOTES_MAX_LENGTH} characters.`;

  if (!Number.isSafeInteger(input.amountPaise) || input.amountPaise <= 0) {
    errors.amount = "Enter an amount greater than zero.";
    return errors; // The amounts below cannot be checked without a total.
  }
  if (input.amountPaise > MAX_TRANSACTION_PAISE) {
    errors.amount = "The amount can't be more than ₹100 crore.";
    return errors;
  }
  const payers = payersError(input.amountPaise, input.payers);
  if (payers) errors.payers = payers;
  const split = splitError(input.amountPaise, input.split);
  if (split) errors.split = split;
  return errors;
}

function payersError(
  total: number,
  payers: readonly ExpenseAllocationInput[],
): string | undefined {
  if (payers.length === 0) return "Choose who paid.";
  if (payers.length > MAX_EXPENSE_ALLOCATIONS)
    return `Up to ${MAX_EXPENSE_ALLOCATIONS} people can pay.`;
  try {
    assertUniqueUserIds(
      payers.map(({ userId }) => userId),
      "payer",
    );
  } catch {
    return "Each person can be added only once.";
  }
  try {
    payers.forEach(({ userId, amount }) => {
      assertValidUuid(userId, "payer");
      assertSafePaise(amount, "payment", false);
    });
  } catch {
    return "Everyone who paid needs an amount greater than zero.";
  }
  return payers.reduce((sum, { amount }) => sum + amount, 0) === total
    ? undefined
    : "The amounts paid must add up to the total.";
}

function splitError(total: number, split: SplitInput): string | undefined {
  if (split.participants.length > MAX_EXPENSE_ALLOCATIONS)
    return `Up to ${MAX_EXPENSE_ALLOCATIONS} people can share an expense.`;
  try {
    split.participants.forEach(({ userId }) =>
      assertValidUuid(userId, "participant"),
    );
    calculateSplit(total, split);
  } catch (error) {
    if (
      split.participants.length === 0 ||
      error instanceof EmptyParticipantsError
    )
      return "Choose who shares this expense.";
    if (error instanceof DuplicateUserIdError)
      return "Each person can be added only once.";
    if (error instanceof SplitTotalMismatchError)
      return "The shares must add up to the total.";
    if (error instanceof PercentageTotalMismatchError)
      return "The percentages must add up to 100%.";
    if (error instanceof InvalidShareWeightsError)
      return "Shares must be whole numbers of 1 or more.";
    if (split.type === "percentage")
      return "Enter each percentage with at most two decimals.";
    return "Check each person's share.";
  }
  if (
    split.type === "shares" &&
    split.participants.some(({ shares }) => shares > MAX_SHARES)
  ) {
    return "The number of shares is too large.";
  }
  return undefined;
}
