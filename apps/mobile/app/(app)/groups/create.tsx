import { useRouter } from "expo-router";
import type { ReactElement } from "react";
import { CreateGroupForm } from "@/features/groups/components/CreateGroupForm";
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
      <CreateGroupForm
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
