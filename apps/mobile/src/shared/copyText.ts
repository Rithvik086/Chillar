import { Platform } from "react-native";
import { hasNativeModule } from "./native";

/** Whether the text is on the clipboard now. */
export async function copyText(text: string): Promise<boolean> {
  if (Platform.OS !== "web" && !hasNativeModule("ExpoClipboard")) return false;
  try {
    const { setStringAsync } = await import("expo-clipboard");
    return await setStringAsync(text);
  } catch {
    return false;
  }
}
