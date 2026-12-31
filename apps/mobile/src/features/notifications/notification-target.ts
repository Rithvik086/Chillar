/** Where a tapped notification leads, or null when it isn't for this user. */
export function notificationTarget(
  data: Record<string, unknown> | null | undefined,
  userId: string,
): { groupId: string; expenseId?: string } | null {
  if (data?.userId !== userId || typeof data.groupId !== "string") return null;
  return {
    groupId: data.groupId,
    ...(typeof data.expenseId === "string" && { expenseId: data.expenseId }),
  };
}
