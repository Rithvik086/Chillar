import { ServiceError } from "@/services/errors";
import { supabase } from "@/utils/supabase";

/** ID of the signed-in user, from the session on this device. The database checks it separately. */
export async function getCurrentUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!data.session)
    throw new ServiceError(
      "authentication",
      "Your session has expired. Please sign in again.",
    );
  return data.session.user.id;
}
