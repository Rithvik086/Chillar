import { useRouter } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import type { ReactElement } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, CONTENT_WIDTH, fonts, radius } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { Icon } from "@/shared/ui/Icon";

export type Tab = keyof typeof TABS;

const TABS = {
  home: { route: "/(app)", label: "Home" },
  groups: { route: "/(app)/groups", label: "Groups" },
  activity: { route: "/(app)/activity", label: "Activity" },
  profile: { route: "/(app)/profile", label: "Profile" },
} as const;

export function BottomNav({ active }: { active: Tab }): ReactElement {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  function open(tab: Tab): void {
    if (tab === active) return;
    // Home stays at the bottom of the stack, so switching tabs never piles up screens.
    if (tab === "home") router.dismissTo(TABS.home.route);
    else if (active === "home") router.push(TABS[tab].route);
    else router.replace(TABS[tab].route);
  }

  return (
    <View
      accessibilityRole="tablist"
      style={[styles.nav, { paddingBottom: Math.max(insets.bottom, 6) }]}
    >
      <View style={styles.items}>
        {(Object.keys(TABS) as Tab[]).map((tab) => {
          const isActive = tab === active;
          return (
            <Pressable
              key={tab}
              accessibilityRole="tab"
              accessibilityLabel={TABS[tab].label}
              accessibilityState={{ selected: isActive }}
              aria-selected={isActive}
              onPress={() => open(tab)}
              style={styles.item}
            >
              <View style={[styles.icon, isActive && styles.activeIcon]}>
                <Icon
                  name={tab}
                  color={isActive ? colors.primary : colors.muted}
                />
              </View>
              <AppText
                maxFontSizeMultiplier={1.3}
                variant="caption"
                tone={isActive ? "primary" : "muted"}
                style={isActive ? styles.activeLabel : styles.label}
              >
                {TABS[tab].label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  nav: {
    alignItems: "center",
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.surface,
  },
  items: { width: "100%", maxWidth: CONTENT_WIDTH, flexDirection: "row" },
  item: {
    flex: 1,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  icon: {
    width: 52,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.control,
  },
  activeIcon: { backgroundColor: colors.tint },
  label: { fontSize: 12, lineHeight: 16 },
  activeLabel: { fontSize: 12, lineHeight: 16, fontFamily: fonts.bold },
});
