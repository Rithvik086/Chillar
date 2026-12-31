import { useRef, useState } from "react";
import {
  fetchActivity,
  type ActivityEvent,
} from "@/services/activity/activity.service";
import type { Page } from "@/services/pagination";
import {
  useFocusedResource,
  type FocusedResource,
} from "@/shared/hooks/useFocusedResource";

export interface ActivityFeed extends Omit<
  FocusedResource<Page<ActivityEvent>>,
  "data"
> {
  events: ActivityEvent[] | null;
  hasMore: boolean;
  isLoadingMore: boolean;
  moreError: string | null;
  loadMore: () => Promise<void>;
}

/** The newest events of all the user's groups, with older pages added below on request. */
export function useActivityFeed(userId: string | undefined): ActivityFeed {
  const { data: firstPage, ...resource } = useFocusedResource(
    userId,
    () => fetchActivity(),
    "Unable to load activity.",
  );
  // Older pages belong to the first page they continue, so a reload discards them.
  const [older, setOlder] = useState<{
    after: Page<ActivityEvent>;
    page: Page<ActivityEvent>;
  } | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const isBusy = useRef(false);

  const current = firstPage && older?.after === firstPage ? older.page : null;
  const nextCursor = current
    ? current.nextCursor
    : (firstPage?.nextCursor ?? null);

  async function loadMore(): Promise<void> {
    if (isBusy.current || !firstPage || nextCursor === null) return;
    isBusy.current = true;
    setIsLoadingMore(true);
    setMoreError(null);
    try {
      const page = await fetchActivity({ cursor: nextCursor });
      setOlder({
        after: firstPage,
        page: {
          items: [...(current?.items ?? []), ...page.items],
          nextCursor: page.nextCursor,
        },
      });
    } catch (problem) {
      setMoreError(
        problem instanceof Error
          ? problem.message
          : "Unable to load older activity.",
      );
    } finally {
      isBusy.current = false;
      setIsLoadingMore(false);
    }
  }

  return {
    ...resource,
    events: firstPage ? [...firstPage.items, ...(current?.items ?? [])] : null,
    hasMore: nextCursor !== null,
    isLoadingMore,
    moreError,
    loadMore,
  };
}
