import { useState, type ReactElement } from "react";
import { Image, StyleSheet, View } from "react-native";
import { initials } from "@/shared/format";
import { colors, radius } from "@/shared/theme";
import { AppText } from "./AppText";

/** A person's picture, or their initials when there is none or it does not load. */
export function Avatar({
  name,
  imageUrl,
  size = 40,
}: {
  name: string;
  imageUrl?: string | null;
  size?: number;
}): ReactElement {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const box = { width: size, height: size };
  if (imageUrl && imageUrl !== failedUrl) {
    return (
      <Image
        source={{ uri: imageUrl }}
        onError={() => setFailedUrl(imageUrl)}
        accessible={false}
        aria-hidden
        style={[styles.avatar, box]}
      />
    );
  }
  return (
    <View accessible={false} aria-hidden style={[styles.avatar, box]}>
      <AppText
        maxFontSizeMultiplier={1}
        variant="label"
        tone="primary"
        style={{ fontSize: size * 0.36, lineHeight: size * 0.5 }}
      >
        {initials(name)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.tint,
  },
});
