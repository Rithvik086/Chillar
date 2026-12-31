import { MAX_TRANSACTION_PAISE } from "@chillar/core";
import {
  invalidFields,
  serviceCall,
  type FieldErrors,
} from "@/services/errors";
import { assertValidUuid } from "@/services/validation";
import { supabase } from "@/utils/supabase";
import type { PaymentRow } from "./payment.repository";

export const PAYMENT_METHODS = ["upi", "cash", "bank", "other"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_NOTE_MAX_LENGTH = 500;

export interface CreateSettlementInput {
  groupId: string;
  toUserId: string;
  /** May be more than the sender owes. The excess becomes a balance in the other direction. */
  amountPaise: number;
  /** From newRequestId(), made once when the form opens and reused for every retry. */
  clientRequestId: string;
  method?: PaymentMethod;
  note?: string | null;
}

export type SettlementField = "amount" | "method" | "note";

export function validateSettlementInput(
  input: Pick<CreateSettlementInput, "amountPaise" | "method" | "note">,
): FieldErrors<SettlementField> {
  const errors: FieldErrors<SettlementField> = {};
  if (!Number.isSafeInteger(input.amountPaise) || input.amountPaise <= 0)
    errors.amount = "Enter an amount greater than zero.";
  else if (input.amountPaise > MAX_TRANSACTION_PAISE)
    errors.amount = "The amount can't be more than ₹100 crore.";
  if (input.method !== undefined && !PAYMENT_METHODS.includes(input.method))
    errors.method = "Choose a payment method.";
  if ((input.note?.length ?? 0) > PAYMENT_NOTE_MAX_LENGTH)
    errors.note = `Notes can be up to ${PAYMENT_NOTE_MAX_LENGTH} characters.`;
  return errors;
}

/**
 * Records that the signed-in user says they paid someone. It does not move money or prove that any
 * moved, and it does not affect balances until the recipient confirms it.
 */
export function recordSettlement(
  input: CreateSettlementInput,
): Promise<PaymentRow> {
  return serviceCall("payment", async () => {
    assertValidUuid(input.groupId, "group ID");
    assertValidUuid(input.toUserId, "recipient");
    assertValidUuid(input.clientRequestId, "client request ID");
    const errors = validateSettlementInput(input);
    if (Object.keys(errors).length > 0) throw invalidFields(errors);
    const { data, error } = await supabase
      .rpc("record_payment", {
        p_group_id: input.groupId,
        p_to_user_id: input.toUserId,
        p_amount_paise: input.amountPaise,
        p_client_request_id: input.clientRequestId,
        p_method: input.method ?? "other",
        p_note: input.note?.trim() || undefined,
      })
      .single();
    if (error) throw error;
    return data;
  });
}

/** Recipient only. The payment now counts towards both balances, so reload them. Safe to retry. */
export function confirmSettlement(paymentId: string): Promise<PaymentRow> {
  return resolvePayment(paymentId, "confirmed");
}

/** Recipient only. Safe to retry. */
export function rejectSettlement(paymentId: string): Promise<PaymentRow> {
  return resolvePayment(paymentId, "rejected");
}

/** Sender only, until the recipient answers. Safe to retry. */
export function cancelSettlement(paymentId: string): Promise<PaymentRow> {
  return resolvePayment(paymentId, "cancelled");
}

function resolvePayment(
  paymentId: string,
  status: "confirmed" | "rejected" | "cancelled",
): Promise<PaymentRow> {
  return serviceCall("payment", async () => {
    assertValidUuid(paymentId, "payment ID");
    const { data, error } = await supabase
      .rpc("resolve_payment", { p_payment_id: paymentId, p_status: status })
      .single();
    if (error) throw error;
    return data;
  });
}
