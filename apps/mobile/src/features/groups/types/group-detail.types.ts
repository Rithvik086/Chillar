import type { Database } from "@/types/database.types";
import type { ExpenseReadModel } from "@/services/expenses/expense.types";
import type { PaymentRow } from "@/services/settlements/payment.repository";

export type GroupRow = Database["public"]["Tables"]["groups"]["Row"];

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
  group: GroupRow;
  members: GroupMember[];
  expenses: ExpenseReadModel[];
  payments: PaymentRow[];
  totalExpensesPaise: number;
  userBalancePaise: number;
}
