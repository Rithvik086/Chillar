import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "chillar.upi-attempt";
/** After a day, the question whether it was paid no longer helps. */
const MAX_AGE = 24 * 60 * 60 * 1000;

/** A payment for which a UPI app was opened, until the user says whether they paid. */
export interface UpiAttempt {
  /** The user who is paying. */
  userId: string;
  groupId: string;
  personId: string;
  personName: string;
  amountPaise: number;
  note: string;
  /** Kept with it, so that it is recorded once even if the app closes halfway. */
  clientRequestId: string;
}

/** Saved before the UPI app opens, because Android may close Chillar while the user is paying. */
export async function saveUpiAttempt(attempt: UpiAttempt): Promise<void> {
  await AsyncStorage.setItem(
    KEY,
    JSON.stringify({ attempt, savedAt: Date.now() }),
  ).catch(() => {});
}

export async function readUpiAttempt(
  userId: string,
): Promise<UpiAttempt | null> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "null");
    return saved?.attempt?.userId === userId &&
      Date.now() - saved.savedAt < MAX_AGE
      ? saved.attempt
      : null;
  } catch {
    return null;
  }
}

export async function clearUpiAttempt(): Promise<void> {
  await AsyncStorage.removeItem(KEY).catch(() => {});
}
