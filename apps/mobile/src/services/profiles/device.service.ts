import { serviceCall } from "@/services/errors";
import { supabase } from "@/utils/supabase";

/** Sends the signed-in user's notifications to this device, and nobody else's any more. */
export function registerDevice(token: string): Promise<void> {
  return serviceCall("profile", async () => {
    const { error } = await supabase.rpc("register_push_token", {
      p_token: token,
    });
    if (error) throw error;
  });
}

/** Stops sending the signed-in user's notifications to this device. */
export function unregisterDevice(token: string): Promise<void> {
  return serviceCall("profile", async () => {
    const { error } = await supabase.rpc("unregister_push_token", {
      p_token: token,
    });
    if (error) throw error;
  });
}
