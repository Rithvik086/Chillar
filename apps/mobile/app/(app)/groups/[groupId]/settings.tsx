import { useLocalSearchParams, useRouter } from "expo-router";
import type { ReactElement } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { GroupSettings } from "@/features/groups/components/GroupSettings";
import { useGroupSettings } from "@/features/groups/hooks/useGroupSettings";
import { goBack } from "@/shared/navigation/goBack";
import { singleParam } from "@/shared/navigation/params";
import { Screen } from "@/shared/ui/Screen";
import { ScreenHeader } from "@/shared/ui/ScreenHeader";
import { ErrorState, LoadingState } from "@/shared/ui/States";

export default function GroupSettingsScreen(): ReactElement {
  const { user } = useAuth();
  const router = useRouter();
  const groupId = singleParam(
    useLocalSearchParams<{ groupId?: string | string[] }>().groupId,
  );
  const { data, error, isLoading, refresh } = useGroupSettings(
    groupId,
    user?.id,
  );
  return (
    <Screen
      header={
        <ScreenHeader title="Group settings" onBack={() => goBack(router)} />
      }
    >
      {isLoading ? <LoadingState label="Loading group settings" /> : null}
      {error ? <ErrorState message={error} onRetry={refresh} /> : null}
      {data && user ? (
        <GroupSettings
          data={data}
          userId={user.id}
          onChanged={refresh}
          onEdit={() =>
            router.push({
              pathname: "/(app)/groups/[groupId]/edit",
              params: { groupId: data.group.id },
            })
          }
          onInvite={() =>
            router.push({
              pathname: "/(app)/groups/[groupId]/invite",
              params: { groupId: data.group.id },
            })
          }
          // Home is always at the bottom, so the group they left is closed as well.
          onLeft={() => router.dismissTo("/(app)")}
        />
      ) : null}
    </Screen>
  );
}
