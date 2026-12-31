import { useState, type ReactElement } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { FieldErrors } from "@/services/errors";
import { BillPicker } from "@/features/bills/BillPicker";
import { uploadBills } from "@/services/bills/bill.service";
import {
  createExpense,
  updateExpense,
} from "@/services/expenses/expense.mutations";
import type {
  ExpenseField,
  ExpenseReadModel,
  ExpenseSplitType,
} from "@/services/expenses/expense.types";
import {
  DESCRIPTION_MAX_LENGTH,
  NOTES_MAX_LENGTH,
  validateExpenseInput,
} from "@/services/expenses/expense.validation";
import type { GroupMember } from "@/services/groups/group.types";
import { formatRupees } from "@/shared/format";
import { useSubmit } from "@/shared/hooks/useSubmit";
import { colors, radius, space } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { Avatar } from "@/shared/ui/Avatar";
import { Button } from "@/shared/ui/Button";
import { ChipGroup } from "@/shared/ui/Chip";
import { Icon } from "@/shared/ui/Icon";
import { Section } from "@/shared/ui/Section";
import { Notice } from "@/shared/ui/States";
import { TextField } from "@/shared/ui/TextField";
import {
  expenseFormFrom,
  newExpenseForm,
  previewShares,
  remainderLabel,
  splitRemainder,
  toExpenseInput,
  type ExpenseForm,
} from "./expense-form";

const SEVERAL = "several";
const SPLIT_TYPES: { value: ExpenseSplitType; label: string }[] = [
  { value: "equal", label: "Equally" },
  { value: "exact", label: "Amounts" },
  { value: "percentage", label: "Percent" },
  { value: "shares", label: "Shares" },
];
const SHARE_FIELDS = {
  exact: { label: "amount", prefix: "₹", keyboard: "decimal-pad" },
  percentage: { label: "percentage", prefix: "%", keyboard: "decimal-pad" },
  shares: { label: "number of shares", prefix: "×", keyboard: "number-pad" },
} as const;

