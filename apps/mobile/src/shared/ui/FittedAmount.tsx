import type { ReactElement } from "react";
import { useWindowDimensions } from "react-native";
import { CONTENT_WIDTH } from "@/shared/theme";
import { AppText, type TextTone } from "./AppText";

const LARGEST = 42;
const MAX_SCALE = 1.4;
/** Screen margins and panel padding on both sides. */
const SURROUNDINGS = 72;

/** The main figure of a panel. Long amounts get smaller type, because a cut-off amount is a wrong one. */
export function FittedAmount({
  children,
  tone,
}: {
  children: string;
  tone?: TextTone;
}): ReactElement {
  const { width, fontScale } = useWindowDimensions();
  const available = Math.min(width, CONTENT_WIDTH) - SURROUNDINGS;
  // Figures of the display face are about 0.62 em wide.
  const size = Math.min(
    LARGEST,
    available / (children.length * 0.62) / Math.min(fontScale, MAX_SCALE),
  );
  return (
    <AppText
      variant="amountLarge"
      tone={tone}
      maxFontSizeMultiplier={MAX_SCALE}
      style={{ fontSize: size, lineHeight: size * 1.16 }}
    >
      {children}
    </AppText>
  );
}
