import type { ReactElement } from "react";
import { Linking } from "react-native";
import { AppText } from "@/shared/ui/AppText";
import { Button } from "@/shared/ui/Button";
import { Section } from "@/shared/ui/Section";
import { Notice } from "@/shared/ui/States";
import { usePushState } from "./usePushState";

/** Shows whether notifications are on. Left out where the app can't receive them. */
export function NotificationSettings(): ReactElement | null {
  const { state, turnOn, isTurningOn, error } = usePushState();
  if (state === "unavailable") return null;
  return (
    <Section title="Notifications">
      <AppText tone="muted">
        {state === "on"
          ? "On. You hear about payments to you, answers to your payments, and expenses you're part of."
          : state === "blocked"
            ? "Off. Your phone's settings are blocking them."
            : "Off. Turn them on to hear when someone pays you or adds an expense you're part of."}
      </AppText>
      {error ? <Notice tone="problem">{error}</Notice> : null}
      {state === "off" ? (
        <Button
          label="Turn on notifications"
          busy={isTurningOn}
          onPress={() => void turnOn()}
        />
      ) : (
        <Button
          variant="secondary"
          label={
            state === "on"
              ? "Choose what you get in phone settings"
              : "Open phone settings"
          }
          onPress={() => void Linking.openSettings()}
        />
      )}
    </Section>
  );
}
