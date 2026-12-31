import { fetchDashboard } from "@/features/dashboard/services/dashboard.service";
import type { DashboardData } from "@/features/dashboard/types/dashboard.types";
import {
  useFocusedResource,
  type FocusedResource,
} from "@/shared/hooks/useFocusedResource";

export function useDashboard(
  userId: string | undefined,
): FocusedResource<DashboardData> {
  return useFocusedResource(
    userId,
    () => fetchDashboard(userId!),
    "Unable to load your dashboard.",
  );
}
