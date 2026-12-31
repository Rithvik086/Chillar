import { useRef, useState, type ReactElement } from "react";
import { StyleSheet, View } from "react-native";
import type { GroupSettingsData } from "@/features/groups/hooks/useGroupSettings";
import { leaveBlocker } from "@/features/groups/utils/membership";
import {
  leaveGroup,
  removeGroupMember,
  setGroupMemberRole,
} from "@/services/groups/membership.service";
import { useSubmit } from "@/shared/hooks/useSubmit";
import { colors, radius, space } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { Avatar } from "@/shared/ui/Avatar";
import { Button } from "@/shared/ui/Button";
import { ConfirmPanel } from "@/shared/ui/ConfirmPanel";
import { GroupLabel } from "@/shared/ui/GroupLabel";
import { Section, TextButton } from "@/shared/ui/Section";
import { Notice } from "@/shared/ui/States";

type Member = GroupSettingsData["members"][number];

/** The group's details and members. Everyone can look and leave; only admins can change things. */
export function GroupSettings({
  data: { group, members },
  userId,
  onChanged,
  onEdit,
  onInvite,
  onLeft,
}: {
  data: GroupSettingsData;
  userId: string;
  onChanged: () => void;
  onEdit: () => void;
  onInvite: () => void;
  onLeft: () => void;
}): ReactElement {
  const me = members.find((member) => member.userId === userId);
  const canManage = me?.role === "admin" && group.archivedAt === null;
  return (
    <>
      <View style={[styles.panel, styles.group]}>
        <GroupLabel type={group.type} size={64} />
        <View style={styles.text}>
          <AppText variant="section">{group.name}</AppText>
          {group.description ? (
            <AppText tone="muted">{group.description}</AppText>
          ) : null}
          {canManage ? (
            <TextButton label="Edit name and details" onPress={onEdit} />
          ) : null}
        </View>
      </View>
      <Section
        title={`${members.length} ${members.length === 1 ? "member" : "members"}`}
      >
        <MemberList
          groupId={group.id}
          members={members}
          userId={userId}
          canManage={canManage}
          onChanged={onChanged}
        />
        {canManage ? (
          <Button
            variant="secondary"
            label="Invite people"
            icon="invite"
            onPress={onInvite}
          />
        ) : null}
      </Section>
      {me ? (
        <LeaveGroup
          groupId={group.id}
          me={me}
          members={members}
          onLeft={onLeft}
        />
      ) : null}
    </>
  );
}

