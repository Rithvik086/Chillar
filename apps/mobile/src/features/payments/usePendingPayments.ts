import { useRef, useState } from "react";
import { fetchGroupBalances } from "@/services/balances/balance.service";
import { deleteSettledBills } from "@/services/bills/bill.service";
import { getCurrentUserId } from "@/services/auth/session";
import {
  fetchPendingPayments,
  type PendingPayments,
} from "@/services/settlements/payment.repository";
import {
  cancelSettlement,
  confirmSettlement,
  rejectSettlement,
} from "@/services/settlements/settlement.service";
import { useFocusedResource } from "@/shared/hooks/useFocusedResource";
import { advanceReceived } from "./settle-up";

const ANSWERS = {
  confirm: confirmSettlement,
  reject: rejectSettlement,
  cancel: cancelSettlement,
};
export type PaymentAnswer = keyof typeof ANSWERS;

export interface PendingPaymentsWithAdvances extends PendingPayments {
  /** By payment ID: how much of a payment to the user they are not owed, and would owe back. */
  advances: ReadonlyMap<string, number>;
}

export interface PendingPaymentsState {
  data: PendingPaymentsWithAdvances | null;
  loadError: string | null;
  /** The payment being answered. */
  busyId: string | null;
  answerError: string | null;
  answer: (paymentId: string, answer: PaymentAnswer) => Promise<void>;
  refresh: () => void;
}

/** Payments waiting for an answer. `onAnswered` runs after each one, because balances may change. */
export function usePendingPayments(
  userId: string | undefined,
  onAnswered: () => void,
): PendingPaymentsState {
  const { data, error, refresh } = useFocusedResource(
    userId,
    loadPendingPayments,
    "Unable to load pending payments.",
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [answerError, setAnswerError] = useState<string | null>(null);
  const isAnswering = useRef(false);

  async function answer(
    paymentId: string,
    choice: PaymentAnswer,
  ): Promise<void> {
    if (isAnswering.current) return;
    isAnswering.current = true;
    setBusyId(paymentId);
    setAnswerError(null);
    try {
      const { group_id: groupId } = await ANSWERS[choice](paymentId);
      // This may have settled the group. If deleting fails, opening the group tries again.
      if (choice === "confirm")
        void deleteSettledBills(groupId).catch(() => {});
    } catch (problem) {
      setAnswerError(
        problem instanceof Error
          ? problem.message
          : "Unable to update this payment.",
      );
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

async function loadPendingPayments(): Promise<PendingPaymentsWithAdvances> {
  const [userId, pending] = await Promise.all([
    getCurrentUserId(),
    fetchPendingPayments(),
  ]);
  const groupIds = [
    ...new Set(pending.toConfirm.map((payment) => payment.group_id)),
  ];
  const balances = new Map(
    await Promise.all(
      groupIds.map(async (groupId): Promise<[string, number]> => {
        const result = await fetchGroupBalances(groupId);
        return [
          groupId,
          result.balances.find((entry) => entry.userId === userId)?.balance ??
            0,
        ];
      }),
    ),
  );
  return {
    ...pending,
    advances: new Map(
      pending.toConfirm.map((payment) => [
        payment.id,
        advanceReceived(
          payment.amount_paise,
          balances.get(payment.group_id) ?? 0,
        ),
      ]),
    ),
  };
}
