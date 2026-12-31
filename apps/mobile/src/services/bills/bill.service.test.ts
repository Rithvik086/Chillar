import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  deleteSettledBills,
  fetchBills,
  removeBill,
  uploadBills,
} from "./bill.service";

const { rpc, storage } = vi.hoisted(() => ({
  rpc: vi.fn(),
  storage: {
    list: vi.fn(),
    upload: vi.fn(),
    remove: vi.fn(),
    createSignedUrls: vi.fn(),
  },
}));
vi.mock("@/utils/supabase", () => ({
  supabase: { rpc, storage: { from: () => storage } },
}));

const groupId = "11111111-1111-4111-8111-111111111111";
const expenseId = "22222222-2222-4222-8222-222222222222";
const path = (slot: number) => `${groupId}/${expenseId}/${slot}.jpg`;
const photo = "data:image/jpeg;base64,/9j/";

beforeEach(() => {
  vi.resetAllMocks();
  storage.list.mockResolvedValue({ data: [], error: null });
  storage.upload.mockResolvedValue({ data: {}, error: null });
  storage.remove.mockResolvedValue({ data: [{}], error: null });
});

describe("bill photos", () => {
  it("are uploaded to the free numbers", async () => {
    storage.list.mockResolvedValue({ data: [{ name: "2.jpg" }], error: null });
    await uploadBills(groupId, expenseId, [photo, photo]);
    expect(storage.upload.mock.calls.map(([name]) => name)).toEqual([
      path(1),
      path(3),
    ]);
    expect(storage.upload.mock.calls[0][1]).toBeInstanceOf(ArrayBuffer);
  });

  it("are refused before uploading when there would be more than three", async () => {
    storage.list.mockResolvedValue({
      data: [{ name: "1.jpg" }, { name: "2.jpg" }],
      error: null,
    });
    await expect(
      uploadBills(groupId, expenseId, [photo, photo]),
    ).rejects.toMatchObject({ kind: "conflict" });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it("are read through temporary links, without those deleted meanwhile", async () => {
    storage.list.mockResolvedValue({
      data: [{ name: "1.jpg" }, { name: "2.jpg" }],
      error: null,
    });
    storage.createSignedUrls.mockResolvedValue({
      data: [
        { path: path(1), signedUrl: "https://example.test/1", error: null },
        { path: null, signedUrl: null, error: "not found" },
      ],
      error: null,
    });
    expect(await fetchBills(groupId, expenseId)).toEqual([
      { path: path(1), url: "https://example.test/1" },
    ]);
  });

  it("report a removal that storage silently refused", async () => {
    storage.remove.mockResolvedValue({ data: [], error: null });
    await expect(removeBill(path(1))).rejects.toMatchObject({
      kind: "not_found",
    });
  });

  it("are deleted after settling only when the database names them", async () => {
    rpc.mockResolvedValueOnce({ data: [], error: null });
    await deleteSettledBills(groupId);
    expect(storage.remove).not.toHaveBeenCalled();
    rpc.mockResolvedValueOnce({ data: [path(1)], error: null });
    await deleteSettledBills(groupId);
    expect(storage.remove).toHaveBeenCalledWith([path(1)]);
  });
});
