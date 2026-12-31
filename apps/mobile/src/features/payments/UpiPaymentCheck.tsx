import { useState, type ReactElement } from "react";
import { StyleSheet, View } from "react-native";
import type { PaymentRow } from "@/services/settlements/payment.repository";
import {
  recordSettlement,
  validateSettlementInput,
} from "@/services/settlements/settlement.service";
import { formatRupees } from "@/shared/format";
import { useSubmit } from "@/shared/hooks/useSubmit";
import { parseRupees, rupeesText } from "@/shared/parseRupees";
import { space } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { Button } from "@/shared/ui/Button";
import { Notice } from "@/shared/ui/States";
import { TextField } from "@/shared/ui/TextField";
import { AdvanceNotice } from "./AdvanceNotice";
import type { UpiOutcome } from "./upi";
import type { UpiAttempt } from "./upi-attempt";

/**
 * After a UPI app was opened: asks what was really paid. UPI apps don't tell Chillar the amount, and
 * the user may have changed it there.
 */
export function UpiPaymentCheck({
  attempt,
  outcome,
  owed,
  onRecorded,
  onNotPaid,
}: {
  attempt: UpiAttempt;
  outcome: UpiOutcome;
  /** The most the user can pay this person before it becomes an advance. */
  owed: number;
  onRecorded: (payment: PaymentRow) => void;
  onNotPaid: () => void;
}): ReactElement {
  const { personName: name } = attempt;
  const [amount, setAmount] = useState(() => rupeesText(attempt.amountPaise));
  const [amountError, setAmountError] = useState<string>();
  const { submit, isSubmitting, error } = useSubmit(
    "Unable to record this payment.",
    attempt.clientRequestId,
  );
  const amountPaise = parseRupees(amount);
  const isValid = amountPaise > 0;
  const hasFailed = outcome === "failure";

  async function record(): Promise<void> {
    const problem = validateSettlementInput({ amountPaise }).amount;
    setAmountError(problem);
    if (problem) return;
    const payment = await submit((clientRequestId) =>
      recordSettlement({
        groupId: attempt.groupId,
        toUserId: attempt.personId,
        amountPaise,
        method: "upi",
        note: attempt.note,
        clientRequestId,
      }),
    );
    if (payment) onRecorded(payment);
  }

  const paidButton = (
    <Button
      key="paid"
      variant={hasFailed ? "secondary" : "primary"}
      label={
        isSubmitting
          ? "Recording..."
          : isValid
            ? `I paid ${formatRupees(amountPaise)}`
            : "I paid this amount"
      }
      busy={isSubmitting}
      onPress={() => void record()}
    />
  );
  const notPaidButton = (
    <Button
      key="not-paid"
      variant={hasFailed ? "primary" : "secondary"}
      label={hasFailed ? "Go back and try again" : "I didn't pay"}
      disabled={isSubmitting}
      onPress={onNotPaid}
    />
  );

  return (
    <View style={styles.form}>
      {hasFailed ? (
        <Notice tone="problem" title="The payment didn't go through">
          That's what your UPI app says. If money did leave your account, record
          it below.
        </Notice>
      ) : outcome === "submitted" ? (
        <Notice tone="warning" title="Your bank is still working on it">
          Check in your UPI app that the payment went through before you record
          it.
        </Notice>
      ) : outcome === "success" ? (
        <Notice tone="success">
          Your UPI app says the payment went through.
        </Notice>
      ) : null}
      <TextField
        label={`How much did you pay ${name}?`}
        large
        prefix="₹"
        selectTextOnFocus
        value={amount}
        keyboardType="decimal-pad"
        placeholder="0"
        hint="If you changed the amount in your UPI app, change it here too."
        error={amountError}
        onChangeText={(value) => {
          setAmount(value);
          setAmountError(undefined);
        }}
      />
      {isValid && amountPaise > owed ? (
        <AdvanceNotice
          direction="paid"
          name={name}
          owed={owed}
          advance={amountPaise - owed}
        />
      ) : isValid && amountPaise < owed ? (
        <AppText
          tone="muted"
          accessibilityLiveRegion="polite"
        >{`That leaves ${formatRupees(owed - amountPaise)} still to pay.`}</AppText>
      ) : null}
      {error ? <Notice tone="problem">{error}</Notice> : null}
      <View style={styles.actions}>
        {hasFailed ? [notPaidButton, paidButton] : [paidButton, notPaidButton]}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.xl },
  actions: { gap: 10 },
});
