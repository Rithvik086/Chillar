import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * The server keeps only a hash of an invitation link, so it can never show the link again. The
 * device that made a link remembers it, so that the same one can be shared until it stops working.
 */
type LinksById = Record<string, string>;

const keyFor = (groupId: string): string => `chillar.invite-links.${groupId}`;

export async function readSavedLinks(groupId: string): Promise<LinksById> {
  try {
    const saved: unknown = JSON.parse(
      (await AsyncStorage.getItem(keyFor(groupId))) ?? "{}",
    );
    return typeof saved === "object" && saved !== null
      ? (saved as LinksById)
      : {};
  } catch {
    return {}; // Unreadable. New links can still be made.
  }
}

/** Remembers a new link and forgets those of invitations that no longer work. */
export async function saveLink(
  groupId: string,
  invite: { id: string; link: string },
  openIds: readonly string[],
): Promise<void> {
  const links = await readSavedLinks(groupId);
  const kept = Object.fromEntries(
    Object.entries(links).filter(([id]) => openIds.includes(id)),
  );
  await AsyncStorage.setItem(
    keyFor(groupId),
    JSON.stringify({ ...kept, [invite.id]: invite.link }),
  );
}
