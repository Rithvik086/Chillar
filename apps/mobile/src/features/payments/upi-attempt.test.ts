import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearUpiAttempt,
  readUpiAttempt,
  saveUpiAttempt,
  type UpiAttempt,
} from "./upi-attempt";

const { storage } = vi.hoisted(() => ({ storage: new Map<string, string>() }));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (key: string) => storage.get(key) ?? null,
    setItem: async (key: string, value: string) => void storage.set(key, value),
    removeItem: async (key: string) => void storage.delete(key),
  },
}));

const attempt: UpiAttempt = {
  userId: "asha",
  groupId: "goa",
  personId: "kabir",
  personName: "Kabir",
  amountPaise: 500,
  note: "",
  clientRequestId: "request",
};

beforeEach(() => {
  storage.clear();
  vi.useRealTimers();
});

describe("a UPI payment that was started", () => {
  it("is kept for the user who started it, until it is answered", async () => {
    await saveUpiAttempt(attempt);
    expect(await readUpiAttempt("asha")).toEqual(attempt);
    expect(await readUpiAttempt("ravi")).toBeNull();
    await clearUpiAttempt();
    expect(await readUpiAttempt("asha")).toBeNull();
  });

  it("is forgotten after a day, and when it is unreadable", async () => {
    await saveUpiAttempt(attempt);
    vi.useFakeTimers({ now: Date.now() + 25 * 60 * 60 * 1000 });
    expect(await readUpiAttempt("asha")).toBeNull();
    storage.set("chillar.upi-attempt", "{");
    expect(await readUpiAttempt("asha")).toBeNull();
  });
});
