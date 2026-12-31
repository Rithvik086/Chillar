import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchUpiId, saveUpiId, upiIdProblem } from "./upi.service";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/utils/supabase", () => ({ supabase: { rpc } }));
const userId = "11111111-1111-4111-8111-111111111111";
vi.mock("@/services/auth/session", () => ({
  getCurrentUserId: async () => userId,
}));

beforeEach(() => vi.clearAllMocks());

describe("UPI IDs", () => {
  it("are checked before they are sent", async () => {
    for (const text of ["", " ", "asha@okaxis", " 98765@YBL ", "a.b-c_d@upi"])
      expect(upiIdProblem(text)).toBeUndefined();
    expect(upiIdProblem("asha@gmail.com")).toContain("email");
    for (const text of ["asha", "@ybl", "asha@", "a b@ybl", "asha@ybl&am=1"])
      expect(upiIdProblem(text)).toContain("name@okaxis");
    await expect(saveUpiId("asha")).rejects.toMatchObject({
      kind: "invalid_data",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("are returned as they were saved", async () => {
    rpc.mockImplementation(async (name: string) => ({
      data: name === "get_upi_id" ? "asha@okaxis" : null,
      error: null,
    }));
    await expect(saveUpiId("Asha@OkAxis")).resolves.toBe("asha@okaxis");
    expect(rpc).toHaveBeenCalledWith("set_upi_id", { p_upi_id: "Asha@OkAxis" });
    expect(rpc).toHaveBeenLastCalledWith("get_upi_id", { p_user_id: userId });
  });

  it("report a failure instead of pretending there is none", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "PGRST202" } });
    await expect(fetchUpiId(userId)).rejects.toMatchObject({
      kind: "unexpected",
    });
  });
});
