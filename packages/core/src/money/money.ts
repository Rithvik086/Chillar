import {
  InvalidMonetaryAmountError,
  UnsafeIntegerOverflowError,
} from "../errors";

export type Paise = number;

/**
 * Largest amount accepted for one expense or payment: INR 100 crore. Keeps group totals far
 * inside the safe integer range. The database enforces the same ceiling.
 */
export const MAX_TRANSACTION_PAISE: Paise = 100_000_000_000;

export function assertSafePaise(
  value: number,
  name = "amount",
  allowZero = true,
): asserts value is Paise {
  if (
    !Number.isSafeInteger(value) ||
    Object.is(value, -0) ||
    value < 0 ||
    (!allowZero && value === 0)
  ) {
    throw new InvalidMonetaryAmountError(
      `${name} must be a ${allowZero ? "non-negative" : "positive"} safe integer number of paise`,
    );
  }
}

export function assertSafeBalance(value: number, name = "balance"): void {
  if (!Number.isSafeInteger(value) || Object.is(value, -0)) {
    throw new InvalidMonetaryAmountError(`${name} must be a safe integer`);
  }
}

export function addPaise(left: Paise, right: Paise, name = "amount"): Paise {
  assertSafePaise(left, "left " + name);
  assertSafePaise(right, "right " + name);
  const result = left + right;
  if (!Number.isSafeInteger(result) || Object.is(result, -0)) {
    throw new UnsafeIntegerOverflowError(
      `${name} total exceeds the safe integer range`,
    );
  }
  return result;
}

export function addBalance(
  left: number,
  right: number,
  name = "balance",
): number {
  assertSafeBalance(left, "left " + name);
  assertSafeBalance(right, "right " + name);
  const result = left + right;
  if (!Number.isSafeInteger(result)) {
    throw new UnsafeIntegerOverflowError(
      `${name} total exceeds the safe integer range`,
    );
  }
  return result;
}

/** Subtracts a non-negative amount. Unlike adding a negated zero, this never produces -0. */
export function subtractPaise(
  balance: number,
  amount: Paise,
  name = "balance",
): number {
  assertSafeBalance(balance, "left " + name);
  assertSafePaise(amount, "right " + name);
  const result = balance - amount;
  if (!Number.isSafeInteger(result)) {
    throw new UnsafeIntegerOverflowError(
      `${name} total exceeds the safe integer range`,
    );
  }
  return result;
}

export function paiseToRupees(paise: Paise): number {
  assertSafePaise(paise);
  return paise / 100;
}

/** @deprecated Use paiseToRupees. */
export const paiseToRuppes = paiseToRupees;

/** Converts an exact decimal rupee string to paise; numeric inputs are intentionally not accepted. */
export function rupeesToPaise(rupees: string): Paise {
  if (typeof rupees !== "string" || !/^\d+(?:\.\d{1,2})?$/.test(rupees)) {
    throw new InvalidMonetaryAmountError(
      "rupees must be a non-negative decimal string with at most two fractional digits",
    );
  }
  const [whole, fraction = ""] = rupees.split(".");
  const paiseBigInt = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  if (paiseBigInt > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new UnsafeIntegerOverflowError(
      "rupees total exceeds the safe integer range",
    );
  }
  return Number(paiseBigInt);
}

/**
 * Formats paise as rupees with Indian digit grouping, such as "₹1,23,456" or "-₹0.05". Uses only
 * integers and string operations, so every device shows the same text.
 */
export function formatPaise(
  paise: number,
  options: { signed?: boolean } = {},
): string {
  assertSafeBalance(paise, "amount");
  const absolute = Math.abs(paise);
  const fraction = absolute % 100;
  const rupees = String((absolute - fraction) / 100).replace(
    /(\d)(?=(\d\d)+\d$)/g,
    "$1,",
  );
  const sign = paise < 0 ? "-" : options.signed && paise > 0 ? "+" : "";
  return `${sign}₹${rupees}${fraction === 0 ? "" : `.${String(fraction).padStart(2, "0")}`}`;
}
