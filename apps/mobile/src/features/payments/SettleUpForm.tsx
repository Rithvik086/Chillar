import { useState, type ReactElement } from "react";
import { StyleSheet, View } from "react-native";
import type { GroupDebts } from "@/features/groups/hooks/useGroupMembers";
import type { FieldErrors } from "@/services/errors";
import { newRequestId } from "@/services/request-id";
import type { PaymentRow } from "@/services/settlements/payment.repository";
import {
  PAYMENT_METHODS,
  PAYMENT_NOTE_MAX_LENGTH,
  recordReceivedPayment,
  recordSettlement,
  validateSettlementInput,
  type PaymentMethod,
  type SettlementField,
} from "@/services/settlements/settlement.service";
import { copyText } from "@/shared/copyText";
import { formatRupees } from "@/shared/format";
import { useSubmit } from "@/shared/hooks/useSubmit";
import { parseRupees, rupeesText } from "@/shared/parseRupees";
import { space } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { Button } from "@/shared/ui/Button";
import { ChipGroup } from "@/shared/ui/Chip";
import { ConfirmPanel } from "@/shared/ui/ConfirmPanel";
import { Section, TextButton } from "@/shared/ui/Section";
import { Notice } from "@/shared/ui/States";
import { Tabs } from "@/shared/ui/Tabs";
import { TextField } from "@/shared/ui/TextField";
import { AdvanceNotice } from "./AdvanceNotice";
import { openUpiApp } from "./open-upi";
import { PAYMENT_METHOD_LABELS } from "./paymentMethods";
import { settleUpPosition, type PaymentDirection } from "./settle-up";
import { upiLink, type UpiOutcome } from "./upi";
import {
  clearUpiAttempt,
  saveUpiAttempt,
  type UpiAttempt,
} from "./upi-attempt";
import { UpiPaymentCheck } from "./UpiPaymentCheck";
import { useUpiId } from "./useUpiId";

const DIRECTIONS = [
  { value: "paid", label: "I paid" },
  { value: "received", label: "I got paid" },
] as const;

/**
 * Records a payment the user made, which the other person confirms, or one they received. Can open a
 * UPI app to make the payment first.
 */
