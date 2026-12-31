import { Pressable, StyleSheet, Text, View } from "react-native";
import { useState, type ReactElement } from "react";
import { balanceColor, dashboardColors } from "@/features/dashboard/theme";
import {
  formatRupees,
  initials,
} from "@/features/dashboard/utils/dashboard.formatters";
import type { GroupMember } from "@/features/groups/types/group-detail.types";

const COLLAPSED_COUNT = 5;

export function GroupMembers({
  members,
}: {
  members: readonly GroupMember[];
}): ReactElement {
  const [showsAll, setShowsAll] = useState(false);
  const visible = showsAll ? members : members.slice(0, COLLAPSED_COUNT);
  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <Text style={styles.title}>Members</Text>
        {members.length > COLLAPSED_COUNT ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showsAll }}
            hitSlop={12}
            onPress={() => setShowsAll((current) => !current)}
          >
            <Text style={styles.link}>
              {showsAll ? "Show less" : `View all ${members.length}`}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {visible.map((member) => (
        <View key={member.id} style={styles.row}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {initials(member.name).slice(0, 2)}
            </Text>
          </View>
          <View style={styles.name}>
            <Text style={styles.memberName}>{member.name}</Text>
            {member.role === "admin" ? (
              <Text style={styles.role}>Admin</Text>
            ) : null}
          </View>
          <Text
            style={[
              styles.balance,
              { color: balanceColor(member.balance) },
            ]}
          >
            {member.balance === 0
              ? "Settled"
              : formatRupees(member.balance, true)}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  heading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: { color: dashboardColors.text, fontSize: 19, fontWeight: "700" },
  link: { color: dashboardColors.primary, fontSize: 13, fontWeight: "700" },
  row: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    padding: 9,
    borderWidth: 1,
    borderColor: dashboardColors.border,
    borderRadius: 8,
    backgroundColor: dashboardColors.surface,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: dashboardColors.subtle,
  },
  avatarText: {
    color: dashboardColors.secondary,
    fontSize: 12,
    fontWeight: "700",
  },
  name: { flex: 1, marginLeft: 10 },
  memberName: { color: dashboardColors.text, fontWeight: "600" },
  role: { color: dashboardColors.muted, fontSize: 11, marginTop: 2 },
  balance: { fontSize: 13, fontWeight: "700" },
});
