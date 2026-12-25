import { useRef, useState, type ReactElement } from "react";
import { Share, StyleSheet, View } from "react-native";
import { createGroupInvite, fetchGroupInvites, revokeGroupInvite, type CreatedInvite } from "@/services/groups/invite.service";
import { formatDate } from "@/shared/format";
import { useFocusedResource } from "@/shared/hooks/useFocusedResource";
import { colors, radius, space } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { Button } from "@/shared/ui/Button";
import { Section } from "@/shared/ui/Section";
import { ErrorState, Notice } from "@/shared/ui/States";

/** Creates and cancels invitation links. Each link lets one person in and is shown only once. */
export function InvitePanel({ groupId }: { groupId: string }): ReactElement {
  const invites = useFocusedResource(groupId, () => fetchGroupInvites(groupId), "Unable to load invitations.");
  const [created, setCreated] = useState<CreatedInvite | null>(null);
  /** "create", or the ID of the invitation being cancelled. */
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isBusy = useRef(false);

  async function run(name: string, operation: () => Promise<void>): Promise<void> {
    if (isBusy.current) return;
    isBusy.current = true;
    setBusy(name);
    setError(null);
    try {
      await operation();
      invites.refresh();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Something went wrong. Please try again.");
    } finally {
      isBusy.current = false;
      setBusy(null);
    }
  }

  async function share(link: string): Promise<void> {
    try {
      await Share.share({ message: `Join my group on Chillar: ${link}` });
    } catch {
      setError("Sharing isn't available here. Press and hold the link to copy it.");
    }
  }

  const open = invites.data?.filter(({ status }) => status === "open") ?? [];
  return (
    <View style={styles.panel}>
      <AppText tone="muted">Each link lets one person join, and works for 7 days. Make one for every person you invite.</AppText>
      {created ? (
        <View style={styles.link}>
          <AppText variant="label">Send this link to one person. It won't be shown again.</AppText>
          <AppText selectable variant="strong" tone="primary">{created.link}</AppText>
          <Button label="Share link" icon="invite" onPress={() => void share(created.link)} />
        </View>
      ) : null}
      <Button
        variant={created ? "secondary" : "primary"}
        label={created ? "Create another link" : "Create invitation link"}
        busy={busy === "create"}
        disabled={busy !== null && busy !== "create"}
        onPress={() => void run("create", async () => setCreated(await createGroupInvite(groupId)))}
      />
      {error ? <Notice tone="problem">{error}</Notice> : null}
      {invites.error ? <ErrorState message={invites.error} onRetry={invites.refresh} /> : null}
      {open.length > 0 ? (
        <Section title="Not used yet">
          {open.map((invite) => (
            <View key={invite.id} style={styles.invite}>
              <View style={styles.dates}>
                <AppText variant="strong">Created {formatDate(invite.createdAt)}</AppText>
                <AppText variant="caption" tone="muted">Works until {formatDate(invite.expiresAt)}</AppText>
              </View>
              <Button
                variant="danger"
                label="Cancel link"
                accessibilityLabel={`Cancel the link created ${formatDate(invite.createdAt)}`}
                busy={busy === invite.id}
                disabled={busy !== null && busy !== invite.id}
                onPress={() => void run(invite.id, async () => {
                  await revokeGroupInvite(invite.id);
                  setCreated((current) => (current?.id === invite.id ? null : current));
                })}
              />
            </View>
          ))}
        </Section>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: space.lg },
  link: { gap: space.md, padding: space.lg, borderWidth: 1, borderColor: colors.primary, borderRadius: radius.panel, backgroundColor: colors.surface },
  invite: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.md, padding: 12, borderWidth: 1, borderColor: colors.line, borderRadius: radius.panel, backgroundColor: colors.surface },
  dates: { flexGrow: 1 },
});
