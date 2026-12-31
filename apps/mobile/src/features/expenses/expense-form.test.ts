import { describe, expect, it } from "vitest";
import type { ExpenseReadModel } from "@/services/expenses/expense.types";
import { validateExpenseInput } from "@/services/expenses/expense.validation";
import { parseRupees, rupeesText } from "@/shared/parseRupees";
import {
  expenseFormFrom,
  newExpenseForm,
  previewShares,
  splitRemainder,
  toExpenseInput,
  type ExpenseForm,
} from "./expense-form";

const alice = "11111111-1111-4111-8111-111111111111";
const bob = "22222222-2222-4222-8222-222222222222";
const charlie = "33333333-3333-4333-8333-333333333333";
const members = [alice, bob, charlie];

const form = (changes: Partial<ExpenseForm>): ExpenseForm => ({
  ...newExpenseForm(members, alice),
  amount: "100",
  description: "Chai",
  ...changes,
});
const sharesOf = (changes: Partial<ExpenseForm>) => {
  const preview = previewShares(toExpenseInput(form(changes), members));
  return preview && Object.fromEntries(preview);
};
const errorsOf = (changes: Partial<ExpenseForm>) =>
  validateExpenseInput(toExpenseInput(form(changes), members));

describe("typed amounts", () => {
  it("reads grouping, symbols and unfinished decimals", () => {
    expect(["1,250.50", "₹ 20", "7.", "0.5"].map(parseRupees)).toEqual([
      125_050, 2_000, 700, 50,
    ]);
  });
  it("refuses anything that is not an exact amount", () => {
    expect(["", ".", "-5", "1.234", "1e3", "ten"].map(parseRupees)).toEqual(
      Array(6).fill(Number.NaN),
    );
  });
  it("round-trips a suggested amount", () => {
    for (const paise of [5, 50, 100, 125_050, 100_000_000_000])
      expect(parseRupees(rupeesText(paise))).toBe(paise);
  });
});

describe("expense form", () => {
  it("starts as paid by the user and shared by everyone", () => {
    expect(errorsOf({})).toEqual({});
    expect(sharesOf({})).toEqual({
      [alice]: 3334,
      [bob]: 3333,
      [charlie]: 3333,
    });
  });
  it("lets someone pay without sharing", () => {
    expect(sharesOf({ sharing: [bob] })).toEqual({ [bob]: 10_000 });
    expect(errorsOf({ sharing: [bob] })).toEqual({});
  });
  it("leaves out people whose field is empty or zero", () => {
    const shares = {
      exact: { [alice]: "60", [bob]: "40.00", [charlie]: "0.00" },
      percentage: { [alice]: "33.33", [bob]: "66.67" },
      shares: { [alice]: "2", [bob]: "", [charlie]: "0" },
    };
    expect(sharesOf({ splitType: "exact", shares })).toEqual({
      [alice]: 6_000,
      [bob]: 4_000,
    });
    expect(sharesOf({ splitType: "percentage", shares })).toEqual({
      [alice]: 3_333,
      [bob]: 6_667,
    });
    expect(sharesOf({ splitType: "shares", shares })).toEqual({
      [alice]: 10_000,
    });
  });
  it("says what is left to divide", () => {
    const remainder = (splitType: "exact" | "percentage", text: string) =>
      splitRemainder(
        toExpenseInput(
          form({
            splitType,
            shares: {
              exact: { [bob]: text },
              percentage: { [bob]: text },
              shares: {},
            },
          }),
          members,
        ),
      );
    expect(remainder("exact", "70.50")).toBe("₹29.50 left");
    expect(remainder("exact", "130")).toBe("₹30 too much");
    expect(remainder("exact", "100")).toBeNull();
    expect(remainder("percentage", "85.5")).toBe("14.5% left");
  });
  it("combines several payers", () => {
    expect(
      errorsOf({ singlePayer: null, paid: { [alice]: "30", [bob]: "70" } }),
    ).toEqual({});
    expect(errorsOf({ singlePayer: null, paid: { [alice]: "30" } })).toEqual({
      payers: "The amounts paid must add up to the total.",
    });
    expect(
      errorsOf({ singlePayer: null, paid: { [alice]: "abc" } }),
    ).toHaveProperty("payers");
  });
  it("reports unreadable input instead of saving a guess", () => {
    expect(errorsOf({ amount: "12.345" })).toHaveProperty("amount");
    expect(
      errorsOf({
        splitType: "exact",
        shares: { exact: { [alice]: "abc" }, percentage: {}, shares: {} },
      }),
    ).toHaveProperty("split");
    expect(
      errorsOf({
        splitType: "shares",
        shares: { exact: {}, percentage: {}, shares: { [alice]: "1.5" } },
      }),
    ).toHaveProperty("split");
    expect(errorsOf({ sharing: [] })).toEqual({
      split: "Choose who shares this expense.",
    });
  });
});

describe("editing an expense", () => {
  const saved = (
    split: ExpenseReadModel["split"],
    payers = [{ userId: alice, amountPaid: 10_000 }],
  ) =>
    ({
      description: "Chai",
      notes: null,
      split,
      core: { totalAmount: 10_000, payers },
    }) as unknown as ExpenseReadModel;
  const reopened = (expense: ExpenseReadModel) =>
    toExpenseInput(expenseFormFrom(expense, members), members);

  it.each<ExpenseReadModel["split"]>([
    { type: "equal", participants: [{ userId: alice }, { userId: charlie }] },
    {
      type: "exact",
      participants: [
        { userId: bob, amount: 3_350 },
        { userId: charlie, amount: 6_650 },
      ],
    },
    {
      type: "percentage",
      participants: [
        { userId: alice, percentage: "33.33" },
        { userId: bob, percentage: "66.67" },
      ],
    },
    {
      type: "shares",
      participants: [
        { userId: alice, shares: 2 },
        { userId: charlie, shares: 1 },
      ],
    },
  ])("keeps a split of type $type as it was entered", (split) => {
    const input = reopened(saved(split));
    expect(input).toEqual({
      description: "Chai",
      amountPaise: 10_000,
      payers: [{ userId: alice, amount: 10_000 }],
      split,
      notes: "",
    });
    expect(validateExpenseInput(input)).toEqual({});
  });

  it("keeps several payers", () => {
    const payers = [
      { userId: alice, amountPaid: 2_500 },
      { userId: bob, amountPaid: 7_500 },
    ];
    expect(
      reopened(
        saved({ type: "equal", participants: [{ userId: bob }] }, payers),
      ).payers,
    ).toEqual([
      { userId: alice, amount: 2_500 },
      { userId: bob, amount: 7_500 },
    ]);
  });
});
