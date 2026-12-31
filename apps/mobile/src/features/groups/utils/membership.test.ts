import { describe, expect, it } from "vitest";
import { leaveBlocker } from "./membership";

describe("leaveBlocker", () => {
  it.each([
    [-50_000, false, null, "You owe ₹500. Settle up before you leave."],
    [
      50_000,
      true,
      "Kabir",
      "Kabir is owed ₹500. Settle up before you remove them.",
    ],
    [
      0,
      true,
      null,
      "A payment to or from you is still waiting to be confirmed.",
    ],
    [0, false, "Kabir", null],
  ])("with a balance of %i", (balance, isPending, name, message) =>
    expect(leaveBlocker(balance, isPending, name)).toBe(message),
  );
});
