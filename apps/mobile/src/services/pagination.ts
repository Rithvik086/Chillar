/** Below the API's 1000-row cap (max_rows), which otherwise truncates results without an error. */
export const PAGE_SIZE = 500;

interface PageResult {
  data: unknown;
  error: unknown;
}

/**
 * Reads every row, ordered by ID. Continuing from the last ID, instead of an offset, means rows
 * added while reading cannot make an existing row appear twice or be skipped.
 */
export async function fetchAllById<Row extends { id: string }>(
  fetchPage: (afterId: string | null) => PromiseLike<PageResult>,
): Promise<Row[]> {
  const rows: Row[] = [];
  let afterId: string | null = null;
  for (;;) {
    const { data, error } = await fetchPage(afterId);
    if (error) throw error;
    const page = data as Row[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
    afterId = page[page.length - 1].id;
  }
}

/** Newest first, with the ID as a tie-breaker so the order is stable. */
export function compareNewestFirst(
  a: { id: string; createdAt: string },
  b: { id: string; createdAt: string },
): number {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}
