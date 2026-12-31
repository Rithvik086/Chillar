import { describe, expect, it } from "vitest";
import { advanceReceived, settleUpPosition } from "./settle-up";

const balances = (entries: Record<string, number>) =>
  Object.entries(entries).map(([userId, balance]) => ({ userId, balance }));

describe("settleUpPosition", () => {
  it("suggests what the user owes, and allows paying anyone who is owed", () => {
    const position = settleUpPosition(
      balances({ me: -500, asha: 700, ravi: 300, dev: -500 }),
      [],
      "me",
    );
    expect(
      [...position.suggested].reduce((sum, [, amount]) => sum + amount, 0),
    ).toBe(500);
    expect(position.owedTo("asha")).toBe(500);
    expect(position.owedTo("ravi")).toBe(300);
    expect(position.owedTo("dev")).toBe(0);
  });

  it("does not ask for a debt again while its payment waits for confirmation", () => {
    const position = settleUpPosition(
      balances({ me: -500, asha: 500 }),
      [{ toUserId: "asha", amount: 500 }],
      "me",
    );
    expect(position.suggested.size).toBe(0);
    expect(position.owedTo("asha")).toBe(0);
    expect(
      settleUpPosition(
        balances({ me: -500, asha: 500 }),
        [{ toUserId: "asha", amount: 200 }],
        "me",
      ).owedTo("asha"),
    ).toBe(300);
  });

  it("says nothing is owed when the user is settled, is owed, or has no records", () => {
    expect(
      settleUpPosition(balances({ me: 0, asha: 0 }), [], "me").owedTo("asha"),
    ).toBe(0);
    expect(
      settleUpPosition(balances({ me: 500, asha: -500 }), [], "me").owedTo(
        "asha",
      ),
    ).toBe(0);
    expect(settleUpPosition([], [], "me").owedTo("asha")).toBe(0);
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
