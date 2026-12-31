import { useRouter } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import type { ReactElement } from "react";
import { space, TOUCH_TARGET } from "@/shared/theme";
import { Avatar } from "@/shared/ui/Avatar";
import { Wordmark } from "@/shared/ui/Wordmark";

export function DashboardHeader({
  displayName,
  avatarUrl,
}: {
  displayName: string;
  avatarUrl?: string;
}): ReactElement {
  const router = useRouter();
  return (
    <View style={styles.header}>
      <Wordmark height={27} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open profile"
        onPress={() => router.push("/(app)/profile")}
        style={styles.profile}
      >
        <Avatar name={displayName} imageUrl={avatarUrl} size={36} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 60,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: space.lg,
    paddingRight: space.md,
  },
  profile: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    alignItems: "center",
    justifyContent: "center",
  },
});
