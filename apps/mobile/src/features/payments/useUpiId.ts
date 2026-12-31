import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { fetchUpiId } from "@/services/profiles/upi.service";

/**
 * Someone's UPI ID, or null when they have not added one. Undefined until that is known, and when it
 * can't be loaded: everything else works without it.
 */
export function useUpiId(
  userId: string | undefined,
): string | null | undefined {
  const [loaded, setLoaded] = useState<{
    userId: string;
    upiId: string | null;
  }>();
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      let isCurrent = true;
      fetchUpiId(userId).then(
        (upiId) => {
          if (isCurrent) setLoaded({ userId, upiId });
        },
        () => {},
      );
      return () => {
        isCurrent = false;
      };
    }, [userId]),
  );
  return loaded?.userId === userId ? loaded?.upiId : undefined;
}
