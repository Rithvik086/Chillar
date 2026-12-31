import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGroup } from "./group.mutations";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/utils/supabase", () => ({ supabase: { rpc } }));

const groupId = "22222222-2222-4222-8222-222222222222";
const clientRequestId = "77777777-7777-4777-8777-777777777777";
const input = { name: "Trip", type: "trip" as const, clientRequestId };
const failWith = (error: Record<string, unknown>) =>
  rpc.mockResolvedValue({ data: null, error });

beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValue({ data: groupId, error: null });
});

describe("createGroup", () => {
  it("saves the type and returns the new ID after a single request", async () => {
    await expect(
      createGroup({ ...input, name: " Trip ", description: " Costs " }),
    ).resolves.toEqual({ groupId });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("create_group", {
      p_name: "Trip",
      p_description: "Costs",
      p_group_type: "trip",
      p_client_request_id: clientRequestId,
    });
  });

  it("checks the form before sending anything", async () => {
    await expect(createGroup({ ...input, name: " " })).rejects.toMatchObject({
      kind: "invalid_data",
      fields: { name: "Enter a group name." },
    });
    await expect(
      createGroup({ ...input, clientRequestId: "" }),
    ).rejects.toMatchObject({ kind: "invalid_data" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("explains failures without showing database messages", async () => {
    failWith({ code: "28000", message: "Authentication required" });
    await expect(createGroup(input)).rejects.toMatchObject({
      kind: "authentication",
      message: expect.stringMatching(/session has expired/),
    });
    failWith({ code: "23503", message: "violates foreign key constraint" });
    await expect(createGroup(input)).rejects.toThrow(/profile is not ready/);
    failWith({ code: "XX000", message: "relation 42 is broken" });
    await expect(createGroup(input)).rejects.toMatchObject({
      kind: "unexpected",
      message: expect.not.stringContaining("relation"),
      originalMessage: "relation 42 is broken",
    });
  });
});
