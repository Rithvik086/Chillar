import { ServiceError, serviceCall } from "@/services/errors";
import type { GroupType } from "@/services/groups/group.types";
import { assertValidUuid } from "@/services/validation";
import { supabase } from "@/utils/supabase";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32}$/;
const LINK_PREFIX = "chillar://join/";

/** A group has 20 members at most, so a link never needs to let in more. */
export const INVITE_MAX_USES = 20;

export interface CreatedInvite {
  id: string;
  /** Share this, or show it as a QR code. The server cannot show it again: see saved-links. */
  link: string;
  expiresAt: string;
}

export interface GroupInvite {
  id: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  /** "used" once as many people as it allows have joined. */
  status: "open" | "used" | "revoked" | "expired";
  usesCount: number;
  maxUses: number | null;
}

export interface InvitePreview {
  /** Set only when the user is already a member, so the app can open the group. */
  groupId: string | null;
  groupName: string;
  groupType: GroupType;
  memberCount: number;
  invitedByName: string;
  expiresAt: string;
  isMember: boolean;
}

/**
 * Admins only. The link lets in `maxUses` people, one unless told otherwise, and each account once.
 * It expires after 7 days unless told otherwise.
 */
export function createGroupInvite(
  groupId: string,
  options: { expiresInHours?: number; maxUses?: number } = {},
): Promise<CreatedInvite> {
  return serviceCall("invitation", async () => {
    assertValidUuid(groupId, "group ID");
    const { data, error } = await supabase
      .rpc("create_group_invite", {
        p_group_id: groupId,
        p_expires_in_hours: options.expiresInHours,
        p_max_uses: options.maxUses,
      })
      .single();
    if (error) throw error;
    return {
      id: data.invite_id,
      link: buildInviteLink(data.token),
      expiresAt: data.expires_at,
    };
  });
}

/** Newest first. Empty for anyone who is not an admin. */
export function fetchGroupInvites(groupId: string): Promise<GroupInvite[]> {
  return serviceCall("invitation", async () => {
    assertValidUuid(groupId, "group ID");
    const { data, error } = await supabase
      .from("group_invites")
      .select(
        "id, created_by, created_at, expires_at, revoked_at, uses_count, max_uses",
      )
      .eq("group_id", groupId)
      .order("created_at", { ascending: false })
      .order("id")
      .limit(100);
    if (error) throw error;
    return data.map((row) => ({
      id: row.id,
      createdBy: row.created_by,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      status:
        row.max_uses !== null && row.uses_count >= row.max_uses
          ? "used"
          : row.revoked_at !== null
            ? "revoked"
            : Date.parse(row.expires_at) <= Date.now()
              ? "expired"
              : "open",
      usesCount: row.uses_count,
      maxUses: row.max_uses,
    }));
  });
}

/** Admins only. People who already joined stay. Refused with reason "invite_used" once it is used up. */
export function revokeGroupInvite(inviteId: string): Promise<void> {
  return serviceCall("invitation", async () => {
    assertValidUuid(inviteId, "invitation ID");
    const { error } = await supabase.rpc("revoke_group_invite", {
      p_invite_id: inviteId,
    });
    if (error) throw error;
  });
}

/** What to show before joining. Takes whatever was opened, scanned or pasted. */
export function fetchInvitePreview(
  linkOrToken: string,
): Promise<InvitePreview> {
  return serviceCall("invitation", async () => {
    const { data, error } = await supabase
      .rpc("get_invite_preview", { p_token: requireToken(linkOrToken) })
      .single();
    if (error) throw error;
    return {
      groupId: data.group_id,
      groupName: data.group_name,
      groupType: data.group_type as GroupType,
      memberCount: data.member_count,
      invitedByName: data.invited_by_name,
      expiresAt: data.expires_at,
      isMember: data.is_member,
    };
  });
}

/** Joins the group. Safe to retry, and harmless for someone who is already a member. */
export function acceptGroupInvite(
  linkOrToken: string,
): Promise<{ groupId: string }> {
  return serviceCall("invitation", async () => {
    const { data: groupId, error } = await supabase.rpc("accept_group_invite", {
      p_token: requireToken(linkOrToken),
    });
    if (error) throw error;
    return { groupId };
  });
}

export function buildInviteLink(token: string): string {
  return `${LINK_PREFIX}${token}`;
}

/** Finds the token in a link, a QR code's text or a pasted token. Null when there is none. */
export function parseInviteToken(linkOrToken: string): string | null {
  const text = linkOrToken.trim();
  const token = /\/join\/([^/?#]+)/.exec(text)?.[1] ?? text;
  return TOKEN_PATTERN.test(token) ? token : null;
}

function requireToken(linkOrToken: string): string {
  const token = parseInviteToken(linkOrToken);
  if (token === null) {
    throw new ServiceError("not_found", "This invitation link isn't valid.", {
      reason: "invite_invalid",
    });
  }
  return token;
}
