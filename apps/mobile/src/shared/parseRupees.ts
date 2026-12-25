import { rupeesToPaise } from "@chillar/core";

/** Reads a typed amount such as "1,250.50" as paise. NaN when it is not an amount. */
export function parseRupees(text: string): number {
  try {
    // "1250." is what a field holds halfway through typing "1250.50".
    return rupeesToPaise(text.replace(/[\s,₹]/g, "").replace(/\.$/, ""));
  } catch {
    return Number.NaN;
  }
}

/** Paise as text for an amount field, without symbols or grouping. */
export function rupeesText(paise: number): string {
  const fraction = paise % 100;
  return `${(paise - fraction) / 100}${fraction === 0 ? "" : `.${String(fraction).padStart(2, "0")}`}`;
}
