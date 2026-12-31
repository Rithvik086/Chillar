import { serviceCall } from "@/services/errors";
import type { GroupRole } from "@/services/groups/group.types";
import {
  pageLimit,
  toPage,
  type Page,
  type PageOptions,
} from "@/services/pagination";
import { assertValidUuid } from "@/services/validation";
import type { Json } from "@/types/database.types";
import { supabase } from "@/utils/supabase";

export type ActivityType =
  | "group_created"
  | "group_archived"
  | "group_unarchived"
  | "member_joined"
  | "member_left"
  | "member_removed"
  | "member_role_changed"
  | "expense_created"
  | "expense_updated"
  | "expense_voided"
  | "payment_recorded"
  | "payment_confirmed"
  | "payment_rejected"
  | "payment_cancelled";

export interface ActivityEvent {
  id: number;
  type: ActivityType;
  groupId: string;
  groupName: string;
  /** The expense, payment, member or group, depending on the type. */
  entityId: string | null;
  /** Who did it. Null if that account no longer exists. */
  actor: { id: string; name: string; avatarUrl: string | null } | null;
  /** The member concerned, or the other person in a payment. */
  subject: { id: string; name: string } | null;
  createdAt: string;
  /** Amount when it happened. A later edit does not change it. Expenses and payments only. */
  amountPaise: number | null;
  /** Description when it happened. Expenses only. */
  description: string | null;
  /** The new role, and whether it was given because the last admin left. Role changes only. */
  role: GroupRole | null;
  automatic: boolean;
}

/** One group's activity, or that of all the signed-in user's groups. Newest first. */
export function fetchActivity(
  options: PageOptions & { groupId?: string } = {},
): Promise<Page<ActivityEvent>> {
  return serviceCall("activity", async () => {
    if (options.groupId !== undefined)
      assertValidUuid(options.groupId, "group ID");
    const limit = pageLimit(options.limit);
    // One row more than asked for tells whether another page exists.
    const { data, error } = await supabase.rpc("get_activity", {
      p_group_id: options.groupId,
      p_before_id: options.cursor ? parseCursor(options.cursor) : undefined,
      p_limit: limit + 1,
    });
    if (error) throw error;
    const page = toPage(data, limit, (row) => String(row.id));
    return {
      nextCursor: page.nextCursor,
      items: page.items.map((row): ActivityEvent => {
        const metadata = asObject(row.metadata);
        return {
          id: row.id,
          type: row.event_type as ActivityType,
          groupId: row.group_id,
          groupName: row.group_name,
          entityId: row.entity_id,
          actor: row.actor_id
            ? {
                id: row.actor_id,
                name: row.actor_name,
                avatarUrl: row.actor_avatar_url,
              }
            : null,
          subject: row.subject_id
            ? { id: row.subject_id, name: row.subject_name }
            : null,
          createdAt: row.created_at,
          amountPaise:
            typeof metadata.amount_paise === "number"
              ? metadata.amount_paise
              : null,
          description:
            typeof metadata.description === "string"
              ? metadata.description
              : null,
          role:
            metadata.role === "admin" || metadata.role === "member"
              ? metadata.role
              : null,
          automatic: metadata.automatic === true,
        };
      }),
    };
  });
}

function parseCursor(cursor: string): number {
  const id = Number(cursor);
  if (!Number.isSafeInteger(id) || id <= 0)
    throw new TypeError("invalid page cursor");
  return id;
}

function asObject(value: Json): { [key: string]: Json | undefined } {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value
    : {};
}
