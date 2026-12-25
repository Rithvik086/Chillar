import { supabase } from "@/utils/supabase";
import { compareNewestFirst, fetchAllById, PAGE_SIZE } from "@/services/pagination";
import type {
  ExpensePayerRow,
  ExpenseReadModel,
  ExpenseReadOptions,
  ExpenseRow,
  ExpenseSplitRow,
} from "./expense.types";
import { assertValidUuid } from "./expense.validation";
import { mapExpense } from "./expense.mapper";

// Embedding reads an expense and its allocations from one snapshot, so a concurrent edit cannot
// be seen half-applied.
const EXPENSE_WITH_ALLOCATIONS = "*, expense_payers(*), expense_splits(*)";

type ExpenseWithAllocations = ExpenseRow & {
  expense_payers: ExpensePayerRow[];
  expense_splits: ExpenseSplitRow[];
};

export async function fetchGroupExpenses(
  groupId: string,
  options: ExpenseReadOptions = {},
): Promise<ExpenseReadModel[]> {
  return fetchExpensesForGroups([groupId], options);
}

export async function fetchExpensesForGroups(
  groupIds: readonly string[],
  options: ExpenseReadOptions = {},
): Promise<ExpenseReadModel[]> {
  groupIds.forEach((groupId) => assertValidUuid(groupId, "group ID"));
  if (groupIds.length === 0) return [];

  const rows = await fetchAllById<ExpenseWithAllocations>((afterId) => {
    let query = supabase
      .from("expenses")
      .select(EXPENSE_WITH_ALLOCATIONS)
      .in("group_id", [...groupIds]);
    if (!options.includeVoided) query = query.is("voided_at", null);
    if (afterId !== null) query = query.gt("id", afterId);
    return query.order("id").limit(PAGE_SIZE);
  });
  return rows.map(mapExpenseWithAllocations).sort(compareNewestFirst);
}

/** Returns null when the expense does not exist or the user cannot see it. Includes voided expenses. */
export async function fetchExpense(expenseId: string): Promise<ExpenseReadModel | null> {
  assertValidUuid(expenseId, "expense ID");
  const { data, error } = await supabase
    .from("expenses")
    .select(EXPENSE_WITH_ALLOCATIONS)
    .eq("id", expenseId)
    .maybeSingle();
  if (error) throw error;
  return data ? mapExpenseWithAllocations(data) : null;
}

function mapExpenseWithAllocations(row: ExpenseWithAllocations): ExpenseReadModel {
  return mapExpense(row, row.expense_payers, row.expense_splits);
}
