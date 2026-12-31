import type { ReactElement } from "react";
import type { PaymentItem } from "@/features/groups/types/group-detail.types";
import { PendingPaymentList } from "@/features/payments/PendingPaymentList";
import { PAYMENT_METHOD_LABELS } from "@/features/payments/paymentMethods";
import type { PendingPaymentsState } from "@/features/payments/usePendingPayments";
import type { PaymentMethod } from "@/services/settlements/settlement.service";
import { formatDate, formatRupees } from "@/shared/format";
import { useShowMore } from "@/shared/hooks/useShowMore";
import { AppText } from "@/shared/ui/AppText";
import { Button } from "@/shared/ui/Button";
import { Ledger, LedgerIcon } from "@/shared/ui/Ledger";
import { Section } from "@/shared/ui/Section";

export function PaymentsTab({
  payments,
  pending,
  groupId,
}: {
  payments: readonly PaymentItem[];
  pending: PendingPaymentsState;
  groupId: string;
}): ReactElement {
  // Those the user can still answer or cancel are shown as cards instead.
  const cards = new Set(
    [...(pending.data?.toConfirm ?? []), ...(pending.data?.waiting ?? [])].map(
      ({ id }) => id,
    ),
  );
  const history = payments.filter(({ id }) => !cards.has(id));
  const { shown, showMore } = useShowMore(history);
  return (
    <>
      <PendingPaymentList state={pending} groupId={groupId} show="waiting" />
      <Section title="Payment history">
        {history.length === 0 ? (
          <AppText tone="muted">
            No payments yet. They appear here once someone settles up.
          </AppText>
        ) : (
          <Ledger
            entries={shown.map((payment) => ({
              key: payment.id,
              leading: (
                <LedgerIcon name={payment.isDropped ? "void" : "payment"} />
              ),
              title: payment.title,
              detail: [
                PAYMENT_METHOD_LABELS[payment.method as PaymentMethod],
                formatDate(payment.createdAt),
                payment.note,
              ]
                .filter(Boolean)
                .join(" · "),
              amount: formatRupees(payment.amountPaise),
              amountTone:
                payment.direction === "in" && payment.statusLabel === null
                  ? "positive"
                  : payment.direction === null
                    ? "muted"
                    : "ink",
              amountDetail: payment.statusLabel ?? undefined,
              faded: payment.isDropped,
            }))}
          />
        )}
      </Section>
      {showMore ? (
        <Button
          variant="secondary"
          label="Show older payments"
          onPress={showMore}
        />
      ) : null}
    </>
  );
}
