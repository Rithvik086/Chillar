import { formatPaise, type Balances } from "@chillar/core";
import { useState, type ReactElement } from "react";
import { StyleSheet, Text, View } from "react-native";
import { dashboardColors } from "@/features/dashboard/theme";
import { overpaymentWarning, type Recipient } from "@/features/settlements/utils/settle-up";
import { newRequestId } from "@/services/request-id";
import type { PaymentRow } from "@/services/settlements/payment.repository";
import {
  PAYMENT_NOTE_MAX_LENGTH,
  recordSettlement,
  validateSettlementInput,
  type CreateSettlementInput,
  type PaymentMethod,
} from "@/services/settlements/settlement.service";
import { ErrorNotice } from "@/shared/components/ErrorNotice";
import { Choices, Field, FormInput, SubmitButton } from "@/shared/components/form";
import { useSubmission } from "@/shared/hooks/useSubmission";
import { parseRupees, toRupeesInput } from "@/shared/utils/money-input";

const METHODS: readonly { value: PaymentMethod; label: string }[] = [
  { value: "upi", label: "UPI" },
  { value: "cash", label: "Cash" },
  { value: "bank", label: "Bank transfer" },
  { value: "other", label: "Other" },
];

export function SettleUpForm({ groupId, userId, balances, recipients, waiting, onSaved }: {
  groupId: string;
  userId: string;
  balances: Balances;
  recipients: readonly Recipient[];
  /** The user's payments that are not confirmed yet. */
  waiting: readonly PaymentRow[];
  onSaved: () => void;
}): ReactElement {
  const suggested = recipients[0]?.owed ? recipients[0] : null;
  const [recipientId, setRecipientId] = useState<string | null>(suggested?.userId ?? null);
  const [amount, setAmount] = useState(suggested ? toRupeesInput(suggested.owed) : "");
  const [method, setMethod] = useState<PaymentMethod>("upi");
  const [note, setNote] = useState("");
  const [wasChecked, setWasChecked] = useState(false);
  const { submit, isSubmitting, error, isUnconfirmed } = useSubmission(() => {
    const clientRequestId = newRequestId();
    return (input: Omit<CreateSettlementInput, "clientRequestId">) => recordSettlement({ ...input, clientRequestId });
  }, "Unable to record the payment.");

  const recipient = recipients.find((person) => person.userId === recipientId) ?? null;
  const amountPaise = parseRupees(amount) ?? Number.NaN;
  const details = { amountPaise, method, note };
  const errors = wasChecked ? validateSettlementInput(details) : {};
  const warning = recipient ? overpaymentWarning(balances, userId, recipient, amountPaise) : null;
  const alreadyWaiting = waiting
    .filter((payment) => payment.to_user_id === recipientId)
    .reduce((total, payment) => total + payment.amount_paise, 0);
  // A recorded payment cannot be edited. Until it is known whether one was saved, only the same
  // details may be sent again, so the same payment is never recorded twice.
  const isFixed = isSubmitting || isUnconfirmed;

  function choose(id: string): void {
    setRecipientId(id);
    const owed = recipients.find((person) => person.userId === id)?.owed;
    setAmount(owed ? toRupeesInput(owed) : "");
  }

  async function save(): Promise<void> {
    setWasChecked(true);
    if (!recipient || Object.keys(validateSettlementInput(details)).length > 0) return;
    if (await submit({ groupId, toUserId: recipient.userId, ...details })) onSaved();
  }

  return (
    <View style={styles.form}>
      <Field label="Who did you pay?" error={wasChecked && !recipient ? "Choose who you paid." : undefined}>
        <Choices
          disabled={isFixed}
          onChange={choose}
          options={recipients.map(({ userId: id, name, owed }) => ({
            value: id,
            label: owed > 0 ? `${name} · you owe ${formatPaise(owed)}` : name,
          }))}
          value={recipientId}
        />
      </Field>

      <Field label="Amount" error={errors.amount}>
        <FormInput
          accessibilityLabel="Amount in rupees"
          editable={!isFixed}
          invalid={!!errors.amount}
          keyboardType="decimal-pad"
          onChangeText={setAmount}
          placeholder="₹0"
          style={styles.amount}
          value={amount}
        />
        {warning ? <Text style={styles.warning}>{warning}</Text> : null}
        {recipient && alreadyWaiting > 0 ? (
          <Text style={styles.warning}>
            {recipient.name} still has to confirm {formatPaise(alreadyWaiting)} you recorded earlier.
          </Text>
        ) : null}
      </Field>

      <Field label="How did you pay?" error={errors.method}>
        <Choices disabled={isFixed} onChange={setMethod} options={METHODS} value={method} />
      </Field>

      <Field label="Note" optional error={errors.note}>
        <FormInput
          accessibilityLabel="Note"
          editable={!isFixed}
          maxLength={PAYMENT_NOTE_MAX_LENGTH}
          onChangeText={setNote}
          value={note}
        />
      </Field>

      <Text style={styles.explanation}>
        Chillar doesn't send money. Pay {recipient?.name ?? "the person"} yourself, then record it here. Balances change
        once {recipient?.name ?? "the person"} confirms it.
      </Text>
      {error ? <ErrorNotice error={error} /> : null}
      {isUnconfirmed ? (
        <Text style={styles.explanation}>
          This payment may already be saved, so its details can't be changed here. Try again to make sure. It won't be
          recorded twice.
        </Text>
      ) : null}
      <SubmitButton
        busyLabel="Recording..."
        isBusy={isSubmitting}
        label={isUnconfirmed ? "Try again" : "Record payment"}
        onPress={() => void save()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 22, marginTop: 8 },
  amount: { fontSize: 22, fontWeight: "700", minHeight: 56 },
  warning: {
    marginTop: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: "#FDE68A",
    borderRadius: 8,
    backgroundColor: "#FFFBEB",
    color: "#92400E",
    lineHeight: 20,
  },
  explanation: { color: dashboardColors.secondary, lineHeight: 20 },
});
