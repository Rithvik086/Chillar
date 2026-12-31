import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ReactElement } from "react";
import { dashboardColors } from "@/features/dashboard/theme";

type Tab = "home" | "groups" | "profile";

const TAB_ROUTES = {
  home: "/(app)",
  groups: "/(app)/groups",
  profile: "/(app)/profile",
} as const;

/** Goes below the scrolling content. Covers the bottom inset, so the screen must not pad it too. */
export function BottomNav({ active }: { active: Tab }): ReactElement {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();

  function open(tab: Tab): void {
    if (tab === active) return;
    // Home stays at the bottom of the stack, so switching tabs never piles up screens.
    if (tab === "home") router.dismissTo(TAB_ROUTES.home);
    else if (active === "home") router.push(TAB_ROUTES[tab]);
    else router.replace(TAB_ROUTES[tab]);
  }

  const item = (tab: Tab, icon: string, label: string): ReactElement => (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: tab === active }}
      onPress={() => open(tab)}
      style={styles.item}
    >
      <Text style={styles.icon}>{icon}</Text>
      <Text style={tab === active ? styles.active : styles.label}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={[styles.nav, { paddingBottom: bottom }]}>
      {item("home", "⌂", "Home")}
      {item("groups", "♧", "Groups")}
      <View
        accessible
        accessibilityRole="button"
        accessibilityState={{ disabled: true }}
        style={[styles.item, styles.disabled]}
      >
        <Text style={styles.icon}>▤</Text>
        <Text style={styles.label}>Activity</Text>
      </View>
      {item("profile", "◎", "Profile")}
    </View>
  );
}

const styles = StyleSheet.create({
  nav: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: dashboardColors.border,
    backgroundColor: dashboardColors.surface,
  },
  item: {
    alignItems: "center",
    justifyContent: "center",
    minWidth: 64,
    minHeight: 72,
    gap: 2,
  },
  disabled: { opacity: 0.4 },
  icon: { color: dashboardColors.text, fontSize: 22 },
  active: { color: dashboardColors.primary, fontSize: 12, fontWeight: "700" },
  label: { color: dashboardColors.secondary, fontSize: 12 },
});
