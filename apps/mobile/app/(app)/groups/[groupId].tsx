import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState, type ReactElement } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/auth/AuthProvider";
import { dashboardColors } from "@/features/dashboard/theme";
import { GroupActionButtons } from "@/features/groups/components/GroupActionButtons";
import { GroupActivityList } from "@/features/groups/components/GroupActivityList";
import { GroupBalanceSummary } from "@/features/groups/components/GroupBalanceSummary";
import { GroupHeader } from "@/features/groups/components/GroupHeader";
import { GroupMembers } from "@/features/groups/components/GroupMembers";
import { useGroupDetail } from "@/features/groups/hooks/useGroupDetail";
import { buildGroupActivities } from "@/features/groups/utils/group-detail";
import { PendingPayments } from "@/features/settlements/components/PendingPayments";
import { ErrorNotice } from "@/shared/components/ErrorNotice";
import { useGoBack } from "@/shared/navigation/useGoBack";

export default function GroupDetailScreen(): ReactElement {
  const { user } = useAuth();
  const router = useRouter();
  const goBack = useGoBack("/(app)/groups");
  const params = useLocalSearchParams<{ groupId?: string | string[]; created?: string | string[] }>();
  const groupId = Array.isArray(params.groupId)
    ? params.groupId[0]
    : params.groupId;
  const { data, error, isLoading, isRefreshing, refresh } = useGroupDetail(groupId, user?.id);
  const [filter, setFilter] = useState<"all" | "expense" | "settlement">("all");
  useEffect(() => {
    if (params.created === "true" || (Array.isArray(params.created) && params.created[0] === "true")) {
      Alert.alert("Group created", "Your group is ready.");
    }
  }, [params.created]);

  if (isLoading || (!data && isRefreshing)) {
    return (
      <StateScreen onBack={goBack}>
        <ActivityIndicator color={dashboardColors.primary} />
        <Text style={styles.stateText}>Loading group...</Text>
      </StateScreen>
    );
  }
  if (!data) {
    return (
      <StateScreen onBack={goBack}>
        <Text style={styles.errorTitle}>Group unavailable</Text>
        <ErrorNotice
          error={error ?? { message: "This group could not be loaded.", kind: "unexpected" }}
          onRetry={refresh}
        />
      </StateScreen>
    );
  }

  const { group } = data;
  const isArchived = group.archivedAt !== null;
  const addExpense = (): void =>
    router.push({ pathname: "/(app)/groups/[groupId]/add-expense", params: { groupId: group.id } });
  const settleUp = (): void =>
    router.push({ pathname: "/(app)/groups/[groupId]/settle-up", params: { groupId: group.id } });
  const activities = buildGroupActivities(
    data.expenses,
    data.payments,
    user?.id ?? "",
    data.names,
  );
  return (
    <SafeAreaView style={styles.safeArea}>
      <GroupHeader
        name={group.name}
        memberCount={data.members.length}
        onBack={goBack}
        onOptions={() =>
          Alert.alert(
            "Group options",
            "Group management options will be available in a later phase.",
          )
        }
      />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={refresh}
            tintColor={dashboardColors.primary}
          />
        }
      >
        {error ? <ErrorNotice error={error} onRetry={refresh} /> : null}
        <GroupBalanceSummary
          totalExpensesPaise={data.totalExpensesPaise}
          balancePaise={data.userBalancePaise}
        />
        {isArchived ? (
          <Text style={styles.emptyText}>This group is archived, so it can't be changed.</Text>
        ) : (
          <GroupActionButtons onAddExpense={addExpense} onSettleUp={settleUp} />
        )}
        <PendingPayments
          payments={data.payments}
          userId={user?.id ?? ""}
          names={data.names}
          onChanged={refresh}
        />
        <GroupMembers members={data.members} />
        {!isArchived && data.expenses.length === 0 && data.payments.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>
              Ready for your first shared expense?
            </Text>
            <Text style={styles.emptyText}>
              Add an expense to start tracking who paid and who owes.
            </Text>
            <Text
              accessibilityRole="button"
              onPress={addExpense}
              style={styles.link}
            >
              Add your first expense
            </Text>
          </View>
        ) : null}
        <GroupActivityList
          activities={activities}
          filter={filter}
          onFilterChange={setFilter}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

function StateScreen({
  children,
  onBack,
}: {
  children: ReactElement | ReactElement[];
  onBack: () => void;
}): ReactElement {
  return (
    <SafeAreaView style={styles.safeArea}>
      <Pressable accessibilityRole="button" onPress={onBack} style={styles.back}>
        <Text style={styles.link}>‹ Back</Text>
      </Pressable>
      <View style={styles.state}>
        <View style={styles.stateContent}>{children}</View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: dashboardColors.background },
  content: { padding: 16, gap: 16, paddingBottom: 28 },
  state: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  back: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingHorizontal: 16 },
  stateContent: { alignItems: "center", gap: 10, maxWidth: 320 },
  stateText: {
    color: dashboardColors.secondary,
    textAlign: "center",
    lineHeight: 20,
  },
  errorTitle: { color: dashboardColors.text, fontSize: 20, fontWeight: "700" },
  link: {
    color: dashboardColors.primary,
    fontWeight: "700",
    paddingVertical: 6,
  },
  empty: {
    padding: 16,
    borderWidth: 1,
    borderColor: dashboardColors.border,
    borderRadius: 10,
    backgroundColor: dashboardColors.surface,
    gap: 6,
  },
  emptyTitle: { color: dashboardColors.text, fontSize: 16, fontWeight: "700" },
  emptyText: { color: dashboardColors.secondary, lineHeight: 20 },
});
