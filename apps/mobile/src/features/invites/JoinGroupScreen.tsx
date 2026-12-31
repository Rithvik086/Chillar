import { useRouter } from "expo-router";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { StyleSheet, View } from "react-native";
import {
  acceptGroupInvite,
  fetchInvitePreview,
  type InvitePreview,
} from "@/services/groups/invite.service";
import { goBack } from "@/shared/navigation/goBack";
import { colors, radius, space } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { Button } from "@/shared/ui/Button";
import { GroupLabel } from "@/shared/ui/GroupLabel";
import { Screen } from "@/shared/ui/Screen";
import { ScreenHeader } from "@/shared/ui/ScreenHeader";
import { Notice } from "@/shared/ui/States";
import { TextField } from "@/shared/ui/TextField";

/** Opens an invitation from a link, or from one pasted into the field. */
export function JoinGroupScreen({ token }: { token?: string }): ReactElement {
  const router = useRouter();
  const [link, setLink] = useState(token ?? "");
  const [preview, setPreview] = useState<{
    link: string;
    invite: InvitePreview;
  } | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latestCheck = useRef(0);

  function openGroup(groupId: string): void {
    router.replace({
      pathname: "/(app)/groups/[groupId]",
      params: { groupId },
    });
  }

  async function check(text: string): Promise<void> {
    const request = ++latestCheck.current;
    setIsBusy(true);
    setError(null);
    try {
      const invite = await fetchInvitePreview(text);
      if (request === latestCheck.current) setPreview({ link: text, invite });
    } catch (problem) {
      if (request === latestCheck.current)
        setError(
          problem instanceof Error
            ? problem.message
            : "Unable to open this invitation.",
        );
    } finally {
      if (request === latestCheck.current) setIsBusy(false);
    }
  }

  async function join(): Promise<void> {
    if (!preview || isBusy) return;
    if (preview.invite.isMember && preview.invite.groupId)
      return openGroup(preview.invite.groupId);
    setIsBusy(true);
    setError(null);
    try {
      openGroup((await acceptGroupInvite(preview.link)).groupId);
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "Unable to join this group.",
      );
      setIsBusy(false);
    }
  }

  useEffect(() => {
    if (token) void check(token);
  }, [token]);

  const invite = preview?.invite;
  return (
    <Screen
      header={
        <ScreenHeader title="Join a group" onBack={() => goBack(router)} />
      }
    >
      {invite ? (
        <View style={styles.invite}>
          <GroupLabel type={invite.groupType} size={112} />
          <View style={styles.text}>
            <AppText variant="title" style={styles.centred}>
              {invite.groupName}
            </AppText>
            <AppText tone="muted" style={styles.centred}>
              {invite.invitedByName} invited you · {invite.memberCount}{" "}
              {invite.memberCount === 1 ? "member" : "members"}
            </AppText>
          </View>
          <Button
            label={invite.isMember ? "Open group" : "Join this group"}
            busy={isBusy}
            onPress={() => void join()}
            style={styles.action}
          />
        </View>
      ) : (
        <View style={styles.form}>
          <TextField
            label="Invitation link"
            value={link}
            onChangeText={(text) => {
              setLink(text);
              setError(null);
            }}
            placeholder="chillar://join/..."
            autoCapitalize="none"
            autoCorrect={false}
            hint="Paste the link someone sent you."
          />
          <Button
            label={isBusy ? "Checking..." : "Continue"}
            busy={isBusy}
            disabled={link.trim().length === 0}
            onPress={() => void check(link)}
          />
        </View>
      )}
      {error ? <Notice tone="problem">{error}</Notice> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  invite: {
    alignItems: "center",
    gap: space.xl,
    paddingVertical: space.xl,
    paddingHorizontal: space.lg,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
  },
  text: { gap: space.xs },
  centred: { textAlign: "center" },
  action: { alignSelf: "stretch" },
  form: { gap: space.lg },
});
