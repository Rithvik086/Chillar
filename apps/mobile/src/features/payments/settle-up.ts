import {
  applyConfirmedSettlements,
  simplifyDebts,
  type Balances,
} from "@chillar/core";

export interface SettleUpPosition {
  /** What to pay whom to settle up, by user ID. */
  suggested: ReadonlyMap<string, number>;
  /** The most the user can pay this person before it becomes an advance. */
  owedTo: (userId: string) => number;
}

/**
 * What the user still has to pay. Payments they recorded that are not confirmed yet count as paid,
 * so that nobody is asked to pay the same debt twice.
 */
export function settleUpPosition(
  balances: Balances,
  waiting: readonly { toUserId: string; amount: number }[],
  userId: string,
): SettleUpPosition {
  const expected = applyConfirmedSettlements(
    balances,
    waiting.map(({ toUserId, amount }) => ({
      fromUserId: userId,
      toUserId,
      amount,
      status: "confirmed" as const,
    })),
  );
  const balanceOf = (id: string): number =>
    expected.find((entry) => entry.userId === id)?.balance ?? 0;
  return {
    suggested: new Map(
      simplifyDebts(expected)
        .filter(({ fromUserId }) => fromUserId === userId)
        .map(({ toUserId, amount }) => [toUserId, amount]),
    ),
    owedTo: (id) => Math.max(0, Math.min(-balanceOf(userId), balanceOf(id))),
  };
}

/** How much of a payment its recipient is not owed. Confirming it makes them owe that back. */
export function advanceReceived(
  amount: number,
  recipientBalance: number,
): number {
  return Math.max(0, amount - Math.max(0, recipientBalance));
}
