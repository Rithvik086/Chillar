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
import { supabase } from "@/utils/supabase";
import type {
  ExpensePayerRow,
  ExpenseReadModel,
  ExpenseReadOptions,
  ExpenseRow,
  ExpenseSplitRow,
} from "./expense.types";
import { mapExpense } from "./expense.mapper";

// Embedding reads an expense and its allocations from one snapshot, so a concurrent edit cannot
// be seen half-applied.
const EXPENSE_WITH_ALLOCATIONS = "*, expense_payers(*), expense_splits(*)";

type ExpenseWithAllocations = ExpenseRow & {
  expense_payers: ExpensePayerRow[];
  expense_splits: ExpenseSplitRow[];
};

/** Every expense of a group, newest first. For long lists, prefer fetchExpensePage. */
export function fetchGroupExpenses(
  groupId: string,
  options: ExpenseReadOptions = {},
): Promise<ExpenseReadModel[]> {
  return serviceCall("expense", async () => {
    assertValidUuid(groupId, "group ID");
    const rows = await fetchAllById<ExpenseWithAllocations>((afterId) => {
      let query = supabase
        .from("expenses")
        .select(EXPENSE_WITH_ALLOCATIONS)
        .eq("group_id", groupId);
      if (!options.includeVoided) query = query.is("voided_at", null);
      if (afterId !== null) query = query.gt("id", afterId);
      return query.order("id").limit(PAGE_SIZE);
    });
    return rows.map(mapExpenseWithAllocations).sort(compareNewestFirst);
  });
}

/** One page of expenses from one or more groups, newest first. */
export function fetchExpensePage(
  groupIds: string | readonly string[],
  options: ExpenseReadOptions & PageOptions = {},
): Promise<Page<ExpenseReadModel>> {
  return serviceCall("expense", async () => {
    const ids = typeof groupIds === "string" ? [groupIds] : [...groupIds];
    ids.forEach((groupId) => assertValidUuid(groupId, "group ID"));
    if (ids.length === 0) return { items: [], nextCursor: null };
    const page = await fetchNewestPage<ExpenseWithAllocations>(
      options,
      (olderThan, limit) => {
        let query = supabase
          .from("expenses")
          .select(EXPENSE_WITH_ALLOCATIONS)
          .in("group_id", ids);
        if (!options.includeVoided) query = query.is("voided_at", null);
        if (olderThan !== null) query = query.or(olderThan);
        return query
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .limit(limit);
      },
    );
    return {
      items: page.items.map(mapExpenseWithAllocations),
      nextCursor: page.nextCursor,
    };
  });
}

/** Returns null when the expense does not exist or the user cannot see it. Includes voided expenses. */
export function fetchExpense(
  expenseId: string,
): Promise<ExpenseReadModel | null> {
  return serviceCall("expense", async () => {
    assertValidUuid(expenseId, "expense ID");
    const { data, error } = await supabase
      .from("expenses")
      .select(EXPENSE_WITH_ALLOCATIONS)
      .eq("id", expenseId)
      .maybeSingle();
    if (error) throw error;
    return data ? mapExpenseWithAllocations(data) : null;
  });
}

function mapExpenseWithAllocations(
  row: ExpenseWithAllocations,
): ExpenseReadModel {
  return mapExpense(row, row.expense_payers, row.expense_splits);
}
