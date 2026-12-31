import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, type ReactElement } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { takePendingInvite } from "@/features/invites/pending-invite";

export default function AppLayout(): ReactElement {
  const { user } = useAuth();
  const router = useRouter();
  const userId = user?.id;

  // Continues with an invitation that was opened before signing in. See AuthGate.
  useEffect(() => {
    if (!userId) return;
    void takePendingInvite().then((token) => {
      if (token)
        router.push({ pathname: "/(app)/join/[token]", params: { token } });
    });
  }, [userId, router]);

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }} />
    </>
  );
}
