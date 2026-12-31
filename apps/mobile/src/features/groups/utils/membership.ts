import { formatRupees } from "@/shared/format";

/** Why someone can't leave the group or be removed yet. Null when they can. */
export function leaveBlocker(
  balance: number,
  hasPendingPayment: boolean,
  /** Null for the signed-in user. */
  name: string | null,
): string | null {
  const amount = formatRupees(Math.abs(balance));
  const next = name === null ? "before you leave" : "before you remove them";
  if (balance < 0)
    return `${name === null ? "You owe" : `${name} owes`} ${amount}. Settle up ${next}.`;
  if (balance > 0)
    return `${name === null ? "You are" : `${name} is`} owed ${amount}. Settle up ${next}.`;
  if (hasPendingPayment)
    return `A payment ${name === null ? "to or from you" : `to or from ${name}`} is still waiting to be confirmed.`;
  return null;
}
