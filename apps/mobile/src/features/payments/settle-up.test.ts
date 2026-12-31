import { describe, expect, it } from "vitest";
import { advanceReceived, settleUpPosition } from "./settle-up";

const balances = (entries: Record<string, number>) =>
  Object.entries(entries).map(([userId, balance]) => ({ userId, balance }));

const unconfirmed = (fromUserId: string, toUserId: string, amount: number) => ({
  fromUserId,
  toUserId,
  amount,
});

describe("settleUpPosition", () => {
  it("suggests what the user owes, and allows paying anyone who is owed", () => {
    const position = settleUpPosition(
      balances({ me: -500, asha: 700, ravi: 300, dev: -500 }),
      [],
      "me",
      "paid",
    );
    expect(
      [...position.suggested].reduce((sum, [, amount]) => sum + amount, 0),
    ).toBe(500);
    expect(position.owedWith("asha")).toBe(500);
    expect(position.owedWith("ravi")).toBe(300);
    expect(position.owedWith("dev")).toBe(0);
  });

  it("suggests what others owe the user when they got paid", () => {
    const position = settleUpPosition(
      balances({ me: 500, asha: 200, ravi: -100, dev: -600 }),
      [],
      "me",
      "received",
    );
    expect(
      [...position.suggested].reduce((sum, [, amount]) => sum + amount, 0),
    ).toBe(500);
    expect(position.owedWith("dev")).toBe(500);
    expect(position.owedWith("ravi")).toBe(100);
    expect(position.owedWith("asha")).toBe(0);
  });

  it("does not ask for a debt again while its payment waits for confirmation", () => {
    const debts = balances({ me: -500, asha: 500 });
    const all = settleUpPosition(
      debts,
      [unconfirmed("me", "asha", 500)],
      "me",
      "paid",
    );
    expect(all.suggested.size).toBe(0);
    expect(all.owedWith("asha")).toBe(0);
    const received = settleUpPosition(
      debts,
      [unconfirmed("me", "asha", 200)],
      "asha",
      "received",
    );
    expect(received.owedWith("me")).toBe(300);
  });

  it("ignores unconfirmed payments in the other direction", () => {
    const position = settleUpPosition(
      balances({ me: 500, asha: -500 }),
      [unconfirmed("asha", "me", 800)],
      "me",
      "paid",
    );
    expect(position.suggested.size).toBe(0);
    expect(position.owedWith("asha")).toBe(0);
  });

  it("says nothing is owed when the user is settled, on the other side, or has no records", () => {
    for (const [entries, direction] of [
      [{ me: 0, asha: 0 }, "paid"],
      [{ me: 500, asha: -500 }, "paid"],
      [{ me: -500, asha: 500 }, "received"],
      [{}, "received"],
    ] as const)
      expect(
        settleUpPosition(balances(entries), [], "me", direction).owedWith(
          "asha",
        ),
      ).toBe(0);
  });
});

describe("advanceReceived", () => {
  it.each([
    [500, 0, 500],
    [500, -100, 500],
    [500, 200, 300],
    [500, 500, 0],
    [500, 900, 0],
  ])("of %i with a balance of %i is %i", (amount, balance, advance) =>
    expect(advanceReceived(amount, balance)).toBe(advance),
  );
});
