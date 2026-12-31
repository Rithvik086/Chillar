import type { ReactElement, ReactNode } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { dashboardColors } from "@/features/dashboard/theme";

/** A labelled part of a form, with what is wrong with it underneath. */
export function Field({ label, optional, error, hint, children }: {
  label: string;
  optional?: boolean;
  error?: string;
  hint?: string | null;
  children: ReactNode;
}): ReactElement {
  return (
    <View>
      <Text style={styles.label}>
        {label}
        {optional ? <Text style={styles.optional}> (optional)</Text> : null}
      </Text>
      {children}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
        : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function FormInput({ invalid, style, ...props }: TextInputProps & { invalid?: boolean }): ReactElement {
  return (
    <TextInput
      placeholderTextColor={dashboardColors.muted}
      {...props}
      style={[
        styles.input,
        props.multiline && styles.multiline,
        invalid && styles.invalid,
        props.editable === false && styles.disabled,
        style,
      ]}
    />
  );
}

/** Lets the user pick exactly one option. */
export function Choices<Value extends string>({ options, value, onChange, disabled }: {
  options: readonly { value: Value; label: string }[];
  value: Value | null;
  onChange: (value: Value) => void;
  disabled?: boolean;
}): ReactElement {
  return (
    <View accessibilityRole="radiogroup" style={styles.choices}>
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked, disabled }}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={[styles.choice, checked && styles.choiceSelected, disabled && styles.disabled]}
          >
            <Text style={[styles.choiceText, checked && styles.choiceTextSelected]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SubmitButton({ label, busyLabel, isBusy, onPress }: {
  label: string;
  busyLabel: string;
  isBusy: boolean;
  onPress: () => void;
}): ReactElement {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: isBusy, disabled: isBusy }}
      disabled={isBusy}
      onPress={onPress}
      style={({ pressed }) => [styles.submit, pressed && styles.submitPressed, isBusy && styles.disabled]}
    >
      <Text style={styles.submitText}>{isBusy ? busyLabel : label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: { color: dashboardColors.text, fontSize: 14, fontWeight: "700", marginBottom: 8 },
  optional: { color: dashboardColors.secondary, fontWeight: "400" },
  error: { color: dashboardColors.negative, fontSize: 13, marginTop: 6 },
  hint: { color: dashboardColors.secondary, fontSize: 13, marginTop: 6 },
  input: {
    minHeight: 48,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: dashboardColors.border,
    borderRadius: 8,
    color: dashboardColors.text,
    backgroundColor: dashboardColors.surface,
    fontSize: 15,
  },
  multiline: { minHeight: 80, paddingTop: 12, textAlignVertical: "top" },
  invalid: { borderColor: dashboardColors.negative },
  disabled: { opacity: 0.6 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: {
    minHeight: 44,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: dashboardColors.border,
    borderRadius: 22,
    backgroundColor: dashboardColors.surface,
  },
  choiceSelected: { borderColor: dashboardColors.primary, backgroundColor: "#DBEAFE" },
  choiceText: { color: dashboardColors.secondary, fontSize: 14, fontWeight: "600" },
  choiceTextSelected: { color: dashboardColors.primaryActive },
  submit: {
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    backgroundColor: dashboardColors.primary,
  },
  submitPressed: { backgroundColor: dashboardColors.primaryActive },
  submitText: { color: dashboardColors.surface, fontSize: 15, fontWeight: "700" },
});
