import type { SplitInput } from "@chillar/core";
import { describe, expect, it } from "vitest";
import { validateExpenseInput } from "./expense.validation";

const [a, b] = [
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
];
const valid = {
  description: "Dinner",
  amountPaise: 1000,
  payers: [{ userId: a, amount: 1000 }],
  split: {
    type: "equal",
    participants: [{ userId: a }, { userId: b }],
  } as SplitInput,
};
const splitMessage = (split: SplitInput) =>
  validateExpenseInput({ ...valid, split }).split;

describe("validateExpenseInput", () => {
  it("accepts a valid expense, including one the payer takes no part in", () => {
    expect(validateExpenseInput(valid)).toEqual({});
    expect(
      validateExpenseInput({
        ...valid,
        split: { type: "equal", participants: [{ userId: b }] },
      }),
    ).toEqual({});
  });

  it("reports every field that needs attention at once", () => {
    expect(
      validateExpenseInput({
        description: " ",
        amountPaise: 1000,
        payers: [],
        split: { type: "equal", participants: [] },
        notes: "x".repeat(2001),
      }),
    ).toEqual({
      description: "Enter a description.",
      notes: "Notes can be up to 2000 characters.",
      payers: "Choose who paid.",
      split: "Choose who shares this expense.",
    });
    expect(validateExpenseInput({ ...valid, amountPaise: 0 })).toEqual({
      amount: "Enter an amount greater than zero.",
    });
    expect(
      validateExpenseInput({ ...valid, amountPaise: 100_000_000_001 }),
    ).toEqual({ amount: "The amount can't be more than ₹100 crore." });
  });

  it("explains each kind of split problem", () => {
    expect(
      splitMessage({
        type: "equal",
        participants: [{ userId: a }, { userId: a }],
      }),
    ).toMatch(/only once/);
    expect(
      splitMessage({
        type: "exact",
        participants: [{ userId: a, amount: 999 }],
      }),
    ).toMatch(/add up to the total/);
    expect(
      splitMessage({
        type: "percentage",
        participants: [{ userId: a, percentage: "99" }],
      }),
    ).toMatch(/100%/);
    expect(
      splitMessage({
        type: "percentage",
        participants: [
          { userId: a, percentage: "33.333" },
          { userId: b, percentage: "66.667" },
        ],
      }),
    ).toMatch(/two decimals/);
    expect(
      splitMessage({
        type: "shares",
        participants: [{ userId: a, shares: 0.5 }],
      }),
    ).toMatch(/whole numbers/);
    expect(
      splitMessage({
        type: "shares",
        participants: [{ userId: a, shares: 1_000_001 }],
      }),
    ).toMatch(/too large/);
  });
});
