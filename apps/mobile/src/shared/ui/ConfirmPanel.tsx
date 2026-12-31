import type { ReactElement } from "react";
import { StyleSheet, View } from "react-native";
import { space } from "@/shared/theme";
import { AppText } from "./AppText";
import { Button } from "./Button";

/** Asks once more, in place of the button that was pressed. */
export function ConfirmPanel({
  question,
  detail,
  confirmLabel,
  danger = false,
  busy,
  onConfirm,
  onCancel,
}: {
  question: string;
  detail?: string;
  confirmLabel: string;
  danger?: boolean;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}): ReactElement {
  return (
    <View style={styles.panel}>
      <View accessibilityLiveRegion="polite" style={styles.text}>
        <AppText variant="strong">{question}</AppText>
        {detail ? <AppText tone="muted">{detail}</AppText> : null}
      </View>
      <View style={styles.actions}>
        <Button
          variant="secondary"
          label="Go back"
          disabled={busy}
          onPress={onCancel}
          style={styles.action}
        />
        <Button
          variant={danger ? "danger" : "primary"}
          label={confirmLabel}
          busy={busy}
          onPress={onConfirm}
          style={styles.action}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: space.md },
  text: { gap: 2 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  action: { flexGrow: 1, flexBasis: 130 },
});
