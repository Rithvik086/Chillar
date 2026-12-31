import { describe, expect, it, vi } from "vitest";
import {
  acceptGroupInvite,
  buildInviteLink,
  parseInviteToken,
} from "./invite.service";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/utils/supabase", () => ({ supabase: { rpc } }));

const token = "abcDEF123_-abcDEF123_-abcDEF1234";

describe("invitation links", () => {
  it("are read from links, QR codes and pasted tokens", () => {
    for (const text of [
      token,
      ` ${token}\n`,
      buildInviteLink(token),
      `https://example.test/join/${token}?from=qr`,
    ]) {
      expect(parseInviteToken(text)).toBe(token);
    }
  });

  it("are refused without a request when they cannot be valid", async () => {
    for (const text of [
      "",
      "hello",
      token.slice(1),
      `${token}x`,
      "chillar://join/",
      "https://example.test/other",
    ]) {
      expect(parseInviteToken(text)).toBeNull();
      await expect(acceptGroupInvite(text)).rejects.toMatchObject({
        kind: "not_found",
        reason: "invite_invalid",
      });
    }
    expect(rpc).not.toHaveBeenCalled();
  });
});
