import {
  Redirect,
  Stack,
  useGlobalSearchParams,
  useSegments,
} from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useEffect, type ReactElement } from "react";
import { rememberInvite } from "@/features/invites/pending-invite";
import { singleParam } from "@/shared/navigation/params";
import { colors } from "@/shared/theme";
import { useAuth } from "./AuthProvider";

export function AuthGate(): ReactElement {
  const { isLoading, session } = useAuth();
  const segments: readonly string[] = useSegments();
  const { token } = useGlobalSearchParams<{ token?: string | string[] }>();
  const inAuthGroup = segments[0] === "(auth)";
  const inAppGroup = segments[0] === "(app)";
  const isOAuthCallback = segments[0] === "auth";

  // Signing in replaces this screen, so an invitation opened while signed out is put aside. The app
  // opens it again once the user is in.
  const inviteToKeep =
    !isLoading && !session && inAppGroup && segments[1] === "join"
      ? singleParam(token)
      : undefined;
  useEffect(() => {
    if (inviteToKeep) rememberInvite(inviteToKeep);
  }, [inviteToKeep]);

  if (isLoading) {
    return (
      <SafeAreaView style={styles.loading}>
        <View style={styles.loadingContent}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!session && !inAuthGroup && !isOAuthCallback)
    return <Redirect href="/(auth)/sign-in" />;
  if (session && !inAppGroup) return <Redirect href="/(app)" />;

  return <Stack screenOptions={{ headerShown: false }} />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  loadingContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
