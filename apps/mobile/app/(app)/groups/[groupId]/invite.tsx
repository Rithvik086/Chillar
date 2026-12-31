import { useLocalSearchParams, useRouter } from "expo-router";
import type { ReactElement } from "react";
import { InvitePanel } from "@/features/invites/InvitePanel";
import { goBack } from "@/shared/navigation/goBack";
import { singleParam } from "@/shared/navigation/params";
import { Screen } from "@/shared/ui/Screen";
import { ScreenHeader } from "@/shared/ui/ScreenHeader";
import { ErrorState } from "@/shared/ui/States";

export default function InviteScreen(): ReactElement {
  const router = useRouter();
  const groupId = singleParam(
    useLocalSearchParams<{ groupId?: string | string[] }>().groupId,
  );
  return (
    <Screen
      header={
        <ScreenHeader title="Invite people" onBack={() => goBack(router)} />
      }
    >
      {groupId ? (
        <InvitePanel groupId={groupId} />
      ) : (
        <ErrorState message="This group could not be found." />
      )}
    </Screen>
  );
}
