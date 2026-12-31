import { describe, expect, it, vi } from "vitest";
import type { ExpenseReadModel } from "@/services/expenses/expense.types";
import type { PaymentRow } from "@/services/settlements/payment.repository";
import {
  computeGroupBalances,
  fetchGroupBalances,
  paymentImpactForUser,
} from "./balance.service";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/utils/supabase", () => ({ supabase: { rpc } }));

const groupId = "11111111-1111-4111-8111-111111111111";
const payerA = "22222222-2222-4222-8222-222222222222";
const payerB = "33333333-3333-4333-8333-333333333333";
const participantA = "44444444-4444-4444-8444-444444444444";
const participantB = "55555555-5555-4555-8555-555555555555";

const expense = (
  payers: { userId: string; amountPaid: number }[],
  splits: { userId: string; amountOwed: number }[],
  status: "active" | "voided" = "active",
) =>
  ({
    core: {
      id: crypto.randomUUID(),
      groupId,
      totalAmount: 1000,
      currency: "INR" as const,
      payers,
      splits,
      status,
    },
  }) as unknown as ExpenseReadModel;

function payment(
  from_user_id: string,
  to_user_id: string,
  amount_paise: number,
  status: string,
) {
  return {
    id: crypto.randomUUID(),
    group_id: groupId,
    from_user_id,
    to_user_id,
    amount_paise,
    currency: "INR",
    method: "upi",
    status,
    note: null,
    created_by: from_user_id,
    confirmed_at: status === "confirmed" ? "2026-01-01T00:00:00Z" : null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    client_request_id: null,
  };
}

describe("computeGroupBalances", () => {
  it("calculates multiple payer balances with unequal splits", () => {
    const expenses = [
      expense(
        [
          { userId: payerA, amountPaid: 600 },
          { userId: payerB, amountPaid: 400 },
        ],
        [
          { userId: participantA, amountOwed: 700 },
          { userId: participantB, amountOwed: 300 },
        ],
      ),
    ];
    const payments: PaymentRow[] = [];
    const result = computeGroupBalances(groupId, expenses, payments);
    expect(result.balances).toEqual([
      { userId: payerA, balance: 600 },
      { userId: payerB, balance: 400 },
      { userId: participantA, balance: -700 },
      { userId: participantB, balance: -300 },
    ]);
  });

  it("calculates equal split balances", () => {
    const expenses = [
      expense(
        [{ userId: payerA, amountPaid: 1000 }],
        [
          { userId: participantA, amountOwed: 500 },
          { userId: participantB, amountOwed: 500 },
        ],
      ),
    ];
    const payments: PaymentRow[] = [];
    const result = computeGroupBalances(groupId, expenses, payments);
    expect(result.balances).toEqual([
      { userId: payerA, balance: 1000 },
      { userId: participantA, balance: -500 },
      { userId: participantB, balance: -500 },
    ]);
  });

  it("applies confirmed settlements and excludes pending, rejected, and cancelled payments", () => {
    const expenses = [
      expense(
        [{ userId: payerA, amountPaid: 1000 }],
        [{ userId: participantA, amountOwed: 1000 }],
      ),
    ];
    const payments = [
      payment(participantA, payerA, 400, "confirmed"),
      payment(participantA, payerA, 100, "pending"),
      payment(participantA, payerA, 100, "rejected"),
      payment(participantA, payerA, 100, "cancelled"),
    ];
    const result = computeGroupBalances(groupId, expenses, payments);
    expect(result.balances).toEqual([
      { userId: payerA, balance: 600 },
      { userId: participantA, balance: -600 },
    ]);
  });

  it("simplifies debts and excludes voided expenses", () => {
    const expenses = [
      expense(
        [{ userId: payerA, amountPaid: 1000 }],
        [{ userId: participantA, amountOwed: 1000 }],
      ),
      expense(
        [{ userId: payerB, amountPaid: 1000 }],
        [{ userId: participantB, amountOwed: 1000 }],
        "voided",
      ),
    ];
    const payments: PaymentRow[] = [];
    const result = computeGroupBalances(groupId, expenses, payments);
    expect(result.debts).toEqual([
      { fromUserId: participantA, toUserId: payerA, amount: 1000 },
    ]);
  });

  it("rejects unsafe payment paise values", () => {
    const expenses: ExpenseReadModel[] = [];
    const payments = [
      payment(participantA, payerA, Number.MAX_SAFE_INTEGER + 1, "confirmed"),
    ];
    expect(() => computeGroupBalances(groupId, expenses, payments)).toThrow();
  });

  it("keeps a group readable after equal repeated payments and an overpayment", () => {
    const expenses = [
      expense(
        [{ userId: payerA, amountPaid: 1000 }],
        [{ userId: participantA, amountOwed: 1000 }],
      ),
    ];
    const payments = [
      payment(participantA, payerA, 400, "confirmed"),
      payment(participantA, payerA, 400, "confirmed"),
      payment(participantA, payerA, 400, "confirmed"),
    ];
    const { balances, debts } = computeGroupBalances(
      groupId,
      expenses,
      payments,
    );
    expect(balances).toEqual([
      { userId: payerA, balance: -200 },
      { userId: participantA, balance: 200 },
    ]);
    expect(debts).toEqual([
      { fromUserId: payerA, toUserId: participantA, amount: 200 },
    ]);
  });

  it("applies a payment to someone who has no active expenses", () => {
    const expenses: ExpenseReadModel[] = [];
    const payments = [payment(participantA, payerA, 300, "confirmed")];
    const { balances } = computeGroupBalances(groupId, expenses, payments);
    expect(balances).toEqual([
      { userId: participantA, balance: 300 },
      { userId: payerA, balance: -300 },
    ]);
  });
});

describe("fetchGroupBalances", () => {
  const returns = (...balances: number[]) =>
    rpc.mockResolvedValue({
      data: balances.map((balance_paise, index) => ({
        user_id: [payerA, payerB, participantA][index],
        balance_paise,
      })),
      error: null,
    });

  it("adds suggestions to the balances the database derived", async () => {
    returns(700, 0, -700);
    await expect(fetchGroupBalances(groupId)).resolves.toEqual({
      balances: [
        { userId: payerA, balance: 700 },
        { userId: payerB, balance: 0 },
        { userId: participantA, balance: -700 },
      ],
      debts: [{ fromUserId: participantA, toUserId: payerA, amount: 700 }],
    });
  });

  it("refuses balances that do not add up to zero", async () => {
    returns(700, 0, -600);
    await expect(fetchGroupBalances(groupId)).rejects.toMatchObject({
      kind: "invalid_data",
    });
  });

  it("reports why access was refused", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: "42501", message: "no", details: "not_member" },
    });
    await expect(fetchGroupBalances(groupId)).rejects.toMatchObject({
      kind: "permission",
      reason: "not_member",
    });
  });
});

describe("paymentImpactForUser", () => {
  it("matches the effect of the payment on each person's balance", () => {
    const confirmed = payment(participantA, payerA, 400, "confirmed");
    expect(paymentImpactForUser(confirmed, participantA)).toBe(400);
    expect(paymentImpactForUser(confirmed, payerA)).toBe(-400);
    expect(paymentImpactForUser(confirmed, payerB)).toBe(0);
    expect(
      paymentImpactForUser(
        payment(participantA, payerA, 400, "pending"),
        participantA,
      ),
    ).toBe(0);
  });
});
