import { useRouter, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useEffect, useState, type ReactElement } from "react";
import { exchangeOAuthCallback } from "@/auth/oauth";
import { colors, space } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { Button } from "@/shared/ui/Button";

export default function OAuthCallbackScreen(): ReactElement {
  const router = useRouter();
  const params = useLocalSearchParams<{
    code?: string;
    error?: string;
    error_description?: string;
  }>();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const callbackUrl = buildCallbackUrl(params);
    // AuthGate opens the app as soon as there is a session. Navigating here as well could close an
    // invitation that has just been opened.
    exchangeOAuthCallback(callbackUrl).catch((error: unknown) => {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Google sign-in could not be completed.",
      );
    });
  }, [params.code, params.error, params.error_description]);

  return (
    <SafeAreaView style={styles.container}>
      {errorMessage ? (
        <>
          <AppText variant="section" style={styles.message}>
            Sign-in didn't finish
          </AppText>
          <AppText tone="muted" style={styles.message}>
            {errorMessage}
          </AppText>
          <Button
            label="Back to sign in"
            onPress={() => router.replace("/(auth)/sign-in")}
          />
        </>
      ) : (
        <ActivityIndicator size="large" color={colors.primary} />
      )}
    </SafeAreaView>
  );
}

function buildCallbackUrl(params: {
  code?: string;
  error?: string;
  error_description?: string;
}): string {
  const query = new URLSearchParams();
  if (params.code) query.set("code", params.code);
  if (params.error) query.set("error", params.error);
  if (params.error_description)
    query.set("error_description", params.error_description);
  return `chillar://auth/callback${query.size > 0 ? `?${query.toString()}` : ""}`;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space.lg,
    padding: space.xl,
    backgroundColor: colors.paper,
  },
  message: { textAlign: "center", maxWidth: 340 },
});
