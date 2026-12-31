import { useLocalSearchParams } from "expo-router";
import type { ReactElement } from "react";
import { Text } from "react-native";
import { useAuth } from "@/auth/AuthProvider";
import { dashboardColors } from "@/features/dashboard/theme";
import { SettleUpForm } from "@/features/settlements/components/SettleUpForm";
import { fetchSettleUp } from "@/features/settlements/services/settle-up.service";
import { FormScreen } from "@/shared/components/FormScreen";
import { ResourceStatus } from "@/shared/components/ResourceStatus";
import { useFocusedResource } from "@/shared/hooks/useFocusedResource";
import { useGoBack } from "@/shared/navigation/useGoBack";

export default function SettleUpScreen(): ReactElement {
  const { user } = useAuth();
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const goBack = useGoBack(`/(app)/groups/${groupId}`);
  const resource = useFocusedResource(
    user ? `${user.id}:${groupId}` : undefined,
    () => fetchSettleUp(groupId, user!.id),
    "Unable to load this group's balances.",
  );
  const { data } = resource;
  return (
    <FormScreen onBack={goBack} subtitle="Record a payment you made." title="Settle Up">
      <ResourceStatus resource={resource} />
      {data && user ? (
        data.recipients.length > 0 ? (
          <SettleUpForm {...data} groupId={groupId} onSaved={goBack} userId={user.id} />
        ) : (
          <Text style={{ color: dashboardColors.secondary }}>There's no one else in this group to pay yet.</Text>
        )
      ) : null}
    </FormScreen>
  );
}
