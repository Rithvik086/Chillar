import { beforeEach, describe, expect, it, vi } from "vitest";
import { createExpense, updateExpense, voidExpense } from "./expense.mutations";

const { rpc, fetchExpense } = vi.hoisted(() => ({
  rpc: vi.fn(),
  fetchExpense: vi.fn(),
}));

vi.mock("../../utils/supabase", () => ({ supabase: { rpc } }));
vi.mock("./expense.repository", () => ({ fetchExpense }));

const groupId = "11111111-1111-4111-8111-111111111111";
const expenseId = "22222222-2222-4222-8222-222222222222";
const payerA = "33333333-3333-4333-8333-333333333333";
const payerB = "44444444-4444-4444-8444-444444444444";
const participant = "55555555-5555-4555-8555-555555555555";
const clientRequestId = "77777777-7777-4777-8777-777777777777";
const expectedUpdatedAt = "2026-01-01T00:00:00.123456+00:00";
const validInput = {
  clientRequestId,
  groupId,
  description: "Dinner",
  amountPaise: 3000,
  payers: [
    { userId: payerA, amount: 1000 },
    { userId: payerB, amount: 2000 },
  ],
  split: {
    type: "exact" as const,
    participants: [{ userId: participant, amount: 3000 }],
  },
  notes: "Shared",
};

beforeEach(() => {
  vi.clearAllMocks();
  fetchExpense.mockResolvedValue({ id: expenseId, groupId });
});

describe("expense mutations", () => {
  it("calls create_expense_multi with the exact multi-payer payload and refetches", async () => {
    rpc.mockResolvedValue({ data: expenseId, error: null });
    await createExpense(validInput);
    expect(rpc).toHaveBeenCalledWith("create_expense_multi", {
      p_group_id: groupId,
      p_description: "Dinner",
      p_amount_paise: 3000,
      p_payers: [
        { user_id: payerA, amount_paid_paise: 1000 },
        { user_id: payerB, amount_paid_paise: 2000 },
      ],
      p_split_type: "exact",
      p_splits: [
        { user_id: participant, share_amount_paise: 3000, input_value: null },
      ],
      p_notes: "Shared",
      p_client_request_id: clientRequestId,
    });
    expect(fetchExpense).toHaveBeenCalledWith(expenseId);
  });

  it("calls update_expense_multi with exact keys and reads the saved expense back", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await updateExpense({ ...validInput, expenseId, expectedUpdatedAt });
    expect(rpc).toHaveBeenCalledWith(
      "update_expense_multi",
      expect.objectContaining({
        p_expense_id: expenseId,
        p_expected_updated_at: expectedUpdatedAt,
        p_payers: [
          { user_id: payerA, amount_paid_paise: 1000 },
          { user_id: payerB, amount_paid_paise: 2000 },
        ],
        p_splits: [
          { user_id: participant, share_amount_paise: 3000, input_value: null },
        ],
      }),
    );
    expect(fetchExpense).toHaveBeenCalledWith(expenseId);
  });

  it("sends the calculated shares together with what was entered", async () => {
    rpc.mockResolvedValue({ data: expenseId, error: null });
    await createExpense({
      ...validInput,
      amountPaise: 100,
      payers: [{ userId: payerA, amount: 100 }],
      split: {
        type: "percentage",
        participants: [
          { userId: payerA, percentage: "33.33" },
          { userId: payerB, percentage: "66.67" },
        ],
      },
    });
    expect(rpc).toHaveBeenCalledWith(
      "create_expense_multi",
      expect.objectContaining({
        p_split_type: "percentage",
        p_splits: [
          { user_id: payerA, share_amount_paise: 34, input_value: 3333 },
          { user_id: payerB, share_amount_paise: 66, input_value: 6667 },
        ],
      }),
    );
  });

  it("voids an expense, and treats one that is already voided as done", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: null });
    await voidExpense(expenseId);
    expect(rpc).toHaveBeenCalledWith("void_expense", {
      p_expense_id: expenseId,
    });
    rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "P0002", message: "voided", details: "already_voided" },
    });
    await voidExpense(expenseId);
    rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "P0001", message: "left", details: "former_member" },
    });
    await expect(voidExpense(expenseId)).rejects.toMatchObject({
      kind: "conflict",
      reason: "former_member",
    });
  });

  it("rejects invalid totals and duplicate users before network calls", async () => {
    await expect(
      createExpense({ ...validInput, amountPaise: 4000 }),
    ).rejects.toMatchObject({
      kind: "invalid_data",
      fields: {
        payers: "The amounts paid must add up to the total.",
        split: "The shares must add up to the total.",
      },
    });
    await expect(
      createExpense({
        ...validInput,
        payers: [
          { userId: payerA, amount: 1500 },
          { userId: payerA, amount: 1500 },
        ],
      }),
    ).rejects.toMatchObject({
      fields: { payers: "Each person can be added only once." },
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reports a missing persisted record after a successful RPC", async () => {
    rpc.mockResolvedValue({ data: expenseId, error: null });
    fetchExpense.mockResolvedValue(null);
    await expect(createExpense(validInput)).rejects.toMatchObject({
      kind: "not_found",
    });
  });

  it("maps permission, missing, and already-voided RPC errors", async () => {
    rpc.mockResolvedValueOnce({
      data: null,
      error: {
        code: "42501",
        message: "Only the creator",
        details: "not_expense_manager",
      },
    });
    await expect(
      updateExpense({ ...validInput, expenseId, expectedUpdatedAt }),
    ).rejects.toMatchObject({
      kind: "permission",
      reason: "not_expense_manager",
      originalCode: "42501",
    });
    rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "P0002", message: "voided", details: "already_voided" },
    });
    await expect(
      updateExpense({ ...validInput, expenseId, expectedUpdatedAt }),
    ).rejects.toMatchObject({ kind: "conflict", reason: "already_voided" });
  });

  it("requires a request ID and rejects amounts above the ceiling before any network call", async () => {
    await expect(
      createExpense({ ...validInput, clientRequestId: "" }),
    ).rejects.toMatchObject({ kind: "invalid_data" });
    const amount = 100_000_000_001;
    await expect(
      createExpense({
        ...validInput,
        amountPaise: amount,
        payers: [{ userId: payerA, amount }],
        split: {
          type: "exact",
          participants: [{ userId: participant, amount }],
        },
      }),
    ).rejects.toMatchObject({ kind: "invalid_data" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reports a failed request as a network error", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: {
        code: "",
        message: "TypeError: Network request failed",
        details: "",
        hint: "",
      },
    });
    await expect(createExpense(validInput)).rejects.toMatchObject({
      kind: "network",
    });
  });
});
