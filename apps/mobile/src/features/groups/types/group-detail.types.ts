import type { ExpenseReadModel } from "@/services/expenses/expense.types";
import type { Group } from "@/services/groups/group.types";
import type { PaymentRow } from "@/services/settlements/payment.repository";
import type { NamesById } from "@/shared/utils/transaction-text";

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
  /** Active members only. */
  members: GroupMember[];
  /** Includes people who have left, for old expenses and payments. */
  names: NamesById;
  expenses: ExpenseReadModel[];
  payments: PaymentRow[];
  totalExpensesPaise: number;
  userBalancePaise: number;
}
