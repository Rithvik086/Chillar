import { formatPaise } from "@chillar/core";
import { useMemo, useState, type ReactElement } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { dashboardColors } from "@/features/dashboard/theme";
import { createExpenseSubmission } from "@/features/expenses/utils/create-expense-submission";
import {
  amountDifference,
  emptyExpenseForm,
  previewShares,
  splitDifference,
  toExpenseInput,
  type ExpenseForm,
} from "@/features/expenses/utils/expense-form";
import type { FieldErrors } from "@/services/errors";
import type { ExpenseField, ExpenseSplitType } from "@/services/expenses/expense.types";
import { DESCRIPTION_MAX_LENGTH, NOTES_MAX_LENGTH, validateExpenseInput } from "@/services/expenses/expense.validation";
import type { GroupMember } from "@/services/groups/group.types";
import { newRequestId } from "@/services/request-id";
import { ErrorNotice } from "@/shared/components/ErrorNotice";
import { Choices, Field, FormInput, SubmitButton } from "@/shared/components/form";
import { useSubmission } from "@/shared/hooks/useSubmission";

const SPLIT_TYPES: readonly { value: ExpenseSplitType; label: string }[] = [
  { value: "equal", label: "Equally" },
  { value: "exact", label: "Amounts" },
  { value: "percentage", label: "Percent" },
  { value: "shares", label: "Shares" },
];
const VALUE_INPUTS = {
  exact: { placeholder: "₹0", label: "amount in rupees" },
  percentage: { placeholder: "0%", label: "percentage" },
  shares: { placeholder: "1", label: "number of shares" },
} as const;

