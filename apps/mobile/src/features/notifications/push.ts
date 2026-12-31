import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { isRunningInExpoGo } from "expo";
import { Platform } from "react-native";
import {
  registerDevice,
  unregisterDevice,
} from "@/services/profiles/device.service";
import { hasNativeModule } from "@/shared/native";

const TOKEN_KEY = "chillar.push-token";
/** Signing out should not wait long for a server that can't be reached. */
const SIGN_OUT_WAIT = 3000;

export type PushState =
  | "unavailable" // This build of the app can't receive notifications.
  | "off"
  | "blocked" // Only the phone's settings can turn them on.
  | "on";

const projectId = (): string | undefined =>
  Constants.expoConfig?.extra?.eas?.projectId ??
  Constants.easConfig?.projectId ??
  undefined;

/** The notifications library, or null where it can't work. Loading it there would crash the app. */
export async function loadNotifications() {
  if (
    Platform.OS === "web" ||
    isRunningInExpoGo() ||
    !projectId() ||
    !hasNativeModule("ExpoPushTokenManager")
  )
    return null;
  return import("expo-notifications");
}

export async function getPushState(): Promise<PushState> {
  const notifications = await loadNotifications();
  if (!notifications) return "unavailable";
  const { granted, canAskAgain } = await notifications.getPermissionsAsync();
  if (granted)
    return (await AsyncStorage.getItem(TOKEN_KEY)) === null ? "off" : "on";
  return canAskAgain ? "off" : "blocked";
}

/** Asks for permission if needed. Throws when this device could not be registered. */
export async function turnOnPush(): Promise<PushState> {
  const notifications = await loadNotifications();
  if (!notifications) return "unavailable";
  // Android asks for permission only once the app has a channel.
  await createChannels(notifications);
  const { granted } = await notifications.requestPermissionsAsync();
  if (granted) await register(notifications);
  return getPushState();
}

/** Registers this device again when notifications are allowed. Never asks and never fails. */
export async function refreshPush(): Promise<void> {
  try {
    const notifications = await loadNotifications();
    if (!notifications) return;
    await createChannels(notifications);
    if ((await notifications.getPermissionsAsync()).granted)
      await register(notifications);
  } catch (error) {
    console.warn("Notifications could not be set up:", error);
  }
}

/** Before signing out: the next user of this phone should not see this user's notifications. */
export async function forgetPush(): Promise<void> {
  try {
    const token = await AsyncStorage.getItem(TOKEN_KEY);
    if (token === null) return;
    await AsyncStorage.removeItem(TOKEN_KEY);
    await Promise.race([
      unregisterDevice(token),
      new Promise((resolve) => setTimeout(resolve, SIGN_OUT_WAIT)),
    ]);
  } catch (error) {
    console.warn("This device could not be unregistered:", error);
  }
}

type Notifications = NonNullable<Awaited<ReturnType<typeof loadNotifications>>>;

async function register(notifications: Notifications): Promise<void> {
  const { data: token } = await notifications.getExpoPushTokenAsync({
    projectId: projectId(),
  });
  await registerDevice(token);
  await AsyncStorage.setItem(TOKEN_KEY, token);
}

/** Android lists these in the phone's settings, where each can be turned off. */
async function createChannels(notifications: Notifications): Promise<void> {
  if (Platform.OS !== "android") return;
  await Promise.all([
    notifications.setNotificationChannelAsync("payments", {
      name: "Payments",
      description: "When someone pays you, or answers a payment you recorded",
      importance: notifications.AndroidImportance.HIGH,
    }),
    notifications.setNotificationChannelAsync("expenses", {
      name: "Expenses",
      description: "When an expense you're part of is added or changed",
      importance: notifications.AndroidImportance.DEFAULT,
    }),
  ]);
}
