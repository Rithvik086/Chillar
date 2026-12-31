import { useState, type ReactElement } from "react";
import { StyleSheet, View } from "react-native";
import type { PendingPayment } from "@/services/settlements/payment.repository";
import type { PaymentMethod } from "@/services/settlements/settlement.service";
import { formatDate, formatRupees } from "@/shared/format";
import { colors, radius, space } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { Button } from "@/shared/ui/Button";
import { Section } from "@/shared/ui/Section";
import { Notice } from "@/shared/ui/States";
import { PAYMENT_METHOD_LABELS } from "./paymentMethods";
import type { PendingPaymentsState } from "./usePendingPayments";

/** Payments the user should confirm, and their own that others have not confirmed yet. */
export function PendingPaymentList({
  state,
  groupId,
  show = "all",
}: {
  state: PendingPaymentsState;
  groupId?: string;
  show?: "all" | "toConfirm" | "waiting";
}): ReactElement | null {
  const inGroup = (payment: PendingPayment): boolean =>
    groupId === undefined || payment.group_id === groupId;
  const toConfirm =
    show === "waiting" ? [] : (state.data?.toConfirm.filter(inGroup) ?? []);
  const waiting =
    show === "toConfirm" ? [] : (state.data?.waiting.filter(inGroup) ?? []);
  // When the two kinds are shown apart, the list above the tabs reports the errors of both.
  const error =
    show === "waiting" ? null : (state.answerError ?? state.loadError);
  if (toConfirm.length === 0 && waiting.length === 0 && !error) return null;
  return (
    <Section
      title={
        toConfirm.length > 0
          ? "Did you get paid?"
          : waiting.length > 0
            ? "Waiting for confirmation"
            : "Payments"
      }
    >
      {error ? <Notice tone="problem">{error}</Notice> : null}
      {toConfirm.map((payment) => (
        <PaymentCard
          key={payment.id}
          payment={payment}
          incoming
          showGroup={groupId === undefined}
          state={state}
        />
      ))}
      {waiting.map((payment) => (
        <PaymentCard
          key={payment.id}
          payment={payment}
          showGroup={groupId === undefined}
          state={state}
        />
      ))}
    </Section>
  );
}

function PaymentCard({
  payment,
  incoming = false,
  showGroup,
  state,
}: {
  payment: PendingPayment;
  incoming?: boolean;
  showGroup: boolean;
  state: PendingPaymentsState;
}): ReactElement {
  const [isRejecting, setIsRejecting] = useState(false);
  const amount = formatRupees(payment.amount_paise);
  const sender = payment.sender?.full_name ?? "A group member";
  const recipient = payment.recipient?.full_name ?? "a group member";
  const method = PAYMENT_METHOD_LABELS[payment.method as PaymentMethod];
  const details = [
    showGroup ? payment.groups?.name : null,
    method,
    formatDate(payment.created_at),
  ]
    .filter(Boolean)
    .join(" · ");
  const advance = state.data?.advances.get(payment.id) ?? 0;
  const isBusy = state.busyId === payment.id;
  const isBlocked = state.busyId !== null && !isBusy;
  return (
    <View style={[styles.card, incoming && styles.incoming]}>
      <View style={styles.text}>
        <AppText variant="strong">
          {incoming
            ? `${sender} says they paid you ${amount}`
            : `You told ${recipient} you paid ${amount}`}
        </AppText>
        <AppText variant="caption" tone="muted">
          {details}
        </AppText>
        {payment.note ? (
          <AppText variant="caption">“{payment.note}”</AppText>
        ) : null}
      </View>
      {incoming && advance > 0 && !isRejecting ? (
        <AppText>
          {advance === payment.amount_paise
            ? "You aren't owed anything in this group."
            : `That's ${formatRupees(advance)} more than you're owed in this group.`}
          {` If you confirm, you'll owe ${formatRupees(advance)} back, until shared expenses use it up.`}
        </AppText>
      ) : null}
      {isRejecting ? (
        <AppText>
          Mark it as not received? {sender} will see that, and your balances
          won't change.
        </AppText>
      ) : null}
      <View style={styles.actions}>
        {!incoming ? (
          <Button
            variant="secondary"
            label="Cancel this record"
            busy={isBusy}
            disabled={isBlocked}
            onPress={() => void state.answer(payment.id, "cancel")}
            style={styles.action}
          />
        ) : isRejecting ? (
          <>
            <Button
              variant="secondary"
              label="Go back"
              disabled={isBusy}
              onPress={() => setIsRejecting(false)}
              style={styles.action}
            />
            <Button
              variant="danger"
              label="Not received"
              busy={isBusy}
              onPress={() => void state.answer(payment.id, "reject")}
              style={styles.action}
            />
          </>
        ) : (
          <>
            <Button
              variant="secondary"
              label="Not received"
              disabled={state.busyId !== null}
              onPress={() => setIsRejecting(true)}
              style={styles.action}
            />
            <Button
              label="Yes, received"
              busy={isBusy}
              disabled={isBlocked}
              onPress={() => void state.answer(payment.id, "confirm")}
              style={styles.action}
            />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.md,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
  },
  incoming: {
    borderColor: colors.warning,
    backgroundColor: colors.warningBackground,
  },
  text: { gap: 2 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  action: { flexGrow: 1, flexBasis: 130 },
});
