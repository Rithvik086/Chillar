/** Names by user ID, including people who have left the group. */
export type NamesById = ReadonlyMap<string, string>;

const nameOf = (names: NamesById, id: string): string => names.get(id) ?? "a group member";
const startOfSentence = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** "Paid by you", "Paid by you and Bob" or "Paid by you and 2 others". */
export function describePayers(payers: readonly { userId: string }[], userId: string, names: NamesById): string {
  // The reader comes first, so it is always clear whether they paid.
  const people = [
    ...payers.filter((payer) => payer.userId === userId).map(() => "you"),
    ...payers.filter((payer) => payer.userId !== userId).map((payer) => nameOf(names, payer.userId)),
  ];
  if (people.length <= 2) return `Paid by ${people.join(" and ")}`;
  return `Paid by ${people[0]} and ${people.length - 1} others`;
}

/** "You paid Bob", "Bob paid you" or "Bob paid Carol". */
export function describePayment(
  payment: { from_user_id: string; to_user_id: string },
  userId: string,
  names: NamesById,
): string {
  const from = payment.from_user_id === userId ? "you" : nameOf(names, payment.from_user_id);
  const to = payment.to_user_id === userId ? "you" : nameOf(names, payment.to_user_id);
  return startOfSentence(`${from} paid ${to}`);
}
