import { describe, expect, it } from "vitest";
import { compareNewestFirst, fetchAllById, PAGE_SIZE } from "./pagination";

describe("fetchAllById", () => {
  it.each([0, 1, PAGE_SIZE, PAGE_SIZE + 1, PAGE_SIZE * 2 + 3])(
    "returns all %i rows exactly once",
    async (total) => {
      const table = Array.from({ length: total }, (_, index) => ({
        id: String(index).padStart(6, "0"),
      }));
      const rows = await fetchAllById(async (afterId) => ({
        data: table
          .filter(({ id }) => afterId === null || id > afterId)
          .slice(0, PAGE_SIZE),
        error: null,
      }));
      expect(rows).toEqual(table);
    },
  );

  it("fails instead of returning partial data when a later page fails", async () => {
    const page = Array.from({ length: PAGE_SIZE }, (_, index) => ({
      id: String(index),
    }));
    await expect(
      fetchAllById(async (afterId) =>
        afterId === null
          ? { data: page, error: null }
          : { data: null, error: new Error("offline") },
      ),
    ).rejects.toThrow("offline");
  });
});

describe("compareNewestFirst", () => {
  it("orders by date and then by ID", () => {
    const rows = [
      { id: "a", createdAt: "2026-01-01" },
      { id: "b", createdAt: "2026-01-02" },
      { id: "c", createdAt: "2026-01-01" },
    ];
    expect(rows.sort(compareNewestFirst).map(({ id }) => id)).toEqual([
      "b",
      "c",
      "a",
    ]);
  });
});
