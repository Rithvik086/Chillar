import type { ReactElement } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAuth } from "@/auth/AuthProvider";
import { dashboardColors } from "@/features/dashboard/theme";
import type { LoadError } from "@/shared/hooks/resource-state";

/** Explains what went wrong and offers the one action that can help. */
export function ErrorNotice({ error, onRetry }: { error: LoadError; onRetry?: () => void }): ReactElement {
  const { signOut } = useAuth();
  // Ending the expired session is what makes AuthGate show the sign-in screen.
  const action =
    error.kind === "authentication"
      ? { label: "Sign in again", onPress: () => void signOut() }
      : onRetry
        ? { label: "Retry", onPress: onRetry }
        : null;
  return (
    <View accessibilityRole="alert" style={styles.container}>
      <Text style={styles.message}>{error.message}</Text>
      {action ? (
        <Pressable
          accessibilityRole="button"
          onPress={action.onPress}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <Text style={styles.actionText}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 14,
    borderRadius: 8,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  message: { color: dashboardColors.negative, fontSize: 14, lineHeight: 20 },
  action: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingRight: 16 },
  pressed: { opacity: 0.6 },
  actionText: { color: dashboardColors.primary, fontWeight: "700" },
});
