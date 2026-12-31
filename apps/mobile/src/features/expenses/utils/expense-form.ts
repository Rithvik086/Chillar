import { basisPointsToPercentage, calculateSplit, formatPaise, percentageToBasisPoints, type SplitInput } from "@chillar/core";
import type { ExpenseMutationInput, ExpenseSplitType } from "@/services/expenses/expense.types";
import { parseRupees } from "@/shared/utils/money-input";

type TextByUser = Readonly<Record<string, string>>;

/** Everything as typed. Turned into an expense only for the preview and when saving. */
export interface ExpenseForm {
  description: string;
  amount: string;
  notes: string;
  hasSeveralPayers: boolean;
  payerId: string;
  payerAmounts: TextByUser;
  splitType: ExpenseSplitType;
  excludedIds: readonly string[];
  /** Kept per split type, so switching back and forth loses nothing. */
  splitValues: Readonly<Record<Exclude<ExpenseSplitType, "equal">, TextByUser>>;
}

export function emptyExpenseForm(userId: string): ExpenseForm {
  return {
    description: "",
    amount: "",
    notes: "",
    hasSeveralPayers: false,
    payerId: userId,
    payerAmounts: {},
    splitType: "equal",
    excludedIds: [],
    splitValues: { exact: {}, percentage: {}, shares: {} },
  };
}

/**
 * Text that is not an amount becomes NaN, which validateExpenseInput reports next to the field.
 * Only `memberIds` are used, so someone who left while the form was open is dropped.
 */
export function toExpenseInput(form: ExpenseForm, memberIds: readonly string[]): ExpenseMutationInput {
  const amountPaise = parseRupees(form.amount) ?? Number.NaN;
  return {
    description: form.description,
    amountPaise,
    payers: form.hasSeveralPayers
      ? memberIds
          .filter((userId) => form.payerAmounts[userId]?.trim())
          .map((userId) => ({ userId, amount: parseRupees(form.payerAmounts[userId]) ?? Number.NaN }))
      : memberIds.includes(form.payerId) ? [{ userId: form.payerId, amount: amountPaise }] : [],
    split: toSplit(form, memberIds.filter((userId) => !form.excludedIds.includes(userId))),
    notes: form.notes,
  };
}

function toSplit(form: ExpenseForm, participantIds: readonly string[]): SplitInput {
  const typed = (type: keyof ExpenseForm["splitValues"], userId: string): string =>
    form.splitValues[type][userId]?.trim() ?? "";
  switch (form.splitType) {
    case "equal":
      return { type: "equal", participants: participantIds.map((userId) => ({ userId })) };
    case "exact":
      return {
        type: "exact",
        participants: participantIds.map((userId) => ({
          userId,
          amount: typed("exact", userId) === "" ? 0 : parseRupees(typed("exact", userId)) ?? Number.NaN,
        })),
      };
    case "percentage":
      return {
        type: "percentage",
        participants: participantIds.map((userId) => ({ userId, percentage: typed("percentage", userId) || "0" })),
      };
    case "shares":
      return {
        type: "shares",
        participants: participantIds.map((userId) => ({ userId, shares: Number(typed("shares", userId) || "1") })),
      };
  }
}

/** What each person will owe, exactly as it will be saved. Null while the form is incomplete. */
export function previewShares({ amountPaise, split }: ExpenseMutationInput): ReadonlyMap<string, number> | null {
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) return null;
  try {
    return new Map(calculateSplit(amountPaise, split).map(({ userId, amountOwed }) => [userId, amountOwed]));
  } catch {
    return null;
  }
}

/** "₹50 left", "₹50 too much", or null when the amounts match or cannot be compared yet. */
export function amountDifference(total: number, amounts: readonly number[]): string | null {
  const difference = total - amounts.reduce((sum, amount) => sum + amount, 0);
  return describeDifference(difference, formatPaise);
}

/** The same for the current split. Equal splits and shares always add up. */
export function splitDifference({ amountPaise, split }: ExpenseMutationInput): string | null {
  if (split.type === "exact") return amountDifference(amountPaise, split.participants.map(({ amount }) => amount));
  if (split.type !== "percentage") return null;
  try {
    const total = split.participants.reduce(
      (sum, { userId, percentage }) => sum + percentageToBasisPoints(percentage, userId), 0);
    return describeDifference(10_000 - total, (points) =>
      points > 10_000 ? "More than 100%" : `${basisPointsToPercentage(points)}%`);
  } catch {
    return null;
  }
}

function describeDifference(difference: number, format: (value: number) => string): string | null {
  if (!Number.isSafeInteger(difference) || difference === 0) return null;
  return difference > 0 ? `${format(difference)} left` : `${format(-difference)} too much`;
}
