import { useRouter, type Href } from "expo-router";
import { useCallback } from "react";

/** Goes back, or to `fallback` when the screen was opened directly, for example from a link. */
export function useGoBack(fallback: Href): () => void {
  const router = useRouter();
  return useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace(fallback);
  }, [router, fallback]);
}
