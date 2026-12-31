import type { NotificationResponse } from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { notificationTarget } from "./notification-target";
import { loadNotifications, refreshPush } from "./push";

/** Keeps this device registered while the user is signed in, and opens what they tap. */
export function usePushNotifications(userId: string | undefined): void {
  const router = useRouter();
  useEffect(() => {
    if (!userId) return;
    let isStopped = false;
    let stop = (): void => {};
    void refreshPush();
    void loadNotifications().then((notifications) => {
      if (!notifications || isStopped) return;
      // Without this, nothing is shown while the app is open.
      notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: false,
          shouldSetBadge: false,
        }),
      });
      let opened: string | undefined;
      const open = ({ notification }: NotificationResponse): void => {
        const { identifier, content } = notification.request;
        // The tap that started the app can be reported in both ways below.
        if (identifier === opened) return;
        opened = identifier;
        notifications.clearLastNotificationResponse();
        const target = notificationTarget(content.data, userId);
        if (!target) return;
        const { groupId, expenseId } = target;
        if (expenseId)
          router.push({
            pathname: "/(app)/groups/[groupId]/expenses/[expenseId]",
            params: { groupId, expenseId },
          });
        else
          router.push({
            pathname: "/(app)/groups/[groupId]",
            params: { groupId },
          });
      };
      const subscription =
        notifications.addNotificationResponseReceivedListener(open);
      stop = () => subscription.remove();
      const first = notifications.getLastNotificationResponse();
      if (first) open(first);
    });
    return () => {
      isStopped = true;
      stop();
    };
  }, [userId, router]);
}
