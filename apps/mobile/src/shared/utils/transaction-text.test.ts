import { describe, expect, it } from "vitest";
import { describePayers, describePayment } from "./transaction-text";

const names = new Map([["me", "Asha"], ["bob", "Bob"], ["carol", "Carol"]]);
const payers = (...ids: string[]) => ids.map((userId) => ({ userId }));

describe("describePayers", () => {
  it("names who paid, and says when the reader was only one of them", () => {
    expect(describePayers(payers("me"), "me", names)).toBe("Paid by you");
    expect(describePayers(payers("bob"), "me", names)).toBe("Paid by Bob");
    expect(describePayers(payers("bob", "me"), "me", names)).toBe("Paid by you and Bob");
    expect(describePayers(payers("bob", "carol", "me"), "me", names)).toBe("Paid by you and 2 others");
    expect(describePayers(payers("unknown"), "me", names)).toBe("Paid by a group member");
  });
});

describe("describePayment", () => {
  it("says who paid whom", () => {
    expect(describePayment({ from_user_id: "me", to_user_id: "bob" }, "me", names)).toBe("You paid Bob");
    expect(describePayment({ from_user_id: "bob", to_user_id: "me" }, "me", names)).toBe("Bob paid you");
    expect(describePayment({ from_user_id: "bob", to_user_id: "carol" }, "me", names)).toBe("Bob paid Carol");
    expect(describePayment({ from_user_id: "gone", to_user_id: "me" }, "me", names)).toBe("A group member paid you");
  });
});
