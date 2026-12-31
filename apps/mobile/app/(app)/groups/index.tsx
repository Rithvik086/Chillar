import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useState, type ReactElement } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { GroupList } from "@/features/dashboard/components/GroupList";
import { useDashboard } from "@/features/dashboard/hooks/useDashboard";
import { AppText } from "@/shared/ui/AppText";
import { Button } from "@/shared/ui/Button";
import { Screen } from "@/shared/ui/Screen";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui/States";
import { TextField } from "@/shared/ui/TextField";

export default function GroupsScreen(): ReactElement {
  const { user } = useAuth();
  const router = useRouter();
  const { data, error, isLoading, isRefreshing, refresh } = useDashboard(
    user?.id,
  );
  const [search, setSearch] = useState("");
  const query = search.trim().toLocaleLowerCase();
  const groups = data?.groups ?? [];
  const visibleGroups = groups.filter(({ group }) =>
    group.name.toLocaleLowerCase().includes(query),
  );
  const actions = (
    <>
      <Button
        label="Create group"
        icon="plus"
        onPress={() => router.push("/(app)/groups/create")}
        style={styles.action}
      />
      <Button
        variant="secondary"
        label="Join with a link"
        onPress={() => router.push("/(app)/join")}
        style={styles.action}
      />
    </>
  );

  return (
    <Screen tab="groups" refreshing={isRefreshing} onRefresh={refresh}>
      <AppText variant="title">Groups</AppText>
      {isLoading ? (
        <LoadingState label="Loading your groups" summary={false} rows={5} />
      ) : null}
      {error ? <ErrorState message={error} onRetry={refresh} /> : null}
      {data && groups.length === 0 ? (
        <EmptyState
          picture="groups"
          title="No groups yet"
          message="Make a group for a trip, a flat or a regular dinner table, or join one with a link."
        >
          {actions}
        </EmptyState>
      ) : null}
      {groups.length > 0 ? (
        <>
          <View style={styles.actions}>{actions}</View>
          <View style={styles.list}>
            <TextField
              label="Search groups"
              hideLabel
              value={search}
              onChangeText={setSearch}
              placeholder="Search groups"
              returnKeyType="search"
              autoCorrect={false}
            />
            <AppText
              variant="caption"
              tone="muted"
              accessibilityLiveRegion="polite"
            >
              {query
                ? `${visibleGroups.length} of ${groups.length}`
                : groups.length}{" "}
              {groups.length === 1 ? "group" : "groups"}
            </AppText>
            {visibleGroups.length > 0 ? (
              <GroupList
                groups={visibleGroups}
                onGroupPress={(groupId) =>
                  router.push({
                    pathname: "/(app)/groups/[groupId]",
                    params: { groupId },
                  })
                }
              />
            ) : (
              <EmptyState
                title="No group by that name"
                message={`Nothing matches “${search.trim()}”.`}
              >
                <Button
                  variant="secondary"
                  label="Clear search"
                  onPress={() => setSearch("")}
                />
              </EmptyState>
            )}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  action: { flexGrow: 1, flexBasis: 140 },
  list: { gap: 10 },
});
