import type { Balances } from "@chillar/core";
import { listRecipients, type Recipient } from "@/features/settlements/utils/settle-up";
import { fetchGroupBalances } from "@/services/balances/balance.service";
import { fetchGroupMembers } from "@/services/groups/membership.service";
import { fetchPendingPayments, type PaymentRow } from "@/services/settlements/payment.repository";

export interface SettleUpData {
  balances: Balances;
  recipients: Recipient[];
  /** The user's own payments in this group that are not confirmed yet. */
  waiting: PaymentRow[];
}

export async function fetchSettleUp(groupId: string, userId: string): Promise<SettleUpData> {
  const [{ balances, debts }, members, pending] = await Promise.all([
    fetchGroupBalances(groupId),
    fetchGroupMembers(groupId),
    fetchPendingPayments(),
  ]);
  return {
    balances,
    recipients: listRecipients(members, debts, userId),
    waiting: pending.waiting.filter((payment) => payment.group_id === groupId),
  };
}
