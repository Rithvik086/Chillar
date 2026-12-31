import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGroupSubmission } from "./create-group-submission";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/utils/supabase", () => ({ supabase: { rpc } }));

const groupId = "22222222-2222-4222-8222-222222222222";
const requestId = "77777777-7777-4777-8777-777777777777";
const goa = { name: "Goa", description: "", type: "trip" as const };
const pune = { ...goa, name: "Pune" };
const ok = (data: unknown = null) => ({ data, error: null });
const lost = { data: null, error: { code: "", message: "TypeError: Network request failed" } };
const calls = () => rpc.mock.calls.map(([name, args]) => [name, args.p_name]);

beforeEach(() => rpc.mockReset());

describe("createGroupSubmission", () => {
  it("creates the group with one request", async () => {
    rpc.mockResolvedValueOnce(ok(groupId));
    await expect(createGroupSubmission(requestId)(goa)).resolves.toEqual({ groupId });
    expect(calls()).toEqual([["create_group", "Goa"]]);
  });

  it("saves changed details to the first group after a lost response", async () => {
    const submit = createGroupSubmission(requestId);
    rpc.mockResolvedValueOnce(lost);
    await expect(submit(goa)).rejects.toMatchObject({ kind: "network" });

    // The second attempt is interrupted too, after finding the group.
    rpc.mockResolvedValueOnce(ok(groupId)).mockResolvedValueOnce(lost);
    await expect(submit(pune)).rejects.toMatchObject({ kind: "network" });

    rpc.mockResolvedValueOnce(ok(groupId)).mockResolvedValueOnce(ok());
    await expect(submit(goa)).resolves.toEqual({ groupId });
    expect(calls()).toEqual([
      ["create_group", "Goa"],
      ["create_group", "Goa"], ["update_group", "Pune"],
      ["create_group", "Goa"], ["update_group", "Goa"],
    ]);
  });

  it("starts afresh after a refusal, because nothing was saved", async () => {
    const submit = createGroupSubmission(requestId);
    rpc.mockResolvedValueOnce({ data: null, error: { code: "22023", message: "Invalid" } });
    await expect(submit(goa)).rejects.toMatchObject({ kind: "invalid_data" });
    rpc.mockResolvedValueOnce(ok(groupId));
    await expect(submit(pune)).resolves.toEqual({ groupId });
    expect(calls()).toEqual([["create_group", "Goa"], ["create_group", "Pune"]]);
  });
});
