import { describe, expect, it } from "vitest";
import { readUpiOutcome, upiLink } from "./upi";

describe("the link to a UPI app", () => {
  const link = (changes = {}) =>
    upiLink({
      upiId: "kabir.s@okaxis",
      name: "Kabir & Sons",
      amountPaise: 50_005,
      note: "",
      ...changes,
    });

  it("fills in who, how much and why, and nothing meant for shops", () => {
    expect(link()).toBe(
      "upi://pay?pa=kabir.s@okaxis&pn=Kabir%20%26%20Sons&am=500.05&cu=INR&tn=Chillar",
    );
    expect(new URL(link({ name: "कबीर" })).searchParams.get("pn")).toBe("कबीर");
  });

  it("always writes two decimals, also for large amounts", () => {
    for (const [amountPaise, text] of [
      [1, "0.01"],
      [100, "1.00"],
      [100_000_000_000, "1000000000.00"],
    ] as const)
      expect(new URL(link({ amountPaise })).searchParams.get("am")).toBe(text);
  });

  it("keeps the note plain and short", () => {
    const note = (text: string) =>
      new URL(link({ note: text })).searchParams.get("tn");
    expect(note("Goa: cab & dinner!")).toBe("Goa cab dinner");
    expect(note("🎉")).toBe("Chillar");
    expect(note("a".repeat(80))).toHaveLength(50);
  });
});

describe("the answer of a UPI app", () => {
  it.each([
    [{ response: "txnId=1&responseCode=00&Status=SUCCESS&txnRef=" }, "success"],
    [{ response: "Status=Submitted&txnId=1" }, "submitted"],
    [{ response: "txnId=&status=FAILURE" }, "failure"],
    [{ Status: "SUCCESS" }, "success"],
    [{ response: "txnStatus=SUCCESS" }, "unknown"],
    [{ response: null }, "unknown"],
    [{}, "unknown"],
    [undefined, "unknown"],
    ["Status=SUCCESS", "unknown"],
  ])("reads %j as %s", (extra, outcome) => {
    expect(readUpiOutcome(extra)).toBe(outcome);
  });
});
