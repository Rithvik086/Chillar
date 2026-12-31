import { useState, type ReactElement } from "react";
import { StyleSheet, View } from "react-native";
import type { GroupDebts } from "@/features/groups/hooks/useGroupMembers";
import type { FieldErrors } from "@/services/errors";
import {
  PAYMENT_METHODS,
  PAYMENT_NOTE_MAX_LENGTH,
  recordReceivedPayment,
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
import { ConfirmPanel } from "@/shared/ui/ConfirmPanel";
import { Section } from "@/shared/ui/Section";
import { Notice } from "@/shared/ui/States";
import { Tabs } from "@/shared/ui/Tabs";
import { TextField } from "@/shared/ui/TextField";
import { PAYMENT_METHOD_LABELS } from "./paymentMethods";
import { settleUpPosition, type PaymentDirection } from "./settle-up";

const DIRECTIONS = [
  { value: "paid", label: "I paid" },
  { value: "received", label: "I got paid" },
] as const;

/** Records a payment the user made, which the other person confirms, or one they received. */
export function SettleUpForm({
  groupId,
  group,
  userId,
  direction: firstDirection,
  personId: firstPersonId,
  onDone,
}: {
  groupId: string;
  group: GroupDebts;
  userId: string;
  /** Chosen from the user's balance when left out. */
  direction?: PaymentDirection;
  personId?: string;
  onDone: () => void;
}): ReactElement {
  const others = group.members.filter((member) => member.userId !== userId);
  const positionFor = (value: PaymentDirection) =>
    settleUpPosition(group.balances, group.unconfirmed, userId, value);
  /** The person and amount to start from. */
  const startFrom = (value: PaymentDirection, id?: string) => {
    const { suggested } = positionFor(value);
    const person =
      others.find((member) => member.userId === id) ??
      others.find((member) => suggested.has(member.userId)) ??
      (others.length === 1 ? others[0] : undefined);
    const amount = suggested.get(person?.userId ?? "") ?? 0;
    return {
      personId: person?.userId ?? null,
      amount: amount > 0 ? rupeesText(amount) : "",
    };
  };

  const [direction, setDirection] = useState<PaymentDirection>(
    () =>
      firstDirection ??
      (group.balances.some(
        (entry) => entry.userId === userId && entry.balance > 0,
      )
        ? "received"
        : "paid"),
  );
  const [{ personId, amount }, setPayment] = useState(() =>
    startFrom(direction, firstPersonId),
  );
  const [method, setMethod] = useState<PaymentMethod>("upi");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<FieldErrors<SettlementField | "person">>(
    {},
  );
  const [isConfirming, setIsConfirming] = useState(false);
  const [recorded, setRecorded] = useState<string | null>(null);
  const { submit, isSubmitting, error } = useSubmit(
    "Unable to record this payment.",
  );

  const isPaid = direction === "paid";
  const person = others.find((member) => member.userId === personId);
  const { suggested, owedWith } = positionFor(direction);
  const amountPaise = parseRupees(amount);
  const debt = suggested.get(personId ?? "") ?? 0;
  const owed = person ? owedWith(person.userId) : 0;
  const advance = person && amountPaise > owed ? amountPaise - owed : 0;
  const unconfirmed = group.unconfirmed
    .filter(
      ({ fromUserId, toUserId }) =>
        (isPaid ? toUserId : fromUserId) === personId,
    )
    .reduce((sum, payment) => sum + payment.amount, 0);

  function restart(value: PaymentDirection, id?: string): void {
    setDirection(value);
    setPayment(startFrom(value, id));
    setErrors({});
    setIsConfirming(false);
  }

  async function record(): Promise<void> {
    const problems: typeof errors = validateSettlementInput({
      amountPaise,
      method,
      note,
    });
    if (!person)
      problems.person = isPaid
        ? "Choose who you paid."
        : "Choose who paid you.";
    setErrors(problems);
    if (!person || Object.keys(problems).length > 0)
      return setIsConfirming(false);
    // Money received counts at once and can't be undone, so that is always asked about.
    if ((advance > 0 || !isPaid) && !isConfirming) return setIsConfirming(true);
    const payment = await submit((clientRequestId) => {
      const details = { groupId, amountPaise, method, note, clientRequestId };
      return isPaid
        ? recordSettlement({ ...details, toUserId: person.userId })
        : recordReceivedPayment({ ...details, fromUserId: person.userId });
    });
    if (!payment) return;
    const sum = formatRupees(payment.amount_paise);
    setRecorded(
      isPaid
        ? `${sum} to ${person.name} is recorded. Your balance changes once they confirm they received it.`
        : `${sum} from ${person.name} is recorded, and both your balances are up to date.`,
    );
  }

  if (recorded) {
    return (
      <View style={styles.form}>
        <Notice
          tone="success"
          title={isPaid ? "Waiting for confirmation" : "Payment recorded"}
        >
          {recorded}
        </Notice>
        <Button label="Back to the group" onPress={onDone} />
      </View>
    );
  }

  return (
    <View style={styles.form}>
      <Tabs
        label="Who paid"
        options={DIRECTIONS}
        value={direction}
        onChange={(value) => {
          if (value !== direction) restart(value);
        }}
      />
      <AppText tone="muted">
        {isPaid
          ? "Pay the person directly first. Chillar keeps the record; it doesn't move money."
          : "Record money you have already received. The other person doesn't need to do anything."}
      </AppText>
      <Section title={isPaid ? "Who did you pay?" : "Who paid you?"}>
        <ChipGroup
          label={isPaid ? "Who you paid" : "Who paid you"}
          options={others.map((member) => ({
            value: member.userId,
            label: member.name,
          }))}
          value={personId}
          onChange={(id) => restart(direction, id)}
        />
        {errors.person ? (
          <AppText variant="caption" tone="negative">
            {errors.person}
          </AppText>
        ) : null}
        {person ? (
          <AppText
            variant="label"
            tone={debt === 0 ? "muted" : isPaid ? "negative" : "positive"}
          >
            {isPaid
              ? debt > 0
                ? `To settle up, pay ${person.name} ${formatRupees(debt)}.`
                : owed > 0
                  ? `You can pay ${person.name} up to ${formatRupees(owed)} of what you owe.`
                  : `You don't owe ${person.name} anything${unconfirmed > 0 ? " more" : ""}.`
              : debt > 0
                ? `To settle up, ${person.name} pays you ${formatRupees(debt)}.`
                : owed > 0
                  ? `${person.name} can pay you up to ${formatRupees(owed)} of what they owe.`
                  : `${person.name} doesn't owe you anything${unconfirmed > 0 ? " more" : ""}.`}
          </AppText>
        ) : null}
        {person && unconfirmed > 0 ? (
          isPaid ? (
            <AppText
              variant="caption"
              tone="muted"
            >{`${formatRupees(unconfirmed)} you already recorded is waiting for ${person.name} to confirm.`}</AppText>
          ) : (
            <Notice
              tone="warning"
              title={`${person.name} already recorded ${formatRupees(unconfirmed)}`}
            >
              If this is the same money, go back and confirm that payment
              instead. Recording it here as well would count it twice.
            </Notice>
          )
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
          setPayment({ personId, amount: value });
          setIsConfirming(false);
          setErrors((current) => ({ ...current, amount: undefined }));
        }}
      />
      {person && advance > 0 ? (
        <Notice
          tone="warning"
          title={
            isPaid
              ? owed > 0
                ? `That's ${formatRupees(advance)} more than you owe ${person.name}`
                : `You don't owe ${person.name} anything`
              : owed > 0
                ? `That's ${formatRupees(advance)} more than ${person.name} owes you`
                : `${person.name} doesn't owe you anything`
          }
        >
          {isPaid
            ? `${formatRupees(advance)} will count as an advance. Your share of later expenses in this group is taken off it automatically.`
            : `${formatRupees(advance)} will count as an advance from ${person.name}. Their share of later expenses in this group is taken off it automatically.`}
        </Notice>
      ) : null}
      <Section title={isPaid ? "How did you pay?" : "How did they pay?"}>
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
      {isConfirming && person ? (
        <ConfirmPanel
          question={
            isPaid
              ? `Record ${formatRupees(amountPaise)} to ${person.name} anyway?`
              : `Did ${person.name} pay you ${formatRupees(amountPaise)}?`
          }
          detail={
            isPaid
              ? undefined
              : "It counts straight away, and it can't be undone."
          }
          confirmLabel={isSubmitting ? "Recording..." : "Yes, record it"}
          busy={isSubmitting}
          onConfirm={() => void record()}
          onCancel={() => setIsConfirming(false)}
        />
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
});