/** Adds an expense, or changes one that is already saved. */
export function ExpenseEditor({
  groupId,
  members,
  userId,
  expense,
  onSaved,
}: {
  groupId: string;
  /** Current members, and anyone who has left but is part of the expense. */
  members: readonly GroupMember[];
  userId: string;
  /** The expense to change. */
  expense?: ExpenseReadModel;
  onSaved: (expenseId: string, billsFailed: boolean) => void;
}): ReactElement {
  const memberIds = members.map((member) => member.userId);
  // The version the form was filled from. It must not follow a reload, or saving could silently
  // replace what someone else changed in the meantime.
  const [original] = useState(expense);
  const [form, setForm] = useState(() =>
    original
      ? expenseFormFrom(original, memberIds)
      : newExpenseForm(memberIds, userId),
  );
  const [errors, setErrors] = useState<FieldErrors<ExpenseField>>({});
  const [bills, setBills] = useState<string[]>([]);
  const { submit, isSubmitting, error } = useSubmit(
    "Unable to save this expense.",
  );

  const input = toExpenseInput(form, memberIds);
  const preview = previewShares(input);
  const nameOf = (member: GroupMember): string =>
    member.userId === userId
      ? "You"
      : member.status === "active"
        ? member.name
        : `${member.name} (left)`;

  function update(
    changes: Partial<ExpenseForm>,
    ...fields: ExpenseField[]
  ): void {
    setForm((current) => ({ ...current, ...changes }));
    setErrors((current) => ({
      ...current,
      ...Object.fromEntries(fields.map((field) => [field, undefined])),
    }));
  }

  async function save(): Promise<void> {
    const problems = validateExpenseInput(input);
    setErrors(problems);
    if (Object.keys(problems).length > 0) return;
    const saved = await submit(async (clientRequestId) => {
      if (original) {
        const { id } = await updateExpense({
          ...input,
          expenseId: original.id,
          expectedUpdatedAt: original.updatedAt,
        });
        return { id, billsFailed: false };
      }
      const { id } = await createExpense({
        ...input,
        groupId,
        clientRequestId,
      });
      // The expense is saved from here on, so a photo that fails must not look like a failed expense.
      const billsFailed = await uploadBills(groupId, id, bills).then(
        () => false,
        () => true,
      );
      return { id, billsFailed };
    });
    if (saved) onSaved(saved.id, saved.billsFailed);
  }

  function toggleSharing(id: string): void {
    update(
      {
        sharing: form.sharing.includes(id)
          ? form.sharing.filter((other) => other !== id)
          : [...form.sharing, id],
      },
      "split",
    );
  }

  const { splitType } = form;
  return (
    <View style={styles.form}>
      <TextField
        label="Amount"
        large
        prefix="₹"
        autoFocus={!original}
        value={form.amount}
        keyboardType="decimal-pad"
        placeholder="0"
        onChangeText={(amount) =>
          update({ amount }, "amount", "payers", "split")
        }
        error={errors.amount}
      />
      <TextField
        label="What was it for?"
        value={form.description}
        placeholder="Dinner, petrol, electricity"
        maxLength={DESCRIPTION_MAX_LENGTH}
        onChangeText={(description) => update({ description }, "description")}
        error={errors.description}
      />

      <Section title="Who paid?">
        <ChipGroup
          label="Who paid"
          options={[
            ...members.map((member) => ({
              value: member.userId,
              label: nameOf(member),
            })),
            ...(members.length > 1
              ? [{ value: SEVERAL, label: "Several people" }]
              : []),
          ]}
          value={form.singlePayer ?? SEVERAL}
          onChange={(value) =>
            update({ singlePayer: value === SEVERAL ? null : value }, "payers")
          }
        />
        {form.singlePayer === null ? (
          <View style={styles.people}>
            {members.map((member, index) => (
              <PersonRow
                key={member.userId}
                member={member}
                name={nameOf(member)}
                isFirst={index === 0}
              >
                <View style={styles.input}>
                  <TextField
                    label={`Amount paid by ${nameOf(member)}`}
                    hideLabel
                    prefix="₹"
                    keyboardType="decimal-pad"
                    placeholder="0"
                    value={form.paid[member.userId] ?? ""}
                    onChangeText={(text) =>
                      update(
                        { paid: { ...form.paid, [member.userId]: text } },
                        "payers",
                      )
                    }
                  />
                </View>
              </PersonRow>
            ))}
          </View>
        ) : null}
        <Remainder
          error={errors.payers}
          text={
            form.singlePayer === null
              ? remainderLabel(
                  input.amountPaise,
                  input.payers.map(({ amount }) => amount),
                )
              : null
          }
        />
      </Section>

      <Section title="How is it split?">
        <ChipGroup
          label="How it is split"
          options={SPLIT_TYPES}
          value={splitType}
          onChange={(value) => update({ splitType: value }, "split")}
        />
        <View style={styles.people}>
          {members.map((member, index) => {
            const id = member.userId;
            const share = preview?.get(id);
            const detail =
              share !== undefined
                ? formatRupees(share)
                : preview
                  ? "Not included"
                  : undefined;
            if (splitType === "equal") {
              const isIncluded = form.sharing.includes(id);
              return (
                <Pressable
                  key={id}
                  accessibilityRole="checkbox"
                  accessibilityLabel={nameOf(member)}
                  accessibilityState={{ checked: isIncluded }}
                  aria-checked={isIncluded}
                  onPress={() => toggleSharing(id)}
                >
                  <PersonRow
                    member={member}
                    name={nameOf(member)}
                    detail={detail}
                    isFirst={index === 0}
                  >
                    <View
                      style={[styles.checkbox, isIncluded && styles.checked]}
                    >
                      {isIncluded ? (
                        <Icon name="check" size={18} color={colors.surface} />
                      ) : null}
                    </View>
                  </PersonRow>
                </Pressable>
              );
            }
            const field = SHARE_FIELDS[splitType];
            const typed = form.shares[splitType];
            return (
              <PersonRow
                key={id}
                member={member}
                name={nameOf(member)}
                detail={splitType === "exact" ? undefined : detail}
                isFirst={index === 0}
              >
                <View style={styles.input}>
                  <TextField
                    label={`${nameOf(member)}: ${field.label}`}
                    hideLabel
                    prefix={field.prefix}
                    keyboardType={field.keyboard}
                    placeholder="0"
                    value={typed[id] ?? ""}
                    onChangeText={(text) =>
                      update(
                        {
                          shares: {
                            ...form.shares,
                            [splitType]: { ...typed, [id]: text },
                          },
                        },
                        "split",
                      )
                    }
                  />
                </View>
              </PersonRow>
            );
          })}
        </View>
        <Remainder error={errors.split} text={splitRemainder(input)} />
      </Section>

      <TextField
        label="Notes"
        optional
        multiline
        value={form.notes}
        maxLength={NOTES_MAX_LENGTH}
        onChangeText={(notes) => update({ notes }, "notes")}
        error={errors.notes}
      />
      {original ? null : (
        <Section title="Bill photos">
          <BillPicker
            photos={bills}
            disabled={isSubmitting}
            onChange={setBills}
          />
        </Section>
      )}
      {error ? <Notice tone="problem">{error}</Notice> : null}
      {Object.values(errors).some(Boolean) ? (
        <Notice tone="problem">Check the fields marked above.</Notice>
      ) : null}
      <Button
        label={
          isSubmitting
            ? "Saving..."
            : original
              ? "Save changes"
              : "Save expense"
        }
        busy={isSubmitting}
        onPress={() => void save()}
      />
    </View>
  );
}

function PersonRow({
  member,
  name,
  detail,
  isFirst,
  children,
}: {
  member: GroupMember;
  name: string;
  detail?: string;
  isFirst: boolean;
  children: ReactElement;
}): ReactElement {
  return (
    <View style={[styles.person, !isFirst && styles.ruled]}>
      <Avatar name={member.name} imageUrl={member.avatarUrl} size={36} />
      <View style={styles.name}>
        <AppText variant="strong" numberOfLines={2}>
          {name}
        </AppText>
        {detail ? (
          <AppText variant="caption" tone="muted">
            {detail}
          </AppText>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function Remainder({
  error,
  text,
}: {
  error?: string;
  text: string | null;
}): ReactElement | null {
  if (!error && !text) return null;
  return (
    <AppText
      variant="label"
      tone={error ? "negative" : "warning"}
      accessibilityLiveRegion="polite"
    >
      {[error, text].filter(Boolean).join(" ")}
    </AppText>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.xl },
  people: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
  },
  person: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  ruled: { borderTopWidth: 1, borderTopColor: colors.line },
  name: { flex: 1 },
  input: { width: 136 },
  checkbox: {
    width: 26,
    height: 26,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.field,
    borderRadius: radius.control,
  },
  checked: { borderColor: colors.primary, backgroundColor: colors.primary },
});
