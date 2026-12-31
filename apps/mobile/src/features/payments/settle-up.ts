import {
  applyConfirmedSettlements,
  simplifyDebts,
  type Balances,
} from "@chillar/core";

/** Whether the user paid someone, or someone paid the user. */
export type PaymentDirection = "paid" | "received";

export interface UnconfirmedPayment {
  fromUserId: string;
  toUserId: string;
  amount: number;
}

export interface SettleUpPosition {
  /** What to pay whom, or to get from whom, to settle up. By the other person's ID. */
  suggested: ReadonlyMap<string, number>;
  /** The most that can change hands with this person before it becomes an advance. */
  owedWith: (userId: string) => number;
}

/**
 * What is still to be paid between the user and the others. Payments in the same direction that are
 * not confirmed yet count as paid, so that nobody settles the same debt twice.
 */
export function settleUpPosition(
  balances: Balances,
  unconfirmed: readonly UnconfirmedPayment[],
  userId: string,
  direction: PaymentDirection,
): SettleUpPosition {
  const [mine, theirs] =
    direction === "paid"
      ? (["fromUserId", "toUserId"] as const)
      : (["toUserId", "fromUserId"] as const);
  const expected = applyConfirmedSettlements(
    balances,
    unconfirmed
      .filter((payment) => payment[mine] === userId)
      .map((payment) => ({ ...payment, status: "confirmed" as const })),
  );
  const balanceOf = (id: string): number =>
    expected.find((entry) => entry.userId === id)?.balance ?? 0;
  return {
    suggested: new Map(
      simplifyDebts(expected)
        .filter((debt) => debt[mine] === userId)
        .map((debt) => [debt[theirs], debt.amount]),
    ),
    owedWith: (id) => {
      const [sender, recipient] =
        direction === "paid" ? [userId, id] : [id, userId];
      return Math.max(0, Math.min(-balanceOf(sender), balanceOf(recipient)));
    },
  };
}

/** How much of a payment its recipient is not owed. Confirming it makes them owe that back. */
export function advanceReceived(
  amount: number,
  recipientBalance: number,
): number {
  return Math.max(0, amount - Math.max(0, recipientBalance));
}
