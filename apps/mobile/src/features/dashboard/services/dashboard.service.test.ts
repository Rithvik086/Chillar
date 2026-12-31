import { describe, expect, it, vi } from "vitest";
import { formatDate, formatRupees } from "@/features/dashboard/utils/dashboard.formatters";
import { calculateDashboardTotals } from "@/features/dashboard/utils/dashboard.calculations";
import { fetchDashboard } from "./dashboard.service";

const { fetchGroupSummaries, fetchExpensePage, fetchPaymentPage, fetchProfileNames } = vi.hoisted(() => ({
  fetchGroupSummaries: vi.fn(),
  fetchExpensePage: vi.fn(),
  fetchPaymentPage: vi.fn(),
  fetchProfileNames: vi.fn(),
}));
vi.mock("@/services/groups/group.service", () => ({ fetchGroupSummaries }));
vi.mock("@/services/expenses/expense.repository", () => ({ fetchExpensePage }));
vi.mock("@/services/settlements/payment.repository", () => ({ fetchPaymentPage }));
vi.mock("@/services/profiles/profile.service", () => ({ fetchProfileNames }));
vi.mock("@/utils/supabase", () => ({ supabase: {} }));

const me = "11111111-1111-4111-8111-111111111111";
const asha = "22222222-2222-4222-8222-222222222222";
const ravi = "33333333-3333-4333-8333-333333333333";
const trip = "44444444-4444-4444-8444-444444444444";
const home = "55555555-5555-4555-8555-555555555555";

let nextId = 0;
const newId = () => `00000000-0000-4000-8000-${String((nextId += 1)).padStart(12, "0")}`;

function expense(groupId: string, payer: string, debtor: string, amount: number, createdAt: string) {
  const id = newId();
  return {
    id, groupId, createdAt, description: "Dinner",
    core: {
      id, groupId, totalAmount: amount, currency: "INR", status: "active",
      payers: [{ userId: payer, amountPaid: amount }],
      splits: [{ userId: debtor, amountOwed: amount }],
    },
  };
}

function payment(group_id: string, from_user_id: string, to_user_id: string, amount_paise: number, status: string, created_at: string) {
  return { id: newId(), group_id, from_user_id, to_user_id, amount_paise, status, created_at, created_by: from_user_id, currency: "INR", note: null };
}

describe("calculateDashboardTotals", () => {
  it("adds up groups with a debt and groups with a credit separately", () => {
    expect(calculateDashboardTotals([500, -200, 0, 300])).toEqual({ balance: 600, owe: 200, owed: 800 });
  });

  it("is all zeroes, never -0, without balances", () => {
    expect(calculateDashboardTotals([])).toEqual({ balance: 0, owe: 0, owed: 0 });
    expect(calculateDashboardTotals([0])).toEqual({ balance: 0, owe: 0, owed: 0 });
  });
});

describe("fetchDashboard", () => {
  it("adds up the group balances and merges the newest expenses and payments", async () => {
    const summary = (id: string, name: string, balance: number) => ({ group: { id, name }, memberCount: 3, balance, lastActivityAt: "2026-01-06" });
    fetchGroupSummaries.mockResolvedValue([summary(trip, "Trip", 300), summary(home, "Home", -500)]);
    fetchExpensePage.mockResolvedValue({ nextCursor: null, items: [
      expense(trip, me, asha, 1000, "2026-01-05"),
      expense(trip, asha, me, 1000, "2026-01-04"),
      expense(home, ravi, me, 700, "2026-01-03"),
    ] });
    fetchPaymentPage.mockResolvedValue({ nextCursor: null, items: [
      payment(home, me, ravi, 200, "confirmed", "2026-01-06"),
      payment(trip, asha, ravi, 50, "confirmed", "2026-01-02"),
    ] });

    fetchProfileNames.mockResolvedValue(new Map([[me, "Meera"], [asha, "Asha"], [ravi, "Ravi"]]));

    const dashboard = await fetchDashboard(me);

    expect(dashboard).toMatchObject({ balance: -200, owe: 500, owed: 300 });
    // My payment reduces my debt, and a payment between two other people does not change my balance.
    expect(dashboard.activities.map(({ amount, groupName }) => [amount, groupName])).toEqual([
      [200, "Home"], [1000, "Trip"], [-1000, "Trip"], [-700, "Home"], [0, "Trip"],
    ]);
    expect(dashboard.activities.map(({ detail }) => detail)).toEqual([
      "You paid Ravi", "Paid by you", "Paid by Asha", "Paid by Ravi", "Asha paid Ravi",
    ]);
    expect(fetchExpensePage).toHaveBeenCalledWith([trip, home], { limit: 5 });
    expect(fetchPaymentPage).toHaveBeenCalledWith([trip, home], { limit: 5, status: "confirmed" });
  });
});

describe("formatDate", () => {
  it("shows the year only for other years", () => {
    const now = new Date("2026-06-15T12:00:00Z");
    expect(formatDate("2026-03-04T10:00:00Z", now)).toBe("4 Mar");
    expect(formatDate("2025-03-04T10:00:00Z", now)).toBe("4 Mar 2025");
  });
});

describe("formatRupees", () => {
  it("uses Indian grouping and shows either no paise or two digits", () => {
    expect(formatRupees(12_345_600)).toBe("₹1,23,456");
    expect(formatRupees(125_050)).toBe("₹1,250.50");
    expect(formatRupees(-5, true)).toBe("-₹0.05");
    expect(formatRupees(100, true)).toBe("+₹1");
  });
});
