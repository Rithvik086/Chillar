import { useState, type ReactElement } from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { colors, fonts, radius } from "@/shared/theme";
import { AppText } from "./AppText";

interface TextFieldProps extends Omit<
  TextInputProps,
  "style" | "placeholderTextColor"
> {
  label: string;
  optional?: boolean;
  hint?: string;
  error?: string;
  /** Shown inside the field before the text, such as the rupee sign. */
  prefix?: string;
  /** Large figures, for the main amount of a form. */
  large?: boolean;
  /** Keeps the label for screen readers only. */
  hideLabel?: boolean;
}

export function TextField({
  label,
  optional,
  hint,
  error,
  prefix,
  large,
  hideLabel,
  onFocus,
  onBlur,
  ...input
}: TextFieldProps): ReactElement {
  const [isFocused, setIsFocused] = useState(false);
  return (
    <View style={styles.field}>
      {hideLabel ? null : (
        <AppText variant="label">
          {label}
          {optional ? (
            <AppText variant="label" tone="muted">
              {" "}
              (optional)
            </AppText>
          ) : null}
        </AppText>
      )}
      <View
        style={[
          styles.box,
          isFocused && styles.focused,
          error ? styles.invalid : null,
        ]}
      >
        {prefix ? (
          <AppText
            variant={large ? "amountLarge" : "body"}
            tone="muted"
            style={large ? styles.largePrefix : null}
          >
            {prefix}
          </AppText>
        ) : null}
        <TextInput
          {...input}
          accessibilityLabel={error ? `${label}. ${error}` : label}
          placeholderTextColor={colors.muted}
          selectionColor={colors.primary}
          onFocus={(event) => {
            setIsFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setIsFocused(false);
            onBlur?.(event);
          }}
          style={[
            styles.input,
            large && styles.large,
            input.multiline && styles.multiline,
          ]}
        />
      </View>
      {error ? (
        <AppText
          variant="caption"
          tone="negative"
          accessibilityLiveRegion="polite"
        >
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" tone="muted">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    // Two pixels in every state, so focus does not move the text.
    borderWidth: 2,
    borderColor: colors.line,
    borderBottomColor: colors.field,
    borderRadius: radius.control,
    paddingHorizontal: 12,
    backgroundColor: colors.surface,
  },
  focused: { borderColor: colors.primary, borderBottomColor: colors.primary },
  invalid: { borderColor: colors.negative, borderBottomColor: colors.negative },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    paddingVertical: 10,
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: 16,
  },
  large: {
    minHeight: 68,
    fontFamily: fonts.display,
    fontSize: 40,
    letterSpacing: -1,
  },
  largePrefix: { fontSize: 34, lineHeight: 44 },
  multiline: { minHeight: 84, textAlignVertical: "top" },
});
