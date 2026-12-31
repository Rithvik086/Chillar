import { useLocalSearchParams } from "expo-router";
import type { ReactElement } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { AddExpenseForm } from "@/features/expenses/components/AddExpenseForm";
import { fetchGroupMembers } from "@/services/groups/membership.service";
import { FormScreen } from "@/shared/components/FormScreen";
import { ResourceStatus } from "@/shared/components/ResourceStatus";
import { useFocusedResource } from "@/shared/hooks/useFocusedResource";
import { useGoBack } from "@/shared/navigation/useGoBack";

export default function AddExpenseScreen(): ReactElement {
  const { user } = useAuth();
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const goBack = useGoBack(`/(app)/groups/${groupId}`);
  const members = useFocusedResource(
    user ? `${user.id}:${groupId}` : undefined,
    () => fetchGroupMembers(groupId),
    "Unable to load the group's members.",
  );
  return (
    <FormScreen onBack={goBack} title="Add Expense">
      <ResourceStatus resource={members} />
      {members.data && user ? (
        <AddExpenseForm groupId={groupId} members={members.data} onSaved={goBack} userId={user.id} />
      ) : null}
    </FormScreen>
  );
}
