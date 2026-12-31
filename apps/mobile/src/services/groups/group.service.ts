import { serviceCall } from "@/services/errors";
import type {
  Group,
  GroupRole,
  GroupSummary,
  GroupType,
} from "@/services/groups/group.types";
import { compareNewestFirst } from "@/services/pagination";
import { assertValidUuid } from "@/services/validation";
import { supabase } from "@/utils/supabase";

/** The signed-in user's groups, newest first, with their balance in each. */
export function fetchGroupSummaries(
  options: { includeArchived?: boolean } = {},
): Promise<GroupSummary[]> {
  return serviceCall("group", async () => {
    const { data, error } = await supabase.rpc("get_group_overviews");
    if (error) throw error;
    return data
      .map((row): GroupSummary => ({
        group: toGroup({ ...row, id: row.group_id }),
        role: row.role as GroupRole,
        memberCount: row.member_count,
        balance: row.balance_paise,
        paymentsToConfirm: row.payments_to_confirm,
        lastActivityAt: row.last_activity_at,
      }))
      .filter(
        ({ group }) => options.includeArchived || group.archivedAt === null,
      )
      .sort((a, b) => compareNewestFirst(a.group, b.group));
  });
}

/** Returns null when the group does not exist or the user is not an active member. */
export function fetchGroup(groupId: string): Promise<Group | null> {
  return serviceCall("group", async () => {
    assertValidUuid(groupId, "group ID");
    const { data, error } = await supabase
      .from("groups")
      .select("id, name, description, group_type, created_at, archived_at")
      .eq("id", groupId)
      .maybeSingle();
    if (error) throw error;
    return data ? toGroup(data) : null;
  });
}

function toGroup(row: {
  id: string;
  name: string;
  description: string | null;
  group_type: string;
  created_at: string;
  archived_at: string | null;
}): Group {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    type: row.group_type as GroupType,
    createdAt: row.created_at,
    archivedAt: row.archived_at,
  };
}
