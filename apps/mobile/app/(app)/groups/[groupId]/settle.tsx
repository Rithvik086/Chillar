import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState, type ReactElement } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { useGroupDebts } from "@/features/groups/hooks/useGroupMembers";
import { SettleUpForm } from "@/features/payments/SettleUpForm";
import {
  readUpiAttempt,
  type UpiAttempt,
} from "@/features/payments/upi-attempt";
import { goBack } from "@/shared/navigation/goBack";
import { singleParam } from "@/shared/navigation/params";
import { Screen } from "@/shared/ui/Screen";
import { ScreenHeader } from "@/shared/ui/ScreenHeader";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui/States";

export default function SettleUpScreen(): ReactElement {
  const { user } = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams<{
    groupId?: string | string[];
    direction?: string | string[];
    personId?: string | string[];
  }>();
  const groupId = singleParam(params.groupId);
  const direction = singleParam(params.direction);
  const {
    data: group,
    error,
    isLoading,
    refresh,
  } = useGroupDebts(groupId, user?.id);
  const userId = user?.id;
  /** Undefined until it has been looked up. */
  const [attempt, setAttempt] = useState<UpiAttempt | null>();
  useEffect(() => {
    if (!userId) return;
    void readUpiAttempt(userId).then((saved) =>
      setAttempt(saved?.groupId === groupId ? saved : null),
    );
  }, [groupId, userId]);

  return (
    <Screen
      header={<ScreenHeader title="Settle up" onBack={() => goBack(router)} />}
    >
      {isLoading ? <LoadingState label="Loading balances" /> : null}
      {error ? <ErrorState message={error} onRetry={refresh} /> : null}
      {group && groupId && user && attempt !== undefined ? (
        group.members.length > 1 ? (
          <SettleUpForm
            groupId={groupId}
            group={group}
            userId={user.id}
            direction={
              direction === "paid" || direction === "received"
                ? direction
                : undefined
            }
            personId={singleParam(params.personId)}
            attempt={attempt ?? undefined}
            onDone={() => goBack(router)}
          />
        ) : (
          <EmptyState
            title="Nobody to pay yet"
            message="You're the only member of this group."
          />
        )
      ) : null}
    </Screen>
  );
}
