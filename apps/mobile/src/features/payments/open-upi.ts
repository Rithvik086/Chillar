import { Linking, Platform } from "react-native";
import { hasNativeModule } from "@/shared/native";
import { readUpiOutcome, type UpiOutcome } from "./upi";

/**
 * Opens the user's UPI app. On Android this waits until they come back and passes on what the app
 * reported. Throws only when no UPI app opened.
 */
export async function openUpiApp(link: string): Promise<UpiOutcome> {
  if (Platform.OS === "android" && hasNativeModule("ExpoIntentLauncher")) {
    const { startActivityAsync } = await import("expo-intent-launcher");
    try {
      const result = await startActivityAsync("android.intent.action.VIEW", {
        data: link,
      });
      return readUpiOutcome(result.extra);
    } catch (error) {
      if (/no activity found/i.test(String(error))) throw noUpiApp();
      // The app may have opened, so ask the user instead of saying that nothing happened.
      return "unknown";
    }
  }
  try {
    await Linking.openURL(link);
    return "unknown";
  } catch {
    throw noUpiApp();
  }
}

function noUpiApp(): Error {
  return new Error("No UPI app was found on this phone.");
}
