import { useRouter } from "expo-router";
import type { ReactElement } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { BalanceSummary } from "@/features/dashboard/components/BalanceSummary";
import { DashboardHeader } from "@/features/dashboard/components/DashboardHeader";
import { GroupList } from "@/features/dashboard/components/GroupList";
import { RecentActivity } from "@/features/dashboard/components/RecentActivity";
import { useDashboard } from "@/features/dashboard/hooks/useDashboard";
import {
  firstName,
  greeting,
} from "@/features/dashboard/utils/dashboard.formatters";
import { NotificationCard } from "@/features/notifications/NotificationCard";
import { PendingPaymentList } from "@/features/payments/PendingPaymentList";
import { usePendingPayments } from "@/features/payments/usePendingPayments";
import { AppText } from "@/shared/ui/AppText";
import { Button } from "@/shared/ui/Button";
import { Screen } from "@/shared/ui/Screen";
import { Section } from "@/shared/ui/Section";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui/States";

export default function AppHomeScreen(): ReactElement {
  const { user } = useAuth();
  const router = useRouter();
  const displayName = String(
    user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? "there",
  );
  const { data, error, isLoading, isRefreshing, refresh } = useDashboard(
    user?.id,
  );
  const pending = usePendingPayments(user?.id, refresh);
  const createGroup = () => router.push("/(app)/groups/create");

  return (
    <Screen
      tab="home"
      header={
        <DashboardHeader
          displayName={displayName}
          avatarUrl={user?.user_metadata?.avatar_url}
        />
      }
      refreshing={isRefreshing}
      onRefresh={() => {
        refresh();
        pending.refresh();
      }}
    >
      <AppText variant="title">
        {greeting(new Date().getHours())}, {firstName(displayName)}
      </AppText>
      {isLoading ? <LoadingState label="Loading your balances" /> : null}
      {error ? <ErrorState message={error} onRetry={refresh} /> : null}
      {data ? (
        data.groups.length === 0 ? (
          <EmptyState
            picture="groups"
            title="No groups yet"
            message="Make a group for a trip, a flat or a regular dinner table, or join one with a link."
          >
            <Button label="Create a group" icon="plus" onPress={createGroup} />
            <Button
              variant="secondary"
              label="Join with a link"
              onPress={() => router.push("/(app)/join")}
            />
          </EmptyState>
        ) : (
          <>
            <BalanceSummary
              balance={data.balance}
              owe={data.owe}
              owed={data.owed}
            />
            <PendingPaymentList state={pending} />
            <NotificationCard />
            <Section
              title="Your groups"
              action={{ label: "Create group", onPress: createGroup }}
            >
              <GroupList
                groups={data.groups}
                onGroupPress={(groupId) =>
                  router.push({
                    pathname: "/(app)/groups/[groupId]",
                    params: { groupId },
                  })
                }
              />
            </Section>
            <Section
              title="Recent activity"
              action={{
                label: "See all",
                onPress: () => router.push("/(app)/activity"),
              }}
            >
              <RecentActivity activities={data.activities} />
            </Section>
          </>
        )
      ) : null}
    </Screen>
  );
}
