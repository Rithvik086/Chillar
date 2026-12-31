import { StyleSheet, View } from "react-native";
import { useState, type ReactElement } from "react";
import { GroupTypeSelector } from "@/features/groups/components/GroupTypeSelector";
import { createGroup, updateGroup } from "@/services/groups/group.mutations";
import type {
  Group,
  GroupDetailsInput,
  GroupType,
} from "@/services/groups/group.types";
import { validateGroupInput } from "@/services/groups/group.validation";
import { useSubmit } from "@/shared/hooks/useSubmit";
import { space } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { Button } from "@/shared/ui/Button";
import { Notice } from "@/shared/ui/States";
import { TextField } from "@/shared/ui/TextField";

/** Creates a group, or changes one that exists. */
export function GroupForm({
  group,
  onSuccess,
  onCancel,
}: {
  /** The group to change. */
  group?: Group;
  onSuccess: (groupId: string) => void;
  onCancel: () => void;
}): ReactElement {
  const [name, setName] = useState(group?.name ?? "");
  const [description, setDescription] = useState(group?.description ?? "");
  const [type, setType] = useState<GroupType>(group?.type ?? "friends");
  const [validationErrors, setValidationErrors] = useState<{
    name?: string;
    description?: string;
  }>({});
  const { submit, isSubmitting, error } = useSubmit(
    group ? "Unable to save the changes." : "Unable to create the group.",
  );

  async function handleSubmit(): Promise<void> {
    const input: GroupDetailsInput = { name, description, type };
    const errors = validateGroupInput(input);
    setValidationErrors(errors);
    if (Object.keys(errors).length > 0) return;
    const result = await submit(async (clientRequestId) => {
      if (!group) return createGroup({ ...input, clientRequestId });
      await updateGroup({ ...input, groupId: group.id });
      return { groupId: group.id };
    });
    if (result) onSuccess(result.groupId);
  }

  return (
    <View style={styles.form}>
      <TextField
        label="Group name"
        value={name}
        onChangeText={(value) => {
          setName(value);
          setValidationErrors((current) => ({ ...current, name: undefined }));
        }}
        placeholder="Goa in January"
        maxLength={60}
        error={validationErrors.name}
        hint={`${name.length} of 60 characters`}
      />
      <View style={styles.types}>
        <AppText variant="label">What is it for?</AppText>
        <GroupTypeSelector value={type} onChange={setType} />
      </View>
      <TextField
        label="Description"
        optional
        value={description}
        onChangeText={(value) => {
          setDescription(value);
          setValidationErrors((current) => ({
            ...current,
            description: undefined,
          }));
        }}
        maxLength={200}
        multiline
        error={validationErrors.description}
        hint={`${description.length} of 200 characters`}
      />
      {error ? <Notice tone="problem">{error}</Notice> : null}
      <View style={styles.actions}>
        <Button
          variant="secondary"
          label="Cancel"
          onPress={onCancel}
          disabled={isSubmitting}
          style={styles.action}
        />
        <Button
          label={
            group
              ? isSubmitting
                ? "Saving..."
                : "Save changes"
              : isSubmitting
                ? "Creating..."
                : "Create group"
          }
          busy={isSubmitting}
          onPress={() => void handleSubmit()}
          style={styles.action}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.xl },
  types: { gap: 10 },
  actions: { flexDirection: "row", gap: 10 },
  action: { flex: 1 },
});