function MemberList({
  groupId,
  members,
  userId,
  canManage,
  onChanged,
}: {
  groupId: string;
  members: readonly Member[];
  userId: string;
  canManage: boolean;
  onChanged: () => void;
}): ReactElement {
  const [openId, setOpenId] = useState<string | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isLocked = useRef(false);

  function open(id: string | null): void {
    setOpenId(id);
    setIsRemoving(false);
    setError(null);
  }

  async function run(operation: () => Promise<void>): Promise<void> {
    if (isLocked.current) return;
    isLocked.current = true;
    setIsBusy(true);
    setError(null);
    try {
      await operation();
      open(null);
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      isLocked.current = false;
      setIsBusy(false);
      onChanged();
    }
  }

  return (
    <View style={styles.panel}>
      {members.map((member, index) => {
        const isMe = member.userId === userId;
        const isOpen = openId === member.userId;
        const blocker = leaveBlocker(
          member.balance,
          member.hasPendingPayment,
          member.name,
        );
        return (
          <View key={member.userId} style={index > 0 && styles.ruled}>
            <View style={styles.member}>
              <Avatar name={member.name} imageUrl={member.avatarUrl} />
              <View accessible style={styles.text}>
                <AppText variant="strong" numberOfLines={3}>
                  {isMe ? `${member.name} (you)` : member.name}
                </AppText>
                {member.role === "admin" ? (
                  <AppText variant="caption" tone="muted">
                    Admin
                  </AppText>
                ) : null}
              </View>
              {canManage && !isMe ? (
                <View>
                  <TextButton
                    label={isOpen ? "Close" : "Manage"}
                    accessibilityLabel={
                      isOpen ? undefined : `Manage ${member.name}`
                    }
                    onPress={() => {
                      if (!isBusy) open(isOpen ? null : member.userId);
                    }}
                  />
                </View>
              ) : null}
            </View>
            {isOpen && canManage ? (
              <View style={styles.manage}>
                {error ? <Notice tone="problem">{error}</Notice> : null}
                {isRemoving ? (
                  <ConfirmPanel
                    danger
                    question={`Remove ${member.name} from the group?`}
                    detail="They won't see the group any more. To come back, they need a new invitation link."
                    confirmLabel={isBusy ? "Removing..." : "Remove"}
                    busy={isBusy}
                    onConfirm={() =>
                      void run(() => removeGroupMember(groupId, member.userId))
                    }
                    onCancel={() => setIsRemoving(false)}
                  />
                ) : (
                  <>
                    <View style={styles.actions}>
                      <Button
                        variant="secondary"
                        label={
                          member.role === "admin"
                            ? "Remove as admin"
                            : "Make admin"
                        }
                        busy={isBusy}
                        onPress={() =>
                          void run(() =>
                            setGroupMemberRole(
                              groupId,
                              member.userId,
                              member.role === "admin" ? "member" : "admin",
                            ),
                          )
                        }
                        style={styles.action}
                      />
                      {blocker ? null : (
                        <Button
                          variant="danger"
                          label="Remove from group"
                          disabled={isBusy}
                          onPress={() => setIsRemoving(true)}
                          style={styles.action}
                        />
                      )}
                    </View>
                    {blocker ? (
                      <AppText variant="caption" tone="muted">
                        {blocker}
                      </AppText>
                    ) : null}
                  </>
                )}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function LeaveGroup({
  groupId,
  me,
  members,
  onLeft,
}: {
  groupId: string;
  me: Member;
  members: readonly Member[];
  onLeft: () => void;
}): ReactElement {
  const [isConfirming, setIsConfirming] = useState(false);
  const { submit, isSubmitting, error } = useSubmit(
    "Unable to leave this group.",
  );
  const blocker = leaveBlocker(me.balance, me.hasPendingPayment, null);
  const others = members.filter(({ userId }) => userId !== me.userId);
  const isLastAdmin =
    me.role === "admin" && others.every(({ role }) => role !== "admin");

  async function leave(): Promise<void> {
    const left = await submit(async () => {
      await leaveGroup(groupId);
      return true;
    });
    if (left) onLeft();
  }

  return (
    <Section title="Leave group">
      {error ? <Notice tone="problem">{error}</Notice> : null}
      {blocker ? (
        <AppText tone="muted">{blocker}</AppText>
      ) : isConfirming ? (
        <ConfirmPanel
          danger
          question="Leave this group?"
          detail={
            others.length === 0
              ? "You're the only member, so nobody will be able to open this group again."
              : isLastAdmin
                ? // Members are listed in the order they joined, which is how the server chooses.
                  `You won't see it any more. ${others[0].name} becomes the admin, because they've been here longest.`
                : "You won't see it any more. To come back, you need a new invitation link."
          }
          confirmLabel={isSubmitting ? "Leaving..." : "Leave group"}
          busy={isSubmitting}
          onConfirm={() => void leave()}
          onCancel={() => setIsConfirming(false)}
        />
      ) : (
        <Button
          variant="danger"
          label="Leave group"
          onPress={() => setIsConfirming(true)}
        />
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
  },
  group: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.lg,
    padding: space.lg,
  },
  text: { flex: 1, gap: 2 },
  ruled: { borderTopWidth: 1, borderTopColor: colors.line },
  member: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
  },
  manage: { gap: 10, paddingHorizontal: 12, paddingBottom: 14 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  action: { flexGrow: 1, flexBasis: 130 },
});