export function AddExpenseForm({ groupId, userId, members, onSaved }: {
  groupId: string;
  userId: string;
  members: readonly GroupMember[];
  onSaved: () => void;
}): ReactElement {
  const [form, setForm] = useState<ExpenseForm>(() => emptyExpenseForm(userId));
  const [wasChecked, setWasChecked] = useState(false);
  const { submit, isSubmitting, error } = useSubmission(
    () => createExpenseSubmission(groupId, newRequestId()),
    "Unable to save the expense.",
  );

  const input = useMemo(() => toExpenseInput(form, members.map((member) => member.userId)), [form, members]);
  // Nothing is marked wrong until the first attempt to save. After that, errors clear while typing.
  const errors: FieldErrors<ExpenseField> = wasChecked ? validateExpenseInput(input) : {};
  const shares = previewShares(input);
  const { splitType } = form;

  const change = (changes: Partial<ExpenseForm>): void => setForm((current) => ({ ...current, ...changes }));
  const nameOf = (member: GroupMember): string => (member.userId === userId ? "You" : member.name);

  async function save(): Promise<void> {
    setWasChecked(true);
    if (Object.keys(validateExpenseInput(input)).length > 0) return;
    if (await submit(input)) onSaved();
  }

  return (
    <View style={styles.form}>
      {members.length === 1 ? (
        <Text style={styles.note}>You're the only person in this group, so there's no one to split with yet.</Text>
      ) : null}

      <Field label="Description" error={errors.description}>
        <FormInput
          accessibilityLabel="Description"
          invalid={!!errors.description}
          maxLength={DESCRIPTION_MAX_LENGTH}
          onChangeText={(description) => change({ description })}
          placeholder="e.g. Dinner"
          value={form.description}
        />
      </Field>

      <Field label="Amount" error={errors.amount}>
        <FormInput
          accessibilityLabel="Amount in rupees"
          invalid={!!errors.amount}
          keyboardType="decimal-pad"
          onChangeText={(amount) => change({ amount })}
          placeholder="₹0"
          style={styles.amount}
          value={form.amount}
        />
      </Field>

      <Field
        label="Paid by"
        error={errors.payers}
        hint={form.hasSeveralPayers ? amountDifference(input.amountPaise, input.payers.map(({ amount }) => amount)) : null}
      >
        {form.hasSeveralPayers ? (
          members.map((member) => (
            <View key={member.userId} style={styles.row}>
              <Text numberOfLines={1} style={styles.name}>{nameOf(member)}</Text>
              <FormInput
                accessibilityLabel={`Paid by ${nameOf(member)}, amount in rupees`}
                keyboardType="decimal-pad"
                onChangeText={(text) => change({ payerAmounts: { ...form.payerAmounts, [member.userId]: text } })}
                placeholder="₹0"
                style={styles.value}
                value={form.payerAmounts[member.userId] ?? ""}
              />
            </View>
          ))
        ) : (
          <Choices
            onChange={(payerId) => change({ payerId })}
            options={members.map((member) => ({ value: member.userId, label: nameOf(member) }))}
            value={form.payerId}
          />
        )}
        {members.length > 1 ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => change({ hasSeveralPayers: !form.hasSeveralPayers })}
            style={styles.link}
          >
            <Text style={styles.linkText}>{form.hasSeveralPayers ? "One person paid" : "Several people paid"}</Text>
          </Pressable>
        ) : null}
      </Field>

      <Field label="Split" error={errors.split} hint={splitDifference(input)}>
        <Choices onChange={(value) => change({ splitType: value })} options={SPLIT_TYPES} value={splitType} />
        <View style={styles.participants}>
          {members.map((member) => {
            const included = !form.excludedIds.includes(member.userId);
            const share = shares?.get(member.userId);
            return (
              <View key={member.userId} style={styles.row}>
                <Pressable
                  accessibilityLabel={nameOf(member)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: included }}
                  onPress={() => change({
                    excludedIds: included
                      ? [...form.excludedIds, member.userId]
                      : form.excludedIds.filter((id) => id !== member.userId),
                  })}
                  style={styles.participant}
                >
                  <View style={[styles.checkbox, included && styles.checkboxChecked]}>
                    {included ? <Text style={styles.checkmark}>✓</Text> : null}
                  </View>
                  <Text numberOfLines={1} style={[styles.name, !included && styles.excluded]}>{nameOf(member)}</Text>
                </Pressable>
                {included && share !== undefined && splitType !== "exact" ? (
                  <Text style={styles.share}>{formatPaise(share)}</Text>
                ) : null}
                {included && splitType !== "equal" ? (
                  <FormInput
                    accessibilityLabel={`${nameOf(member)}, ${VALUE_INPUTS[splitType].label}`}
                    keyboardType={splitType === "shares" ? "number-pad" : "decimal-pad"}
                    onChangeText={(text) => change({
                      splitValues: {
                        ...form.splitValues,
                        [splitType]: { ...form.splitValues[splitType], [member.userId]: text },
                      },
                    })}
                    placeholder={VALUE_INPUTS[splitType].placeholder}
                    style={styles.value}
                    value={form.splitValues[splitType][member.userId] ?? ""}
                  />
                ) : null}
              </View>
            );
          })}
        </View>
      </Field>

      <Field label="Notes" optional error={errors.notes}>
        <FormInput
          accessibilityLabel="Notes"
          maxLength={NOTES_MAX_LENGTH}
          multiline
          onChangeText={(notes) => change({ notes })}
          value={form.notes}
        />
      </Field>

      {error ? <ErrorNotice error={error} /> : null}
      <SubmitButton busyLabel="Saving..." isBusy={isSubmitting} label="Save expense" onPress={() => void save()} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 22, marginTop: 8 },
  note: { color: dashboardColors.secondary, lineHeight: 20 },
  amount: { fontSize: 22, fontWeight: "700", minHeight: 56 },
  row: { flexDirection: "row", alignItems: "center", minHeight: 56, gap: 10 },
  participants: { marginTop: 8 },
  participant: { flex: 1, flexDirection: "row", alignItems: "center", minHeight: 48, gap: 12 },
  checkbox: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: dashboardColors.secondary,
    borderRadius: 6,
  },
  checkboxChecked: { borderColor: dashboardColors.primary, backgroundColor: dashboardColors.primary },
  checkmark: { color: dashboardColors.surface, fontSize: 14, fontWeight: "700" },
  name: { flex: 1, color: dashboardColors.text, fontSize: 15 },
  excluded: { color: dashboardColors.secondary },
  share: { color: dashboardColors.secondary, fontSize: 14 },
  value: { width: 104, textAlign: "right" },
  link: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingRight: 16 },
  linkText: { color: dashboardColors.primary, fontWeight: "700" },
});
