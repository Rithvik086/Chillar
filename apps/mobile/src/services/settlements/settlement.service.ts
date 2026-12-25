import { MAX_TRANSACTION_PAISE, assertSafePaise } from "@chillar/core";
import { supabase } from "@/utils/supabase";
import { assertValidUuid } from "@/services/expenses/expense.validation";
import { ExpenseServiceError, mapServiceError } from "@/services/expenses/expense.errors";
import { calculateGroupBalances, type GroupBalanceResult } from "@/services/balances/balance.service";
import type { PaymentRow } from "./payment.repository";

export type PaymentMethod = "upi" | "cash" | "bank" | "other";

export interface CreateSettlementInput {
  groupId: string;
  toUserId: string;
  amountPaise: number;
  /**
   * UUID identifying this attempt. Create it once when the user opens the form, and send the same
   * value on every retry: the database then records the payment at most once.
   */
  clientRequestId: string;
  method?: PaymentMethod;
  note?: string | null;
}

export interface ConfirmedSettlementResult extends GroupBalanceResult {
  payment: PaymentRow;
}

/** Records a pending payment from the signed-in user. It does not affect balances until confirmed. */
export async function recordSettlement(input: CreateSettlementInput): Promise<PaymentRow> {
  try {
    validateSettlementInput(input);
    const { data, error } = await supabase
      .rpc("record_payment", {
        p_group_id: input.groupId,
        p_to_user_id: input.toUserId,
        p_amount_paise: input.amountPaise,
        p_client_request_id: input.clientRequestId,
        p_method: input.method ?? "other",
        p_note: input.note ?? undefined,
      })
      .single();
    if (error) throw error;
    return data;
  } catch (error) {
    throw mapServiceError(error, "payment");
  }
}

export async function confirmSettlement(paymentId: string): Promise<ConfirmedSettlementResult> {
  const payment = await resolvePendingSettlement(paymentId, "confirmed");
  const balances = await calculateGroupBalances(payment.group_id);
  return { payment, ...balances };
}

export async function rejectSettlement(paymentId: string): Promise<PaymentRow> {
  return resolvePendingSettlement(paymentId, "rejected");
}

export async function cancelSettlement(): Promise<never> {
  throw new ExpenseServiceError("permission", "Payment cancellation is not supported by the current database policy.");
}

async function resolvePendingSettlement(paymentId: string, status: "confirmed" | "rejected"): Promise<PaymentRow> {
  try {
    assertValidUuid(paymentId, "payment ID");
    const { data: updated, error } = await supabase
      .from("payments")
      .update({ status })
      .eq("id", paymentId)
      .eq("status", "pending")
      .select("*")
      .maybeSingle();
    if (error) throw error;
    if (updated) return updated;

    // Nothing was pending: either an earlier attempt already succeeded, or this is not allowed.
    const { data: existing, error: readError } = await supabase
      .from("payments")
      .select("*")
      .eq("id", paymentId)
      .maybeSingle();
    if (readError) throw readError;
    if (!existing) throw new ExpenseServiceError("not_found", "The payment could not be found.");
    if (existing.status === status) return existing;
    if (existing.status === "pending") {
      throw new ExpenseServiceError("permission", "Only the recipient can confirm or reject this payment.");
    }
    throw new ExpenseServiceError("conflict", `This payment has already been ${existing.status}.`);
  } catch (error) {
    throw mapServiceError(error, "payment");
  }
}

function validateSettlementInput(input: CreateSettlementInput): void {
  assertValidUuid(input.groupId, "group ID");
  assertValidUuid(input.toUserId, "recipient");
  assertValidUuid(input.clientRequestId, "client request ID");
  assertSafePaise(input.amountPaise, "settlement amount", false);
  if (input.amountPaise > MAX_TRANSACTION_PAISE) throw new RangeError("settlement amount is too large");
  if (input.note && input.note.length > 500) throw new RangeError("payment note cannot exceed 500 characters");
}
