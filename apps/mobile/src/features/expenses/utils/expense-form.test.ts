import { describe, expect, it, vi } from "vitest";
import { validateExpenseInput } from "@/services/expenses/expense.validation";
import { amountDifference, emptyExpenseForm, previewShares, splitDifference, toExpenseInput, type ExpenseForm } from "./expense-form";

vi.mock("@/utils/supabase", () => ({ supabase: {} }));

const a = "11111111-1111-4111-8111-111111111111";
const b = "22222222-2222-4222-8222-222222222222";
const c = "33333333-3333-4333-8333-333333333333";
const members = [a, b, c];
const form = (changes: Partial<ExpenseForm> = {}): ExpenseForm => ({ ...emptyExpenseForm(a), description: "Dinner", amount: "100", ...changes });
const values = (changes: Partial<ExpenseForm["splitValues"]>) => ({ ...emptyExpenseForm(a).splitValues, ...changes });

describe("toExpenseInput", () => {
  it("starts as paid by the user and shared equally by everyone", () => {
    const input = toExpenseInput(form(), members);
    expect(validateExpenseInput(input)).toEqual({});
    expect(input.payers).toEqual([{ userId: a, amount: 10_000 }]);
    expect([...previewShares(input)!.values()]).toEqual([3_334, 3_333, 3_333]);
  });

  it("supports several payers and leaves out people who did not pay", () => {
    const several = form({ hasSeveralPayers: true, payerAmounts: { a: "", [a]: "60", [b]: "40", [c]: " " } });
    const input = toExpenseInput(several, members);
    expect(input.payers).toEqual([{ userId: a, amount: 6_000 }, { userId: b, amount: 4_000 }]);
    expect(validateExpenseInput(input)).toEqual({});
  });

  it("supports exact amounts, percentages and shares", () => {
    const exact = toExpenseInput(form({ splitType: "exact", splitValues: values({ exact: { [a]: "25.50", [b]: "74.50" } }) }), members);
    expect([...previewShares(exact)!.values()]).toEqual([2_550, 7_450, 0]);
    const percentage = toExpenseInput(form({ splitType: "percentage", excludedIds: [c], splitValues: values({ percentage: { [a]: "33.33", [b]: "66.67" } }) }), members);
    expect([...previewShares(percentage)!]).toEqual([[a, 3_333], [b, 6_667]]);
    const shares = toExpenseInput(form({ splitType: "shares", splitValues: values({ shares: { [a]: "2" } }) }), members);
    expect([...previewShares(shares)!.values()]).toEqual([5_000, 2_500, 2_500]);
    for (const input of [exact, percentage, shares]) expect(validateExpenseInput(input)).toEqual({});
  });

  it("reports what is missing or unclear instead of guessing", () => {
    expect(validateExpenseInput(toExpenseInput(form({ description: " ", amount: "12,50" }), members))).toEqual({
      description: "Enter a description.", amount: "Enter an amount greater than zero.",
    });
    expect(validateExpenseInput(toExpenseInput(form({ excludedIds: members }), members)).split).toBe("Choose who shares this expense.");
    const badShare = form({ splitType: "shares", splitValues: values({ shares: { [a]: "1.5" } }) });
    expect(validateExpenseInput(toExpenseInput(badShare, members)).split).toMatch(/whole numbers/);
    expect(previewShares(toExpenseInput(badShare, members))).toBeNull();
  });

  it("drops people who left while the form was open", () => {
    const input = toExpenseInput(form({ payerId: c }), [a, b]);
    expect(validateExpenseInput(input)).toEqual({ payers: "Choose who paid." });
    expect(input.split.participants).toHaveLength(2);
  });
});

describe("differences", () => {
  it("says how much is left or too much", () => {
    expect(amountDifference(10_000, [6_000])).toBe("₹40 left");
    expect(amountDifference(10_000, [6_000, 5_000])).toBe("₹10 too much");
    expect(amountDifference(10_000, [10_000])).toBeNull();
    expect(amountDifference(Number.NaN, [1])).toBeNull();
    const percent = (first: string, second: string) =>
      splitDifference(toExpenseInput(form({ splitType: "percentage", splitValues: values({ percentage: { [a]: first, [b]: second } }) }), members));
    expect([percent("50", "20.5"), percent("60", "50"), percent("50", "50"), percent("x", "1")]).toEqual(["29.50% left", "10% too much", null, null]);
  });
});
