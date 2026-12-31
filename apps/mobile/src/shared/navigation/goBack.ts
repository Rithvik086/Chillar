import type { useRouter } from "expo-router";

/** Returns to the previous screen, or Home when a link opened this one directly. */
export function goBack(router: ReturnType<typeof useRouter>): void {
  if (router.canGoBack()) router.back();
  else router.replace("/(app)");
}
