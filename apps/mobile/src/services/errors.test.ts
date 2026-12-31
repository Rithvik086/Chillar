import { InvalidSettlementError } from "@chillar/core";
import { describe, expect, it } from "vitest";
import { mapServiceError, ServiceError } from "./errors";

describe("mapServiceError", () => {
  it.each([
    [
      { code: "P0001", message: "x", details: "unsettled_balance" },
      "conflict",
      "unsettled_balance",
    ],
    [
      { code: "42501", message: "x", details: "not_admin" },
      "permission",
      "not_admin",
    ],
    [
      { code: "42501", message: "permission denied for table groups" },
      "permission",
      undefined,
    ],
    [{ code: "PGRST301", message: "JWT expired" }, "authentication", undefined],
    [{ code: "P0002", message: "Expense not found" }, "not_found", undefined],
    [{ code: "23505", message: "duplicate key" }, "invalid_data", undefined],
    [
      { code: "", message: "TypeError: Network request failed", details: "" },
      "network",
      undefined,
    ],
    [new TypeError("Network request failed"), "network", undefined],
    [new RangeError("page limit"), "invalid_data", undefined],
    [
      new InvalidSettlementError("balances must sum to zero"),
      "invalid_data",
      undefined,
    ],
    [{ code: "XX000", message: "internal" }, "unexpected", undefined],
    // Details also carries ordinary database text, which must not be taken for a reason.
    [
      {
        code: "23505",
        message: "duplicate key",
        details: "Key (id)=(1) already exists.",
      },
      "invalid_data",
      undefined,
    ],
    [
      { code: "XX000", message: "x", details: "constructor" },
      "unexpected",
      undefined,
    ],
    ["something odd", "unexpected", undefined],
  ])("maps %o to %s", (error, kind, reason) => {
    expect(mapServiceError(error, "expense")).toMatchObject({ kind, reason });
  });

  it("keeps an error that is already mapped", () => {
    const error = new ServiceError("conflict", "x");
    expect(mapServiceError(error, "group")).toBe(error);
  });
});
