import { useRouter } from "expo-router";
import type { ReactElement } from "react";
import { CreateGroupForm } from "@/features/groups/components/CreateGroupForm";
import { FormScreen } from "@/shared/components/FormScreen";
import { useGoBack } from "@/shared/navigation/useGoBack";

export default function CreateGroupScreen(): ReactElement {
  const router = useRouter();
  const goBack = useGoBack("/(app)/groups");
  return (
    <FormScreen onBack={goBack} subtitle="Set up a shared space for expenses." title="Create Group">
      <CreateGroupForm
        onCancel={goBack}
        onSuccess={(groupId) =>
          router.replace({ pathname: "/(app)/groups/[groupId]", params: { groupId, created: "true" } })
        }
      />
    </FormScreen>
  );
}
