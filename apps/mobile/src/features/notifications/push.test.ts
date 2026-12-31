import { beforeEach, describe, expect, it, vi } from "vitest";
import { notificationTarget } from "./notification-target";
import { forgetPush, getPushState, refreshPush, turnOnPush } from "./push";

const mocks = vi.hoisted(() => ({
  storage: new Map<string, string>(),
  constants: { expoConfig: { extra: { eas: { projectId: "project" } } } } as {
    expoConfig: { extra?: { eas: { projectId: string } } };
  },
  hasNativeModule: vi.fn(),
  registerDevice: vi.fn(),
  unregisterDevice: vi.fn(),
  permission: { granted: false, canAskAgain: true },
  requestPermissionsAsync: vi.fn(),
  getExpoPushTokenAsync: vi.fn(),
  setNotificationChannelAsync: vi.fn(),
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (key: string) => mocks.storage.get(key) ?? null,
    setItem: async (key: string, value: string) =>
      void mocks.storage.set(key, value),
    removeItem: async (key: string) => void mocks.storage.delete(key),
  },
}));
vi.mock("react-native", () => ({ Platform: { OS: "android" } }));
vi.mock("expo", () => ({ isRunningInExpoGo: () => false }));
vi.mock("expo-constants", () => ({ default: mocks.constants }));
vi.mock("@/shared/native", () => ({ hasNativeModule: mocks.hasNativeModule }));
vi.mock("@/services/profiles/device.service", () => ({
  registerDevice: mocks.registerDevice,
  unregisterDevice: mocks.unregisterDevice,
}));
vi.mock("expo-notifications", () => ({
  AndroidImportance: { HIGH: 4, DEFAULT: 3 },
  getPermissionsAsync: async () => mocks.permission,
  requestPermissionsAsync: mocks.requestPermissionsAsync,
  getExpoPushTokenAsync: mocks.getExpoPushTokenAsync,
  setNotificationChannelAsync: mocks.setNotificationChannelAsync,
}));

const allow = () => {
  mocks.permission = { granted: true, canAskAgain: true };
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  mocks.storage.clear();
  mocks.permission = { granted: false, canAskAgain: true };
  mocks.constants.expoConfig = { extra: { eas: { projectId: "project" } } };
  mocks.hasNativeModule.mockReturnValue(true);
  mocks.getExpoPushTokenAsync.mockResolvedValue({ data: "token" });
  mocks.requestPermissionsAsync.mockImplementation(async () => {
    allow();
    return mocks.permission;
  });
});

describe("notifications", () => {
  it("are unavailable until the app is built and set up for them", async () => {
    mocks.hasNativeModule.mockReturnValue(false);
    expect(await getPushState()).toBe("unavailable");
    mocks.hasNativeModule.mockReturnValue(true);
    mocks.constants.expoConfig = {};
    expect(await turnOnPush()).toBe("unavailable");
    expect(mocks.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it("create the channels, ask, and register when turned on", async () => {
    expect(await getPushState()).toBe("off");
    expect(await turnOnPush()).toBe("on");
    expect(mocks.registerDevice).toHaveBeenCalledWith("token");
    expect(
      mocks.setNotificationChannelAsync.mock.calls.map(([id]) => id),
    ).toEqual(["payments", "expenses"]);
    expect(
      mocks.setNotificationChannelAsync.mock.invocationCallOrder[1],
    ).toBeLessThan(mocks.requestPermissionsAsync.mock.invocationCallOrder[0]!);
  });

  it("are blocked when the phone won't ask again", async () => {
    mocks.requestPermissionsAsync.mockImplementation(async () => {
      mocks.permission = { granted: false, canAskAgain: false };
      return mocks.permission;
    });
    expect(await turnOnPush()).toBe("blocked");
    expect(mocks.registerDevice).not.toHaveBeenCalled();
  });

  it("are not on when the server did not get the device", async () => {
    mocks.registerDevice.mockRejectedValue(new Error("offline"));
    await expect(turnOnPush()).rejects.toThrow("offline");
    expect(await getPushState()).toBe("off");
  });

  it("are refreshed at the start without asking or failing", async () => {
    await refreshPush();
    expect(mocks.getExpoPushTokenAsync).not.toHaveBeenCalled();
    allow();
    await refreshPush();
    expect(await getPushState()).toBe("on");
    mocks.getExpoPushTokenAsync.mockRejectedValue(new Error("offline"));
    await expect(refreshPush()).resolves.toBeUndefined();
    expect(mocks.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it("stop at sign-out, which never waits long for the server", async () => {
    await forgetPush();
    expect(mocks.unregisterDevice).not.toHaveBeenCalled();
    await turnOnPush();
    vi.useFakeTimers();
    mocks.unregisterDevice.mockReturnValue(new Promise(() => {}));
    const signedOut = forgetPush();
    await vi.advanceTimersByTimeAsync(3000);
    await signedOut;
    vi.useRealTimers();
    expect(mocks.unregisterDevice).toHaveBeenCalledWith("token");
    expect(await getPushState()).toBe("off");
  });
});

describe("a tapped notification", () => {
  it("leads to its expense or group, but only for the user it was sent to", () => {
    const data = { userId: "asha", groupId: "goa", expenseId: null };
    expect(notificationTarget(data, "asha")).toEqual({ groupId: "goa" });
    expect(
      notificationTarget({ ...data, expenseId: "dinner" }, "asha"),
    ).toEqual({ groupId: "goa", expenseId: "dinner" });
    expect(notificationTarget(data, "ravi")).toBeNull();
    expect(notificationTarget(undefined, "asha")).toBeNull();
  });
});
