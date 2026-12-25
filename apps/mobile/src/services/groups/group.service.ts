import { compareNewestFirst, fetchAllById, PAGE_SIZE } from "@/services/pagination";
import { supabase } from "@/utils/supabase";
import type { Database } from "@/types/database.types";

type GroupRow = Database["public"]["Tables"]["groups"]["Row"];

export interface UserGroup {
  group: GroupRow;
  memberCount: number;
}

/** Groups the signed-in user is an active member of; row level security does the filtering. */
export async function fetchUserGroups(): Promise<UserGroup[]> {
  const rows = await fetchAllById<GroupRow & { group_members: { user_id: string }[] }>((afterId) => {
    let query = supabase
      .from("groups")
      .select("*, group_members(user_id)")
      .eq("group_members.status", "active");
    if (afterId !== null) query = query.gt("id", afterId);
    return query.order("id").limit(PAGE_SIZE);
  });
  return rows
    .map(({ group_members: members, ...group }) => ({ group, memberCount: members.length }))
    .sort((a, b) =>
      compareNewestFirst(
        { id: a.group.id, createdAt: a.group.created_at },
        { id: b.group.id, createdAt: b.group.created_at },
      ),
    );
}
