import type { ReactElement } from "react";
import { ActivityIndicator } from "react-native";
import { dashboardColors } from "@/features/dashboard/theme";
import { ErrorNotice } from "@/shared/components/ErrorNotice";
import type { FocusedResource } from "@/shared/hooks/useFocusedResource";

/** The spinner or error of a screen whose data is loading. Nothing once it has loaded. */
export function ResourceStatus({ resource }: { resource: FocusedResource<unknown> }): ReactElement | null {
  const { data, error, isRefreshing, refresh } = resource;
  if (error && !isRefreshing) return <ErrorNotice error={error} onRetry={refresh} />;
  return data === null ? <ActivityIndicator color={dashboardColors.primary} /> : null;
}
