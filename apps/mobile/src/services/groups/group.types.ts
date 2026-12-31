export const GROUP_TYPES = [
  "trip",
  "home",
  "couple",
  "friends",
  "family",
  "other",
] as const;
export type GroupType = (typeof GROUP_TYPES)[number];
export type GroupRole = "admin" | "member";

export interface GroupDetailsInput {
  name: string;
  description?: string;
  type: GroupType;
}

export interface CreateGroupInput extends GroupDetailsInput {
  /** From newRequestId(), made once when the form opens and reused for every retry. */
  clientRequestId: string;
}

export interface UpdateGroupInput extends GroupDetailsInput {
  groupId: string;
}

export interface Group {
  id: string;
  name: string;
  description: string | null;
  type: GroupType;
  createdAt: string;
  /** Set while the group is archived. Archived groups are read-only. */
  archivedAt: string | null;
}

/** A group in a list, with the signed-in user's own position in it. */
export interface GroupSummary {
  group: Group;
  role: GroupRole;
  memberCount: number;
  /** Positive: the user is owed money in this group. Negative: the user owes. */
  balance: number;
  /** Payments waiting for this user to confirm or reject. */
  paymentsToConfirm: number;
  lastActivityAt: string | null;
}

export interface GroupMember {
  userId: string;
  name: string;
  avatarUrl: string | null;
  role: GroupRole;
  status: "active" | "left" | "removed";
  joinedAt: string;
}
