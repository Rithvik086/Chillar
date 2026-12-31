import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "chillar.pending-invite";
/** Links stop working after a week, so an older one is not worth opening. */
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;

let remembered: string | null = null;

/** Keeps an invitation that was opened while signed out, until the user has signed in. */
export function rememberInvite(token: string): void {
  remembered = token;
  // Saved as well, because Android may close the app while the browser is open for signing in.
  AsyncStorage.setItem(
    KEY,
    JSON.stringify({ token, savedAt: Date.now() }),
  ).catch(() => {});
}

export async function readPendingInvite(): Promise<string | null> {
  if (remembered !== null) return remembered;
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "null");
    return typeof saved?.token === "string" &&
      Date.now() - saved.savedAt < MAX_AGE
      ? saved.token
      : null;
  } catch {
    return null;
  }
}

/** Returns the invitation once, so that it is not opened again the next time the app starts. */
export async function takePendingInvite(): Promise<string | null> {
  const token = await readPendingInvite();
  remembered = null;
  await AsyncStorage.removeItem(KEY).catch(() => {});
  return token;
}
