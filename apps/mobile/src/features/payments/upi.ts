/** What a UPI app reported. Many report nothing, and none of them say which amount was paid. */
export type UpiOutcome = "success" | "submitted" | "failure" | "unknown";

/**
 * A link that opens a UPI app with a payment filled in. It leaves out the fields meant for shops,
 * such as a transaction reference, because some banks then refuse to pay a personal UPI ID.
 */
export function upiLink({
  upiId,
  name,
  amountPaise,
  note,
}: {
  upiId: string;
  name: string;
  amountPaise: number;
  note: string;
}): string {
  const rupees = `${Math.floor(amountPaise / 100)}.${String(amountPaise % 100).padStart(2, "0")}`;
  const fields = {
    pn: name,
    am: rupees,
    cu: "INR",
    // Some banks refuse notes with punctuation or more than 50 characters.
    tn:
      note
        .replace(/[^\p{L}\p{M}\p{N} ]/gu, " ")
        .replace(/ +/g, " ")
        .trim()
        .slice(0, 50)
        .trim() || "Chillar",
  };
  return `upi://pay?pa=${upiId}${Object.entries(fields)
    .map(([key, value]) => `&${key}=${encodeURIComponent(value)}`)
    .join("")}`;
}

/** Reads the answer Android passes on, such as "txnId=1&responseCode=00&Status=SUCCESS". */
export function readUpiOutcome(extra: unknown): UpiOutcome {
  if (typeof extra !== "object" || extra === null) return "unknown";
  const values = new Map(
    Object.entries(extra).map(([key, value]) => [key.toLowerCase(), value]),
  );
  const response = values.get("response");
  const status =
    (typeof response === "string"
      ? /(?:^|&)status=([^&]*)/i.exec(response)?.[1]
      : undefined) ?? values.get("status");
  switch (typeof status === "string" ? status.trim().toLowerCase() : "") {
    case "success":
      return "success";
    case "submitted":
    case "pending":
      return "submitted";
    case "failure":
    case "failed":
      return "failure";
    default:
      return "unknown";
  }
}
