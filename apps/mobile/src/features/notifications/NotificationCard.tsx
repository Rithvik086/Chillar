import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState, type ReactElement } from "react";
import { StyleSheet, View } from "react-native";
import { colors, radius, space } from "@/shared/theme";
import { AppText } from "@/shared/ui/AppText";
import { Button } from "@/shared/ui/Button";
import { Notice } from "@/shared/ui/States";
import { usePushState } from "./usePushState";

const DISMISSED_KEY = "chillar.notification-card-dismissed";

/** Offers notifications on Home until the user turns them on or says no. */
export function NotificationCard(): ReactElement | null {
  const { state, turnOn, isTurningOn, error } = usePushState();
  const [isDismissed, setIsDismissed] = useState(true);
  useEffect(() => {
    AsyncStorage.getItem(DISMISSED_KEY).then(
      (value) => setIsDismissed(value !== null),
      () => {},
    );
  }, []);
  if (state !== "off" || isDismissed) return null;

  function dismiss(): void {
    setIsDismissed(true);
    AsyncStorage.setItem(DISMISSED_KEY, "true").catch(() => {});
  }

  return (
    <View style={styles.card}>
      <View style={styles.text}>
        <AppText variant="strong">Know when you've been paid</AppText>
        <AppText tone="muted">
          Get a notification when someone pays you or adds an expense you're
          part of.
        </AppText>
      </View>
      {error ? <Notice tone="problem">{error}</Notice> : null}
      <View style={styles.actions}>
        <Button
          variant="secondary"
          label="Not now"
          disabled={isTurningOn}
          onPress={dismiss}
          style={styles.action}
        />
        <Button
          label="Turn on"
          accessibilityLabel="Turn on notifications"
          busy={isTurningOn}
          onPress={() => void turnOn()}
          style={styles.action}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.md,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
  },
  text: { gap: 2 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  action: { flexGrow: 1, flexBasis: 130 },
});
