import type { ReactElement, ReactNode } from "react";
import {
  KeyboardAvoidingView,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { BottomNav, type Tab } from "@/shared/navigation/BottomNav";
import { colors, CONTENT_WIDTH, space } from "@/shared/theme";

interface ScreenProps {
  header?: ReactNode;
  /** Shows the tab bar with this tab selected. */
  tab?: Tab;
  refreshing?: boolean;
  onRefresh?: () => void;
  children: ReactNode;
}

/** The page every signed-in screen sits on: safe areas, scrolling, keyboard and a readable width. */
export function Screen({
  header,
  tab,
  refreshing = false,
  onRefresh,
  children,
}: ScreenProps): ReactElement {
  const insets = useSafeAreaInsets();
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.page}>
      {header ? (
        <View style={styles.header}>
          <View style={styles.width}>{header}</View>
        </View>
      ) : null}
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.content,
            { paddingBottom: space.xxl + (tab ? 0 : insets.bottom) },
          ]}
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={colors.primary}
                colors={[colors.primary]}
              />
            ) : undefined
          }
        >
          <View style={[styles.width, styles.sections]}>{children}</View>
        </ScrollView>
      </KeyboardAvoidingView>
      {tab ? <BottomNav active={tab} /> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  fill: { flex: 1 },
  header: {
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  width: { width: "100%", maxWidth: CONTENT_WIDTH },
  content: {
    flexGrow: 1,
    alignItems: "center",
    paddingHorizontal: space.lg,
    paddingTop: 20,
  },
  sections: { gap: space.xl },
});
