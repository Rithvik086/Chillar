import { useState, type ReactElement } from "react";
import { StyleSheet, View } from "react-native";
import type { GroupDebts } from "@/features/groups/hooks/useGroupMembers";
import type { FieldErrors } from "@/services/errors";
import {
  PAYMENT_METHODS, PAYMENT_NOTE_MAX_LENGTH, recordSettlement, validateSettlementInput,
  type PaymentMethod, type SettlementField,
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

export function SettleUpForm({ groupId, group, userId, onDone }: {
  groupId: string;
  group: GroupDebts;
  userId: string;
  onDone: () => void;
}): ReactElement {
  const others = group.members.filter((member) => member.userId !== userId);
  const owed = new Map(group.debts.filter(({ fromUserId }) => fromUserId === userId).map(({ toUserId, amount }) => [toUserId, amount]));
  const suggested = others.find((member) => owed.has(member.userId)) ?? (others.length === 1 ? others[0] : undefined);
  const amountFor = (id: string | undefined): string => rupeesText(owed.get(id ?? "") ?? 0).replace(/^0$/, "");

  const [recipientId, setRecipientId] = useState<string | null>(suggested?.userId ?? null);
  const [amount, setAmount] = useState(amountFor(suggested?.userId));
  const [method, setMethod] = useState<PaymentMethod>("upi");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<FieldErrors<SettlementField | "recipient">>({});
  const [recorded, setRecorded] = useState<string | null>(null);
  const { submit, isSubmitting, error } = useSubmit("Unable to record this payment.");

  const recipient = others.find((member) => member.userId === recipientId);
  const amountPaise = parseRupees(amount);
  const debt = owed.get(recipientId ?? "") ?? 0;

  async function record(): Promise<void> {
    const problems: typeof errors = validateSettlementInput({ amountPaise, method, note });
    if (!recipient) problems.recipient = "Choose who you paid.";
    setErrors(problems);
    if (!recipient || Object.keys(problems).length > 0) return;
    const payment = await submit((clientRequestId) =>
      recordSettlement({ groupId, toUserId: recipient.userId, amountPaise, method, note, clientRequestId }));
    if (payment) setRecorded(`${formatRupees(payment.amount_paise)} to ${recipient.name} is recorded. Your balance changes once they confirm they received it.`);
  }

  if (recorded) {
    return (
      <View style={styles.form}>
        <Notice tone="success" title="Waiting for confirmation">{recorded}</Notice>
        <Button label="Back to the group" onPress={onDone} />
      </View>
    );
  }

  return (
    <View style={styles.form}>
      <AppText tone="muted">Pay the person directly first. Chillar keeps the record; it doesn't move money.</AppText>
      <Section title="Who did you pay?">
        <ChipGroup
          label="Who you paid"
          options={others.map((member) => ({ value: member.userId, label: member.name }))}
          value={recipientId}
          onChange={(id) => { setRecipientId(id); setAmount(amountFor(id)); setErrors({}); }}
        />
        {errors.recipient ? <AppText variant="caption" tone="negative">{errors.recipient}</AppText> : null}
        {recipient ? (
          <AppText variant="label" tone={debt > 0 ? "negative" : "muted"}>
            {debt > 0 ? `To settle up, pay ${recipient.name} ${formatRupees(debt)}.` : `No payment to ${recipient.name} is needed to settle up.`}
          </AppText>
        ) : null}
      </Section>
      <TextField
        label="Amount" large prefix="₹" selectTextOnFocus value={amount} keyboardType="decimal-pad" placeholder="0" error={errors.amount}
        onChangeText={(value) => { setAmount(value); setErrors((current) => ({ ...current, amount: undefined })); }}
      />
      {recipient && amountPaise > debt ? (
        <Notice tone="warning">{`This is ${formatRupees(amountPaise - debt)} more than needed. ${recipient.name} would then owe the difference back to the group.`}</Notice>
      ) : null}
      <Section title="How did you pay?">
        <ChipGroup label="Payment method" options={PAYMENT_METHODS.map((value) => ({ value, label: PAYMENT_METHOD_LABELS[value] }))} value={method} onChange={setMethod} />
      </Section>
      <TextField label="Note" optional value={note} maxLength={PAYMENT_NOTE_MAX_LENGTH} onChangeText={setNote} error={errors.note} />
      {error ? <Notice tone="problem">{error}</Notice> : null}
      <Button label={isSubmitting ? "Recording..." : "Record payment"} busy={isSubmitting} onPress={() => void record()} />
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: space.xl } });
