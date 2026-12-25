import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGroup } from "./group-create.service";

const { from, rpc } = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock("@/utils/supabase", () => ({ supabase: { from, rpc } }));

const groupId = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValue({ data: groupId, error: null });
});

describe("createGroup", () => {
  it("returns the new ID without a second request that could fail after the group exists", async () => {
    await expect(createGroup({ name: " Trip ", description: " Costs ", type: "Trip" })).resolves.toEqual({ groupId, groupType: "Trip" });
    expect(rpc).toHaveBeenCalledWith("create_group", { p_name: "Trip", p_description: "Costs" });
    expect(from).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated creation before writing", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "28000", message: "Authentication required" } });
    await expect(createGroup({ name: "Trip", type: "Trip" })).rejects.toThrow(/session has expired/);
  });

  it("surfaces backend failures", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "PGRST500", message: "database unavailable" } });
    await expect(createGroup({ name: "Trip", type: "Trip" })).rejects.toThrow("database unavailable");
  });

  it("maps Supabase permission errors to an actionable message", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "new row violates row-level security policy for table groups" } });
    await expect(createGroup({ name: "Trip", type: "Trip" })).rejects.toThrow(/does not match the group creator/);
  });
});
