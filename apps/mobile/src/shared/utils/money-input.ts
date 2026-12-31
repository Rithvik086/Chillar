import { rupeesToPaise } from "@chillar/core";

/** "1250", "1250.50" or Indian grouping such as "1,23,456.50". */
const GROUPED = /^\d{1,3}(?:,\d{2,3})*,\d{3}(?:\.\d*)?$/;

/**
 * Reads an amount as typed or pasted. Null when it is not a clear amount: "12,50" is refused,
 * because dropping the comma would turn 12.50 into 1250.
 */
export function parseRupees(text: string): number | null {
  let value = text.replace(/[₹\s]/g, "");
  if (value.includes(",")) {
    if (!GROUPED.test(value)) return null;
    value = value.replace(/,/g, "");
  }
  value = value.replace(/^\.(?=\d)/, "0.").replace(/(\d)\.$/, "$1");
  try {
    return rupeesToPaise(value);
  } catch {
    return null;
  }
}

/** Paise as text for an amount input, such as "1250.50" or "1250". */
export function toRupeesInput(paise: number): string {
  const fraction = paise % 100;
  const rupees = String((paise - fraction) / 100);
  return fraction === 0 ? rupees : `${rupees}.${String(fraction).padStart(2, "0")}`;
}
