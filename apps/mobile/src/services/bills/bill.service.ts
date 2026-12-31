import { ServiceError, serviceCall } from "@/services/errors";
import { assertValidUuid } from "@/services/validation";
import { supabase } from "@/utils/supabase";

export const MAX_BILLS = 3;
const BUCKET = "bills";
const LINK_SECONDS = 60 * 60;

export interface Bill {
  path: string;
  /** Works for an hour, for anyone who has it. */
  url: string;
}

/** Photos of an expense's bill. Empty once they were deleted because the group settled up. */
export function fetchBills(
  groupId: string,
  expenseId: string,
): Promise<Bill[]> {
  return serviceCall("bill photo", async () => {
    const paths = await listPaths(groupId, expenseId);
    if (paths.length === 0) return [];
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrls(paths, LINK_SECONDS);
    if (error) throw error;
    // One without a link was deleted a moment ago.
    return data.flatMap(({ path, signedUrl }) =>
      path && signedUrl ? [{ path, url: signedUrl }] : [],
    );
  });
}

/** Adds JPEG files from this device. For the person who added the expense, and group admins. */
export function uploadBills(
  groupId: string,
  expenseId: string,
  uris: readonly string[],
): Promise<void> {
  return serviceCall("bill photo", async () => {
    if (uris.length === 0) return;
    // Paths are numbered 1 to 3: that is how the database limits the number of photos.
    const taken = await listPaths(groupId, expenseId);
    const free = [1, 2, 3]
      .map((slot) => `${groupId}/${expenseId}/${slot}.jpg`)
      .filter((path) => !taken.includes(path));
    if (uris.length > free.length)
      throw new ServiceError(
        "conflict",
        `An expense can have up to ${MAX_BILLS} bill photos.`,
      );
    for (const [index, uri] of uris.entries()) {
      const file = await (await fetch(uri)).arrayBuffer();
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(free[index], file, { contentType: "image/jpeg" });
      if (error) throw error;
    }
  });
}

export function removeBill(path: string): Promise<void> {
  return serviceCall("bill photo", async () => {
    const { data, error } = await supabase.storage.from(BUCKET).remove([path]);
    if (error) throw error;
    // Storage does not report a refusal: it only leaves the file out of the result.
    if (data.length === 0)
      throw new ServiceError(
        "not_found",
        "This photo is already gone, or you can't remove it.",
      );
  });
}

/**
 * Deletes the photos of a group that has settled up. The database decides which ones, so this is
 * harmless to call at any time, by any member. Nothing else deletes them.
 */
export function deleteSettledBills(groupId: string): Promise<void> {
  return serviceCall("bill photo", async () => {
    assertValidUuid(groupId, "group ID");
    const { data: paths, error } = await supabase.rpc("get_settled_bills", {
      p_group_id: groupId,
    });
    if (error) throw error;
    if (paths.length === 0) return;
    const { error: removeError } = await supabase.storage
      .from(BUCKET)
      .remove(paths);
    if (removeError) throw removeError;
  });
}

async function listPaths(
  groupId: string,
  expenseId: string,
): Promise<string[]> {
  assertValidUuid(groupId, "group ID");
  assertValidUuid(expenseId, "expense ID");
  const folder = `${groupId}/${expenseId}`;
  const { data, error } = await supabase.storage.from(BUCKET).list(folder);
  if (error) throw error;
  return data.map(({ name }) => `${folder}/${name}`).sort();
}
