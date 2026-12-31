import { assertValidUuid } from "@/services/validation";

/** Below the API's 1000-row cap (max_rows), which otherwise truncates results without an error. */
export const PAGE_SIZE = 500;
const DEFAULT_PAGE_LIMIT = 20;
const MAX_PAGE_LIMIT = 100;

interface PageResult {
  data: unknown;
  error: unknown;
}

export interface PageOptions {
  /** `nextCursor` of the previous page. Leave it out for the newest items. */
  cursor?: string | null;
  /** 1-100, 20 by default. */
  limit?: number;
}

export interface Page<T> {
  items: T[];
  /** Pass this back to get the next, older page. Null when there is nothing older. */
  nextCursor: string | null;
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

/**
 * Reads one page, newest first. The query must order by created_at and then id, both descending,
 * and apply the given filter and limit.
 */
export async function fetchNewestPage<
  Row extends { id: string; created_at: string },
>(
  options: PageOptions,
  fetchRows: (
    olderThan: string | null,
    limit: number,
  ) => PromiseLike<PageResult>,
): Promise<Page<Row>> {
  const limit = pageLimit(options.limit);
  // One row more than asked for tells whether another page exists.
  const { data, error } = await fetchRows(
    options.cursor ? olderThanFilter(options.cursor) : null,
    limit + 1,
  );
  if (error) throw error;
  return toPage(data as Row[], limit, (row) => `${row.created_at}|${row.id}`);
}

export function pageLimit(limit: number = DEFAULT_PAGE_LIMIT): number {
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_LIMIT) {
    throw new RangeError(`page limit must be from 1 to ${MAX_PAGE_LIMIT}`);
  }
  return limit;
}

export function toPage<Row>(
  rows: readonly Row[],
  limit: number,
  cursorOf: (row: Row) => string,
): Page<Row> {
  const items = rows.slice(0, limit);
  return {
    items,
    nextCursor: rows.length > limit ? cursorOf(items[items.length - 1]) : null,
  };
}

/** The cursor goes into a filter expression, so anything but a timestamp and a UUID is refused. */
function olderThanFilter(cursor: string): string {
  const [createdAt, id] = cursor.split("|");
  if (!/^[0-9T:.+-]+$/.test(createdAt) || id === undefined)
    throw new TypeError("invalid page cursor");
  assertValidUuid(id, "page cursor");
  return `created_at.lt."${createdAt}",and(created_at.eq."${createdAt}",id.lt.${id})`;
}

/** Newest first, with the ID as a tie-breaker so the order is stable. */
export function compareNewestFirst(
  a: { id: string; createdAt: string },
  b: { id: string; createdAt: string },
): number {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}
