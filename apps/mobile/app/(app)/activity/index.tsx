import type { ReactElement } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { describeActivity } from "@/features/activity/describeActivity";
import { useActivityFeed } from "@/features/activity/useActivityFeed";
import { formatDate, formatRupees } from "@/shared/format";
import { AppText } from "@/shared/ui/AppText";
import { Button } from "@/shared/ui/Button";
import { Ledger, LedgerIcon } from "@/shared/ui/Ledger";
import { Screen } from "@/shared/ui/Screen";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Notice,
} from "@/shared/ui/States";

export default function ActivityScreen(): ReactElement {
  const { user } = useAuth();
  const feed = useActivityFeed(user?.id);
  return (
    <Screen
      tab="activity"
      refreshing={feed.isRefreshing}
      onRefresh={feed.refresh}
    >
      <AppText variant="title">Activity</AppText>
      {feed.isLoading ? (
        <LoadingState label="Loading activity" summary={false} rows={7} />
      ) : null}
      {feed.error ? (
        <ErrorState message={feed.error} onRetry={feed.refresh} />
      ) : null}
      {feed.events?.length === 0 ? (
        <EmptyState
          picture="expenses"
          title="Nothing here yet"
          message="Expenses, payments and new members in your groups will show up here."
        />
      ) : null}
      {feed.events && feed.events.length > 0 ? (
        <Ledger
          entries={feed.events.map((event) => {
            const { icon, title } = describeActivity(event, user?.id);
            return {
              key: String(event.id),
              leading: <LedgerIcon name={icon} />,
              title,
              detail: `${event.groupName} · ${formatDate(event.createdAt)}`,
              amount:
                event.amountPaise === null
                  ? undefined
                  : formatRupees(event.amountPaise),
            };
          })}
        />
      ) : null}
      {feed.moreError ? <Notice tone="problem">{feed.moreError}</Notice> : null}
      {feed.hasMore ? (
        <Button
          variant="secondary"
          label="Show older activity"
          busy={feed.isLoadingMore}
          onPress={() => void feed.loadMore()}
        />
      ) : null}
    </Screen>
  );
}
