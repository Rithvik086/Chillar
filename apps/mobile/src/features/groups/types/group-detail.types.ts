import type { GroupBalanceResult } from "@/services/balances/balance.service";
import type { ExpenseReadModel } from "@/services/expenses/expense.types";
import type { Group } from "@/services/groups/group.types";
import type { PaymentRow } from "@/services/settlements/payment.repository";

export interface Person {
  name: string;
  avatarUrl: string | null;
}

/** By user ID, including people who have left. */
export type People = ReadonlyMap<string, Person>;

export interface GroupMember extends Person {
  id: string;
  role: string;
  balance: number;
}

export interface GroupDetail {
  group: Group;
  /** Current members. */
  members: GroupMember[];
  people: People;
  expenses: ExpenseReadModel[];
  payments: PaymentRow[];
  /** Who should pay whom to settle everyone up. */
  debts: GroupBalanceResult["debts"];
  totalExpensesPaise: number;
  userBalancePaise: number;
}

/** What the user and one other person should pay each other. */
export interface PersonalDebt {
  userId: string;
  amount: number;
}

export interface ExpenseItem {
  id: string;
  description: string;
  /** Who paid, and how much. */
  detail: string;
  createdAt: string;
  /** How it changed the user's balance: positive means they are owed more. */
  impactPaise: number;
  impactLabel: string;
}

export interface PaymentItem {
  id: string;
  title: string;
  note: string | null;
  method: string;
  createdAt: string;
  amountPaise: number;
  /** Null for a payment between two other people. */
  direction: "in" | "out" | null;
  /** Null once it is confirmed. */
  statusLabel: string | null;
  /** Rejected or cancelled, so it will never count. */
  isDropped: boolean;
}
