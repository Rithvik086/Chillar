import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  cancelSettlement,
  confirmSettlement,
  recordReceivedPayment,
  recordSettlement,
  rejectSettlement,
} from "./settlement.service";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/utils/supabase", () => ({ supabase: { rpc } }));

const groupId = "11111111-1111-4111-8111-111111111111";
const toUserId = "33333333-3333-4333-8333-333333333333";
const paymentId = "44444444-4444-4444-8444-444444444444";
const clientRequestId = "55555555-5555-4555-8555-555555555555";
const respond = (data: unknown, error: unknown = null) =>
  rpc.mockReturnValue({ single: vi.fn().mockResolvedValue({ data, error }) });

beforeEach(() => vi.clearAllMocks());

describe("settlement service", () => {
  it("records a payment through the idempotent RPC, without sending a sender", async () => {
    const row = { id: paymentId, status: "pending" };
    respond(row);
    await expect(
      recordSettlement({
        groupId,
        toUserId,
        amountPaise: 500,
        method: "upi",
        clientRequestId,
        note: " ",
      }),
    ).resolves.toEqual(row);
    expect(rpc).toHaveBeenCalledWith("record_payment", {
      p_group_id: groupId,
      p_to_user_id: toUserId,
      p_amount_paise: 500,
      p_client_request_id: clientRequestId,
      p_method: "upi",
      p_note: undefined,
    });
  });

  it("records money received through its own RPC, without sending a recipient", async () => {
    const row = { id: paymentId, status: "confirmed" };
    respond(row);
    const input = {
      groupId,
      fromUserId: toUserId,
      amountPaise: 500,
      clientRequestId,
    };
    await expect(recordReceivedPayment(input)).resolves.toEqual(row);
    expect(rpc).toHaveBeenCalledWith("record_received_payment", {
      p_group_id: groupId,
      p_from_user_id: toUserId,
      p_amount_paise: 500,
      p_client_request_id: clientRequestId,
      p_method: "other",
      p_note: undefined,
    });
    rpc.mockClear();
    await expect(
      recordReceivedPayment({ ...input, amountPaise: 0 }),
    ).rejects.toMatchObject({ fields: { amount: expect.any(String) } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    [confirmSettlement, "confirmed"],
    [rejectSettlement, "rejected"],
    [cancelSettlement, "cancelled"],
  ] as const)("sends the matching status", async (action, status) => {
    respond({ id: paymentId, status });
    await expect(action(paymentId)).resolves.toMatchObject({ status });
    expect(rpc).toHaveBeenCalledWith("resolve_payment", {
      p_payment_id: paymentId,
      p_status: status,
    });
  });

  it("explains why an answer was refused", async () => {
    respond(null, { code: "P0001", message: "x", details: "payment_resolved" });
    await expect(confirmSettlement(paymentId)).rejects.toMatchObject({
      kind: "conflict",
      reason: "payment_resolved",
    });
    respond(null, {
      code: "42501",
      message: "x",
      details: "not_payment_party",
    });
    await expect(confirmSettlement(paymentId)).rejects.toMatchObject({
      kind: "permission",
      reason: "not_payment_party",
    });
    respond(null, {
      code: "P0002",
      message: "Payment not found",
      details: null,
    });
    await expect(confirmSettlement(paymentId)).rejects.toMatchObject({
      kind: "not_found",
      reason: undefined,
    });
  });

  it("rejects unsafe amounts and a missing request ID before any network call", async () => {
    const input = { groupId, toUserId, amountPaise: 500, clientRequestId };
    for (const amountPaise of [
      0,
      -5,
      1.5,
      Number.NaN,
      100_000_000_001,
      Number.MAX_SAFE_INTEGER + 1,
    ]) {
      await expect(
        recordSettlement({ ...input, amountPaise }),
      ).rejects.toMatchObject({
        kind: "invalid_data",
        fields: { amount: expect.any(String) },
      });
    }
    await expect(
      recordSettlement({ ...input, clientRequestId: "" }),
    ).rejects.toMatchObject({ kind: "invalid_data" });
    expect(rpc).not.toHaveBeenCalled();
  });
});
