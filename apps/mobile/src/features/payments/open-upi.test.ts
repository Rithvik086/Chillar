import { beforeEach, describe, expect, it, vi } from "vitest";
import { openUpiApp } from "./open-upi";

const { platform, openURL, hasNativeModule, startActivityAsync } = vi.hoisted(
  () => ({
    platform: { OS: "android" },
    openURL: vi.fn(),
    hasNativeModule: vi.fn(),
    startActivityAsync: vi.fn(),
  }),
);
vi.mock("react-native", () => ({ Platform: platform, Linking: { openURL } }));
vi.mock("@/shared/native", () => ({ hasNativeModule }));
vi.mock("expo-intent-launcher", () => ({ startActivityAsync }));

beforeEach(() => {
  vi.resetAllMocks();
  platform.OS = "android";
  hasNativeModule.mockReturnValue(true);
});

describe("opening a UPI app", () => {
  it("passes on what the app reported on Android", async () => {
    startActivityAsync.mockResolvedValue({
      resultCode: -1,
      extra: { response: "Status=SUCCESS" },
    });
    await expect(openUpiApp("upi://pay")).resolves.toBe("success");
    startActivityAsync.mockResolvedValue({ resultCode: 0 });
    await expect(openUpiApp("upi://pay")).resolves.toBe("unknown");
    expect(openURL).not.toHaveBeenCalled();
  });

  it("only says that no app opened when that is certain", async () => {
    startActivityAsync.mockRejectedValue(
      new Error("No Activity found to handle Intent { dat=upi://pay }"),
    );
    await expect(openUpiApp("upi://pay")).rejects.toThrow("No UPI app");
    startActivityAsync.mockRejectedValue(
      new Error("Could not read the result"),
    );
    await expect(openUpiApp("upi://pay")).resolves.toBe("unknown");
  });

  it("opens the link itself on iOS and in a build without the module", async () => {
    hasNativeModule.mockReturnValue(false);
    await expect(openUpiApp("upi://pay")).resolves.toBe("unknown");
    platform.OS = "ios";
    openURL.mockRejectedValue(new Error("Unable to open URL"));
    await expect(openUpiApp("upi://pay")).rejects.toThrow("No UPI app");
    expect(startActivityAsync).not.toHaveBeenCalled();
  });
});
