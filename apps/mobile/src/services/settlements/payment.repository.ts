import { getCurrentUserId } from "@/services/auth/session";
import { serviceCall } from "@/services/errors";
import {
  compareNewestFirst,
  fetchAllById,
  fetchNewestPage,
  PAGE_SIZE,
  type Page,
  type PageOptions,
} from "@/services/pagination";
import { assertValidUuid } from "@/services/validation";
import type { Database } from "@/types/database.types";
import { supabase } from "@/utils/supabase";

export type PaymentRow = Database["public"]["Tables"]["payments"]["Row"];
export type PaymentStatus = "pending" | "confirmed" | "rejected" | "cancelled";

/** A pending payment with the names needed to show it outside its group. */
export type PendingPayment = PaymentRow & {
  groups: { name: string } | null;
  sender: { full_name: string; avatar_url: string | null } | null;
  recipient: { full_name: string; avatar_url: string | null } | null;
};

export interface PendingPayments {
  /** Sent to the signed-in user, who can confirm or reject them. */
  toConfirm: PendingPayment[];
  /** Sent by the signed-in user, who can still cancel them. */
  waiting: PendingPayment[];
}

/** Every payment of a group, in every status, newest first. For long lists, prefer fetchPaymentPage. */
export function fetchGroupPayments(groupId: string): Promise<PaymentRow[]> {
  return serviceCall("payment", async () => {
    assertValidUuid(groupId, "group ID");
    const rows = await fetchAllById<PaymentRow>((afterId) => {
      let query = supabase.from("payments").select("*").eq("group_id", groupId);
      if (afterId !== null) query = query.gt("id", afterId);
      return query.order("id").limit(PAGE_SIZE);
    });
    return rows.sort(newestFirst);
  });
}

/** One page of payments from one or more groups, newest first. */
export function fetchPaymentPage(
  groupIds: string | readonly string[],
  options: PageOptions & { status?: PaymentStatus } = {},
): Promise<Page<PaymentRow>> {
  return serviceCall("payment", async () => {
    const ids = typeof groupIds === "string" ? [groupIds] : [...groupIds];
    ids.forEach((groupId) => assertValidUuid(groupId, "group ID"));
    if (ids.length === 0) return { items: [], nextCursor: null };
    return fetchNewestPage<PaymentRow>(options, (olderThan, limit) => {
      let query = supabase.from("payments").select("*").in("group_id", ids);
      if (options.status) query = query.eq("status", options.status);
      if (olderThan !== null) query = query.or(olderThan);
      return query
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(limit);
    });
  });
}

/** Returns null when the payment does not exist or the user cannot see it. */
export function fetchPayment(paymentId: string): Promise<PaymentRow | null> {
  return serviceCall("payment", async () => {
    assertValidUuid(paymentId, "payment ID");
    const { data, error } = await supabase
      .from("payments")
      .select("*")
      .eq("id", paymentId)
      .maybeSingle();
    if (error) throw error;
    return data;
  });
}

/** Pending payments to and from the signed-in user, in all their groups. */
export function fetchPendingPayments(): Promise<PendingPayments> {
  return serviceCall("payment", async () => {
    const userId = await getCurrentUserId();
    assertValidUuid(userId, "user ID");
    const rows = await fetchAllById<PendingPayment>((afterId) => {
      let query = supabase
        .from("payments")
        .select(
          "*, groups(name), sender:profiles!payments_from_user_id_fkey(full_name, avatar_url), recipient:profiles!payments_to_user_id_fkey(full_name, avatar_url)",
        )
        .eq("status", "pending")
        .or(`from_user_id.eq.${userId},to_user_id.eq.${userId}`);
      if (afterId !== null) query = query.gt("id", afterId);
      return query.order("id").limit(PAGE_SIZE);
    });
    rows.sort(newestFirst);
    return {
      toConfirm: rows.filter((payment) => payment.to_user_id === userId),
      waiting: rows.filter((payment) => payment.from_user_id === userId),
    };
  });
}

function newestFirst(a: PaymentRow, b: PaymentRow): number {
  return compareNewestFirst(
    { id: a.id, createdAt: a.created_at },
    { id: b.id, createdAt: b.created_at },
  );
}
