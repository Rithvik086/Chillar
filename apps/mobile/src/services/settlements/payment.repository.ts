import type { Database } from "@/types/database.types";
import { assertValidUuid } from "@/services/expenses/expense.validation";
import { compareNewestFirst, fetchAllById, PAGE_SIZE } from "@/services/pagination";
import { supabase } from "@/utils/supabase";

export type PaymentRow = Database["public"]["Tables"]["payments"]["Row"];

/** Payments in every status, newest first. */
export async function fetchPaymentsForGroups(groupIds: readonly string[]): Promise<PaymentRow[]> {
  groupIds.forEach((groupId) => assertValidUuid(groupId, "group ID"));
  if (groupIds.length === 0) return [];

  const rows = await fetchAllById<PaymentRow>((afterId) => {
    let query = supabase.from("payments").select("*").in("group_id", [...groupIds]);
    if (afterId !== null) query = query.gt("id", afterId);
    return query.order("id").limit(PAGE_SIZE);
  });
  return rows.sort((a, b) =>
    compareNewestFirst({ id: a.id, createdAt: a.created_at }, { id: b.id, createdAt: b.created_at }),
  );
}
