import { Image, StyleSheet } from "react-native";
import type { ReactElement } from "react";

/** Faint paper fibre behind the welcome screen. Decorative. */
export function PaperGrain(): ReactElement {
  return (
    <Image
      source={require("../../../assets/art/paper-grain.webp")}
      resizeMode="repeat"
      accessible={false}
      aria-hidden
      style={styles.grain}
    />
  );
}

const styles = StyleSheet.create({
  grain: {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
    opacity: 0.35,
  },
});
