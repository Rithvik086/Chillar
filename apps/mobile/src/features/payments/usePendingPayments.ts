import { useRef, useState } from "react";
import { fetchPendingPayments, type PendingPayments } from "@/services/settlements/payment.repository";
import { cancelSettlement, confirmSettlement, rejectSettlement } from "@/services/settlements/settlement.service";
import { useFocusedResource } from "@/shared/hooks/useFocusedResource";

const ANSWERS = { confirm: confirmSettlement, reject: rejectSettlement, cancel: cancelSettlement };
export type PaymentAnswer = keyof typeof ANSWERS;

export interface PendingPaymentsState {
  data: PendingPayments | null;
  loadError: string | null;
  /** The payment being answered. */
  busyId: string | null;
  answerError: string | null;
  answer: (paymentId: string, answer: PaymentAnswer) => Promise<void>;
  refresh: () => void;
}

/** Payments waiting for an answer. `onAnswered` runs after each one, because balances may change. */
export function usePendingPayments(userId: string | undefined, onAnswered: () => void): PendingPaymentsState {
  const { data, error, refresh } = useFocusedResource(userId, fetchPendingPayments, "Unable to load pending payments.");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [answerError, setAnswerError] = useState<string | null>(null);
  const isAnswering = useRef(false);

  async function answer(paymentId: string, choice: PaymentAnswer): Promise<void> {
    if (isAnswering.current) return;
    isAnswering.current = true;
    setBusyId(paymentId);
    setAnswerError(null);
    try {
      await ANSWERS[choice](paymentId);
    } catch (problem) {
      setAnswerError(problem instanceof Error ? problem.message : "Unable to update this payment.");
    } finally {
      isAnswering.current = false;
      setBusyId(null);
      // Reload after a failure too: someone may have answered it from another device.
      refresh();
      onAnswered();
    }
  }

  return { data, loadError: error, busyId, answerError, answer, refresh };
}
