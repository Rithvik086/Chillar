import { getCurrentUserId } from "@/services/auth/session";
import { invalidFields, ServiceError, serviceCall, type FieldErrors } from "@/services/errors";
import { supabase } from "@/utils/supabase";

const PROFILE_COLUMNS = "id, full_name, avatar_url, created_at";
export const PROFILE_NAME_MAX_LENGTH = 80;

export interface Profile {
  id: string;
  name: string;
  avatarUrl: string | null;
  createdAt: string;
}

export interface UpdateProfileInput {
  name?: string;
  /** An https address, or null to show initials instead of a picture. */
  avatarUrl?: string | null;
}

/** The signed-in user's own profile, created from their Google account when they signed up. */
export function fetchMyProfile(): Promise<Profile> {
  return serviceCall("profile", async () => {
    const userId = await getCurrentUserId();
    const { data, error } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", userId).maybeSingle();
    if (error) throw error;
    if (!data) throw new ServiceError("not_found", "Your profile could not be found. Please sign out and sign in again.");
    return toProfile(data);
  });
}

export function validateProfileInput(input: UpdateProfileInput): FieldErrors<"name" | "avatarUrl"> {
  const errors: FieldErrors<"name" | "avatarUrl"> = {};
  if (input.name !== undefined) {
    const name = input.name.trim();
    if (name.length === 0) errors.name = "Enter your name.";
    else if (name.length > PROFILE_NAME_MAX_LENGTH) errors.name = `Names can be up to ${PROFILE_NAME_MAX_LENGTH} characters.`;
  }
  if (typeof input.avatarUrl === "string" && (!/^https:\/\/\S+$/.test(input.avatarUrl) || input.avatarUrl.length > 2048)) {
    errors.avatarUrl = "Use an image address that starts with https://.";
  }
  return errors;
}

/** Changes only the fields that are given. */
export function updateMyProfile(input: UpdateProfileInput): Promise<Profile> {
  return serviceCall("profile", async () => {
    const errors = validateProfileInput(input);
    if (Object.keys(errors).length > 0) throw invalidFields(errors);
    const changes = {
      ...(input.name !== undefined && { full_name: input.name.trim() }),
      ...(input.avatarUrl !== undefined && { avatar_url: input.avatarUrl }),
    };
    if (Object.keys(changes).length === 0) return fetchMyProfile();
    const { data, error } = await supabase
      .from("profiles")
      .update(changes)
      .eq("id", await getCurrentUserId())
      .select(PROFILE_COLUMNS)
      .single();
    if (error) throw error;
    return toProfile(data);
  });
}

/** Names by user ID, for people who share a group with the signed-in user. Others are left out. */
export function fetchProfileNames(userIds: readonly string[]): Promise<Map<string, string>> {
  return serviceCall("profile", async () => {
    const ids = [...new Set(userIds)];
    if (ids.length === 0) return new Map();
    const { data, error } = await supabase.from("profiles").select("id, full_name").in("id", ids);
    if (error) throw error;
    return new Map(data.map((row) => [row.id, row.full_name]));
  });
}

function toProfile(row: { id: string; full_name: string; avatar_url: string | null; created_at: string }): Profile {
  return { id: row.id, name: row.full_name, avatarUrl: row.avatar_url, createdAt: row.created_at };
}
