import { getCurrentUserId } from "@/services/auth/session";
import { invalidFields, serviceCall } from "@/services/errors";
import { assertValidUuid } from "@/services/validation";
import { supabase } from "@/utils/supabase";

/** The same rule as in the database. */
const UPI_ID = /^[a-z0-9][a-z0-9._-]{1,99}@[a-z][a-z0-9]{1,49}$/;

/** Null when they have not added one. Only people who share a group with them now can see it. */
export function fetchUpiId(userId: string): Promise<string | null> {
  return serviceCall("profile", async () => {
    assertValidUuid(userId, "user ID");
    const { data, error } = await supabase.rpc("get_upi_id", {
      p_user_id: userId,
    });
    if (error) throw error;
    return data;
  });
}

/** Why the text can't be a UPI ID, if it can't. Empty is fine: that removes it. */
export function upiIdProblem(text: string): string | undefined {
  const upiId = text.trim().toLowerCase();
  if (upiId === "" || UPI_ID.test(upiId)) return undefined;
  return upiId.includes("@") && upiId.split("@")[1]?.includes(".")
    ? "That looks like an email address. A UPI ID looks like name@okaxis."
    : "A UPI ID looks like name@okaxis or 9876543210@ybl.";
}

/** Saves the signed-in user's own UPI ID, or removes it when empty. Returns what was saved. */
export function saveUpiId(text: string): Promise<string | null> {
  return serviceCall("profile", async () => {
    const problem = upiIdProblem(text);
    if (problem) throw invalidFields({ upiId: problem });
    const { error } = await supabase.rpc("set_upi_id", { p_upi_id: text });
    if (error) throw error;
    return fetchUpiId(await getCurrentUserId());
  });
}
