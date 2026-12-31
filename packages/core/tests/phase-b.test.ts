import { describe, expect, it } from "vitest";
import {
  applyConfirmedSettlements,
  basisPointsToPercentage,
  calculateBalances,
  calculateSplit,
  DomainError,
  DuplicateUserIdError,
  formatPaise,
  InvalidShareWeightsError,
  InvalidSplitAllocationError,
  MAX_TRANSACTION_PAISE,
  PayerTotalMismatchError,
  PercentageTotalMismatchError,
  percentageToBasisPoints,
  simplifyDebts,
  SplitTotalMismatchError,
  validateExpense,
  type Balances,
  type Expense,
  type SplitInput,
} from "../src";

const toRecord = (balances: Balances) =>
  Object.fromEntries(balances.map(({ userId, balance }) => [userId, balance]));

describe("calculateSplit", () => {
  it("returns the amounts and what was entered, for every type", () => {
    expect(
      calculateSplit(100, {
        type: "equal",
        participants: [{ userId: "a" }, { userId: "b" }, { userId: "c" }],
      }),
    ).toEqual([
      { userId: "a", amountOwed: 34, inputValue: null },
      { userId: "b", amountOwed: 33, inputValue: null },
      { userId: "c", amountOwed: 33, inputValue: null },
    ]);
    expect(
      calculateSplit(100, {
        type: "exact",
        participants: [
          { userId: "a", amount: 100 },
          { userId: "b", amount: 0 },
        ],
      }),
    ).toEqual([
      { userId: "a", amountOwed: 100, inputValue: null },
      { userId: "b", amountOwed: 0, inputValue: null },
    ]);
    expect(
      calculateSplit(100, {
        type: "percentage",
        participants: [
          { userId: "a", percentage: "33.33" },
          { userId: "b", percentage: "66.67" },
        ],
      }),
    ).toEqual([
      { userId: "a", amountOwed: 34, inputValue: 3333 },
      { userId: "b", amountOwed: 66, inputValue: 6667 },
    ]);
    expect(
      calculateSplit(100, {
        type: "shares",
        participants: [
          { userId: "a", shares: 2 },
          { userId: "b", shares: 1 },
        ],
      }),
    ).toEqual([
      { userId: "a", amountOwed: 67, inputValue: 2 },
      { userId: "b", amountOwed: 33, inputValue: 1 },
    ]);
  });

  it("conserves the largest amount and the smallest one", () => {
    const people = Array.from({ length: 20 }, (_, index) => `user-${index}`);
    const inputs: SplitInput[] = [
      { type: "equal", participants: people.map((userId) => ({ userId })) },
      {
        type: "shares",
        participants: people.map((userId, index) => ({
          userId,
          shares: index + 1,
        })),
      },
      {
        type: "percentage",
        participants: people.map((userId) => ({ userId, percentage: 5 })),
      },
    ];
    for (const total of [1, MAX_TRANSACTION_PAISE - 1, MAX_TRANSACTION_PAISE]) {
      for (const input of inputs) {
        const split = calculateSplit(total, input);
        expect(split.reduce((sum, { amountOwed }) => sum + amountOwed, 0)).toBe(
          total,
        );
        expect(calculateSplit(total, input)).toEqual(split);
      }
    }
  });

  it.each<[string, SplitInput, new (message: string) => Error]>([
    ["nobody", { type: "equal", participants: [] }, DomainError],
    [
      "a repeated person",
      { type: "equal", participants: [{ userId: "a" }, { userId: "a" }] },
      DuplicateUserIdError,
    ],
    [
      "amounts that do not add up",
      { type: "exact", participants: [{ userId: "a", amount: 99 }] },
      SplitTotalMismatchError,
    ],
    [
      "percentages that do not add up",
      {
        type: "percentage",
        participants: [{ userId: "a", percentage: "99.99" }],
      },
      PercentageTotalMismatchError,
    ],
    [
      "percentages with three decimals",
      {
        type: "percentage",
        participants: [
          { userId: "a", percentage: "33.333" },
          { userId: "b", percentage: "66.667" },
        ],
      },
      InvalidSplitAllocationError,
    ],
    [
      "a negative percentage",
      { type: "percentage", participants: [{ userId: "a", percentage: -1 }] },
      InvalidSplitAllocationError,
    ],
    [
      "zero shares",
      { type: "shares", participants: [{ userId: "a", shares: 0 }] },
      InvalidShareWeightsError,
    ],
    [
      "fractional shares",
      { type: "shares", participants: [{ userId: "a", shares: 1.5 }] },
      InvalidShareWeightsError,
    ],
  ])("rejects %s with a typed error", (_label, input, type) => {
    expect(() => calculateSplit(100, input)).toThrow(type);
  });
});

