import { simplifyDebts } from "@chillar/core";
import { describe, expect, it } from "vitest";
import { listRecipients, overpaymentWarning } from "./settle-up";

const members = [{ userId: "asha", name: "Asha" }, { userId: "me", name: "Me" }, { userId: "bob", name: "Bob" }, { userId: "carol", name: "Carol" }];
const balances = (me: number, bob: number, carol = 0) => [
  { userId: "asha", balance: 0 - me - bob - carol }, { userId: "me", balance: me }, { userId: "bob", balance: bob }, { userId: "carol", balance: carol },
];
const recipient = (all: ReturnType<typeof balances>, id: string) =>
  listRecipients(members, simplifyDebts(all), "me").find(({ userId }) => userId === id)!;

describe("listRecipients", () => {
  it("puts the people the user owes first and leaves the user out", () => {
    const debts = simplifyDebts(balances(-700, 200, 500));
    expect(listRecipients(members, debts, "me").map(({ userId, owed }) => [userId, owed])).toEqual([
      ["carol", 500], ["bob", 200], ["asha", 0],
    ]);
  });
});

describe("overpaymentWarning", () => {
  it("says nothing when paying what is owed or less", () => {
    const all = balances(-50_000, 50_000);
    expect(overpaymentWarning(all, "me", recipient(all, "bob"), 50_000)).toBeNull();
    expect(overpaymentWarning(all, "me", recipient(all, "bob"), 100)).toBeNull();
    expect(overpaymentWarning(all, "me", recipient(all, "bob"), Number.NaN)).toBeNull();
  });

  it("explains who will owe whom after paying without owing", () => {
    const all = balances(0, 0);
    expect(overpaymentWarning(all, "me", recipient(all, "bob"), 50_000)).toBe(
      "You don't owe Bob anything. After this is confirmed, Bob will owe you ₹500.");
  });

  it("explains the excess after paying too much", () => {
    const all = balances(-50_000, 50_000);
    expect(overpaymentWarning(all, "me", recipient(all, "bob"), 60_000)).toBe(
      "You owe Bob ₹500, so this is ₹100 more. After this is confirmed, Bob will owe you ₹100.");
  });

  it("does not claim the recipient will owe the user when they will not", () => {
    // Bob is owed money by Asha, so receiving some from the user only settles part of that.
    const all = balances(0, 80_000);
    expect(overpaymentWarning(all, "me", recipient(all, "bob"), 30_000)).toBe("You don't owe Bob anything.");
  });
});
