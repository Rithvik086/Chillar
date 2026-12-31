import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { AppState } from "react-native";
import { getPushState, turnOnPush, type PushState } from "./push";

/** Whether notifications are on, checked again when the user returns from the phone's settings. */
export function usePushState() {
  const [state, setState] = useState<PushState>("unavailable");
  const [isTurningOn, setIsTurningOn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let isCurrent = true;
      const check = () =>
        void getPushState().then(
          (current) => {
            if (isCurrent) setState(current);
          },
          () => {},
        );
      check();
      const subscription = AppState.addEventListener("change", (appState) => {
        if (appState === "active") check();
      });
      return () => {
        isCurrent = false;
        subscription.remove();
      };
    }, []),
  );

  async function turnOn(): Promise<void> {
    setIsTurningOn(true);
    setError(null);
    try {
      setState(await turnOnPush());
    } catch (problem) {
      console.warn("Notifications could not be turned on:", problem);
      setError(
        "Notifications couldn't be turned on. Check your connection and try again.",
      );
    } finally {
      setIsTurningOn(false);
    }
  }

  return { state, turnOn, isTurningOn, error };
}
