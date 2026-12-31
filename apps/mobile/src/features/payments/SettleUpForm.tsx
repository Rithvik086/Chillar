import { useState, type ReactElement } from "react";
import { StyleSheet, View } from "react-native";
import type { GroupDebts } from "@/features/groups/hooks/useGroupMembers";
import type { FieldErrors } from "@/services/errors";
import {
  PAYMENT_METHODS,
  PAYMENT_NOTE_MAX_LENGTH,
  recordSettlement,
  validateSettlementInput,
  type PaymentMethod,
  type SettlementField,
} from "@/services/settlements/settlement.service";
import { formatRupees } from "@/shared/format";
import { useSubmit } from "@/shared/hooks/useSubmit";
import { parseRupees, rupeesText } from "@/shared/parseRupees";
import { space } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { Button } from "@/shared/ui/Button";
import { ChipGroup } from "@/shared/ui/Chip";
import { Section } from "@/shared/ui/Section";
import { Notice } from "@/shared/ui/States";
import { TextField } from "@/shared/ui/TextField";
import { PAYMENT_METHOD_LABELS } from "./paymentMethods";
import { settleUpPosition } from "./settle-up";

export function SettleUpForm({
  groupId,
  group,
  userId,
  onDone,
}: {
  groupId: string;
  group: GroupDebts;
  userId: string;
  onDone: () => void;
}): ReactElement {
  const others = group.members.filter((member) => member.userId !== userId);
  const { suggested: debts, owedTo } = settleUpPosition(
    group.balances,
    group.waiting,
    userId,
  );
  const suggested =
    others.find((member) => debts.has(member.userId)) ??
    (others.length === 1 ? others[0] : undefined);
  const amountFor = (id: string | undefined): string =>
    rupeesText(debts.get(id ?? "") ?? 0).replace(/^0$/, "");

  const [recipientId, setRecipientId] = useState<string | null>(
    suggested?.userId ?? null,
  );
  const [amount, setAmount] = useState(amountFor(suggested?.userId));
  const [method, setMethod] = useState<PaymentMethod>("upi");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<
    FieldErrors<SettlementField | "recipient">
  >({});
  /** Asked before recording more than is owed. */
  const [isConfirming, setIsConfirming] = useState(false);
  const [recorded, setRecorded] = useState<string | null>(null);
  const { submit, isSubmitting, error } = useSubmit(
    "Unable to record this payment.",
  );

  const recipient = others.find((member) => member.userId === recipientId);
  const amountPaise = parseRupees(amount);
  const debt = debts.get(recipientId ?? "") ?? 0;
  const owed = recipient ? owedTo(recipient.userId) : 0;
  const advance = recipient && amountPaise > owed ? amountPaise - owed : 0;
  const waiting = group.waiting
    .filter(({ toUserId }) => toUserId === recipientId)
    .reduce((sum, payment) => sum + payment.amount, 0);

  async function record(): Promise<void> {
    const problems: typeof errors = validateSettlementInput({
      amountPaise,
      method,
      note,
    });
    if (!recipient) problems.recipient = "Choose who you paid.";
    setErrors(problems);
    if (!recipient || Object.keys(problems).length > 0) return;
    if (advance > 0 && !isConfirming) return setIsConfirming(true);
    const payment = await submit((clientRequestId) =>
      recordSettlement({
        groupId,
        toUserId: recipient.userId,
        amountPaise,
        method,
        note,
        clientRequestId,
      }),
    );
    if (payment)
      setRecorded(
        `${formatRupees(payment.amount_paise)} to ${recipient.name} is recorded. Your balance changes once they confirm they received it.`,
      );
  }

  if (recorded) {
    return (
      <View style={styles.form}>
        <Notice tone="success" title="Waiting for confirmation">
          {recorded}
        </Notice>
        <Button label="Back to the group" onPress={onDone} />
      </View>
    );
  }

  return (
    <View style={styles.form}>
      <AppText tone="muted">
        Pay the person directly first. Chillar keeps the record; it doesn't move
        money.
      </AppText>
      <Section title="Who did you pay?">
        <ChipGroup
          label="Who you paid"
          options={others.map((member) => ({
            value: member.userId,
            label: member.name,
          }))}
          value={recipientId}
          onChange={(id) => {
            setRecipientId(id);
            setAmount(amountFor(id));
            setErrors({});
            setIsConfirming(false);
          }}
        />
        {errors.recipient ? (
          <AppText variant="caption" tone="negative">
            {errors.recipient}
          </AppText>
        ) : null}
        {recipient ? (
          <AppText variant="label" tone={debt > 0 ? "negative" : "muted"}>
            {debt > 0
              ? `To settle up, pay ${recipient.name} ${formatRupees(debt)}.`
              : owed > 0
                ? `You can pay ${recipient.name} up to ${formatRupees(owed)} of what you owe.`
                : `You don't owe ${recipient.name} anything${waiting > 0 ? " more" : ""}.`}
          </AppText>
        ) : null}
        {recipient && waiting > 0 ? (
          <AppText
            variant="caption"
            tone="muted"
          >{`${formatRupees(waiting)} you already recorded is waiting for ${recipient.name} to confirm.`}</AppText>
        ) : null}
      </Section>
      <TextField
        label="Amount"
        large
        prefix="₹"
        selectTextOnFocus
        value={amount}
        keyboardType="decimal-pad"
        placeholder="0"
        error={errors.amount}
        onChangeText={(value) => {
          setAmount(value);
          setIsConfirming(false);
          setErrors((current) => ({ ...current, amount: undefined }));
        }}
      />
      {recipient && advance > 0 ? (
        <Notice
          tone="warning"
          title={
            owed > 0
              ? `That's ${formatRupees(advance)} more than you owe ${recipient.name}`
              : `You don't owe ${recipient.name} anything`
          }
        >
          {`${formatRupees(advance)} will count as an advance. Your share of later expenses in this group is taken off it automatically.`}
        </Notice>
      ) : null}
      <Section title="How did you pay?">
        <ChipGroup
          label="Payment method"
          options={PAYMENT_METHODS.map((value) => ({
            value,
            label: PAYMENT_METHOD_LABELS[value],
          }))}
          value={method}
          onChange={setMethod}
        />
      </Section>
      <TextField
        label="Note"
        optional
        value={note}
        maxLength={PAYMENT_NOTE_MAX_LENGTH}
        onChangeText={setNote}
        error={errors.note}
      />
      {error ? <Notice tone="problem">{error}</Notice> : null}
      {isConfirming && recipient ? (
        <View style={styles.confirm}>
          <AppText
            variant="strong"
            accessibilityLiveRegion="polite"
          >{`Record ${formatRupees(amountPaise)} to ${recipient.name} anyway?`}</AppText>
          <View style={styles.actions}>
            <Button
              variant="secondary"
              label="Go back"
              disabled={isSubmitting}
              onPress={() => setIsConfirming(false)}
              style={styles.action}
            />
            <Button
              label={isSubmitting ? "Recording..." : "Yes, record it"}
              busy={isSubmitting}
              onPress={() => void record()}
              style={styles.action}
            />
          </View>
        </View>
      ) : (
        <Button
          label={isSubmitting ? "Recording..." : "Record payment"}
          busy={isSubmitting}
          onPress={() => void record()}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.xl },
  confirm: { gap: space.md },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  action: { flexGrow: 1, flexBasis: 130 },
});
