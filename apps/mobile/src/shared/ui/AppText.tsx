import { StyleSheet, Text, type TextProps } from "react-native";
import type { ReactElement } from "react";
import { colors, fonts } from "@/shared/theme";

export type TextVariant = keyof typeof variants;
export type TextTone =
  "ink" | "muted" | "primary" | "positive" | "negative" | "warning" | "inverse";

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  tone?: TextTone;
}

const HEADINGS: readonly TextVariant[] = ["display", "title", "section"];

/** All text in the app. Amounts use figures of equal width, so columns line up. */
export function AppText({
  variant = "body",
  tone = "ink",
  style,
  ...props
}: AppTextProps): ReactElement {
  return (
    <Text
      accessibilityRole={HEADINGS.includes(variant) ? "header" : undefined}
      // Large type is already readable; scaling it fully would push the content off the screen.
      maxFontSizeMultiplier={
        HEADINGS.includes(variant) || variant === "amountLarge"
          ? 1.4
          : undefined
      }
      {...props}
      style={[variants[variant], { color: tones[tone] }, style]}
    />
  );
}

const tones: Record<TextTone, string> = {
  ink: colors.ink,
  muted: colors.muted,
  primary: colors.primary,
  positive: colors.positive,
  negative: colors.negative,
  warning: colors.warning,
  inverse: colors.surface,
};

const variants = StyleSheet.create({
  display: {
    fontFamily: fonts.display,
    fontSize: 46,
    lineHeight: 48,
    letterSpacing: -1.8,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.9,
  },
  section: {
    fontFamily: fonts.heading,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.3,
  },
  lede: { fontFamily: fonts.body, fontSize: 17, lineHeight: 26 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  strong: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21 },
  label: { fontFamily: fonts.strong, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  amountLarge: {
    fontFamily: fonts.display,
    fontSize: 42,
    lineHeight: 48,
    letterSpacing: -1.2,
    fontVariant: ["tabular-nums"],
  },
  amountMedium: {
    fontFamily: fonts.heading,
    fontSize: 21,
    lineHeight: 27,
    letterSpacing: -0.3,
    fontVariant: ["tabular-nums"],
  },
  amount: {
    fontFamily: fonts.bold,
    fontSize: 15,
    lineHeight: 21,
    fontVariant: ["tabular-nums"],
  },
});
