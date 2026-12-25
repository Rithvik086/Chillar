import { Image } from "react-native";
import type { ReactElement } from "react";

export function Wordmark({ height = 28 }: { height?: number }): ReactElement {
  return (
    <Image
      source={require("../../../assets/art/wordmark.webp")}
      accessible
      accessibilityLabel="Chillar"
      style={{ width: (height * 600) / 186, height }}
    />
  );
}
