import { formatPaise, simplifyDebts, type Balances, type SettlementSuggestion } from "@chillar/core";

export interface Recipient {
  userId: string;
  name: string;
  /** What the user is suggested to pay this person. Zero when they owe them nothing. */
  owed: number;
}

/** Everyone the user can pay: first those they owe, largest amount first, then the others. */
export function listRecipients(
  members: readonly { userId: string; name: string }[],
  debts: readonly SettlementSuggestion[],
  userId: string,
): Recipient[] {
  return members
    .filter((member) => member.userId !== userId)
    .map(({ userId: id, name }) => ({
      userId: id,
      name,
      owed: debts.find((debt) => debt.fromUserId === userId && debt.toUserId === id)?.amount ?? 0,
    }))
    .sort((a, b) => b.owed - a.owed); // Stable, so the others keep the order they joined in.
}

/**
 * Paying more than is owed is allowed, for example to pay in advance. This explains what it will do.
 * Null when there is nothing unusual about the payment.
 */
export function overpaymentWarning(
  balances: Balances,
  userId: string,
  recipient: Recipient,
  amountPaise: number,
): string | null {
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= recipient.owed) return null;
  const { name, owed } = recipient;
  const reason = owed === 0
    ? `You don't owe ${name} anything.`
    : `You owe ${name} ${formatPaise(owed)}, so this is ${formatPaise(amountPaise - owed)} more.`;

  const after = simplifyDebts(balances.map((entry) => ({
    userId: entry.userId,
    balance: entry.balance
      + (entry.userId === userId ? amountPaise : 0)
      - (entry.userId === recipient.userId ? amountPaise : 0),
  })));
  const owedBack = after.find((debt) => debt.fromUserId === recipient.userId && debt.toUserId === userId)?.amount;
  return owedBack ? `${reason} After this is confirmed, ${name} will owe you ${formatPaise(owedBack)}.` : reason;
}
