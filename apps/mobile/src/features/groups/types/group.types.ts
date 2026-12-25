export type GroupType = "Trip" | "Home" | "Couple" | "Friends" | "Family" | "Other";

export interface CreateGroupInput {
  name: string;
  description?: string;
  type: GroupType;
}

export interface CreateGroupResult {
  groupId: string;
  groupType: GroupType;
}
