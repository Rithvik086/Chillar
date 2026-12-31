import { useState } from "react";

/** The first items of a list that is already loaded, and a way to show more of them. */
export function useShowMore<T>(
  items: readonly T[],
  step = 20,
): { shown: readonly T[]; showMore: (() => void) | null } {
  const [limit, setLimit] = useState(step);
  return {
    shown: items.slice(0, limit),
    showMore:
      items.length > limit ? () => setLimit((current) => current + step) : null,
  };
}
