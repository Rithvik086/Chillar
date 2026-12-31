import type { PaymentMethod } from "@/services/settlements/settlement.service";

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  upi: "UPI",
  cash: "Cash",
  bank: "Bank transfer",
  other: "Other",
};
