import { useRouter } from "expo-router";
import type { ReactElement } from "react";
import { GroupForm } from "@/features/groups/components/GroupForm";
import { goBack } from "@/shared/navigation/goBack";
import { Screen } from "@/shared/ui/Screen";
import { ScreenHeader } from "@/shared/ui/ScreenHeader";

export default function CreateGroupScreen(): ReactElement {
  const router = useRouter();
  return (
    <Screen
      header={
        <ScreenHeader title="Create a group" onBack={() => goBack(router)} />
      }
    >
      <GroupForm
        onCancel={() => goBack(router)}
        onSuccess={(groupId) =>
          router.replace({
            pathname: "/(app)/groups/[groupId]",
            params: { groupId, created: "true" },
          })
        }
      />
    </Screen>
  );
}
