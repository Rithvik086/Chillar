export const dashboardColors = {
  background: "#F8F9FF",
  surface: "#FFFFFF",
  subtle: "#F1F5F9",
  border: "#CBD5E1",
  primary: "#2563EB",
  primaryActive: "#1D4ED8",
  text: "#0F172A",
  secondary: "#475569",
  muted: "#94A3B8",
  positive: "#0D9488",
  negative: "#DC2626",
} as const;

/** Green when owed money, red when owing. Zero is neither. */
export function balanceColor(paise: number): string {
  if (paise === 0) return dashboardColors.secondary;
  return paise > 0 ? dashboardColors.positive : dashboardColors.negative;
}
