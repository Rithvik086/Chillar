import type { ReactElement, ReactNode } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { dashboardColors } from "@/features/dashboard/theme";

/** A scrolling screen with a title and a way back, whose inputs stay above the keyboard. */
export function FormScreen({ title, subtitle, onBack, children }: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  children: ReactNode;
}): ReactElement {
  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Android no longer resizes the window for the keyboard, so both platforms need this. */}
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Pressable accessibilityRole="button" onPress={onBack} style={styles.back}>
            <Text style={styles.backText}>‹ Back</Text>
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: dashboardColors.background },
  fill: { flex: 1 },
  content: { padding: 16, paddingTop: 4, gap: 8, paddingBottom: 32 },
  back: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingRight: 16 },
  backText: { color: dashboardColors.primary, fontSize: 15, fontWeight: "700" },
  title: { color: dashboardColors.text, fontSize: 28, fontWeight: "700" },
  subtitle: { color: dashboardColors.secondary, fontSize: 15, marginBottom: 12 },
});
