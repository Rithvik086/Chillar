import { StyleSheet, View } from "react-native";
import type { ReactElement } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { NotificationSettings } from "@/features/notifications/NotificationSettings";
import { UpiIdForm } from "@/features/payments/UpiIdForm";
import { colors, radius, space } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { Avatar } from "@/shared/ui/Avatar";
import { Button } from "@/shared/ui/Button";
import { Screen } from "@/shared/ui/Screen";

export default function ProfileScreen(): ReactElement {
  const { signOut, user } = useAuth();
  const name = user?.user_metadata?.full_name ?? user?.user_metadata?.name;

  return (
    <Screen tab="profile">
      <AppText variant="title">Profile</AppText>
      <View style={styles.person}>
        <Avatar
          name={String(name ?? user?.email ?? "")}
          imageUrl={user?.user_metadata?.avatar_url}
          size={56}
        />
        <View style={styles.details}>
          {name ? <AppText variant="section">{String(name)}</AppText> : null}
          <AppText tone="muted">{user?.email ?? "No email available"}</AppText>
          <AppText variant="caption" tone="muted">
            Signed in with Google
          </AppText>
        </View>
      </View>
      {user ? <UpiIdForm userId={user.id} /> : null}
      <NotificationSettings />
      <Button
        variant="secondary"
        label="Log out"
        onPress={() => void signOut()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  person: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.lg,
    padding: space.lg,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
  },
  details: { flex: 1, gap: 2 },
});
