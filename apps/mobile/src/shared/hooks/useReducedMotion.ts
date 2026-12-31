import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

/** Whether the person asked their device for less motion. Null until the device has answered. */
export function useReducedMotion(): boolean | null {
  const [reduced, setReduced] = useState<boolean | null>(null);
  useEffect(() => {
    let isMounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((value) => {
        if (isMounted) setReduced(value);
      });
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduced,
    );
    return () => {
      isMounted = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}
