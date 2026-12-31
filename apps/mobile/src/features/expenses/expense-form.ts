import {
  calculateSplit,
  percentageToBasisPoints,
  type SplitInput,
} from "@chillar/core";
import type {
  ExpenseMutationInput,
  ExpenseReadModel,
  ExpenseSplitType,
} from "@/services/expenses/expense.types";
import { formatRupees } from "@/shared/format";
import { parseRupees, rupeesText } from "@/shared/parseRupees";

type TextByUser = Readonly<Record<string, string>>;

/** Everything typed into the Add expense form, as text. */
export interface ExpenseForm {
  amount: string;
  description: string;
  notes: string;
  /** Null when several people paid. */
  singlePayer: string | null;
  paid: TextByUser;
  splitType: ExpenseSplitType;
  /** Who shares an equal split. */
  sharing: readonly string[];
  /** What was typed for each person, kept apart so switching the split type loses nothing. */
  shares: Readonly<Record<Exclude<ExpenseSplitType, "equal">, TextByUser>>;
}

export function newExpenseForm(
  memberIds: readonly string[],
  userId: string,
): ExpenseForm {
  return {
    amount: "",
    description: "",
    notes: "",
    singlePayer: userId,
    paid: {},
    splitType: "equal",
    sharing: memberIds,
    shares: {
      exact: {},
      percentage: {},
      shares: Object.fromEntries(memberIds.map((id) => [id, "1"])),
    },
  };
}

/** Fills the form from a saved expense, the way it was entered. */
export function expenseFormFrom(
  { core, description, notes, split }: ExpenseReadModel,
  memberIds: readonly string[],
): ExpenseForm {
  const blank = newExpenseForm(memberIds, core.payers[0].userId);
  const form: ExpenseForm = {
    ...blank,
    amount: rupeesText(core.totalAmount),
    description,
    notes: notes ?? "",
    singlePayer: core.payers.length === 1 ? core.payers[0].userId : null,
    paid: Object.fromEntries(
      core.payers.map(({ userId, amountPaid }) => [
        userId,
        rupeesText(amountPaid),
      ]),
    ),
    splitType: split.type,
  };
  const typed = (entries: [string, string][]): ExpenseForm => ({
    ...form,
    shares: { ...blank.shares, [split.type]: Object.fromEntries(entries) },
  });
  switch (split.type) {
    case "equal":
      return {
        ...form,
        sharing: split.participants.map(({ userId }) => userId),
      };
    case "exact":
      return typed(
        split.participants.map(({ userId, amount }) => [
          userId,
          rupeesText(amount),
        ]),
      );
    case "percentage":
      return typed(
        split.participants.map(({ userId, percentage }) => [
          userId,
          String(percentage),
        ]),
      );
    case "shares":
      return typed(
        split.participants.map(({ userId, shares }) => [
          userId,
          String(shares),
        ]),
      );
  }
}

/** People whose field is empty or zero are left out of the expense. */
function filledIn(
  values: TextByUser,
  memberIds: readonly string[],
): [string, string][] {
  return memberIds
    .map((id): [string, string] => [id, (values[id] ?? "").trim()])
    .filter(([, text]) => !/^0*\.?0*$/.test(text));
}

function toSplit(form: ExpenseForm, memberIds: readonly string[]): SplitInput {
  switch (form.splitType) {
    case "equal":
      return {
        type: "equal",
        participants: memberIds
          .filter((id) => form.sharing.includes(id))
          .map((userId) => ({ userId })),
      };
    case "exact":
      return {
        type: "exact",
        participants: filledIn(form.shares.exact, memberIds).map(
          ([userId, text]) => ({ userId, amount: parseRupees(text) }),
        ),
      };
    case "percentage":
      return {
        type: "percentage",
        participants: filledIn(form.shares.percentage, memberIds).map(
          ([userId, percentage]) => ({ userId, percentage }),
        ),
      };
    case "shares":
      return {
        type: "shares",
        participants: filledIn(form.shares.shares, memberIds).map(
          ([userId, text]) => ({ userId, shares: Number(text) }),
        ),
      };
  }
}

/** The form as the service expects it. Unreadable numbers become NaN, which validation refuses. */
export function toExpenseInput(
  form: ExpenseForm,
  memberIds: readonly string[],
): ExpenseMutationInput {
  const amountPaise = parseRupees(form.amount);
  return {
    description: form.description,
    amountPaise,
    payers:
      form.singlePayer !== null
        ? [{ userId: form.singlePayer, amount: amountPaise }]
        : filledIn(form.paid, memberIds).map(([userId, text]) => ({
            userId,
            amount: parseRupees(text),
          })),
    split: toSplit(form, memberIds),
    notes: form.notes,
  };
}

/** What each person will owe, exactly as it will be saved. Null until the split is complete. */
export function previewShares(
  input: ExpenseMutationInput,
): ReadonlyMap<string, number> | null {
  try {
    return new Map(
      calculateSplit(input.amountPaise, input.split).map(
        ({ userId, amountOwed }) => [userId, amountOwed],
      ),
    );
  } catch {
    return null;
  }
}

/** How much is still to be divided, such as "₹120 left" or "15% too much". Null when nothing is. */
export function remainderLabel(
  total: number,
  amounts: readonly number[],
  format: (value: number) => string = formatRupees,
): string | null {
  const remainder = total - amounts.reduce((sum, amount) => sum + amount, 0);
  if (!Number.isSafeInteger(remainder) || remainder === 0) return null;
  return remainder > 0
    ? `${format(remainder)} left`
    : `${format(-remainder)} too much`;
}

export function splitRemainder({
  amountPaise,
  split,
}: ExpenseMutationInput): string | null {
  if (split.type === "exact")
    return remainderLabel(
      amountPaise,
      split.participants.map(({ amount }) => amount),
    );
  if (split.type !== "percentage") return null;
  try {
    const points = split.participants.map(({ userId, percentage }) =>
      percentageToBasisPoints(percentage, userId),
    );
    return remainderLabel(10_000, points, (value) => `${value / 100}%`);
  } catch {
    return null;
  }
}