export function SettleUpForm({
  groupId,
  group,
  userId,
  direction: firstDirection,
  personId: firstPersonId,
  attempt: firstAttempt,
  onDone,
}: {
  groupId: string;
  group: GroupDebts;
  userId: string;
  /** Chosen from the user's balance when left out. */
  direction?: PaymentDirection;
  personId?: string;
  /** A UPI payment that the user started earlier, without saying whether they paid. */
  attempt?: UpiAttempt;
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
      (firstAttempt ? "paid" : firstDirection) ??
      (group.balances.some(
        (entry) => entry.userId === userId && entry.balance > 0,
      )
        ? "received"
        : "paid"),
  );
  const [{ personId, amount }, setPayment] = useState(() =>
    firstAttempt
      ? {
          personId: firstAttempt.personId as string | null,
          amount: rupeesText(firstAttempt.amountPaise),
        }
      : startFrom(direction, firstPersonId),
  );
  const [method, setMethod] = useState<PaymentMethod>("upi");
  const [note, setNote] = useState(firstAttempt?.note ?? "");
  const [errors, setErrors] = useState<FieldErrors<SettlementField | "person">>(
    {},
  );
  /** What the user is asked to confirm first. */
  const [confirming, setConfirming] = useState<"record" | "pay" | null>(null);
  const [attempt, setAttempt] = useState(firstAttempt ?? null);
  const [outcome, setOutcome] = useState<UpiOutcome>("unknown");
  const [upiError, setUpiError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [recorded, setRecorded] = useState<string | null>(null);
  const { submit, isSubmitting, error } = useSubmit(
    "Unable to record this payment.",
  );

  const isPaid = direction === "paid";
  const upiId = useUpiId(isPaid ? (personId ?? undefined) : undefined);
  const canPayByUpi = isPaid && method === "upi" && typeof upiId === "string";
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
    setConfirming(null);
    setUpiError(null);
  }

  /** The person, once the form is complete and the user has confirmed whatever needs it. */
  function checked(action: "record" | "pay") {
    const problems: typeof errors = validateSettlementInput({
      amountPaise,
      method,
      note,
    });
    if (!person)
      problems.person = isPaid
        ? "Choose who you're paying."
        : "Choose who paid you.";
    setErrors(problems);
    if (!person || Object.keys(problems).length > 0) {
      setConfirming(null);
      return null;
    }
    // Money received counts at once and can't be undone, so that is always asked about.
    if ((advance > 0 || !isPaid) && confirming !== action) {
      setConfirming(action);
      return null;
    }
    return person;
  }

  async function record(): Promise<void> {
    const person = checked("record");
    if (!person) return;
    const payment = await submit((clientRequestId) => {
      const details = { groupId, amountPaise, method, note, clientRequestId };
      return isPaid
        ? recordSettlement({ ...details, toUserId: person.userId })
        : recordReceivedPayment({ ...details, fromUserId: person.userId });
    });
    if (payment) finish(payment, person.name);
  }

  function finish(payment: PaymentRow, name: string): void {
    const sum = formatRupees(payment.amount_paise);
    setRecorded(
      isPaid
        ? `${sum} to ${name} is recorded. Your balance changes once they confirm they received it.`
        : `${sum} from ${name} is recorded, and both your balances are up to date.`,
    );
  }

  async function payByUpi(): Promise<void> {
    const person = checked("pay");
    if (!person || !upiId) return;
    const started: UpiAttempt = {
      userId,
      groupId,
      personId: person.userId,
      personName: person.name,
      amountPaise,
      note,
      clientRequestId: newRequestId(),
    };
    setUpiError(null);
    setConfirming(null);
    setOutcome("unknown");
    await saveUpiAttempt(started);
    // Shown behind the UPI app, so that it is there when the user comes back.
    setAttempt(started);
    try {
      setOutcome(
        await openUpiApp(
          upiLink({ upiId, name: person.name, amountPaise, note }),
        ),
      );
    } catch (problem) {
      setUpiError(
        problem instanceof Error ? problem.message : "No UPI app opened.",
      );
      endAttempt();
    }
  }

  function endAttempt(): void {
    setAttempt(null);
    void clearUpiAttempt();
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

  if (attempt) {
    return (
      <UpiPaymentCheck
        key={attempt.clientRequestId}
        attempt={attempt}
        outcome={outcome}
        owed={owedWith(attempt.personId)}
        onRecorded={(payment) => {
          finish(payment, attempt.personName);
          endAttempt();
        }}
        onNotPaid={endAttempt}
      />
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
        {canPayByUpi
          ? "Pay with your own UPI app, then tell Chillar how much you paid. The money goes straight to them."
          : isPaid
            ? "Pay the person directly first. Chillar keeps the record; it doesn't move money."
            : "Record money you have already received. The other person doesn't need to do anything."}
      </AppText>
      <Section title={isPaid ? "Who are you paying?" : "Who paid you?"}>
        <ChipGroup
          label={isPaid ? "Who you're paying" : "Who paid you"}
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
          setConfirming(null);
          setErrors((current) => ({ ...current, amount: undefined }));
        }}
      />
      {person && advance > 0 ? (
        <AdvanceNotice
          direction={direction}
          name={person.name}
          owed={owed}
          advance={advance}
        />
      ) : null}
      <Section title={isPaid ? "How are you paying?" : "How did they pay?"}>
        <ChipGroup
          label="Payment method"
          options={PAYMENT_METHODS.map((value) => ({
            value,
            label: PAYMENT_METHOD_LABELS[value],
          }))}
          value={method}
          onChange={(value) => {
            setMethod(value);
            setConfirming(null);
          }}
        />
        {person && isPaid && method === "upi" ? (
          upiId ? (
            <View style={styles.upi}>
              <AppText selectable>
                {person.name}'s UPI ID:{" "}
                <AppText variant="strong">{upiId}</AppText>
              </AppText>
              <TextButton
                label={copied === upiId ? "Copied" : "Copy UPI ID"}
                onPress={() =>
                  void copyText(upiId).then((isCopied) => {
                    if (isCopied) setCopied(upiId);
                  })
                }
              />
              <AppText variant="caption" tone="muted">
                Check the name your UPI app shows before you pay. If the app
                refuses, copy the UPI ID and pay from there.
              </AppText>
            </View>
          ) : upiId === null ? (
            <AppText variant="caption" tone="muted">
              {`${person.name} hasn't added a UPI ID. Pay them as you usually do, then record it here. They can add one under Profile.`}
            </AppText>
          ) : null
        ) : null}
      </Section>
      <TextField
        label="Note"
        optional
        value={note}
        maxLength={PAYMENT_NOTE_MAX_LENGTH}
        onChangeText={setNote}
        error={errors.note}
      />
      {(error ?? upiError) ? (
        <Notice tone="problem">{error ?? upiError}</Notice>
      ) : null}
      {confirming && person ? (
        <ConfirmPanel
          question={
            confirming === "pay"
              ? `Pay ${person.name} ${formatRupees(amountPaise)} anyway?`
              : isPaid
                ? `Record ${formatRupees(amountPaise)} to ${person.name} anyway?`
                : `Did ${person.name} pay you ${formatRupees(amountPaise)}?`
          }
          detail={
            isPaid
              ? undefined
              : "It counts straight away, and it can't be undone."
          }
          confirmLabel={
            confirming === "pay"
              ? "Yes, open my UPI app"
              : isSubmitting
                ? "Recording..."
                : "Yes, record it"
          }
          busy={isSubmitting}
          onConfirm={() => void (confirming === "pay" ? payByUpi() : record())}
          onCancel={() => setConfirming(null)}
        />
      ) : (
        <View style={styles.actions}>
          {canPayByUpi ? (
            <Button
              label={
                amountPaise > 0
                  ? `Pay ${formatRupees(amountPaise)} with a UPI app`
                  : "Pay with a UPI app"
              }
              disabled={isSubmitting}
              onPress={() => void payByUpi()}
            />
          ) : null}
          <Button
            variant={canPayByUpi ? "secondary" : "primary"}
            label={
              isSubmitting
                ? "Recording..."
                : canPayByUpi
                  ? "I've already paid"
                  : "Record payment"
            }
            busy={isSubmitting}
            onPress={() => void record()}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.xl },
  actions: { gap: 10 },
  upi: { gap: space.md },
});
