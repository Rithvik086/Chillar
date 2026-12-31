import { invalidFields, serviceCall } from "@/services/errors";
import type {
  CreateGroupInput,
  GroupDetailsInput,
  UpdateGroupInput,
} from "@/services/groups/group.types";
import { validateGroupInput } from "@/services/groups/group.validation";
import { assertValidUuid } from "@/services/validation";
import { supabase } from "@/utils/supabase";

/** Creates a group with the signed-in user as its admin. */
export function createGroup(
  input: CreateGroupInput,
): Promise<{ groupId: string }> {
  return serviceCall("group", async () => {
    assertValidGroup(input);
    assertValidUuid(input.clientRequestId, "client request ID");
    const { data: groupId, error } = await supabase.rpc("create_group", {
      p_name: input.name.trim(),
      p_description: input.description?.trim() || undefined,
      p_group_type: input.type,
      p_client_request_id: input.clientRequestId,
    });
    if (error) throw error;
    return { groupId };
  });
}

/** Admins only. Replaces the name, description and type together. */
export function updateGroup(input: UpdateGroupInput): Promise<void> {
  return serviceCall("group", async () => {
    assertValidUuid(input.groupId, "group ID");
    assertValidGroup(input);
    const { error } = await supabase.rpc("update_group", {
      p_group_id: input.groupId,
      p_name: input.name.trim(),
      p_description: input.description?.trim() ?? "",
      p_group_type: input.type,
    });
    if (error) throw error;
  });
}

/** Admins only, once everyone is settled. Makes the group read-only without deleting anything. */
export function archiveGroup(groupId: string): Promise<void> {
  return setArchived(groupId, true);
}

export function unarchiveGroup(groupId: string): Promise<void> {
  return setArchived(groupId, false);
}

function setArchived(groupId: string, archived: boolean): Promise<void> {
  return serviceCall("group", async () => {
    assertValidUuid(groupId, "group ID");
    const { error } = await supabase.rpc("set_group_archived", {
      p_group_id: groupId,
      p_archived: archived,
    });
    if (error) throw error;
  });
}

function assertValidGroup(input: GroupDetailsInput): void {
  const errors = validateGroupInput(input);
  if (Object.keys(errors).length > 0) throw invalidFields(errors);
}
