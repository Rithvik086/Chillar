import { serviceCall } from "@/services/errors";
import type { GroupMember, GroupRole } from "@/services/groups/group.types";
import { assertValidUuid } from "@/services/validation";
import { supabase } from "@/utils/supabase";

/**
 * Members in the order they joined. Include former members to show their names on old expenses and
 * payments.
 */
export function fetchGroupMembers(
  groupId: string,
  options: { includeFormer?: boolean } = {},
): Promise<GroupMember[]> {
  return serviceCall("group", async () => {
    assertValidUuid(groupId, "group ID");
    let query = supabase
      .from("group_members")
      .select(
        "user_id, role, status, joined_at, profiles(full_name, avatar_url)",
      )
      .eq("group_id", groupId);
    if (!options.includeFormer) query = query.eq("status", "active");
    const { data, error } = await query.order("joined_at").order("id");
    if (error) throw error;
    return data.map((row) => ({
      userId: row.user_id,
      name: row.profiles?.full_name.trim() || "Group member",
      avatarUrl: row.profiles?.avatar_url ?? null,
      role: row.role as GroupRole,
      status: row.status as GroupMember["status"],
      joinedAt: row.joined_at,
    }));
  });
}

/**
 * Leaves a group. Refused with reason "unsettled_balance" or "pending_payments" until the user is
 * settled. If they were the only admin, the longest-standing member becomes admin.
 */
export function leaveGroup(groupId: string): Promise<void> {
  return serviceCall("group", async () => {
    assertValidUuid(groupId, "group ID");
    const { error } = await supabase.rpc("leave_group", {
      p_group_id: groupId,
    });
    if (error) throw error;
  });
}

/** Admins only. The same conditions apply to the removed person as to leaving. */
export function removeGroupMember(
  groupId: string,
  userId: string,
): Promise<void> {
  return serviceCall("group", async () => {
    assertValidUuid(groupId, "group ID");
    assertValidUuid(userId, "user ID");
    const { error } = await supabase.rpc("remove_group_member", {
      p_group_id: groupId,
      p_user_id: userId,
    });
    if (error) throw error;
  });
}

/**
 * Admins only. A group may have several admins and always keeps at least one. To hand over a group,
 * make the other person an admin first, then make yourself a member.
 */
export function setGroupMemberRole(
  groupId: string,
  userId: string,
  role: GroupRole,
): Promise<void> {
  return serviceCall("group", async () => {
    assertValidUuid(groupId, "group ID");
    assertValidUuid(userId, "user ID");
    const { error } = await supabase.rpc("set_group_member_role", {
      p_group_id: groupId,
      p_user_id: userId,
      p_role: role,
    });
    if (error) throw error;
  });
}
