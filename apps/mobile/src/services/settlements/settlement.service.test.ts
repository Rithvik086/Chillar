import { beforeEach, describe, expect, it, vi } from "vitest";
import { cancelSettlement, confirmSettlement, recordSettlement, rejectSettlement } from "./settlement.service";

const { from, rpc } = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock("../../utils/supabase", () => ({ supabase: { from, rpc } }));
const { calculateGroupBalances } = vi.hoisted(() => ({ calculateGroupBalances: vi.fn() }));
vi.mock("../balances/balance.service", () => ({ calculateGroupBalances }));

const groupId = "11111111-1111-4111-8111-111111111111";
const recipient = "33333333-3333-4333-8333-333333333333";
const paymentId = "44444444-4444-4444-8444-444444444444";
const clientRequestId = "55555555-5555-4555-8555-555555555555";

beforeEach(() => vi.clearAllMocks());

function updateQuery(result: unknown) {
  const query = { update: vi.fn(), eq: vi.fn(), select: vi.fn(), maybeSingle: vi.fn() };
  query.update.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.select.mockReturnValue(query);
  query.maybeSingle.mockResolvedValue(result);
  from.mockReturnValue(query);
  return query;
}

describe("settlement service", () => {
  it("records a payment through the idempotent RPC, without sending a sender", async () => {
    const row = { id: paymentId, status: "pending" };
    rpc.mockReturnValue({ single: vi.fn().mockResolvedValue({ data: row, error: null }) });
    await expect(recordSettlement({ groupId, toUserId: recipient, amountPaise: 500, method: "upi", clientRequestId })).resolves.toEqual(row);
    expect(rpc).toHaveBeenCalledWith("record_payment", {
      p_group_id: groupId,
      p_to_user_id: recipient,
      p_amount_paise: 500,
      p_client_request_id: clientRequestId,
      p_method: "upi",
      p_note: undefined,
    });
  });

  it("confirms and rejects pending payments as the recipient", async () => {
    const confirmed = updateQuery({ data: { id: paymentId, status: "confirmed" }, error: null });
    calculateGroupBalances.mockResolvedValue({ balances: [], debts: [] });
    const confirmedResult = await confirmSettlement(paymentId);
    expect(confirmedResult.payment).toEqual({ id: paymentId, status: "confirmed" });
    expect(calculateGroupBalances).toHaveBeenCalled();
    expect(confirmed.update).toHaveBeenCalledWith({ status: "confirmed" });
    expect(confirmed.eq).toHaveBeenCalledWith("status", "pending");
    const rejected = updateQuery({ data: { id: paymentId, status: "rejected" }, error: null });
    await rejectSettlement(paymentId);
    expect(rejected.update).toHaveBeenCalledWith({ status: "rejected" });
  });

  it("does not claim cancellation support when RLS does not permit it", async () => {
    await expect(cancelSettlement()).rejects.toThrow(/not supported/);
  });

  it("treats a repeated confirmation as success and explains other outcomes", async () => {
    calculateGroupBalances.mockResolvedValue({ balances: [], debts: [] });
    const resolveWith = (existing: unknown) => {
      const query = updateQuery(null);
      query.maybeSingle.mockResolvedValueOnce({ data: null, error: null }).mockResolvedValueOnce({ data: existing, error: null });
    };
    resolveWith({ id: paymentId, group_id: groupId, status: "confirmed" });
    await expect(confirmSettlement(paymentId)).resolves.toMatchObject({ payment: { status: "confirmed" } });
    resolveWith({ id: paymentId, status: "rejected" });
    await expect(confirmSettlement(paymentId)).rejects.toMatchObject({ kind: "conflict" });
    resolveWith({ id: paymentId, status: "pending" });
    await expect(confirmSettlement(paymentId)).rejects.toMatchObject({ kind: "permission" });
    resolveWith(null);
    await expect(confirmSettlement(paymentId)).rejects.toMatchObject({ kind: "not_found" });
  });

  it("rejects unsafe amounts and a missing request ID before any network call", async () => {
    const input = { groupId, toUserId: recipient, amountPaise: 500, clientRequestId };
    await expect(recordSettlement({ ...input, amountPaise: Number.MAX_SAFE_INTEGER + 1 })).rejects.toMatchObject({ kind: "invalid_data" });
    await expect(recordSettlement({ ...input, amountPaise: 100_000_000_001 })).rejects.toMatchObject({ kind: "invalid_data" });
    await expect(recordSettlement({ ...input, clientRequestId: "" })).rejects.toMatchObject({ kind: "invalid_data" });
    expect(rpc).not.toHaveBeenCalled();
  });
});
