import { InvalidSettlementError } from "../errors";
import {
  Paise,
  addBalance,
  assertSafePaise,
  subtractPaise,
} from "../money/money";
import { Balances, validateBalances } from "../balances/calculate";

export interface ProposedSettlement {
  /** Persisted payment ID. Two payments with the same people and amount are still two payments. */
  id?: string;
  fromUserId: string;
  toUserId: string;
  amount: Paise;
  status: "proposed" | "confirmed";
}
export function recordProposedSettlement(
  fromUserId: string,
  toUserId: string,
  amount: Paise,
): ProposedSettlement {
  validateSettlement(fromUserId, toUserId, amount);
  return { fromUserId, toUserId, amount, status: "proposed" };
}

/**
 * Applies payments that have already happened. A payment may exceed the current debt, because it
 * was an overpayment or because an expense was edited or voided afterwards. That is not an error:
 * the excess becomes a balance in the other direction, and the group still sums to zero.
 */
export function applyConfirmedSettlements(
  balances: Balances,
  settlements: readonly ProposedSettlement[],
): Balances {
  validateBalances(balances);
  const result = new Map(
    balances.map(({ userId, balance }) => [userId, balance]),
  );
  const appliedIds = new Set<string>();
  for (const settlement of settlements) {
    if (settlement === null || typeof settlement !== "object")
      throw new InvalidSettlementError("settlement must be an object");
    const { id, fromUserId, toUserId, amount, status } = settlement;
    validateSettlement(fromUserId, toUserId, amount);
    if (status !== "confirmed")
      throw new InvalidSettlementError(
        "only confirmed settlements can be applied",
      );
    if (id !== undefined) {
      if (appliedIds.has(id))
        throw new InvalidSettlementError(
          `settlement "${id}" cannot be applied twice`,
        );
      appliedIds.add(id);
    }
    result.set(
      fromUserId,
      addBalance(result.get(fromUserId) ?? 0, amount, "settlement balance"),
    );
    result.set(
      toUserId,
      subtractPaise(result.get(toUserId) ?? 0, amount, "settlement balance"),
    );
  }
  const finalBalances = [...result].map(([userId, balance]) => ({
    userId,
    balance,
  }));
  validateBalances(finalBalances);
  return finalBalances;
}
function validateSettlement(
  fromUserId: string,
  toUserId: string,
  amount: Paise,
): void {
  validateUserId(fromUserId);
  validateUserId(toUserId);
  if (fromUserId === toUserId)
    throw new InvalidSettlementError(
      "settlement must have distinct non-empty users",
    );
  assertSafePaise(amount, "settlement amount", false);
}
function validateUserId(userId: string): void {
  if (typeof userId !== "string" || userId.trim() === "")
    throw new InvalidSettlementError(
      "settlement user IDs must be non-empty strings",
    );
}
