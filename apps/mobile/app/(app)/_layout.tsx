import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, type ReactElement } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { takePendingInvite } from "@/features/invites/pending-invite";
import { usePushNotifications } from "@/features/notifications/usePushNotifications";
import { readUpiAttempt } from "@/features/payments/upi-attempt";

export default function AppLayout(): ReactElement {
  const { user } = useAuth();
  const router = useRouter();
  const userId = user?.id;

  usePushNotifications(userId);

  // Continues with an invitation that was opened before signing in (see AuthGate), or else with a UPI
  // payment during which Android closed the app.
  useEffect(() => {
    if (!userId) return;
    void (async () => {
      const token = await takePendingInvite();
      if (token)
        return router.push({
          pathname: "/(app)/join/[token]",
          params: { token },
        });
      const attempt = await readUpiAttempt(userId);
      if (attempt)
        router.push({
          pathname: "/(app)/groups/[groupId]/settle",
          params: { groupId: attempt.groupId },
        });
    })();
  }, [userId, router]);

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }} />
    </>
  );
}
