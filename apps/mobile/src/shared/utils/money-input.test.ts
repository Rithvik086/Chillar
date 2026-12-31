import { describe, expect, it } from "vitest";
import { parseRupees, toRupeesInput } from "./money-input";

describe("parseRupees", () => {
  it("reads amounts the way people type them", () => {
    expect(["1250", "1,250", "₹1,23,456.50", " 99.5 ", "12.", ".5"].map(parseRupees)).toEqual([
      125_000, 125_000, 12_345_650, 9_950, 1_200, 50,
    ]);
  });

  it("refuses unclear amounts instead of guessing", () => {
    expect(["", "12,50", "1.234", "-5", "abc", ".", "1e3"].map(parseRupees)).toEqual(Array(7).fill(null));
  });

  it("round-trips through the text put in an input", () => {
    for (const paise of [5, 100, 125_050, 12_345_600]) expect(parseRupees(toRupeesInput(paise))).toBe(paise);
  });
});
