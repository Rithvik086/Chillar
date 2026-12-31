import { useRef, useState, type ReactElement } from "react";
import { Share, StyleSheet, View } from "react-native";
import {
  createGroupInvite,
  fetchGroupInvites,
  INVITE_MAX_USES,
  revokeGroupInvite,
  type CreatedInvite,
  type GroupInvite,
} from "@/services/groups/invite.service";
import { formatDate } from "@/shared/format";
import { useFocusedResource } from "@/shared/hooks/useFocusedResource";
import { colors, radius, space } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { Button } from "@/shared/ui/Button";
import { ChipGroup } from "@/shared/ui/Chip";
import { Section } from "@/shared/ui/Section";
import { ErrorState, Notice } from "@/shared/ui/States";
import { readSavedLinks, saveLink } from "./saved-links";

const LIMITS = ["1", "5", "10", String(INVITE_MAX_USES)].map((value) => ({
  value,
  label: value,
}));

/** Creates, shares and cancels invitation links. A link lets several people in, each account once. */
export function InvitePanel({ groupId }: { groupId: string }): ReactElement {
  const invites = useFocusedResource(
    groupId,
    async () => {
      const [list, links] = await Promise.all([
        fetchGroupInvites(groupId),
        readSavedLinks(groupId),
      ]);
      return { open: list.filter(({ status }) => status === "open"), links };
    },
    "Unable to load invitations.",
  );
  const [limit, setLimit] = useState("10");
  /** Shown even if this device could not remember it. */
  const [created, setCreated] = useState<CreatedInvite | null>(null);
  /** "create", or the ID of the invitation being cancelled. */
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isBusy = useRef(false);
  const open = invites.data?.open ?? [];

  async function run(
    name: string,
    operation: () => Promise<void>,
  ): Promise<void> {
    if (isBusy.current) return;
    isBusy.current = true;
    setBusy(name);
    setError(null);
    try {
      await operation();
      invites.refresh();
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      isBusy.current = false;
      setBusy(null);
    }
  }

  async function create(): Promise<void> {
    const invite = await createGroupInvite(groupId, { maxUses: Number(limit) });
    setCreated(invite);
    await saveLink(
      groupId,
      invite,
      open.map(({ id }) => id),
    ).catch(() => {});
  }

  async function share(link: string): Promise<void> {
    try {
      await Share.share({ message: `Join my group on Chillar: ${link}` });
    } catch {
      setError(
        "Sharing isn't available here. Press and hold the link to copy it.",
      );
    }
  }

  return (
    <View style={styles.panel}>
      <AppText tone="muted">
        Send one link to everyone you want in the group. Each person can use it
        once, and it works for 7 days.
      </AppText>
      {open.length > 0 ? (
        <Section title="Your links">
          {open.map((invite) => (
            <InviteCard
              key={invite.id}
              invite={invite}
              link={
                created?.id === invite.id
                  ? created.link
                  : invites.data?.links[invite.id]
              }
              busy={busy}
              onShare={(link) => void share(link)}
              onCancel={() =>
                void run(invite.id, () => revokeGroupInvite(invite.id))
              }
            />
          ))}
        </Section>
      ) : null}
      <Section
        title={
          open.length > 0
            ? "Make another link"
            : "How many people can join with it?"
        }
      >
        <ChipGroup
          label="How many people can join with the link"
          options={LIMITS}
          value={limit}
          onChange={setLimit}
        />
        <Button
          variant={open.length > 0 ? "secondary" : "primary"}
          label={
            limit === "1"
              ? "Create a link for 1 person"
              : `Create a link for ${limit} people`
          }
          busy={busy === "create"}
          disabled={busy !== null && busy !== "create"}
          onPress={() => void run("create", create)}
        />
      </Section>
      {error ? <Notice tone="problem">{error}</Notice> : null}
      {invites.error ? (
        <ErrorState message={invites.error} onRetry={invites.refresh} />
      ) : null}
    </View>
  );
}

function InviteCard({
  invite,
  link,
  busy,
  onShare,
  onCancel,
}: {
  invite: GroupInvite;
  /** Missing when the link was made on another device. */
  link: string | undefined;
  busy: string | null;
  onShare: (link: string) => void;
  onCancel: () => void;
}): ReactElement {
  return (
    <View style={styles.card}>
      <View>
        <AppText variant="strong">
          {invite.maxUses === null
            ? `${invite.usesCount} joined`
            : `${invite.usesCount} of ${invite.maxUses} joined`}
        </AppText>
        <AppText variant="caption" tone="muted">
          Works until {formatDate(invite.expiresAt)}
        </AppText>
      </View>
      {link ? (
        <AppText selectable variant="label" tone="primary">
          {link}
        </AppText>
      ) : (
        <AppText variant="caption" tone="muted">
          This link was made on another phone, so it can't be shared from here.
        </AppText>
      )}
      <View style={styles.actions}>
        <Button
          variant="danger"
          label="Cancel link"
          accessibilityLabel={`Cancel the link created ${formatDate(invite.createdAt)}`}
          busy={busy === invite.id}
          disabled={busy !== null && busy !== invite.id}
          onPress={onCancel}
          style={styles.action}
        />
        {link ? (
          <Button
            label="Share link"
            icon="invite"
            onPress={() => onShare(link)}
            style={styles.action}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: space.xl },
  card: {
    gap: space.md,
    padding: space.lg,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  action: { flexGrow: 1, flexBasis: 130 },
});
