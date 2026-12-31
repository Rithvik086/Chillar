import { StyleSheet, View } from "react-native";
import type { ReactElement } from "react";
import { Button } from "@/shared/ui/Button";

export function GroupActionButtons({
  onAddExpense,
  onSettleUp,
}: {
  onAddExpense: () => void;
  /** Left out when there is nobody to pay. */
  onSettleUp?: () => void;
}): ReactElement {
  return (
    <View style={styles.actions}>
      <Button
        label="Add expense"
        icon="plus"
        onPress={onAddExpense}
        style={styles.action}
      />
      {onSettleUp ? (
        <Button
          variant="secondary"
          label="Settle up"
          icon="payment"
          onPress={onSettleUp}
          style={styles.action}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  action: { flexGrow: 1, flexBasis: 140 },
});
