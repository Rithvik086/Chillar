import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { stateAfterFailure, type LoadError, type ResourceState } from "./resource-state";

export interface FocusedResource<T> {
  data: T | null;
  /** Can be set together with `data`: a failed reload keeps what was already loaded. */
  error: LoadError | null;
  isLoading: boolean;
  isRefreshing: boolean;
  refresh: () => void;
}

/**
 * Loads data whenever the screen gains focus, so returning to a screen that stayed mounted shows
 * current data. `key` identifies what is being loaded: when it changes (another user or group),
 * the previous data is hidden at once and late responses for it are ignored. When a reload fails,
 * loaded data stays next to the error, unless the user has lost access to it.
 */
export function useFocusedResource<T>(
  key: string | undefined,
  load: () => Promise<T>,
  fallbackError: string,
): FocusedResource<T> {
  const [state, setState] = useState<ResourceState<T>>({ key, data: null, error: null });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const latestRequest = useRef(0);
  const latestLoad = useRef(load);
  latestLoad.current = load;

  const reload = useCallback(async () => {
    const request = ++latestRequest.current;
    if (!key) {
      setState({ key, data: null, error: { message: fallbackError, kind: "unexpected" } });
      setIsRefreshing(false);
      return;
    }
    try {
      const data = await latestLoad.current();
      if (request === latestRequest.current) setState({ key, data, error: null });
    } catch (error) {
      if (request === latestRequest.current) {
        setState((previous) => stateAfterFailure(previous, key, error, fallbackError));
      }
    } finally {
      if (request === latestRequest.current) setIsRefreshing(false);
    }
  }, [key, fallbackError]);

  useFocusEffect(
    useCallback(() => {
      void reload();
      return () => {
        latestRequest.current += 1; // Ignore responses that arrive after leaving the screen.
        setIsRefreshing(false);
      };
    }, [reload]),
  );

  const current = state.key === key ? state : { data: null, error: null };
  return {
    data: current.data,
    error: current.error,
    isLoading: current.data === null && current.error === null,
    isRefreshing,
    refresh: () => {
      setIsRefreshing(true);
      void reload();
    },
  };
}
