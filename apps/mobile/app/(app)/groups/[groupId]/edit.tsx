import { useLocalSearchParams, useRouter } from "expo-router";
import type { ReactElement } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { GroupForm } from "@/features/groups/components/GroupForm";
import { ServiceError } from "@/services/errors";
import { fetchGroup } from "@/services/groups/group.service";
import { useFocusedResource } from "@/shared/hooks/useFocusedResource";
import { goBack } from "@/shared/navigation/goBack";
import { singleParam } from "@/shared/navigation/params";
import { Screen } from "@/shared/ui/Screen";
import { ScreenHeader } from "@/shared/ui/ScreenHeader";
import { ErrorState, LoadingState } from "@/shared/ui/States";

export default function EditGroupScreen(): ReactElement {
  const { user } = useAuth();
  const router = useRouter();
  const groupId = singleParam(
    useLocalSearchParams<{ groupId?: string | string[] }>().groupId,
  );
  const { data, error, isLoading, refresh } = useFocusedResource(
    groupId && user ? `${user.id}:${groupId}` : undefined,
    async () => {
      const group = await fetchGroup(groupId!);
      if (!group)
        throw new ServiceError("not_found", "This group could not be found.");
      return group;
    },
    "Unable to load this group.",
  );
  return (
    <Screen
      header={<ScreenHeader title="Edit group" onBack={() => goBack(router)} />}
    >
      {isLoading ? <LoadingState label="Loading this group" /> : null}
      {error ? <ErrorState message={error} onRetry={refresh} /> : null}
      {data ? (
        <GroupForm
          group={data}
          onCancel={() => goBack(router)}
          onSuccess={() => goBack(router)}
        />
      ) : null}
    </Screen>
  );
}
