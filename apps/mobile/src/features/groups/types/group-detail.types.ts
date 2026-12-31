import type { ExpenseReadModel } from "@/services/expenses/expense.types";
import type { Group } from "@/services/groups/group.types";
import type { PaymentRow } from "@/services/settlements/payment.repository";

export interface GroupMember {
  id: string;
  name: string;
  avatarUrl: string | null;
  role: string;
  balance: number;
}

export interface GroupActivity {
  id: string;
  kind: "expense" | "settlement";
  /** Set for an expense, so that it can be opened. */
  expenseId: string | null;
  description: string;
  detail: string;
  createdAt: string;
  amountPaise: number;
  impactPaise: number | null;
  voided: boolean;
  statusLabel: string | null;
}

export interface GroupDetail {
  group: Group;
  members: GroupMember[];
  expenses: ExpenseReadModel[];
  payments: PaymentRow[];
  totalExpensesPaise: number;
  userBalancePaise: number;
}