describe("percentages", () => {
  it("convert both ways without rounding", () => {
    for (let basisPoints = 0; basisPoints <= 10_000; basisPoints += 1) {
      expect(
        percentageToBasisPoints(basisPointsToPercentage(basisPoints), "a"),
      ).toBe(basisPoints);
    }
    expect([5000, 3333, 5, 0].map(basisPointsToPercentage)).toEqual([
      "50",
      "33.33",
      "0.05",
      "0",
    ]);
    expect(() => basisPointsToPercentage(10_001)).toThrow(
      InvalidSplitAllocationError,
    );
  });
});

describe("formatPaise", () => {
  it("groups digits the Indian way and shows either no paise or two digits", () => {
    expect(
      [
        0,
        5,
        100,
        99_900,
        100_000,
        125_050,
        12_345_600,
        MAX_TRANSACTION_PAISE,
      ].map((paise) => formatPaise(paise)),
    ).toEqual([
      "₹0",
      "₹0.05",
      "₹1",
      "₹999",
      "₹1,000",
      "₹1,250.50",
      "₹1,23,456",
      "₹1,00,00,00,000",
    ]);
  });

  it("shows signs only when asked, except for negative amounts", () => {
    expect([
      formatPaise(-5),
      formatPaise(100, { signed: true }),
      formatPaise(0, { signed: true }),
    ]).toEqual(["-₹0.05", "+₹1", "₹0"]);
    expect(() => formatPaise(0.5)).toThrow(DomainError);
  });
});

describe("the project's worked example", () => {
  const dinner: Expense = {
    id: "dinner",
    totalAmount: 160_000,
    currency: "INR",
    payers: [
      { userId: "bob", amountPaid: 30_000 },
      { userId: "charlie", amountPaid: 130_000 },
    ],
    splits: ["alice", "bob", "charlie", "david"].map((userId) => ({
      userId,
      amountOwed: 40_000,
    })),
  };

  it("matches the documented balances and stays balanced after Alice pays Charlie", () => {
    const balances = calculateBalances([dinner]);
    expect(toRecord(balances)).toEqual({
      alice: -40_000,
      bob: -10_000,
      charlie: 90_000,
      david: -40_000,
    });
    expect(simplifyDebts(balances)).toEqual([
      { fromUserId: "alice", toUserId: "charlie", amount: 40_000 },
      { fromUserId: "david", toUserId: "charlie", amount: 40_000 },
      { fromUserId: "bob", toUserId: "charlie", amount: 10_000 },
    ]);
    const after = applyConfirmedSettlements(balances, [
      {
        id: "1",
        fromUserId: "alice",
        toUserId: "charlie",
        amount: 40_000,
        status: "confirmed",
      },
    ]);
    expect(toRecord(after)).toEqual({
      alice: 0,
      bob: -10_000,
      charlie: 50_000,
      david: -40_000,
    });
  });

  it("rejects payers that do not cover the total", () => {
    expect(() =>
      validateExpense({ ...dinner, payers: dinner.payers.slice(1) }),
    ).toThrow(PayerTotalMismatchError);
  });
});
