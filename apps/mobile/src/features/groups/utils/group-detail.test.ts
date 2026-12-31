import { describe, expect, it, vi } from "vitest";
import { expenseImpactForUser } from "@/services/balances/balance.service";
import {
  buildExpenseItems,
  buildPaymentItems,
  groupByMonth,
  sortDebts,
} from "./group-detail";

vi.mock("@/utils/supabase", () => ({ supabase: {} }));

const userId = "11111111-1111-4111-8111-111111111111";
const otherUserId = "22222222-2222-4222-8222-222222222222";

function expense(status: "active" | "voided" = "active") {
  return {
    id: "33333333-3333-4333-8333-333333333333",
    groupId: "44444444-4444-4444-8444-444444444444",
    description: "Dinner",
    notes: null,
    receiptPath: null,
    createdBy: userId,
    createdAt: "2026-01-02T00:00:00Z",
    updatedAt: "2026-01-02T00:00:00Z",
    voidedAt: status === "voided" ? "2026-01-03T00:00:00Z" : null,
    voidedBy: status === "voided" ? userId : null,
    split: {
      type: "equal" as const,
      participants: [{ userId }, { userId: otherUserId }],
    },
    core: {
      id: "33333333-3333-4333-8333-333333333333",
      groupId: "44444444-4444-4444-8444-444444444444",
      totalAmount: 1000,
      currency: "INR" as const,
      payers: [{ userId, amountPaid: 1000 }],
      splits: [
        { userId, amountOwed: 500 },
        { userId: otherUserId, amountOwed: 500 },
      ],
      status,
    },
  };
}

const strangerId = "66666666-6666-4666-8666-666666666666";
const people = new Map([[otherUserId, { name: "Kabir", avatarUrl: null }]]);

function payment(status: string, from = userId, to = otherUserId) {
  return {
    id: "55555555-5555-4555-8555-555555555555",
    group_id: "44444444-4444-4444-8444-444444444444",
    amount_paise: 400,
    client_request_id: null,
    confirmed_at: null,
    created_at: "2026-01-04T00:00:00Z",
    created_by: from,
    currency: "INR",
    from_user_id: from,
    method: "upi",
    note: " ",
    status,
    to_user_id: to,
    updated_at: "2026-01-04T00:00:00Z",
  };
}

describe("expense items", () => {
  it("calculates a user's impact from payers and splits, not paid_by", () => {
    expect(expenseImpactForUser(expense(), userId)).toBe(500);
  });

  it("says who paid and what it means for the user", () => {
    const itemFor = (id: string) =>
      buildExpenseItems([expense()], id, people)[0];
    expect(itemFor(userId)).toMatchObject({
      detail: "You paid ₹10",
      impactPaise: 500,
      impactLabel: "You lent",
    });
    expect(itemFor(otherUserId)).toMatchObject({
      detail: "A group member paid ₹10",
      impactPaise: -500,
      impactLabel: "You borrowed",
    });
    expect(itemFor(strangerId)).toMatchObject({
      impactPaise: 0,
      impactLabel: "Not involved",
    });
  });

  it("leaves out deleted expenses", () => {
    expect(buildExpenseItems([expense("voided")], userId, people)).toEqual([]);
  });
});

describe("payment items", () => {
  const itemOf = (...details: Parameters<typeof payment>) =>
    buildPaymentItems([payment(...details)], userId, people)[0];

  it("names both people from the user's point of view", () => {
    expect(itemOf("confirmed")).toMatchObject({
      title: "You paid Kabir",
      direction: "out",
      statusLabel: null,
      note: null,
    });
    expect(itemOf("confirmed", otherUserId, userId)).toMatchObject({
      title: "Kabir paid you",
      direction: "in",
    });
    expect(itemOf("confirmed", otherUserId, strangerId)).toMatchObject({
      title: "Kabir paid a group member",
      direction: null,
    });
  });

  it("says when a payment does not count", () => {
    expect(itemOf("pending")).toMatchObject({
      statusLabel: "Waiting",
      isDropped: false,
    });
    expect(itemOf("rejected")).toMatchObject({
      statusLabel: "Not received",
      isDropped: true,
    });
  });
});

describe("who owes whom", () => {
  it("separates the user's own debts from those between others", () => {
    const debts = [
      { fromUserId: "me", toUserId: "asha", amount: 300 },
      { fromUserId: "dev", toUserId: "asha", amount: 200 },
    ];
    expect(sortDebts(debts, "me")).toEqual({
      youOwe: [{ userId: "asha", amount: 300 }],
      owedToYou: [],
      betweenOthers: [debts[1]],
    });
    expect(sortDebts(debts, "asha")).toEqual({
      youOwe: [],
      owedToYou: [
        { userId: "me", amount: 300 },
        { userId: "dev", amount: 200 },
      ],
      betweenOthers: [],
    });
  });
});

describe("months", () => {
  it("keep the order, and tell the same month of two years apart", () => {
    const dates = ["2026-12-20", "2026-12-02", "2026-11-15", "2025-12-15"];
    expect(
      groupByMonth(
        dates.map((date) => ({ createdAt: `${date}T12:00:00Z` })),
      ).map(({ month, items }) => [month, items.length]),
    ).toEqual([
      ["December 2026", 2],
      ["November 2026", 1],
      ["December 2025", 1],
    ]);
  });
});
