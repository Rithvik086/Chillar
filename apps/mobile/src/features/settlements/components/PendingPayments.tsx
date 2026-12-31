import { formatPaise } from "@chillar/core";
import { useState, type ReactElement } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { dashboardColors } from "@/features/dashboard/theme";
import type { PaymentRow } from "@/services/settlements/payment.repository";
import { cancelSettlement, confirmSettlement, rejectSettlement } from "@/services/settlements/settlement.service";
import { ErrorNotice } from "@/shared/components/ErrorNotice";
import { toLoadError, type LoadError } from "@/shared/hooks/resource-state";
import { describePayment, type NamesById } from "@/shared/utils/transaction-text";

interface Answer {
  label: string;
  question: string;
  explanation: string;
  send: (paymentId: string) => Promise<PaymentRow>;
}

const METHOD_LABELS: Record<string, string> = { upi: "UPI", cash: "Cash", bank: "Bank transfer" };

/** Payments of one group that wait for the user's answer, or that the user can still cancel. */
export function PendingPayments({ payments, userId, names, onChanged }: {
  payments: readonly PaymentRow[];
  userId: string;
  names: NamesById;
  onChanged: () => void;
}): ReactElement | null {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<LoadError | null>(null);
  const mine = payments.filter(({ status, from_user_id, to_user_id }) =>
    status === "pending" && (from_user_id === userId || to_user_id === userId));
  if (mine.length === 0 && !error) return null;

  function ask(payment: PaymentRow, answer: Answer): void {
    Alert.alert(answer.question, answer.explanation, [
      { text: "Go back", style: "cancel" },
      { text: answer.label, onPress: () => void send(payment.id, answer) },
    ]);
  }

  async function send(paymentId: string, answer: Answer): Promise<void> {
    setBusyId(paymentId);
    setError(null);
    try {
      await answer.send(paymentId);
    } catch (failure) {
      setError(toLoadError(failure, "Unable to update the payment."));
    } finally {
      setBusyId(null);
      onChanged(); // Also after a failure: the other person may have answered first.
    }
  }

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.title}>Waiting for confirmation</Text>
      {error ? <ErrorNotice error={error} /> : null}
      {mine.map((payment) => {
        const amount = formatPaise(payment.amount_paise);
        const isBusy = busyId !== null;
        const button = (answer: Answer, isPrimary = false): ReactElement => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: isBusy }}
            disabled={isBusy}
            onPress={() => ask(payment, answer)}
            style={[styles.button, isPrimary && styles.primary, isBusy && styles.disabled]}
          >
            <Text style={[styles.buttonText, isPrimary && styles.primaryText]}>{answer.label}</Text>
          </Pressable>
        );
        return (
          <View key={payment.id} style={styles.card}>
            <Text style={styles.text}>{describePayment(payment, userId, names)} {amount}</Text>
            <Text style={styles.meta}>
              {[METHOD_LABELS[payment.method], payment.note?.trim()].filter(Boolean).join(" · ") || "Recorded payment"}
            </Text>
            <View style={styles.actions}>
              {payment.to_user_id === userId ? (
                <>
                  {button({
                    label: "Confirm",
                    question: `Did you receive ${amount}?`,
                    explanation: "Balances will change. This can't be undone.",
                    send: confirmSettlement,
                  }, true)}
                  {button({
                    label: "Reject",
                    question: "Reject this payment?",
                    explanation: `Use this if you did not receive ${amount}. Balances stay the same.`,
                    send: rejectSettlement,
                  })}
                </>
              ) : button({
                label: "Cancel payment",
                question: "Cancel this payment?",
                explanation: "This removes the record only. It does not return any money.",
                send: cancelSettlement,
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  title: { color: dashboardColors.text, fontSize: 19, fontWeight: "700" },
  card: {
    padding: 14,
    borderWidth: 1,
    borderColor: dashboardColors.border,
    borderRadius: 8,
    backgroundColor: dashboardColors.surface,
  },
  text: { color: dashboardColors.text, fontSize: 15, fontWeight: "700" },
  meta: { color: dashboardColors.secondary, fontSize: 13, marginTop: 4 },
  actions: { flexDirection: "row", gap: 10, marginTop: 12 },
  button: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: dashboardColors.border,
    borderRadius: 8,
  },
  primary: { borderColor: dashboardColors.primary, backgroundColor: dashboardColors.primary },
  disabled: { opacity: 0.5 },
  buttonText: { color: dashboardColors.secondary, fontWeight: "700" },
  primaryText: { color: dashboardColors.surface },
});
