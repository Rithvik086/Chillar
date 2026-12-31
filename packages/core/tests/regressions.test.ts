import { describe, expect, it } from "vitest";
import {
  applyConfirmedSettlements,
  calculateBalances,
  simplifyDebts,
  splitByPercentage,
  splitByShares,
  splitEqually,
  type Balances,
  type Expense,
  type ProposedSettlement,
} from "../src";

const expense = (
  id: string,
  payer: string,
  amount: number,
  splits: Record<string, number>,
  status?: Expense["status"],
): Expense => ({
  id,
  totalAmount: amount,
  currency: "INR",
  status,
  payers: [{ userId: payer, amountPaid: amount }],
  splits: Object.entries(splits).map(([userId, amountOwed]) => ({
    userId,
    amountOwed,
  })),
});
const payment = (
  id: string,
  fromUserId: string,
  toUserId: string,
  amount: number,
): ProposedSettlement => ({
  id,
  fromUserId,
  toUserId,
  amount,
  status: "confirmed",
});
const toRecord = (balances: Balances) =>
  Object.fromEntries(balances.map(({ userId, balance }) => [userId, balance]));
const sum = (values: readonly number[]) =>
  values.reduce((total, value) => total + value, 0);

describe("financial regressions", () => {
  it("handles a participant whose share is zero", () => {
    const balances = calculateBalances([
      expense("1", "a", 100, { a: 0, b: 100, c: 0 }),
    ]);
    expect(toRecord(balances)).toEqual({ a: 100, b: -100, c: 0 });
    expect(balances.some(({ balance }) => Object.is(balance, -0))).toBe(false);
  });

  it("applies two separate payments of the same amount between the same people", () => {
    const balances = [
      { userId: "a", balance: 1000 },
      { userId: "b", balance: -1000 },
    ];
    expect(
      toRecord(
        applyConfirmedSettlements(balances, [
          payment("1", "b", "a", 200),
          payment("2", "b", "a", 200),
        ]),
      ),
    ).toEqual({ a: 600, b: -600 });
  });

  it("turns an overpayment into a balance in the other direction", () => {
    const balances = [
      { userId: "a", balance: 100 },
      { userId: "b", balance: -100 },
    ];
    expect(
      toRecord(
        applyConfirmedSettlements(balances, [payment("1", "b", "a", 150)]),
      ),
    ).toEqual({ a: -50, b: 50 });
  });

  it("keeps a payment when the expense it settled is voided", () => {
    const balances = calculateBalances([
      expense("1", "a", 200, { b: 200 }, "voided"),
    ]);
    expect(
      toRecord(
        applyConfirmedSettlements(balances, [payment("1", "b", "a", 200)]),
      ),
    ).toEqual({ a: -200, b: 200 });
  });

  it("never charges a leftover paisa to someone at 0%", () => {
    expect(
      splitByPercentage(100, [
        { userId: "z", percentage: "0" },
        { userId: "x", percentage: "33.33" },
        { userId: "y", percentage: "66.67" },
      ]),
    ).toEqual([
      { userId: "z", amountOwed: 0 },
      { userId: "x", amountOwed: 34 },
      { userId: "y", amountOwed: 66 },
    ]);
  });

  it("suggests the same settlements whatever order balances arrive in", () => {
    const balances = [
      { userId: "a", balance: -5 },
      { userId: "b", balance: -5 },
      { userId: "c", balance: 4 },
      { userId: "d", balance: 6 },
    ];
    expect(simplifyDebts([...balances].reverse())).toEqual(
      simplifyDebts(balances),
    );
  });
});

describe("financial invariants over generated data", () => {
  // Small seeded generator, so a failure can be reproduced.
  let state = 20261225;
  const random = (max: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state % max;
  };
  const users = Array.from({ length: 8 }, (_, index) => `user-${index}`);

  it("conserves money through splits, balances, payments and suggestions", () => {
    for (let round = 0; round < 500; round += 1) {
      const expenses = Array.from(
        { length: 1 + random(8) },
        (_, index): Expense => {
          const total = 1 + random(1_000_000);
          const people = users.slice(0, 1 + random(users.length));
          const first = random(10_001);
          const splits = [
            () => splitEqually(total, people),
            () =>
              splitByShares(
                total,
                people.map((userId) => ({ userId, shares: 1 + random(9) })),
              ),
            () =>
              splitByPercentage(total, [
                { userId: users[0], percentage: (first / 100).toFixed(2) },
                {
                  userId: users[1],
                  percentage: ((10_000 - first) / 100).toFixed(2),
                },
              ]),
          ][random(3)]();
          expect(sum(splits.map(({ amountOwed }) => amountOwed))).toBe(total);
          const paidByFirst = 1 + random(total);
          const payers = [
            { userId: users[7], amountPaid: paidByFirst },
            { userId: users[6], amountPaid: total - paidByFirst },
          ].filter(({ amountPaid }) => amountPaid > 0);
          return {
            id: `${round}-${index}`,
            totalAmount: total,
            currency: "INR",
            payers,
            splits,
            status: random(5) === 0 ? "voided" : "active",
          };
        },
      );
      const payments = Array.from({ length: random(6) }, (_, index) =>
        payment(
          `${round}-${index}`,
          users[random(4)],
          users[4 + random(4)],
          1 + random(500_000),
        ),
      );
      const settled = applyConfirmedSettlements(
        calculateBalances(expenses),
        payments,
      );
      expect(sum(settled.map(({ balance }) => balance))).toBe(0);

      const afterSuggestions = applyConfirmedSettlements(
        settled,
        simplifyDebts(settled).map((debt, index) =>
          payment(
            `suggested-${index}`,
            debt.fromUserId,
            debt.toUserId,
            debt.amount,
          ),
        ),
      );
      expect(afterSuggestions.every(({ balance }) => balance === 0)).toBe(true);
    }
  });
});
