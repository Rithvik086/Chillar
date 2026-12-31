import { useEffect, useRef, useState, type ReactElement } from "react";
import {
  Animated,
  Easing,
  Image,
  Platform,
  StyleSheet,
  View,
} from "react-native";
import { useReducedMotion } from "@/shared/hooks/useReducedMotion";
import { colors } from "@/shared/theme";

// Positions as fractions of the artwork, which is square. See COIN and SHARE in art/scenes.mjs.
const COIN_CENTRE = { x: 0.47, y: 0.4 };
const PULLED_OUT = { x: 0.066, y: -0.05 };
const SMALLEST = 270;

/**
 * The welcome picture: a coin with one share pulled out, over chai and the accounts. On phones the
 * coin rises out of the red panel onto the page; `fullPanel` fills the whole area instead.
 */
export function HeroArtwork({
  fullPanel = false,
}: {
  fullPanel?: boolean;
}): ReactElement {
  const [area, setArea] = useState({ width: 0, height: 0 });
  const reducedMotion = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reducedMotion === null) return;
    if (reducedMotion) {
      progress.setValue(1);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: 1,
      delay: 350,
      duration: 650,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: Platform.OS !== "web",
    });
    animation.start();
    return () => animation.stop();
  }, [progress, reducedMotion]);

  const size = fullPanel
    ? Math.min(area.width * 0.94, area.height * 0.9)
    : Math.max(SMALLEST, Math.min(area.width * 1.06, area.height));
  const left = (area.width - size) / 2;
  const spare = Math.max(0, area.height - size);
  const top = fullPanel ? spare / 2 : Math.min(32, spare * 0.3);
  const panelTop = fullPanel ? 0 : top + size * 0.24;
  const raysSize = Math.max(area.width, area.height) * 2.2;
  const layer = {
    position: "absolute" as const,
    left,
    top,
    width: size,
    height: size,
  };
  const slide = (distance: number) =>
    progress.interpolate({
      inputRange: [0, 1],
      outputRange: [0, distance * size],
    });

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="An engraved coin with one share pulled out, above an account book, two glasses of chai and a receipt."
      onLayout={({ nativeEvent: { layout } }) =>
        setArea({ width: layout.width, height: layout.height })
      }
      style={[styles.area, { minHeight: SMALLEST }]}
    >
      <View
        style={[styles.panel, { top: panelTop }, fullPanel && styles.fullPanel]}
      >
        {area.width > 0 ? (
          <Image
            source={require("../../../assets/art/hero-rays.webp")}
            style={{
              position: "absolute",
              width: raysSize,
              height: raysSize,
              left: left + size * COIN_CENTRE.x - raysSize / 2,
              top: top - panelTop + size * COIN_CENTRE.y - raysSize / 2,
            }}
          />
        ) : null}
        {fullPanel ? null : <View style={styles.rule} />}
      </View>
      {area.width > 0 ? (
        <>
          <Image
            source={require("../../../assets/art/hero-coin.webp")}
            style={layer}
          />
          <Animated.Image
            source={require("../../../assets/art/hero-share.webp")}
            style={[
              layer,
              {
                transform: [
                  { translateX: slide(PULLED_OUT.x) },
                  { translateY: slide(PULLED_OUT.y) },
                ],
              },
            ]}
          />
          <Image
            source={require("../../../assets/art/hero-table.webp")}
            style={layer}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1, alignSelf: "stretch", overflow: "hidden" },
  panel: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    overflow: "hidden",
    borderTopWidth: 3,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
  },
  fullPanel: { borderTopWidth: 0, borderLeftWidth: 3 },
  rule: {
    position: "absolute",
    top: 5,
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: colors.paper,
  },
});
