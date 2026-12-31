import type { ReactElement } from "react";
import { formatRupees } from "@/shared/format";
import { Notice } from "@/shared/ui/States";
import type { PaymentDirection } from "./settle-up";

/** Says that a payment is more than what is owed, and what happens with the rest. */
export function AdvanceNotice({
  direction,
  name,
  owed,
  advance,
}: {
  direction: PaymentDirection;
  name: string;
  owed: number;
  advance: number;
}): ReactElement {
  const isPaid = direction === "paid";
  const sum = formatRupees(advance);
  return (
    <Notice
      tone="warning"
      title={
        isPaid
          ? owed > 0
            ? `That's ${sum} more than you owe ${name}`
            : `You don't owe ${name} anything`
          : owed > 0
            ? `That's ${sum} more than ${name} owes you`
            : `${name} doesn't owe you anything`
      }
    >
      {isPaid
        ? `${sum} will count as an advance. Your share of later expenses in this group is taken off it automatically.`
        : `${sum} will count as an advance from ${name}. Their share of later expenses in this group is taken off it automatically.`}
    </Notice>
  );
}
