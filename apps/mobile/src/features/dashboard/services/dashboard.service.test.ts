import { describe, expect, it, vi } from "vitest";
import { formatRupees } from "@/features/dashboard/utils/dashboard.formatters";
import { calculateDashboardTotals } from "@/features/dashboard/utils/dashboard.calculations";
import { fetchDashboard } from "./dashboard.service";

const { fetchUserGroups, fetchExpensesForGroups, fetchPaymentsForGroups } = vi.hoisted(() => ({
  fetchUserGroups: vi.fn(),
  fetchExpensesForGroups: vi.fn(),
  fetchPaymentsForGroups: vi.fn(),
}));
vi.mock("@/services/groups/group.service", () => ({ fetchUserGroups }));
vi.mock("@/services/expenses/expense.repository", () => ({ fetchExpensesForGroups }));
vi.mock("@/services/settlements/payment.repository", () => ({ fetchPaymentsForGroups }));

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
  it("nets debts within a group, keeps groups apart and reads everything in one batch", async () => {
    fetchUserGroups.mockResolvedValue([trip, home].map((id) => ({ group: { id, name: id === trip ? "Trip" : "Home" }, memberCount: 3 })));
    fetchExpensesForGroups.mockResolvedValue([
      expense(trip, me, asha, 1000, "2026-01-05"),
      expense(trip, asha, me, 1000, "2026-01-04"),
      expense(home, ravi, me, 700, "2026-01-03"),
    ]);
    fetchPaymentsForGroups.mockResolvedValue([
      payment(home, me, ravi, 200, "confirmed", "2026-01-06"),
      payment(home, me, ravi, 500, "pending", "2026-01-07"),
      payment(trip, asha, ravi, 50, "confirmed", "2026-01-02"),
    ]);

    const dashboard = await fetchDashboard(me);

    expect(dashboard).toMatchObject({ balance: -500, owe: 500, owed: 0 });
    expect(dashboard.groups.map(({ balance, lastActivityAt }) => ({ balance, lastActivityAt }))).toEqual([
      { balance: 0, lastActivityAt: "2026-01-05" },
      { balance: -500, lastActivityAt: "2026-01-06" },
    ]);
    // My payment reduces my debt, and a payment between two other people does not change my balance.
    expect(dashboard.activities.map(({ amount, groupName }) => [amount, groupName])).toEqual([
      [200, "Home"], [1000, "Trip"], [-1000, "Trip"], [-700, "Home"], [0, "Trip"],
    ]);
    expect(fetchExpensesForGroups).toHaveBeenCalledTimes(1);
    expect(fetchPaymentsForGroups).toHaveBeenCalledTimes(1);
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
