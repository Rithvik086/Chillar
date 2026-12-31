import { describe, expect, it } from "vitest";
import { ServiceError } from "@/services/errors";
import { stateAfterFailure } from "./resource-state";

const loaded = { key: "me", data: ["Trip"], error: null };

describe("stateAfterFailure", () => {
  it("keeps loaded data when a reload fails for a passing reason", () => {
    const offline = new ServiceError("network", "Check your connection.");
    expect(stateAfterFailure(loaded, "me", offline, "Failed")).toEqual({
      key: "me", data: ["Trip"], error: { message: "Check your connection.", kind: "network" },
    });
    expect(stateAfterFailure(loaded, "me", "odd", "Failed")).toMatchObject({
      data: ["Trip"], error: { message: "Failed", kind: "unexpected" },
    });
  });

  it("hides data the user may no longer see", () => {
    for (const kind of ["authentication", "permission", "not_found"] as const) {
      expect(stateAfterFailure(loaded, "me", new ServiceError(kind, "No"), "Failed").data).toBeNull();
    }
  });

  it("never shows data loaded for another user or group", () => {
    expect(stateAfterFailure(loaded, "someone-else", new ServiceError("network", "No"), "Failed").data).toBeNull();
  });
});
