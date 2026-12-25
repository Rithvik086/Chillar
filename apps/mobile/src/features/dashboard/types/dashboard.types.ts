import type { GroupSummary } from "@/services/groups/group.types";

export type DashboardGroup = GroupSummary;

export interface DashboardActivity {
  id: string;
  kind: "expense" | "payment";
  description: string;
  groupName: string;
  detail: string;
  date: string;
  amount: number;
}

export interface DashboardData {
  groups: DashboardGroup[];
  activities: DashboardActivity[];
  balance: number;
  owe: number;
  owed: number;
}
