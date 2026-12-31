import { formatPaise } from "@chillar/core";

export function formatRupees(paise: number, withSign = false): string {
  return formatPaise(paise, { signed: withSign });
}

export function formatDate(value: string): string {
  const date = new Date(value);
  const isThisYear = date.getFullYear() === new Date().getFullYear();
  // Joined by no-break spaces, so a narrow column never splits the day from the month.
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: isThisYear ? undefined : "numeric",
  })
    .format(date)
    .replace(/ /g, "\u00a0");
}

/** Such as "December 2026". */
export function formatMonth(value: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
  }).format(new Date(value));
}

export function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "?"
  );
}

/** A balance in words. Positive means the person is owed money. */
export function balanceLabel(paise: number): string {
  return paise === 0 ? "Settled up" : paise > 0 ? "You're owed" : "You owe";
}

/** What an expense or payment did to the user's balance, in words, so no plus or minus sign is needed. */
export function impactLabel(
  kind: "expense" | "payment",
  paise: number,
): string {
  if (paise === 0) return "No change";
  if (kind === "payment") return paise > 0 ? "You paid" : "You received";
  return paise > 0 ? "You lent" : "You borrowed";
}

export function balanceTone(paise: number): "positive" | "negative" | "muted" {
  return paise === 0 ? "muted" : paise > 0 ? "positive" : "negative";
}
