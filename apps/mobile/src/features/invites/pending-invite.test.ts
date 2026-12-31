import { beforeEach, describe, expect, it, vi } from "vitest";

const { storage } = vi.hoisted(() => ({ storage: new Map<string, string>() }));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (key: string) => storage.get(key) ?? null,
    setItem: async (key: string, value: string) => void storage.set(key, value),
    removeItem: async (key: string) => void storage.delete(key),
  },
}));

/** A new copy of the module has an empty memory, as after the app was closed. */
const restart = async () => {
  vi.resetModules();
  return import("./pending-invite");
};

beforeEach(() => {
  storage.clear();
  vi.useRealTimers();
});

describe("an invitation opened while signed out", () => {
  it("is returned once", async () => {
    const invite = await restart();
    invite.rememberInvite("abc");
    expect(await invite.readPendingInvite()).toBe("abc");
    expect(await invite.takePendingInvite()).toBe("abc");
    expect(await invite.takePendingInvite()).toBeNull();
    expect(await (await restart()).takePendingInvite()).toBeNull();
  });

  it("survives the app being closed during sign-in, but not for ever", async () => {
    (await restart()).rememberInvite("abc");
    expect(await (await restart()).readPendingInvite()).toBe("abc");
    vi.useFakeTimers({ now: Date.now() + 8 * 24 * 60 * 60 * 1000 });
    expect(await (await restart()).readPendingInvite()).toBeNull();
  });

  it("is ignored when the saved value is unreadable", async () => {
    storage.set("chillar.pending-invite", "{");
    expect(await (await restart()).takePendingInvite()).toBeNull();
  });
});
